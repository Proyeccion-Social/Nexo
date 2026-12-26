/**
 * Lo que hace `pnpm run db:import-plans`: carga juntos los planes de `data/study-plans/`, con sus carreras y los electivos
 * extrínsecos (R168, D176). Las reglas de los planes son las mismas de la pantalla, siempre con la opción sugerida.
 */
import type { SqlExecutor, SqlQuery } from '../database/sql-executor.js';
import { lockCatalog } from './catalog-lock.js';
import type { PlanCase, PlanProblem, PlanRef, Warning } from './plan-changes.js';
import { parsePlanCsv, planFileName, planOfFile, type LineError, type PlanFile } from './plan-csv.js';
import { parseCareers, parsePlanList, type Career, type ListedPlan } from './plan-lists.js';
import { importElectivesIn, importPlansIn, planTotals, type PlanTotals } from './study-plan-import.js';

export const LIST_FILES = { careers: 'carreras.csv', plans: 'planes.csv', electives: 'electivos-extrinsecos.csv' } as const;

export interface PlanLists { careers: Career[]; plans: ListedPlan[]; electives: PlanFile }

export interface AllPlansReport {
  careers: {
    added: string[];
    /** Las que quedaron con otro nombre o facultad. */
    changed: string[];
    /** Las repetidas que nadie usaba. */
    removed: string[];
    /** Las repetidas que se conservan, y por qué. */
    kept: { code: string; repeats: string; reason: string }[];
  };
  electives: { loaded: number; cases: PlanCase[] };
  /** Semestre activo, o null si no hay: entonces no se sabe qué materias se ofrecen. */
  semester: string | null;
  plans: { plan: PlanRef; totals: PlanTotals; cases: PlanCase[]; warnings: Warning[] }[];
  /** Los que debían cargarse y no se pudo. */
  failed: { file: string; errors: PlanProblem[] }[];
  /** Los de la lista que nunca se cargan, si no se pidió ninguno en particular. */
  excluded: { file: string; reason: string }[];
  /** De los planes cargados. */
  subjects: {
    withoutType: PlanSubjectRef[];
    /** Vacía si no hay semestre activo. */
    notOffered: PlanSubjectRef[];
    /** Las que los horarios ponen en la carrera y ninguno de sus planes trae. `number` es null. */
    inNoPlan: PlanSubjectRef[];
  };
}
export interface PlanSubjectRef { career: string; number: number | null; code: string; name: string }

/** @throws Error si la lista de carreras o la de planes tiene errores: sin ellas no se puede cargar nada. */
export function readPlanLists(contents: Record<keyof typeof LIST_FILES, Uint8Array>): PlanLists {
  const check = (file: string, [error]: LineError[]) => {
    if (error) throw new Error(`${file}, línea ${error.line}: ${error.message}`);
  };
  const { careers, errors: careerErrors } = parseCareers(contents.careers);
  check(LIST_FILES.careers, careerErrors);
  const { plans, errors: planErrors } = parsePlanList(contents.plans);
  check(LIST_FILES.plans, planErrors);
  return { careers, plans, electives: parsePlanCsv(contents.electives) };
}

/** Los archivos que se cargan si no se pide ninguno. */
export const loadableFiles = (plans: ListedPlan[]): string[] => plans.filter((plan) => !whyExcluded(plan))
  .map(({ career, number }) => planFileName(career, number));

/**
 * Carga las carreras, los electivos extrínsecos y los planes, y deja las marcas de `planes.csv`. Un plan con errores se
 * queda por fuera y los demás siguen: hay que mirar `failed`. Repetirlo no cambia nada.
 *
 * @param requested si los archivos se pidieron por su nombre. Entonces uno que no se puede cargar cuenta como error.
 */
