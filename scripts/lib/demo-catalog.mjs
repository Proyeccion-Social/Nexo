/**
 * Catálogo de la demo (R143, D252 de la feature 18). Los planes de Ingeniería de Sistemas son los de data/study-plans/, cargados con el
 * mismo código que usa producción. La oferta, los docentes, los salones y las materias de Industrial son inventados.
 */
import { readFile } from 'node:fs/promises';
import { importAllPlans, LIST_FILES, readPlanLists } from '../../dist/offer/all-plans-import.js';

const root = new URL('../../', import.meta.url);
const plansFolder = new URL('data/study-plans/', root);
const PLANS = ['plan-020-335.csv', 'plan-020-325.csv', 'plan-020-205.csv'];

/** Materias que solo están en los planes anteriores y se ofrecen, para poder buscarlas. La 403 es «Lógica». */
const PREVIOUS = 15;
const LOGIC = '403';

/** [código, nombre, créditos, tipo y semestre en Industrial]. Ningún código está en los planes del repositorio. */
export const INVENTED = [
  ['990001', 'Fundamentos de Ingeniería Industrial', 3, 'NINGUNA', 1], ['990002', 'Química General', 3, 'NINGUNA', 1],
  ['990003', 'Dibujo Técnico', 2, 'NINGUNA', 1], ['990004', 'Contabilidad General', 3, 'NINGUNA', 2],
  ['990005', 'Procesos Industriales', 3, 'NINGUNA', 3], ['990006', 'Ergonomía', 2, 'INTRINSECA', 5],
];
/** Llegaron en los horarios de Sistemas y no están en ningún plan: por eso no tienen semestre, y sus créditos van en 0, que es «sin registrar». */
export const NEW_SUBJECTS = [['990011', 'Taller de demostración A', 0], ['990012', 'Taller de demostración B', 0]];

// Clases de un grupo, como [día, desde, hasta]. El 1 es lunes.
const WEEKS = [
  [[1, 7, 9], [3, 7, 9]], [[2, 9, 11], [4, 9, 11]], [[1, 11, 13], [3, 11, 13]], [[2, 14, 16], [4, 14, 16]],
  [[5, 7, 10]], [[1, 16, 18], [3, 16, 18]], [[2, 18, 20], [4, 18, 20]], [[6, 8, 11]],
  [[5, 14, 16], [6, 11, 13]], [[2, 7, 9], [4, 7, 9]], [[1, 9, 11], [3, 9, 11]], [[5, 11, 13], [5, 14, 15]],
];
const ENGINEERING = 'Sede Ingeniería (Calle 40)';

/** Grupos de una materia, siempre los mismos. `index` es su puesto en la oferta. */
function groupsOf(code, index, project) {
  return Array.from({ length: index % 3 === 0 ? 3 : 2 }, (_, group) => ({
    subject: code, code: `${project}-${81 + group}`, teacher: `Docente demo ${String((index * 3 + group) % 40 + 1).padStart(2, '0')}`,
    sessions: WEEKS[(index * 2 + group * 5) % WEEKS.length].map(([day, start, end]) => ({
      day, start, end, room: `Salón demo ${100 + ((index * 7 + group) % 40)}`,
      campus: project === '015' && group === 1 ? 'Sede Macarena A' : group === 2 ? 'Ciudadela Universitaria Bosa Porvenir' : ENGINEERING,
    })),
  }));
}

/** Agrega grupos inventados a un semestre. */
async function offer(sql, semester, groups) {
  await sql.query(`WITH given AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS g(subject text, code text, teacher text, sessions jsonb)),
      added AS (INSERT INTO course_groups (semester_id, subject_id, code, teacher)
        SELECT x.id, s.id, g.code, g.teacher FROM given g JOIN subjects s ON s.internal_code = g.subject JOIN semesters x ON x.code = $1
        RETURNING id, subject_id, code)
    INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
      SELECT a.id, t.day, t.start, t."end", c.id, t.room FROM added a JOIN subjects s ON s.id = a.subject_id
        JOIN given g ON g.subject = s.internal_code AND g.code = a.code
        CROSS JOIN LATERAL jsonb_to_recordset(g.sessions) AS t(day smallint, start smallint, "end" smallint, room text, campus text)
        JOIN campuses c ON c.name = t.campus`, [semester, JSON.stringify(groups)]);
}

