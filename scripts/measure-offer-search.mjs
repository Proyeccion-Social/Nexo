// Mide por HTTP la búsqueda de la oferta (R061, D065), una solicitud a la vez.
// Uso: node scripts/measure-offer-search.mjs <URL de la API, p. ej. http://127.0.0.1:3000/api/v1>
// DATABASE_URL (la misma base de la API) sirve para informar versión y tamaño; solo se lee.
// Con NEXO_TOKEN y NEXO_SCHEDULE_ID mide además la compatibilidad con ese horario guardado.
// Termina con error si el p95 pasa de 300 ms. No imprime la conexión ni el token.
import pg from 'pg';
import { clientOptions } from '../dist/database/connection-options.js';

const LIMIT_MS = 300;
const WARMUP = 5;
const RUNS = 20;

const api = process.argv[2]?.replace(/\/+$/, '');
const { DATABASE_URL: databaseUrl, NEXO_TOKEN: token, NEXO_SCHEDULE_ID: scheduleId } = process.env;
if (!api || !databaseUrl) {
  console.error('Uso: DATABASE_URL=… node scripts/measure-offer-search.mjs <URL de la API>');
  process.exit(1);
}

/** Con `body` la solicitud es un POST. */
async function request(path, headers = {}, body) {
  const started = performance.now();
  const response = await fetch(`${api}${path}`, body ? { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers });
  const text = await response.text();
  const ms = performance.now() - started;
  if (response.status !== 200) throw new Error(`${response.status} en ${path}: ${text.slice(0, 200)}`);
  return { ms, body: JSON.parse(text) };
}
const search = (params, headers, post) => post ? request(post.path, headers, post.body) : request(`/catalog/subjects?${new URLSearchParams(params)}`, headers);

async function databaseInfo() {
  const client = new pg.Client(clientOptions(databaseUrl));
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const { rows: [info] } = await client.query(`SELECT current_database() AS name, current_setting('server_version') AS version,
      count(DISTINCT g.subject_id)::int AS subjects, count(DISTINCT g.id)::int AS groups, count(cs.id)::int AS sessions
      FROM semesters m JOIN course_groups g ON g.semester_id = m.id LEFT JOIN course_sessions cs ON cs.group_id = g.id
      WHERE m.active`);
    await client.query('COMMIT');
    return info;
  } finally {
    await client.end();
  }
}

/** Valores reales de la oferta para que cada filtro tenga resultados. */
async function sample() {
  const plans = (await request('/catalog/study-plans')).body;
  const campuses = (await request('/catalog/campuses')).body;
  const plan = plans.find((p) => p.code === '020' && p.number === null) ?? plans[0];
  const { items, semester } = (await search({ studyPlanId: plan.id, limit: 50 })).body;
  const groups = items.flatMap((item) => item.groups).filter((group) => group.sessions.length > 0);
  if (groups.length === 0) throw new Error('El plan de muestra no tiene grupos con sesiones.');
  const first = groups[0];
  const other = items.find((item) => item.id !== items[0].id)?.groups[0] ?? first;
  const list = (items) => items.map(({ id }) => id).join(',');
  return { plan, semester, tenPlans: list([plan, ...plans.filter((p) => p !== plan && p.number === null).slice(0, 9)]),
    everyPlan: list(plans.slice(0, 300)), threeCampuses: list(campuses.slice(0, 3)), everyCampus: list(campuses), campus: campuses.find((c) => c.name.includes('Calle 40')) ?? campuses[0],
    teacher: first.teacher.split(' ')[0], group: first.code.split('~')[0], faculty: first.project.faculty,
    groupIds: [...new Set([first.id, other.id])].join(','), subjectIds: list(items),
    faculties: [...new Set(plans.map(({ faculty }) => faculty))].slice(0, 5).join(','), candidateIds: await subjectIds(500) };
}

/** Las primeras materias de la oferta, hasta `limit`. */
async function subjectIds(limit) {
  const ids = [];
  let cursor;
  do {
    const { items, nextCursor } = (await search({ limit: 50, ...(cursor ? { cursor } : {}) })).body;
    ids.push(...items.map(({ id }) => id));
    cursor = nextCursor;
  } while (cursor && ids.length < limit);
  return ids.slice(0, limit);
}