export async function importAllPlans(sql: SqlExecutor, lists: PlanLists, files: { name: string; content: Buffer }[],
  requested = false): Promise<AllPlansReport> {
  const listed = new Map(lists.plans.map((plan) => [planFileName(plan.career, plan.number), plan]));
  const failed: AllPlansReport['failed'] = [];
  const ready = files.filter(({ name }) => {
    const ref = planOfFile(name);
    const plan = ref && listed.get(planFileName(ref.code, ref.number));
    const problem = !ref ? 'El archivo se debe llamar plan-<carrera>-<número>.csv.' : plan ? whyExcluded(plan) : null;
    if (problem) failed.push({ file: name, errors: [{ line: null, message: problem }] });
    return !problem;
  });

  const careers = await sql.transaction((tx) => importCareers(tx, lists.careers));
  let electives: AllPlansReport['electives'] = { loaded: 0, cases: [] };
  if (lists.electives.errors.length) failed.push({ file: LIST_FILES.electives, errors: lists.electives.errors });
  else electives = await sql.transaction((tx) => importElectivesIn(tx, lists.electives));

  return sql.transaction(async (tx) => {
    const { semester, reviews } = await importPlansIn(tx, ready);
    await markPlans(tx, lists.plans);
    const loaded = reviews.filter((review) => !review.errors.length);
    failed.push(...reviews.filter((review) => review.errors.length).map(({ file, errors }) => ({ file: ready[file].name, errors })));
    return {
      careers, electives, semester, failed,
      plans: loaded.map((review) => ({ plan: { code: review.plan!.code, name: review.plan!.name, number: review.plan!.number },
        totals: planTotals(review), cases: review.cases, warnings: review.warnings })),
      excluded: requested ? [] : lists.plans.flatMap((plan) => {
        const reason = whyExcluded(plan);
        return reason ? [{ file: planFileName(plan.career, plan.number), reason }] : [];
      }),
      subjects: await pendingSubjects(tx, loaded.map(({ plan }) => plan!)),
    };
  });
}

/** Por qué un plan de la lista nunca se carga, o null si se puede. */
function whyExcluded({ state, detail }: ListedPlan): string | null {
  if (state === 'SIN_MATERIAS') return 'El SGA no trae ninguna materia de este plan.';
  return state === 'NO_CUADRA' ? `Sus créditos no cuadran con el reporte. ${detail ?? ''}`.trim() : null;
}

/** Deja las carreras como la lista. De una repetida solo se borra la que nadie usa (D178). */
async function importCareers(tx: SqlQuery, careers: Career[]): Promise<AllPlansReport['careers']> {
  await lockCatalog(tx);
  const list = JSON.stringify(careers.map(({ code, name, faculty, repeats }) => ({ code, name, faculty, repeats })));
  const repeated = await tx.query<{ id: string; code: string; repeats: string; groups: boolean; accounts: boolean; plans: boolean }>(`SELECT p.id, p.code, v.repeats,
      EXISTS (SELECT 1 FROM course_groups g WHERE g.project_code = p.code) AS groups,
      EXISTS (SELECT 1 FROM user_study_plans u WHERE u.study_plan_id = p.id) AS accounts,
      EXISTS (SELECT 1 FROM study_plans n WHERE n.code = p.code AND n.number IS NOT NULL) AS plans
    FROM jsonb_to_recordset($1::jsonb) AS v(code text, repeats text) JOIN study_plans p ON p.code = v.code AND p.number IS NULL
    WHERE v.repeats IS NOT NULL ORDER BY p.code`, [list]);
  const unused = repeated.filter(({ groups, accounts, plans }) => !groups && !accounts && !plans);
  await tx.query('DELETE FROM study_plans WHERE id = ANY($1::bigint[])', [unused.map(({ id }) => id)]);
  // Un plan sin nombre propio lleva el de su carrera, y cambia con ella.
  const changed = await tx.query<{ code: string }>(`UPDATE study_plans p
    SET name = CASE WHEN p.name = c.name THEN v.name ELSE p.name END, faculty = v.faculty
    FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text, faculty text) JOIN study_plans c ON c.code = v.code AND c.number IS NULL
    WHERE p.code = v.code AND (p.faculty <> v.faculty OR (p.name = c.name AND c.name <> v.name)) RETURNING p.code`, [list]);
  const added = await tx.query<{ code: string }>(`INSERT INTO study_plans (code, name, faculty)
    SELECT v.code, v.name, v.faculty FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text, faculty text, repeats text)
    WHERE v.repeats IS NULL AND NOT EXISTS (SELECT 1 FROM study_plans p WHERE p.code = v.code AND p.number IS NULL)
    ORDER BY v.code RETURNING code`, [list]);
  return {
    added: added.map(({ code }) => code), changed: [...new Set(changed.map(({ code }) => code))].sort(), removed: unused.map(({ code }) => code),
    kept: repeated.filter((career) => !unused.includes(career)).map(({ code, repeats, groups, accounts }) => ({ code, repeats,
      reason: groups ? 'tiene grupos' : accounts ? 'hay cuentas que la eligieron' : 'tiene planes cargados' })),
  };
}

