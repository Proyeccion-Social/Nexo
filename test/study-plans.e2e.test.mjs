// De las páginas guardadas del SGA a los planes cargados en Nexo (R167, R168; D173 a D178), con páginas y materias inventadas.
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { importAllPlans, loadableFiles, readPlanLists } from '../dist/offer/all-plans-import.js';
import { importOffer } from '../dist/offer/offer-import.js';
import { parsePlanCsv, planOfFile, writePlanCsv } from '../dist/offer/plan-csv.js';
import { parseCareers, parsePlanList, writeCareers, writePlanList } from '../dist/offer/plan-lists.js';
import { planFiles } from '../dist/study-plans/plan-files.js';
import { normalizePlans } from '../dist/study-plans/plan-normalize.js';
import { PythonPlanReader } from '../dist/study-plans/plan-reader.js';
import { startApp } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { place } from './support/offer.mjs';
import { electivesPage, listPage, planPage, PRIVATE, requirementsPage, writePages } from './support/sga-pages.mjs';

let folder;
let database;
let sql;
let app;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'nexo-paginas-'));
  database = await createTestDatabase({ seed: false });
  sql = database.executor;
  app = await startApp(sql);
});
after(async () => {
  await app?.app.close();
  await database?.db.close();
  await rm(folder, { recursive: true, force: true });
});

// ── Leer las páginas ────────────────────────────────────────────────────────────────────────────────────────────────

const BASIC = 'Obligatorio B&aacute;sico';
const PAGES = {
  '000-lista.html': listPage({ 'FACULTAD DE PRUEBAS': [['20', 'INGENIERIA FICTICIA'], ['107', 'MATEMATICAS FICTICIAS']], 'VICERRECTORÍA FICTICIA': [['106', 'OFICINA FICTICIA']] }),
  '020-plan-1.html': planPage({ number: 345, name: 'Ingeniería Ficticia', declared: 25, requirements: true, sections: [
    { level: 1, total: 18, subjects: [['7001', 'C&aacute;lculo &amp; L&oacute;gica', 9, BASIC], ['7002', 'Taller,  con coma', 6, BASIC], ['7003', 'Opción', 3, 'Electivo', true]], slots: [3] },
    { level: 2, total: 4, subjects: [['7004', 'Cálculo II', 4, BASIC]] },
    { level: null, total: 3, subjects: [['7005', 'Nivelación', 3, 'Componente Proped&eacute;utico']] }] }),
  '020-requisitos-1.html': requirementsPage(345, [['7004', '7001', 'SI'], ['7004', '7002', 'NO'], ['7005', '7099', 'SI']]),
  '020-plan-2.html': planPage({ number: 205, name: 'Ingeniería Ficticia', declared: 9, sections: [{ level: 1, total: 9, subjects: [['7001', 'Cálculo y Lógica', 9, BASIC]] }] }),
  '107-plan.html': planPage({ number: 367, name: 'Matemáticas Ficticias', declared: 140, sections: [{ level: 1, total: 9, subjects: [['7001', 'Cálculo y Lógica', 9, BASIC]] }] }),
  '106-plan.html': planPage({ number: 292, sections: [{ level: 1, total: 2, subjects: [['7050', 'Taller de oficina', 2, BASIC]] }] }),
  '000-electivos-extrinsecos.html': electivesPage([['7060', 'Ajedrez Ficticio', 2, 'Electivo Extrínseco'], ['7003', 'Opción', 3, 'Electivo Extrínseco']]),
  '000-resumen.csv': '"carrera","estado"\n"020","OK"\n',
};
let pagesFolders = 0;
/** Escribe las páginas, con los cambios que se pidan (null quita una), y devuelve la carpeta. */
async function pages(changes = {}, savedAt) {
  const target = join(folder, String(++pagesFolders));
  await writePages(target, Object.fromEntries(Object.entries({ ...PAGES, ...changes }).filter(([, content]) => content !== null)), savedAt);
  return target;
}
const reader = new PythonPlanReader();
const NEXO = [['020', 'Ingeniería Ficticia'], ['107', 'Matemáticas Ficticias'], ['106', 'Oficina Ficticia']]
  .map(([code, name]) => ({ code, name, faculty: code === '106' ? 'Oficinas' : 'Facultad de Pruebas', kind: null, sgaCode: null, repeats: null }));
