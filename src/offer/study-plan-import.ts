import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { lockCatalog } from './catalog-lock.js';
import {
  InvalidChoice, planKey, reviewPlans, type KnownSubject, type PlanCase, type PlannedSubject, type PlanRef, type PlanReview,
  type PlansReview, type PlanState, type PlanUpload, type PlanWrite, type PlanWrites,
} from './plan-changes.js';
import { parsePlanCsv, planOfFile, type PlanFile } from './plan-csv.js';

/** Plan de un archivo cuyo nombre no lo dice. */
export interface PlanTarget { planCode: string; number: number }

export interface PlansRequest {
  files: { name: string; content: Buffer }[];
  /** Por posición del archivo. Si el nombre ya dice el plan, vale el nombre. */
  targets: ReadonlyMap<number, PlanTarget>;
  /** Opción elegida por id de caso; los demás quedan con su sugerencia. */
  choices: ReadonlyMap<string, string>;
}

/** Cuántas asignaturas de un plan cambian, y cuántos avisos trae. */
export interface PlanTotals { added: number; changed: number; removed: number; unchanged: number; warnings: number }

type PlanDetail = Pick<PlanReview, 'added' | 'changed' | 'removed' | 'warnings'>;

export interface PlanPreview extends Pick<PlanReview, 'file' | 'plan' | 'cases' | 'errors'> {
  totals: PlanTotals;
  /** null si no se pidió: el de todos los planes juntos no cabe en una respuesta (D176). */
  detail: PlanDetail | null;
}

export interface PlansPreview {
  /** Semestre activo con el que se comparó, o null si no hay. */
  semester: string | null;
  plans: PlanPreview[];
  /** Cuántos planes cambiarían al confirmar. */
  ready: number;
  /** Identifica lo que se mostró y lo que se eligió; hay que devolverlo para confirmar. */
  token: string;
}

export interface PlansImportResult {
  plans: (PlanTotals & { plan: PlanRef })[];
  /** Archivos que no se cargaron, por tener errores. */
  skipped: number;
}

/** Carga de planes de estudio desde sus CSV, en dos pasos y sin guardar nada entre ellos (D163, D176). */
@Injectable()
export class StudyPlanImport {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  /**
   * @param detail posición del archivo del que se quieren las filas. Si solo hay uno, vienen siempre.
   * @throws BadRequestException si una elección no es una de las opciones de su caso.
   */
  async preview(request: PlansRequest, detail: number | null = null): Promise<PlansPreview> {
    const { semester, reviews, writes, token } = await review(this.sql, request);
    return { semester, token, ready: writes.length - reviews.filter((item) => !item.errors.length && isSame(item)).length,
      plans: reviews.map((item) => ({ file: item.file, plan: item.plan, cases: item.cases, errors: item.errors, totals: planTotals(item),
        detail: reviews.length === 1 || item.file === detail
          ? { added: item.added, changed: item.changed, removed: item.removed, warnings: item.warnings } : null })) };
  }

  /**
   * Aplica todo lo que mostró la vista previa, o nada. Los archivos con errores se quedan por fuera.
   *
   * @throws BadRequestException `PLAN_FILE_INVALID` si no hay ninguno que se pueda cargar.
   * @throws ConflictException `PLAN_PREVIEW_CHANGED` si el resultado ya no es el que se mostró.
   */
  apply(request: PlansRequest, token: string): Promise<PlansImportResult> {
    return this.sql.transaction(async (tx) => {
      await lockCatalog(tx);
      const current = await review(tx, request);
      if (current.writes.length === 0) {
        throw new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'PLAN_FILE_INVALID',
          message: 'Ningún archivo se puede cargar. Corrige los errores y vuelve a revisar.' });
      }
      if (current.token !== token) {
        throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'PLAN_PREVIEW_CHANGED',
          message: 'Los datos de Nexo cambiaron desde la vista previa. Revisa los archivos otra vez.' });
      }
      await save(tx, current.writes);
      const loaded = current.reviews.filter((item) => !item.errors.length);
      return { skipped: current.reviews.length - loaded.length,
        plans: loaded.map((item) => ({ plan: { code: item.plan!.code, name: item.plan!.name, number: item.plan!.number }, ...planTotals(item) })) };
    });
  }
}