/** Cursor de la página pedida (o de la última que exista). */
async function cursorAt(params, page) {
  let cursor = null;
  for (let current = 1; current < page; current += 1) {
    const { nextCursor } = (await search({ ...params, ...(cursor ? { cursor } : {}) })).body;
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  return cursor;
}

async function cases() {
  const s = await sample();
  const blocks = '1-6-8,3-14-16,6-8-12';
  const all = {
    'sin filtros': {},
    'sin filtros, 50 por página': { limit: 50 },
    'texto': { q: 'calculo' },
    'dos palabras': { q: 'trabajo grado' },
    'sin resultados': { q: 'zzzzzz' },
    'sede': { campusId: s.campus.id },
    'una carrera': { studyPlanId: s.plan.id },
    'semestre': { semesterId: s.semester.id },
    'días': { days: '1,3,5' },
    'franja': { bands: 'MANANA,TARDE' },
    'franjas separadas': { bands: 'MANANA,NOCHE' },
    'docente': { teacher: s.teacher },
    'grupo completo': { group: s.group },
    'grupo por número': { group: s.group.split('-')[1] ?? s.group },
    'facultad': { faculty: s.faculty },
    'tipo': { studyPlanId: s.plan.id, type: 'OBLIGATORIA' },
    'grupos de invitado': { groupIds: s.groupIds },
    'bloques de invitado': { blocks },
    'diez planes': { studyPlanId: s.tenPlans },
    'diez planes y tres sedes': { studyPlanId: s.tenPlans, campusId: s.threeCampuses },
    'varios tipos': { studyPlanId: s.plan.id, type: 'OBLIGATORIA,INTRINSECA,EXTRINSECA' },
    'varias facultades': { faculty: s.faculties },
    'materias elegidas': { subjectId: s.subjectIds },
    'cantidad de grupos': { counts: true, onlyCompatible: false, groupIds: s.groupIds, blocks, limit: 50 },
    'cantidad y compatibles': { counts: true, studyPlanId: s.plan.id, groupIds: s.groupIds, blocks, limit: 50 },
    'todo marcado': { studyPlanId: s.everyPlan, campusId: s.everyCampus },
    'combinada': { studyPlanId: s.plan.id, campusId: s.campus.id, days: '1,2,3,4,5', bands: 'MANANA,TARDE',
      groupIds: s.groupIds, blocks },
    'combinada amplia': { q: 'a', campusId: s.campus.id, bands: 'MANANA,TARDE,NOCHE', days: '1,2,3,4,5,6', blocks, limit: 50 },
  };
  for (const [name, params, page] of [['página 10', { limit: 30 }, 10], ['última página', { limit: 50 }, Infinity],
    ['compatibilidad, página 5', { blocks, limit: 30 }, 5]]) {
    const cursor = await cursorAt(params, page);
    all[name] = cursor ? { ...params, cursor } : params;
  }
  const list = Object.entries(all).map(([name, params]) => ({ name, params, headers: {} }));
  const { candidateIds } = s;
  list.push({ name: 'contar 500 materias', headers: {}, post: { path: '/planner/selectable',
    body: { groupIds: s.groupIds.split(',').map(Number), blocks: [{ day: 1, startHour: 6, endHour: 8 }], candidateIds } } });
  if (token && scheduleId) {
    const headers = { authorization: `Bearer ${token}` };
    list.push({ name: 'horario guardado', params: { scheduleId }, headers },
      { name: 'guardado con cantidades', params: { scheduleId, counts: true, onlyCompatible: false, limit: 50 }, headers },
      { name: 'guardado, contar 500', headers, post: { path: `/schedules/${scheduleId}/selectable`, body: { candidateIds } } });
  }
  return list;
}

const percentile = (sorted, p) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
const sorted = (values) => [...values].sort((a, b) => a - b);

const info = await databaseInfo();
console.log(`Base: ${info.name}, PostgreSQL ${info.version}`);
console.log(`Oferta activa: ${info.subjects} asignaturas, ${info.groups} grupos, ${info.sessions} sesiones`);
console.log(`Por búsqueda: ${WARMUP} solicitudes de calentamiento y ${RUNS} medidas\n`);

const measured = [];
const searches = [];
for (const { name, params, headers, post } of await cases()) {
  const times = [];
  let totals;
  for (let run = 0; run < WARMUP + RUNS; run += 1) {
    const { ms, body } = await search(params, headers, post);
    if (run >= WARMUP) times.push(ms);
    totals = body.totals ?? { subjects: body.length };
  }
  measured.push(...times);
  const own = sorted(times);
  searches.push({ name, p95: percentile(own, 0.95) });
  console.log(`${name.padEnd(28)} ${String(totals.subjects).padStart(5)} asignaturas  p50 ${percentile(own, 0.5).toFixed(0)} ms  p95 ${percentile(own, 0.95).toFixed(0)} ms`);
}

const every = sorted(measured);
const p95 = percentile(every, 0.95);
const slowest = searches.reduce((a, b) => (b.p95 > a.p95 ? b : a));
console.log(`\nSolicitudes medidas: ${every.length}`);
console.log(`p50 global: ${percentile(every, 0.5).toFixed(1)} ms`);
console.log(`p95 global: ${p95.toFixed(1)} ms (límite ${LIMIT_MS} ms)`);
console.log(`Búsqueda más lenta: ${slowest.name} (p95 ${slowest.p95.toFixed(1)} ms)`);
if (p95 > LIMIT_MS) {
  console.error('El p95 supera el límite de R061.');
  process.exitCode = 1;
}