const build = async (target) => planFiles(normalizePlans(await reader.read(target), NEXO));

test('R167: del plan 345 sale un CSV con todas sus materias, sus 18 créditos del primer semestre y sus requisitos', async () => {
  const files = await build(await pages());
  assert.deepEqual([...files.keys()].sort(), ['avisos.csv', 'carreras.csv', 'electivos-extrinsecos.csv', 'plan-020-205.csv', 'plan-020-345.csv',
    'plan-106-292.csv', 'plan-107-367.csv', 'planes.csv']);
  // El cupo de tres créditos no es una materia: la 7003 es la que se puede escoger para llenarlo.
  assert.equal(files.get('plan-020-345.csv'), `codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos
7001,Cálculo & Lógica,,9,1,NINGUNA,
7002,"Taller, con coma",,6,1,NINGUNA,
7003,Opción,,3,1,INTRINSECA,
7004,Cálculo II,,4,2,NINGUNA,"7001;7002"
7005,Nivelación,,3,,NINGUNA,7099
`);
  assert.equal(files.get('planes.csv'), `carrera,numero,nombre,vigente,estado,hasta_semestre,creditos_declarados,creditos_leidos,fecha,detalle
020,205,Ingeniería Ficticia,NO,LISTO,,9,9,2026-03-01,
020,345,Ingeniería Ficticia,SI,LISTO,,25,25,2026-03-01,
106,292,Oficina Ficticia,NO,LISTO,,,2,2026-03-01,
107,367,Matemáticas Ficticias,NO,INCOMPLETO,1,140,9,2026-03-01,
`);
  assert.equal(files.get('electivos-extrinsecos.csv').split('\n')[1], '7003,Opción,,3,,EXTRINSECA,');
  assert.match(files.get('carreras.csv'), /^106,Oficina Ficticia,Oficinas,OFICINA,,$/m);
});

test('R167: de una página con la sesión, el nombre y el correo de una persona no sale nada de eso', async () => {
  const target = await pages();
  assert.ok((await readFile(join(target, '020-plan-1.html'), 'utf8')).includes(PRIVATE.session));
  const raw = JSON.stringify(await reader.read(target));
  const written = [...(await build(target)).values()].join('\n');
  for (const text of [raw, written]) {
    for (const secret of Object.values(PRIVATE)) assert.ok(!text.includes(secret));
    assert.doesNotMatch(text, /https?:|index=|<\/?\w/);
  }
});

test('R167: con las mismas páginas los archivos son idénticos', async () => {
  const target = await pages();
  assert.deepEqual([...await build(target)], [...await build(target)]);
});

test('R167: si falta una página o no se puede leer, falla diciendo cuál y no entrega nada', async () => {
  const cut = (name) => PAGES[name].slice(0, PAGES[name].indexOf('RANGOS DE'));
  const other = { level: 1, total: 3, subjects: [['7001', 'Cálculo', 3, BASIC]] };
  for (const [changes, message] of [
    [{ '000-lista.html': null }, /^Falta la página 000-lista\.html\.$/],
    [{ '000-electivos-extrinsecos.html': null }, /^Falta la página 000-electivos-extrinsecos\.html\.$/],
    [{ '020-requisitos-1.html': null }, /^Falta la página 020-requisitos-1\.html\.$/],
    [{ '107-plan.html': null }, /^Faltan los planes de 107\.$/],
    [{ '020-plan-1.html': cut('020-plan-1.html') }, /^La página 020-plan-1\.html no es un plan de estudios completo\.$/],
    [{ '020-plan-1.html': PAGES['020-plan-1.html'].replace('<td>4</td><td>2</td>', '<td>cuatro</td><td>2</td>') }, /020-plan-1\.html trae una fila que no se reconoce/],
    [{ '020-requisitos-1.html': requirementsPage(999, []) }, /020-requisitos-1\.html no tiene los requisitos del plan 345/],
    [{ '020-plan-3.html': planPage({ number: 345, sections: [other] }) }, /Hay dos páginas del plan 345 de la carrera 020/],
    [{ '999-plan.html': planPage({ number: 1, sections: [other] }) }, /999-plan\.html no es de una carrera/],
    [{ '000-lista.html': listPage({}) }, /000-lista\.html no trae carreras/],
    [{ '106-plan.html': Buffer.from([0x3c, 0xe1, 0x3e]) }, /106-plan\.html no está en UTF-8/],
    [{ '000-resumen.csv': '"020","ERROR: la página no terminó de cargar"\n' }, /quedaron páginas sin guardar/],
  ]) {
    await assert.rejects(pages(changes).then((target) => reader.read(target)), (error) => message.test(error.message) || assert.fail(error.message));
  }
  await assert.rejects(reader.read(join(folder, 'no-existe')), /La carpeta de páginas no existe/);
});