/**
 * Carga los planes con todas las sugerencias, sin vista previa, dentro de una transacción ya abierta. Los archivos con
 * errores se quedan por fuera: `reviews` dice cuáles son.
 */
export async function importPlansIn(tx: SqlQuery, files: PlansRequest['files']): Promise<Pick<PlansReview, 'reviews'> & { semester: string | null }> {
  await lockCatalog(tx);
  const { semester, reviews, writes } = await review(tx, { files, targets: new Map(), choices: new Map() });
  await save(tx, writes);
  return { semester, reviews };
}

/**
 * Carga la lista de electivos extrínsecos que comparten todas las carreras, con las mismas reglas de un plan. Una que ya no
 * está en la lista deja de ser común.
 *
 * @param content sin errores.
 */
export async function importElectivesIn(tx: SqlQuery, content: PlanFile): Promise<{ loaded: number; cases: PlanCase[] }> {
  await lockCatalog(tx);
  // No es un plan: con un código que no existe, solo quedan las asignaturas.
  const upload: PlanUpload = { file: 0, plan: { code: '', name: 'Electivos extrínsecos', number: null, isNew: false }, content, problems: [] };
  const { reviews: [{ cases }], writes } = reviewPlans([upload], await readState(tx, [upload]));
  await saveSubjects(tx, writes);
  const codes = writes.flatMap(({ rows }) => rows.map(({ code }) => code));
  await tx.query(`UPDATE subjects SET common_elective = NOT common_elective
    WHERE common_elective <> (internal_code = ANY($1::text[]))`, [codes]);
  return { loaded: codes.length, cases };
}

/** Solo las cantidades de una revisión. */
export const planTotals = (item: PlanReview): PlanTotals => ({ added: item.added.length, changed: item.changed.length,
  removed: item.removed.length, unchanged: item.unchanged, warnings: item.warnings.length });

/** Si cargarlo no cambiaría nada. */
const isSame = (item: PlanReview): boolean => !item.plan?.isNew && item.added.length + item.changed.length + item.removed.length === 0;

/** Lee Nexo y revisa los archivos. El token cubre el resultado completo, también el detalle que no se envía. */
async function review(db: SqlQuery, { files, targets, choices }: PlansRequest): Promise<PlansReview & { semester: string | null; token: string }> {
  const uploads = await findPlans(db, files, targets);
  const state = await readState(db, uploads);
  try {
    const result = reviewPlans(uploads, state, choices);
    const token = createHash('sha256').update(JSON.stringify([state.semester, result.reviews])).digest('hex');
    return { ...result, semester: state.semester, token };
  } catch (error) {
    if (error instanceof InvalidChoice) throw new BadRequestException(error.message);
    throw error;
  }
}

/** A qué plan va cada archivo. Uno que no existe todavía toma el nombre de su carrera. */
async function findPlans(db: SqlQuery, files: PlansRequest['files'], targets: PlansRequest['targets']): Promise<PlanUpload[]> {
  const wanted = files.map(({ name }, file): PlanTarget | undefined => {
    const plan = planOfFile(name);
    return plan ? { planCode: plan.code, number: plan.number } : targets.get(file);
  });
  const rows = await db.query<PlanRef>('SELECT code, name, number FROM study_plans WHERE code = ANY($1::text[])',
    [wanted.flatMap((target) => target?.planCode ?? [])]);
  const known = new Map(rows.map((row) => [planKey(row), row]));
  return files.map(({ content }, file): PlanUpload => {
    const parsed = parsePlanCsv(content);
    const target = wanted[file];
    if (!target) {
      return { file, content: parsed, plan: null, problems: ['El nombre del archivo no dice de qué plan es. Elige la carrera y escribe el número del plan.'] };
    }
    const { planCode: code, number } = target;
    const plan = known.get(planKey({ code, number }));
    const career = known.get(planKey({ code, number: null }));
    if (!career) return { file, content: parsed, plan: null, problems: [`No hay una carrera con el código ${code} en Nexo.`] };
    return { file, content: parsed, plan: { code, name: (plan ?? career).name, number, isNew: !plan }, problems: [] };
  });
}