/** Nombre, vigente e incompleto de todos los planes, también los que ya estaban. Uno que no está en la lista queda sin marcas. */
async function markPlans(tx: SqlQuery, plans: ListedPlan[]): Promise<void> {
  await tx.query(`UPDATE study_plans p SET name = m.name, is_current = m.current, incomplete_to = m.incomplete
    FROM (SELECT q.id, COALESCE(v.name, q.name) AS name, COALESCE(v.current, FALSE) AS current, v.incomplete
      FROM study_plans q LEFT JOIN jsonb_to_recordset($1::jsonb) AS v(career text, number int, name text, current boolean, incomplete smallint)
        ON v.career = q.code AND v.number = q.number
      WHERE q.number IS NOT NULL) m
    WHERE m.id = p.id AND (p.name, p.is_current, p.incomplete_to) IS DISTINCT FROM (m.name, m.current, m.incomplete)`,
  [JSON.stringify(plans.map(({ career, number, name, current, incompleteTo }) => ({ career, number, name, current, incomplete: incompleteTo })))]);
}

/** Lo que conviene revisar de los planes cargados. */
async function pendingSubjects(tx: SqlQuery, loaded: PlanRef[]): Promise<AllPlansReport['subjects']> {
  const refs = [JSON.stringify(loaded.map(({ code, number }) => ({ code, number })))];
  const inPlans = (condition: string) => tx.query<PlanSubjectRef>(`SELECT p.code AS career, p.number, s.internal_code AS code, s.name
    FROM jsonb_to_recordset($1::jsonb) AS v(code text, number int)
    JOIN study_plans p ON p.code = v.code AND p.number = v.number
    JOIN plan_subjects ps ON ps.study_plan_id = p.id JOIN subjects s ON s.id = ps.subject_id
    WHERE ${condition} ORDER BY p.code, p.number, s.internal_code`, refs);
  return {
    withoutType: await inPlans('ps.elective_type IS NULL'),
    notOffered: await inPlans(`EXISTS (SELECT 1 FROM semesters WHERE active) AND NOT EXISTS (SELECT 1 FROM course_groups g
      JOIN semesters x ON x.id = g.semester_id WHERE x.active AND g.subject_id = s.id)`),
    inNoPlan: await tx.query<PlanSubjectRef>(`SELECT c.code AS career, NULL AS number, s.internal_code AS code, s.name
      FROM study_plans c JOIN plan_subjects ps ON ps.study_plan_id = c.id JOIN subjects s ON s.id = ps.subject_id
      WHERE c.number IS NULL AND c.code IN (SELECT code FROM jsonb_to_recordset($1::jsonb) AS v(code text))
        AND NOT EXISTS (SELECT 1 FROM study_plans p JOIN plan_subjects x ON x.study_plan_id = p.id
          WHERE p.code = c.code AND p.number IS NOT NULL AND x.subject_id = s.id)
      ORDER BY c.code, s.internal_code`, refs),
  };
}