test('R167: los scripts del navegador no piden, leen ni envían una clave, ni mandan nada a otro sitio', async () => {
  const directory = new URL('../scripts/sga/', import.meta.url);
  const names = await readdir(directory);
  assert.deepEqual(names.sort(), ['extraer-electivos-sga.js', 'extraer-planes-sga.js']);
  for (const name of names) {
    const source = (await readFile(new URL(name, directory), 'utf8')).replace(/^\s*\/\/.*$/gm, '');
    const rest = [
      // La única mención de una clave: si aparece un campo para escribirla, la sesión se cerró y el script se detiene.
      "d.querySelector('input[type=password]')) { const e = new Error('se cerró la sesión del SGA')",
      // El único valor que lee es el texto de un botón, y no puede ser el de un campo donde alguien escribe.
      "const ENLACES = 'a,area,[onclick]:not(input,textarea,select),input[type=image],input[type=submit],input[type=button],button';",
      "const rotulo = el => sinTildes(el.textContent + ' ' + (el.title || '') + ' ' + (el.value || '')",
    ].reduce((text, known) => {
      assert.equal(text.split(known).length, 2, `${name}: ${known}`);
      return text.replace(known, '');
    }, source);
    assert.doesNotMatch(rest, /password|passwd|contrase|clave|usuario|credencial|\.value\b|prompt\(/i, name);
    assert.doesNotMatch(source, /fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|postMessage|\.submit\(|cookie|localStorage|sessionStorage|import\(|new Image/, name);
    // Ninguna dirección escrita en el código, salvo el dominio de la universidad con el que reconoce sus propios marcos.
    assert.deepEqual(source.match(/https?:[^\s'"`]*/g)?.filter((url) => !/udistrital\\\.edu\\\.co/.test(url)
      && url !== 'https?:$/.test(u.protocol)') ?? [], [], name);
  }
});

// ── Cargar los planes ───────────────────────────────────────────────────────────────────────────────────────────────

const career = (code, name, changes = {}) => ({ code, name, faculty: 'Facultad de Pruebas', kind: 'PROFESIONAL', sgaCode: null, repeats: null, ...changes });
const listed = (code, number, changes = {}) => ({ career: code, number, name: `Carrera ${code}`, current: false, state: 'LISTO', incompleteTo: null,
  declared: 18, read: 18, savedOn: '2026-12-24', detail: null, ...changes });
const row = (code, name, { credits = 3, level = 1, type = 'NINGUNA', prerequisites = null } = {}) => ({ code, name, snies: null, credits, level, type, prerequisites });
const csv = (...rows) => Buffer.from(writePlanCsv(rows));

/**
 * Lo mismo que hace el comando con los archivos de `data/study-plans/`.
 *
 * @param files `{ nombre: contenido }`.
 * Las listas nunca van vacías: eso es un error.
 */
function load({ careers, plans = [listed('Z99', 1)], electives = [row('8999', 'Electiva de relleno')] }, files = {}, requested = false) {
  const lists = readPlanLists({ careers: Buffer.from(writeCareers(careers)), plans: Buffer.from(writePlanList(plans)), electives: csv(...electives) });
  return importAllPlans(sql, lists, Object.entries(files).map(([name, content]) => ({ name, content })), requested);
}
/** Un grupo de cada materia, abierto por la carrera. Cada una va en un día distinto. */
const offer = (code, name, subjects) => importOffer(sql, '2099-1', subjects.map(([subject, title], index) => ({ codigo: subject, nombre: title,
  facultad: 'Facultad de Pruebas', carrera: name, carrera_codigo: code, grupos: [{ grupo: `${code}-1`, docente: 'X', horarios: [
    { dia: ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'][index], horaInicio: 8, horaFin: 10, ...place() }] }] })), true);
const catalog = async (code) => (await app.client().get('/catalog/study-plans')).body.filter((plan) => plan.code === code);
const subjectsOf = async (code, number) => (await sql.query(`SELECT s.internal_code AS code, s.credits, ps.level, ps.elective_type AS type,
    (SELECT string_agg(q.internal_code, ';' ORDER BY q.internal_code) FROM plan_prerequisites r JOIN subjects q ON q.id = r.prerequisite_id
      WHERE r.study_plan_id = p.id AND r.subject_id = s.id) AS prerequisites
  FROM study_plans p JOIN plan_subjects ps ON ps.study_plan_id = p.id JOIN subjects s ON s.id = ps.subject_id
  WHERE p.code = $1 AND p.number IS NOT DISTINCT FROM $2::int ORDER BY s.internal_code`, [code, number])).map((item) => Object.values(item));
/** Todo lo que el comando puede cambiar, con los números internos: también detecta una fila borrada y vuelta a crear. */
const snapshot = async () => JSON.stringify([await sql.query('SELECT * FROM study_plans ORDER BY id'), await sql.query('SELECT * FROM subjects ORDER BY id'),
  await sql.query('SELECT * FROM plan_subjects ORDER BY 1, 2'), await sql.query('SELECT * FROM plan_prerequisites ORDER BY 1, 2, 3'),
  await sql.query('SELECT * FROM course_groups ORDER BY id')]);

test('R168: el plan queda con sus créditos, semestre y tipo; el vigente y el incompleto, señalados en el catálogo, y repetirlo no cambia nada', async () => {
  await offer('A20', 'CARRERA A20', [['8001', 'CALCULO UNO'], ['8002', 'TALLER DOS'], ['8009', 'SOLO EN HORARIOS']]);
  const lists = { careers: [career('A20', 'Carrera A20'), career('A09', 'Carrera A09')],
    plans: [listed('A20', 205), listed('A20', 325), listed('A20', 335, { current: true }), listed('A09', 350, { name: 'Carrera A09, plan nuevo', state: 'INCOMPLETO', incompleteTo: 1, declared: 136, read: 3 })] };
  const files = {
    'plan-A20-335.csv': csv(row('8001', 'Cálculo Uno', { credits: 4 }), row('8002', 'Taller Dos', { level: 2, type: 'INTRINSECA', prerequisites: ['8001'] })),
    'plan-A20-205.csv': csv(row('8001', 'Cálculo Uno', { credits: 4, level: 3 })), 'plan-A20-325.csv': csv(row('8001', 'Cálculo Uno', { credits: 4 })),
    'plan-A09-350.csv': csv(row('8001', 'Cálculo Uno', { credits: 4 }), row('8003', 'Sin tipo', { type: null })),
  };
  const report = await load(lists, files);
  assert.deepEqual(await subjectsOf('A20', 335), [['8001', 4, 1, 'NINGUNA', null], ['8002', 3, 2, 'INTRINSECA', '8001']]);
  assert.deepEqual(report.plans.map(({ plan, totals }) => [plan.code, plan.number, totals.added]), [['A09', 350, 2], ['A20', 205, 1], ['A20', 325, 1], ['A20', 335, 2]]);
  assert.deepEqual((await catalog('A20')).map(({ number, current }) => [number, current]), [[null, false], [335, true], [325, false], [205, false]]);
  const [, incomplete] = await catalog('A09');
  assert.deepEqual([incomplete.name, incomplete.current, incomplete.incompleteTo], ['Carrera A09, plan nuevo', false, 1]);

  // Qué dice el resumen.
  const short = (list) => list.map(({ career: owner, number, code }) => [owner, number, code]);
  assert.deepEqual(short(report.subjects.withoutType), [['A09', 350, '8003']]);
  assert.deepEqual(short(report.subjects.notOffered), [['A09', 350, '8003']]);
  assert.deepEqual(short(report.subjects.inNoPlan), [['A20', null, '8009']]);
  assert.deepEqual([report.semester, report.failed, report.careers.added], ['2099-1', [], ['A09']]);

  const before = await snapshot();
  const again = await load(lists, files);
  assert.equal(await snapshot(), before);
  assert.deepEqual(again.plans.map(({ totals }) => totals.added + totals.changed + totals.removed), [0, 0, 0, 0]);
  assert.deepEqual([again.careers, again.subjects], [{ added: [], changed: [], removed: [], kept: [] }, report.subjects]);
});

test('R168: si la lista marca otro plan como vigente, el anterior deja de serlo, y uno que no está en la lista queda sin marcas', async () => {
  const careers = [career('A21', 'Carrera A21')];
  const files = { 'plan-A21-1.csv': csv(row('8011', 'Materia Once')), 'plan-A21-2.csv': csv(row('8011', 'Materia Once')) };
  const current = async () => (await catalog('A21')).filter(({ current }) => current).map(({ number }) => number);
  await load({ careers, plans: [listed('A21', 1, { current: true }), listed('A21', 2, { state: 'INCOMPLETO', incompleteTo: 1 })] }, files);
  assert.deepEqual(await current(), [1]);
  // Las marcas se ponen aunque no se cargue ningún archivo.
  await load({ careers, plans: [listed('A21', 1), listed('A21', 2, { current: true })] });
  assert.deepEqual([await current(), (await catalog('A21')).map(({ incompleteTo }) => incompleteTo)], [[2], [null, null, null]]);
  await load({ careers, plans: [listed('A21', 1)] });
  assert.deepEqual(await current(), []);
});

test('R168: una carrera con otro nombre queda con el de la lista, y sus grupos no cambian', async () => {
  await offer('A73', 'INGENIERIA VIEJA', [['8021', 'CIRCUITOS']]);
  await load({ careers: [career('A73', 'Ingeniería Vieja')] }, { 'plan-A73-1.csv': csv(row('8021', 'Circuitos')), 'plan-A73-2.csv': csv(row('8021', 'Circuitos')) });
  await sql.query("UPDATE study_plans SET name = 'Énfasis propio' WHERE code = 'A73' AND number = 2");
  const groups = () => sql.query("SELECT g.* FROM course_groups g WHERE project_code = 'A73'");
  const before = await groups();
  const { careers } = await load({ careers: [career('A73', 'Tecnología Nueva', { faculty: 'Otra Facultad' })] });
  // El plan que se llamaba como la carrera cambia con ella; el que tiene nombre propio, no.
  assert.deepEqual((await catalog('A73')).map(({ number, name, faculty }) => [number, name, faculty]),
    [[null, 'Tecnología Nueva', 'Otra Facultad'], [2, 'Énfasis propio', 'Otra Facultad'], [1, 'Tecnología Nueva', 'Otra Facultad']]);
  assert.deepEqual([careers.changed, await groups()], [['A73'], before]);
});

test('R168: una carrera repetida se quita si nadie la usa; con grupos, cuentas o planes se conserva y el resumen dice por qué', async () => {
  const student = await insertStudent(sql);
  await offer('R01', 'QUIMICA', [['8031', 'QUIMICA UNO']]);
  await sql.query(`INSERT INTO study_plans (code, name, faculty, number) VALUES ('R02', 'Química', 'Pruebas', NULL), ('R03', 'Química', 'Pruebas', NULL),
    ('R03', 'Química', 'Pruebas', 7), ('R04', 'Química', 'Pruebas', NULL)`);
  await sql.query("INSERT INTO user_study_plans (user_id, study_plan_id) SELECT $1, id FROM study_plans WHERE code = 'R02'", [student]);
  const { careers } = await load({ careers: [career('R00', 'Química'), ...['R01', 'R02', 'R03', 'R04', 'R05'].map((code) => career(code, 'Química', { repeats: 'R00' }))] });
  assert.deepEqual(careers, { added: ['R00'], changed: ['R01', 'R02', 'R03'], removed: ['R04'], kept: [
    { code: 'R01', repeats: 'R00', reason: 'tiene grupos' }, { code: 'R02', repeats: 'R00', reason: 'hay cuentas que la eligieron' },
    { code: 'R03', repeats: 'R00', reason: 'tiene planes cargados' }] });
  assert.deepEqual((await sql.query("SELECT DISTINCT code FROM study_plans WHERE code LIKE 'R0%' ORDER BY 1")).map(({ code }) => code), ['R00', 'R01', 'R02', 'R03']);
});

test('R168: los electivos quedan con sus créditos y como extrínsecos, salvo en el plan que diga otra cosa', async () => {
  await offer('A40', 'CARRERA A40', [['8041', 'AJEDREZ'], ['8042', 'DANZA'], ['8043', 'TEATRO']]);
  const extrinsic = (code, name, credits = 2) => row(code, name, { credits, level: null, type: 'EXTRINSECA' });
  const lists = { careers: [career('A40', 'Carrera A40')], plans: [listed('A40', 1, { current: true })], electives: [extrinsic('8041', 'Ajedrez'), extrinsic('8042', 'Danza', 1), extrinsic('8044', 'Nueva')] };
  const plans = { 'plan-A40-1.csv': csv(row('8042', 'Danza', { type: 'INTRINSECA', credits: 3, level: null })) };
  const { electives, plans: [loaded] } = await load(lists, plans);
  assert.equal(electives.loaded, 3);
  // Los créditos que ya estaban se conservan, y el resumen lo dice.
  assert.match(loaded.cases[0].message, /Nexo tiene 1 crédito y este archivo dice 3 créditos/);
  const [whole, numbered] = await catalog('A40');
  const types = async (id) => (await app.client().get(`/catalog/study-plans/${id}/subjects`)).body.map(({ internalCode, electiveType, credits }) => [internalCode, electiveType, credits]).sort();
  assert.deepEqual(await types(whole.id), [['8041', 'EXTRINSECA', 2], ['8042', 'INTRINSECA', 1], ['8043', null, 0]]);
  assert.deepEqual(await types(numbered.id), [['8042', 'INTRINSECA', 1]]);
  // Una que sale de la lista deja de ser común.
  const common = async () => (await sql.query("SELECT internal_code AS code FROM subjects WHERE common_elective ORDER BY 1")).map(({ code }) => code);
  assert.deepEqual(await common(), ['8041', '8042', '8044']);
  await load({ ...lists, electives: lists.electives.slice(1) }, plans);
  assert.deepEqual(await common(), ['8042', '8044']);
});

test('R168: dos planes con créditos distintos: quedan los del primero, y el resumen dice cuáles no coinciden', async () => {
  const { plans } = await load({ careers: [career('A50', 'Carrera A50')] },
    { 'plan-A50-2.csv': csv(row('8051', 'Óptica', { credits: 4 })), 'plan-A50-1.csv': csv(row('8051', 'Óptica', { credits: 3 })) });
  assert.deepEqual((await subjectsOf('A50', 2))[0].slice(0, 2), ['8051', 3]);
  assert.deepEqual(plans.map(({ plan, cases }) => [plan.number, cases.map(({ kind, chosen }) => [kind, chosen])]), [[1, []], [2, [['CREDITS', 'CONSERVAR']]]]);
  assert.match(plans[1].cases[0].message, /El plan 1 de Carrera A50 tiene 3 créditos y este archivo dice 4 créditos/);
});

test('R168: un archivo con errores no cambia nada de su plan, los otros dos se cargan, y se dicen los tres errores con su línea', async () => {
  const careers = [career('A60', 'Carrera A60')];
  await load({ careers }, { 'plan-A60-2.csv': csv(row('8061', 'Botánica')) });
  const before = await subjectsOf('A60', 2);
  const wrong = Buffer.from('codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos\n8061,Botánica,,31,1,NINGUNA,\n8062,Zoología,,3,1,NINGUNA,\n8062,Zoología,,3,1,NINGUNA,\n8063,Genética,,3,1,RARA,\n');
  const { plans, failed } = await load({ careers, plans: [listed('A60', 2, { current: true })] },
    { 'plan-A60-1.csv': csv(row('8064', 'Ecología')), 'plan-A60-2.csv': wrong, 'plan-A60-3.csv': csv(row('8064', 'Ecología')) });
  assert.deepEqual(plans.map(({ plan }) => plan.number), [1, 3]);
  assert.deepEqual(failed.map(({ file, errors }) => [file, errors.map(({ line }) => line)]), [['plan-A60-2.csv', [2, 4, 5]]]);
  assert.deepEqual(await subjectsOf('A60', 2), before);
  assert.deepEqual(await sql.query("SELECT 1 FROM subjects WHERE internal_code IN ('8062', '8063')"), []);
});

test('R168: un prerrequisito que solo está en un archivo posterior queda registrado', async () => {
  await load({ careers: [career('A70', 'Carrera A70')] },
    { 'plan-A70-1.csv': csv(row('8071', 'Redes Dos', { prerequisites: ['8072'] })), 'plan-A70-2.csv': csv(row('8072', 'Redes Uno')) });
  assert.deepEqual(await subjectsOf('A70', 1), [['8071', 3, 1, 'NINGUNA', '8072']]);
});

test('R168: un plan que no cuadra o sin materias no se carga; si se pidió por su nombre, cuenta como error', async () => {
  const plans = [listed('A80', 1), listed('A80', 2, { state: 'NO_CUADRA', detail: 'Semestre 2: se leyeron 9 créditos y el reporte dice 12.' }), listed('A80', 3, { state: 'SIN_MATERIAS', read: 0 })];
  assert.deepEqual(loadableFiles(plans), ['plan-A80-1.csv']);
  const lists = { careers: [career('A80', 'Carrera A80')], plans };
  const one = { 'plan-A80-1.csv': csv(row('8081', 'Acústica')) };
  const all = await load(lists, one);
  assert.deepEqual([all.failed, all.excluded], [[], [
    { file: 'plan-A80-2.csv', reason: 'Sus créditos no cuadran con el reporte. Semestre 2: se leyeron 9 créditos y el reporte dice 12.' },
    { file: 'plan-A80-3.csv', reason: 'El SGA no trae ninguna materia de este plan.' }]]);
  const asked = await load(lists, { ...one, 'plan-A80-2.csv': csv(row('8082', 'Otra')), 'mi plan.csv': csv(row('8083', 'Otra')), 'plan-A99-1.csv': csv(row('8084', 'Otra')) }, true);
  assert.deepEqual([asked.plans.length, asked.excluded, asked.failed.map(({ file }) => file)], [1, [], ['plan-A80-2.csv', 'mi plan.csv', 'plan-A99-1.csv']]);
  assert.deepEqual((await catalog('A80')).map(({ number }) => number), [null, 1]);
});

test('R168: con errores en la lista de carreras o de planes no se carga nada', async () => {
  const lists = { careers: Buffer.from('codigo,nombre,facultad,clase,codigo_sga,repite\nA90,,Pruebas,,,\n'), plans: Buffer.from(writePlanList([listed('A90', 1)])), electives: csv() };
  assert.throws(() => readPlanLists(lists), /^Error: carreras\.csv, línea 2: A la carrera A90 le falta el nombre o la facultad\.$/);
  const plans = Buffer.from('carrera,numero,nombre,vigente,estado,hasta_semestre,creditos_declarados,creditos_leidos,fecha,detalle\nA90,1,Uno,SI,INCOMPLETO,1,9,1,2026-01-01,\n');
  assert.throws(() => readPlanLists({ ...lists, careers: Buffer.from(writeCareers([career('A90', 'Carrera')])), plans }), /planes\.csv, línea 2: El plan A90-1 no puede ser vigente/);
});

test('R168: si los horarios traen después 0913 y el plan creó 913, es la misma materia', async () => {
  await load({ careers: [career('A91', 'Carrera A91')] }, { 'plan-A91-1.csv': csv(row('913', 'Materia novecientos', { credits: 4 })) });
  await offer('A91', 'CARRERA A91', [['0913', 'MATERIA NOVECIENTOS']]);
  assert.deepEqual([await subjectsOf('A91', 1), (await subjectsOf('A91', null)).map(([code, credits]) => [code, credits])], [[['0913', 4, 1, 'NINGUNA', null]], [['0913', 4]]]);
  assert.deepEqual(await sql.query("SELECT 1 FROM subjects WHERE internal_code = '913'"), []);
});

test('R036 y R168: con los créditos que dejó la carga se aplica el tope de 21', async () => {
  const subjects = [['8101', 'Uno'], ['8102', 'Dos'], ['8103', 'Tres'], ['8104', 'Cuatro']];
  await offer('A95', 'CARRERA A95', subjects);
  await load({ careers: [career('A95', 'Carrera A95')] }, { 'plan-A95-1.csv': csv(...subjects.map(([code, name], index) => row(code, name, { credits: index === 3 ? 1 : 7 }))) });
  const groups = (await sql.query("SELECT g.id::int AS id FROM course_groups g JOIN subjects s ON s.id = g.subject_id WHERE g.project_code = 'A95' ORDER BY s.internal_code")).map(({ id }) => id);
  const validate = async (groupIds) => (await app.client().post('/planner/validate', { groupIds })).body.violations.map(({ code }) => code);
  assert.deepEqual([await validate(groups.slice(0, 3)), await validate(groups)], [[], ['CREDIT_LIMIT_EXCEEDED']]);
});

test('R167 y R168: de las páginas a la base: lo que arma el módulo se carga sin errores', async () => {
  const files = await build(await pages());
  const content = (name) => Buffer.from(files.get(name));
  const lists = readPlanLists({ careers: content('carreras.csv'), plans: content('planes.csv'), electives: content('electivos-extrinsecos.csv') });
  const report = await importAllPlans(sql, lists, loadableFiles(lists.plans).map((name) => ({ name, content: content(name) })));
  assert.deepEqual([report.failed, report.plans.length], [[], 4]);
  assert.deepEqual((await subjectsOf('020', 345)).length, parsePlanCsv(content('plan-020-345.csv')).rows.length);
  // El 7099 no está en ningún plan: no se guarda, y se avisa.
  assert.deepEqual(report.plans.flatMap(({ warnings }) => warnings.filter(({ kind }) => kind === 'UNKNOWN_PREREQUISITE').map(({ message }) => message)),
    ['7099, prerrequisito de 7005, no existe en Nexo ni en los archivos. No se guardará.']);
});

// ── Los archivos del repositorio (D175) ─────────────────────────────────────────────────────────────────────────────

const DATA = new URL('../data/study-plans/', import.meta.url);
const read = (name) => readFile(new URL(name, DATA));

test('R167: los CSV del repositorio pasan el lector de Nexo y dicen lo mismo que planes.csv', async () => {
  const { plans, errors } = parsePlanList(await read('planes.csv'));
  assert.deepEqual(errors, []);
  const names = (await readdir(DATA)).filter((name) => planOfFile(name));
  assert.deepEqual(names.map((name) => Object.values(planOfFile(name)).join('-')).sort(),
    plans.filter(({ state }) => state !== 'SIN_MATERIAS').map(({ career, number }) => `${career}-${number}`).sort());
  for (const name of [...names, 'electivos-extrinsecos.csv']) {
    const content = await read(name);
    const parsed = parsePlanCsv(content);
    assert.deepEqual([name, parsed.errors, parsed.rows.length > 0], [name, [], true]);
    // Escritos por el módulo, no a mano: escribir lo leído da el mismo archivo.
    assert.equal(writePlanCsv(parsed.rows), content.toString('utf8').replaceAll('\r\n', '\n'), name);
  }
  assert.equal(writePlanList(plans), (await read('planes.csv')).toString('utf8').replaceAll('\r\n', '\n'));
});

test('R167: cada carrera con un plan completo tiene su vigente, y todos los planes son de una carrera de la lista', async () => {
  const { plans } = parsePlanList(await read('planes.csv'));
  const { careers: list } = parseCareers(await read('carreras.csv'));
  const complete = new Set(plans.filter(({ state, declared }) => state === 'LISTO' && declared !== null).map(({ career }) => career));
  assert.deepEqual([...complete].filter((career) => !plans.some((item) => item.career === career && item.current)), []);
  const known = new Set(list.filter(({ repeats }) => !repeats).map(({ code }) => code));
  assert.deepEqual(plans.filter(({ career }) => !known.has(career)), []);
});

test('R167: los archivos del repositorio no traen enlaces, sesiones ni páginas guardadas', async () => {
  const names = await readdir(DATA, { recursive: true });
  assert.deepEqual(names.filter((name) => !/^(README\.md|(carreras|planes|avisos|electivos-extrinsecos|plan-[0-9A-Z]+-\d+)\.csv)$/.test(name)), []);
  for (const name of names.filter((item) => item.endsWith('.csv'))) {
    assert.doesNotMatch((await read(name)).toString('utf8'), /https?:|www\.|\.php|index=|<\/?[a-z]|&[a-z]+;|@/i, name);
  }
});
