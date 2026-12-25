import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { lockCatalog } from './catalog-lock.js';
import {
  planChanges, planWrites, undecided, type CreditDecision, type KnownSubject, type PlanChanges, type PlannedSubject,
  type PlanRef, type PlanState,
} from './plan-changes.js';
import { parsePlanCsv, type PlanFile } from './plan-csv.js';

export interface PlanTarget { planCode: string; version: PlanRef['version'] }

export interface PlanPreview extends PlanChanges {
  /** `isNew`: esa versión no existe y se crea al confirmar. */
  plan: PlanRef & { isNew: boolean };
  /** Identifica lo que se mostró; hay que devolverlo para confirmar. */
  token: string;
}

export interface PlanImportResult { plan: PlanRef; added: number; changed: number }

const conflict = (code: string, message: string) => new ConflictException({ statusCode: 409, error: 'Conflict', code, message });

/** Carga de un plan de estudios desde un CSV, en dos pasos y sin guardar nada entre ellos (D163). */
@Injectable()
export class StudyPlanImport {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  async preview(target: PlanTarget, content: Buffer): Promise<PlanPreview> {
    const file = parsePlanCsv(content);
    const plan = await findPlan(this.sql, target);
    return describe(plan, planChanges(file, await readState(this.sql, plan, file)));
  }

  /** Aplica todo lo que mostró la vista previa, o nada. */
  apply(target: PlanTarget, content: Buffer, token: string, decisions: Map<string, CreditDecision>): Promise<PlanImportResult> {
    const file = parsePlanCsv(content);
    return this.sql.transaction(async (tx) => {
      await lockCatalog(tx);
      const plan = await findPlan(tx, target);
      const state = await readState(tx, plan, file);
      const preview = describe(plan, planChanges(file, state));
      if (preview.errors.length) {
        throw new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'PLAN_FILE_INVALID',
          message: 'El archivo tiene errores. Corrígelos y vuelve a revisarlo.' });
      }
      if (preview.token !== token) {
        throw conflict('PLAN_PREVIEW_CHANGED', 'Los datos de Nexo cambiaron desde la vista previa. Revisa el archivo otra vez.');
      }
      const pending = undecided(preview, decisions);
      if (pending.length) {
        throw conflict('CREDITS_DECISION_REQUIRED', `Elige qué créditos valen en: ${pending.slice(0, 10).join(', ')}.`);
      }
      await save(tx, preview.plan, planWrites(file, state, decisions));
      const { code, name, version } = plan;
      return { plan: { code, name, version }, added: preview.added.length, changed: preview.changed.length };
    });
  }
}

type Plan = PlanPreview['plan'];

function describe({ code, name, version, isNew }: Plan, changes: PlanChanges): PlanPreview {
  const preview = { plan: { code, name, version, isNew }, ...changes };
  return { ...preview, token: createHash('sha256').update(JSON.stringify(preview)).digest('hex') };
}

/** El plan pedido, o los datos de la otra versión del mismo proyecto si esa aún no existe. */
async function findPlan(db: SqlQuery, { planCode, version }: PlanTarget): Promise<Plan> {
  const rows = await db.query<PlanRef>('SELECT code, name, version FROM study_plans WHERE code = $1 ORDER BY version = $2 DESC LIMIT 1',
    [planCode, version]);
  if (!rows[0]) throw new NotFoundException('Proyecto curricular no encontrado');
  return { ...rows[0], version, isNew: rows[0].version !== version };
}