async function readState(db: SqlQuery, uploads: PlanUpload[]): Promise<PlanState> {
  const refs = uploads.flatMap(({ plan }) => plan ? [{ code: plan.code, number: plan.number }] : []);
  const [active] = await db.query<{ code: string }>('SELECT code FROM semesters WHERE active');
  const stored = await db.query<PlannedSubject & { career: string; number: number }>(`SELECT p.code AS career, p.number,
      s.internal_code AS code, ps.level, ps.elective_type AS type,
      COALESCE((SELECT jsonb_agg(q.internal_code ORDER BY q.internal_code) FROM plan_prerequisites r
        JOIN subjects q ON q.id = r.prerequisite_id
        WHERE r.study_plan_id = ps.study_plan_id AND r.subject_id = ps.subject_id), '[]') AS prerequisites
    FROM jsonb_to_recordset($1::jsonb) AS v(code text, number int)
    JOIN study_plans p ON p.code = v.code AND p.number = v.number
    JOIN plan_subjects ps ON ps.study_plan_id = p.id JOIN subjects s ON s.id = ps.subject_id
    ORDER BY p.code, p.number, s.internal_code`, [JSON.stringify([...new Map(refs.map((ref) => [planKey(ref), ref])).values()])]);
  const plans = new Map<string, PlannedSubject[]>();
  for (const { career, number, ...subject } of stored) {
    const key = planKey({ code: career, number });
    plans.set(key, [...(plans.get(key) ?? []), subject]);
  }
  // También las que ya están en los planes: hay que nombrar las que salen.
  const codes = new Set([...stored.map(({ code }) => code),
    ...uploads.flatMap(({ content }) => content.rows.flatMap((row) => [row.code, ...(row.prerequisites ?? [])]))]);
  const subjects = await db.query<KnownSubject>(`SELECT s.internal_code AS code, s.name, s.snies_code AS snies, s.credits,
      o.subject_id IS NOT NULL AS offered, COALESCE(m.plans, '[]') AS plans
    FROM subjects s
    LEFT JOIN (SELECT DISTINCT g.subject_id FROM course_groups g JOIN semesters x ON x.id = g.semester_id WHERE x.active) o ON o.subject_id = s.id
    LEFT JOIN (SELECT ps.subject_id, jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'number', p.number)
        ORDER BY p.code, p.number) AS plans
      FROM plan_subjects ps JOIN study_plans p ON p.id = ps.study_plan_id GROUP BY ps.subject_id) m ON m.subject_id = s.id
    WHERE ltrim(s.internal_code, '0') IN (SELECT ltrim(v, '0') FROM unnest($1::text[]) AS v)
    ORDER BY s.internal_code`, [[...codes]]);
  return { semester: active?.code ?? null, subjects, plans };
}

/** Crea las asignaturas que faltan y registra sus créditos y su SNIES. */
async function saveSubjects(tx: SqlQuery, writes: PlanWrites[]): Promise<void> {
  // Una asignatura puede estar en varios planes: vale lo último que se decidió, en el orden de la revisión.
  const subjects = new Map<string, Pick<PlanWrite, 'code' | 'name' | 'credits' | 'snies'>>();
  for (const { code, name, credits, snies } of writes.flatMap(({ rows }) => rows)) {
    const previous = subjects.get(code);
    subjects.set(code, { code, name: previous?.name ?? name, credits: credits ?? previous?.credits ?? null, snies: snies ?? previous?.snies ?? null });
  }
  const json = JSON.stringify([...subjects.values()]);
  await tx.query(`INSERT INTO subjects (internal_code, name, credits)
    SELECT v.code, v.name, 0 FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text)
    ON CONFLICT (internal_code) DO NOTHING`, [json]);
  await tx.query(`UPDATE subjects s SET credits = COALESCE(v.credits, s.credits), snies_code = COALESCE(v.snies, s.snies_code)
    FROM jsonb_to_recordset($1::jsonb) AS v(code text, credits smallint, snies text)
    WHERE s.internal_code = v.code AND (v.credits <> s.credits OR v.snies <> COALESCE(s.snies_code, ''))`, [json]);
}