/** Deja una base recién creada, con las migraciones y sin datos, lista para la demo. */
export async function loadDemoCatalog({ db, executor: sql }) {
  await db.exec(await readFile(new URL('migrations/seed/reference.sql', root), 'utf8'));
  await sql.query("INSERT INTO semesters (code, active) VALUES ('2026-3', FALSE), ('2027-1', TRUE)");

  const read = (name) => readFile(new URL(name, plansFolder));
  const [careers, plans, electives] = await Promise.all([LIST_FILES.careers, LIST_FILES.plans, LIST_FILES.electives].map(read));
  const files = await Promise.all(PLANS.map(async (name) => ({ name, content: await read(name) })));
  const { failed } = await importAllPlans(sql, readPlanLists({ careers, plans, electives }), files, true);
  if (failed.length) throw new Error(`No se pudieron cargar los planes de la demo: ${JSON.stringify(failed)}`);

  await sql.query(`INSERT INTO subjects (internal_code, name, credits)
    SELECT v->>0, v->>1, (v->>2)::int FROM jsonb_array_elements($1::jsonb) AS v`, [JSON.stringify([...INVENTED, ...NEW_SUBJECTS])]);
  await sql.query(`INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level)
    SELECT p.id, s.id, v->>3, (v->>4)::int FROM jsonb_array_elements($1::jsonb) AS v JOIN subjects s ON s.internal_code = v->>0
      JOIN study_plans p ON p.code = '015' AND p.number IS NULL`, [JSON.stringify(INVENTED)]);

  const current = await sql.query(`SELECT s.internal_code AS code FROM plan_subjects ps JOIN study_plans p ON p.id = ps.study_plan_id
    JOIN subjects s ON s.id = ps.subject_id WHERE p.code = '020' AND p.is_current ORDER BY ps.level, s.internal_code::int`);
  const previous = await sql.query(`SELECT DISTINCT s.internal_code::int AS code, s.internal_code = $1 AS logic FROM plan_subjects ps
    JOIN study_plans p ON p.id = ps.study_plan_id JOIN subjects s ON s.id = ps.subject_id
    WHERE p.code = '020' AND p.number IS NOT NULL AND NOT EXISTS (SELECT 1 FROM plan_subjects o JOIN study_plans c ON c.id = o.study_plan_id
      WHERE o.subject_id = s.id AND c.code = '020' AND c.is_current) ORDER BY logic DESC, code LIMIT $2`, [LOGIC, PREVIOUS]);
  const systems = [...current, ...previous, ...NEW_SUBJECTS.map(([code]) => ({ code }))].map(({ code }) => String(code));
  // Como al cargar los horarios: la carrera recibe lo que ofrece, sin tipo ni semestre.
  await sql.query(`INSERT INTO plan_subjects (study_plan_id, subject_id) SELECT p.id, s.id FROM study_plans p, subjects s
    WHERE p.code = '020' AND p.number IS NULL AND s.internal_code = ANY($1) ON CONFLICT DO NOTHING`, [systems]);
  await offer(sql, '2027-1', [...systems.map((code) => [code, '020']), ...INVENTED.map(([code]) => [code, '015'])]
    .flatMap(([code, project], index) => groupsOf(code, index, project)));
  // Un semestre anterior, que se ve y no se cambia.
  await offer(sql, '2026-3', systems.slice(0, 5).flatMap((code, index) => groupsOf(code, index, '020').slice(0, 1)));
}