async function readState(db: SqlQuery, { code, version }: PlanRef, file: PlanFile): Promise<PlanState> {
  const codes = [...new Set(file.rows.flatMap((row) => [row.code, ...(row.prerequisites ?? [])]))];
  const [active] = await db.query<{ code: string }>('SELECT code FROM semesters WHERE active');
  const subjects = await db.query<KnownSubject>(`SELECT s.internal_code AS code, s.name, s.snies_code AS snies, s.credits,
      EXISTS (SELECT 1 FROM course_groups g JOIN semesters m ON m.id = g.semester_id
        WHERE g.subject_id = s.id AND m.active) AS offered,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'version', p.version) ORDER BY p.code, p.version)
        FROM plan_subjects ps JOIN study_plans p ON p.id = ps.study_plan_id
        WHERE ps.subject_id = s.id AND (p.code, p.version) <> ($2, $3)), '[]') AS plans
    FROM subjects s WHERE ltrim(s.internal_code, '0') IN (SELECT ltrim(v, '0') FROM unnest($1::text[]) AS v)
    ORDER BY s.internal_code`, [codes, code, version]);
  const plan = await db.query<PlannedSubject>(`SELECT s.internal_code AS code, ps.level, ps.elective_type AS type,
      COALESCE((SELECT jsonb_agg(q.internal_code ORDER BY q.internal_code) FROM plan_prerequisites r
        JOIN subjects q ON q.id = r.prerequisite_id
        WHERE r.study_plan_id = ps.study_plan_id AND r.subject_id = ps.subject_id), '[]') AS prerequisites
    FROM plan_subjects ps JOIN subjects s ON s.id = ps.subject_id JOIN study_plans p ON p.id = ps.study_plan_id
    WHERE p.code = $1 AND p.version = $2`, [code, version]);
  return { semester: active?.code ?? null, subjects, plan };
}

/** Un valor null no toca lo que ya había. */
async function save(tx: SqlQuery, plan: Plan, rows: ReturnType<typeof planWrites>): Promise<void> {
  if (plan.isNew) {
    await tx.query(`INSERT INTO study_plans (code, name, faculty, version)
      SELECT code, name, faculty, $2 FROM study_plans WHERE code = $1 LIMIT 1`, [plan.code, plan.version]);
  }
  const [{ id }] = await tx.query<{ id: string }>('SELECT id FROM study_plans WHERE code = $1 AND version = $2', [plan.code, plan.version]);
  const json = JSON.stringify(rows);
  await tx.query(`INSERT INTO subjects (internal_code, name, credits)
    SELECT v.code, v.name, 0 FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text)
    WHERE v.name IS NOT NULL ON CONFLICT (internal_code) DO NOTHING`, [json]);
  await tx.query(`UPDATE subjects s SET credits = COALESCE(v.credits, s.credits), snies_code = COALESCE(v.snies, s.snies_code)
    FROM jsonb_to_recordset($1::jsonb) AS v(code text, credits smallint, snies text)
    WHERE s.internal_code = v.code AND (v.credits <> s.credits OR v.snies <> COALESCE(s.snies_code, ''))`, [json]);
  await tx.query(`INSERT INTO plan_subjects AS ps (study_plan_id, subject_id, elective_type, level)
    SELECT $1::bigint, s.id, v.type, v.level FROM jsonb_to_recordset($2::jsonb) AS v(code text, type text, level smallint)
    JOIN subjects s ON s.internal_code = v.code
    ON CONFLICT (study_plan_id, subject_id) DO UPDATE
      SET elective_type = COALESCE(EXCLUDED.elective_type, ps.elective_type), level = COALESCE(EXCLUDED.level, ps.level)`, [id, json]);

  const links = JSON.stringify(rows.flatMap(({ code, prerequisites }) => (prerequisites ?? []).map((prerequisite) => ({ code, prerequisite }))));
  await tx.query(`DELETE FROM plan_prerequisites r USING subjects s
    WHERE r.study_plan_id = $1::bigint AND r.subject_id = s.id
      AND s.internal_code IN (SELECT v.code FROM jsonb_to_recordset($2::jsonb) AS v(code text))`, [id, links]);
  await tx.query(`INSERT INTO plan_prerequisites (study_plan_id, subject_id, prerequisite_id)
    SELECT $1::bigint, s.id, q.id FROM jsonb_to_recordset($2::jsonb) AS v(code text, prerequisite text)
    JOIN subjects s ON s.internal_code = v.code JOIN subjects q ON q.internal_code = v.prerequisite`, [id, links]);
}