/** Guarda todos los planes con las mismas consultas, sin importar cuántos sean. Un valor null no toca lo que ya había. */
async function save(tx: SqlQuery, writes: PlanWrites[]): Promise<void> {
  const flat = writes.flatMap(({ plan: { code: career, number }, rows }) => rows.map((row) => ({ career, number, ...row })));
  await tx.query(`INSERT INTO study_plans (code, name, faculty, number)
    SELECT c.code, c.name, c.faculty, v.number FROM jsonb_to_recordset($1::jsonb) AS v(code text, number int)
    JOIN study_plans c ON c.code = v.code AND c.number IS NULL`,
  [JSON.stringify(writes.filter(({ plan }) => plan.isNew).map(({ plan: { code, number } }) => ({ code, number })))]);
  await saveSubjects(tx, writes);
  const rows = JSON.stringify(flat.map(({ career, number, code, type, level }) => ({ career, number, code, type, level })));
  await tx.query(`INSERT INTO plan_subjects AS ps (study_plan_id, subject_id, elective_type, level)
    SELECT p.id, s.id, v.type, v.level
    FROM jsonb_to_recordset($1::jsonb) AS v(career text, number int, code text, type text, level smallint)
    JOIN study_plans p ON p.code = v.career AND p.number = v.number JOIN subjects s ON s.internal_code = v.code
    ON CONFLICT (study_plan_id, subject_id) DO UPDATE
      SET elective_type = COALESCE(EXCLUDED.elective_type, ps.elective_type), level = COALESCE(EXCLUDED.level, ps.level)`, [rows]);
  // La asignatura y la fila de la carrera se quedan: solo sale de este plan (R041).
  await tx.query(`DELETE FROM plan_subjects ps USING jsonb_to_recordset($1::jsonb) AS v(career text, number int, code text), study_plans p, subjects s
    WHERE p.code = v.career AND p.number = v.number AND s.internal_code = v.code
      AND ps.study_plan_id = p.id AND ps.subject_id = s.id`,
  [JSON.stringify(writes.flatMap(({ plan: { code: career, number }, remove }) => remove.map((code) => ({ career, number, code }))))]);

  const replaced = flat.filter(({ prerequisites }) => prerequisites !== null);
  await tx.query(`DELETE FROM plan_prerequisites r USING jsonb_to_recordset($1::jsonb) AS v(career text, number int, code text), study_plans p, subjects s
    WHERE p.code = v.career AND p.number = v.number AND s.internal_code = v.code
      AND r.study_plan_id = p.id AND r.subject_id = s.id`,
  [JSON.stringify(replaced.map(({ career, number, code }) => ({ career, number, code })))]);
  await tx.query(`INSERT INTO plan_prerequisites (study_plan_id, subject_id, prerequisite_id)
    SELECT p.id, s.id, q.id
    FROM jsonb_to_recordset($1::jsonb) AS v(career text, number int, code text, prerequisite text)
    JOIN study_plans p ON p.code = v.career AND p.number = v.number
    JOIN subjects s ON s.internal_code = v.code JOIN subjects q ON q.internal_code = v.prerequisite`,
  [JSON.stringify(replaced.flatMap(({ career, number, code, prerequisites }) =>
    prerequisites!.map((prerequisite) => ({ career, number, code, prerequisite }))))]);
}
