import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InvalidChoice, reviewPlans, sameSubject } from '../dist/offer/plan-changes.js';
import { parsePlanCsv, writePlanCsv } from '../dist/offer/plan-csv.js';
import { fictitiousCsv } from './support/plans.mjs';

const HEADER = 'codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos';
const parse = (text) => parsePlanCsv(Buffer.from(text));
const rows = (...lines) => parse([HEADER, ...lines].join('\n'));
const messages = (file) => file.errors.map(({ line, message }) => `${line}: ${message}`);

test('R135: lee el archivo y conserva los ceros a la izquierda', async () => {
  const { rows: [first, , , fourth, , , last], errors } = parse(await fictitiousCsv());
  assert.deepEqual(errors, []);
  assert.deepEqual(first, { line: 2, code: '0990001', name: 'MATERIA FICTICIA UNO', snies: 'FICTICIO-1', credits: 4, level: 1,
    type: 'NINGUNA', prerequisites: null });
  assert.deepEqual(fourth.prerequisites, ['0990001', '0990002']);
  assert.equal(last.level, null);
});

test('R135: el de Excel en español se lee igual', async () => {
  const csv = await fictitiousCsv();
  // Con comillas en las celdas que llevan el separador, como las escribe Excel.
  const excel = `\uFEFF${csv.replaceAll(',', ';').replaceAll('\n', '\r\n')};;;;;;\r\n;;;;;;\r\n`;
  assert.deepEqual(parse(excel), parse(csv));
  // Con columnas vacías a la derecha, que Excel conserva en todas las filas.
  assert.deepEqual(parse(csv.replaceAll('\n', ',,\n')), parse(csv));
});

test('R135: comillas, saltos dentro de una celda y número de línea real', () => {
  const file = rows('A1,"Uno, con ""comillas""\ny salto",,3,1,ninguna,', '', 'A2,Dos,,99,1,,');
  assert.equal(file.rows[0].name, 'Uno, con "comillas" y salto');
  assert.deepEqual(messages(file), ['5: La columna creditos debe ser un número entero de 1 a 30, y dice «99».']);
  assert.deepEqual(messages(rows('A1,"Sin cerrar,,3,1,,')), ['2: Hay unas comillas que no se cierran.']);
});

test('R135: encabezado en otro orden, con tildes y mayúsculas', () => {
  const file = parse('Semestre;Código;Nombre;SNIES;Créditos;Tipo;Prerrequisitos\n2;A1;Uno;;3;intrínseca;\n');
  assert.deepEqual(file.errors, []);
  assert.deepEqual([file.rows[0].code, file.rows[0].level, file.rows[0].credits, file.rows[0].type], ['A1', 2, 3, 'INTRINSECA']);
});

test('R135: rechaza otra codificación, columnas de más o de menos y archivos vacíos', () => {
  assert.match(parsePlanCsv(Buffer.from(`${HEADER}\nA1,Cálculo,,3,1,,`, 'latin1')).errors[0].message, /CSV UTF-8/);
  assert.match(parse('codigo,nombre\nA1,Uno').errors[0].message, /Faltan columnas.*snies, creditos/);
  assert.match(parse(`${HEADER},docente\nA1,Uno,,,,,,X`).errors[0].message, /solo estas columnas/);
  assert.match(parse('').errors[0].message, /Faltan columnas/);
  assert.match(parse(HEADER).errors[0].message, /no tiene asignaturas/);
  assert.match(rows(...Array.from({ length: 1001 }, (_, i) => `A${i},Uno,,,,,`)).errors[0].message, /1001 asignaturas/);
});

test('R135: cada error lleva su línea, y una fila puede tener varios', () => {
  assert.deepEqual(messages(rows('A1,Uno,,0,13,OTRO,', ',Dos,,,,,', 'A 3,Tres,,,,,', 'A4,Cuatro,,3.5,,,A4', 'A5,Cinco,,,,,"B1,B2"')), [
    '2: El tipo debe ser NINGUNA, INTRINSECA, EXTRINSECA o PROPEDEUTICA, y dice «OTRO».',
    '2: La columna creditos debe ser un número entero de 1 a 30, y dice «0».',
    '2: La columna semestre debe ser un número entero de 1 a 12, y dice «13».',
    '3: Falta el código.',
    '4: El código «A 3» no es válido: usa solo letras, números y guiones, hasta 20.',
    '5: La columna creditos debe ser un número entero de 1 a 30, y dice «3.5».',
    '6: Los prerrequisitos van separados por punto y coma. No es un código válido: «B1,B2».',
  ]);
  assert.deepEqual(messages(rows('A1,Uno,,,,,', 'A1,Otra,,,,,')), ['3: El código A1 ya está en la línea 2.']);
  assert.match(messages(rows('A1,Uno, con coma,,3,1,,'))[0], /^2: Hay más datos que columnas.*comillas/);
  assert.match(messages(rows('A1,Uno, con coma,,3,,,'))[0], /^2: Hay más datos/);
  assert.deepEqual(messages(rows('A1,Uno,3')), ['2: Hay 3 datos y se esperaban 7. Deja vacía la celda que no tenga dato, sin quitar el separador.']);
  assert.match(messages(rows(`A1,${'x'.repeat(256)},,,,,`))[0], /hasta 255/);
  assert.match(messages(rows('A1,U\0no,,,,,'))[0], /no se pueden leer/);
});

test('R135: varios prerrequisitos sin comillas con punto y coma', () => {
  assert.match(messages(parse(`${HEADER.replaceAll(',', ';')}\nA1;Uno;;3;1;;B1;B2\n`))[0], /^2: .*varios prerrequisitos.*comillas/);
});

test('R135: lo que se escribe se lee igual, y siempre con los mismos bytes', () => {
  const file = rows('0913,"Uno, con ""comillas""",90-1,3,1,PROPEDEUTICA,', '0914,Dos,,,,,"0913;A 1"'.replace('A 1', 'A1'), '0915,,,,,,');
  assert.deepEqual(file.errors, []);
  const text = writePlanCsv(file.rows);
  assert.equal(text, `${HEADER}\n0913,"Uno, con ""comillas""",90-1,3,1,PROPEDEUTICA,\n0914,Dos,,,,,"0913;A1"\n0915,,,,,,\n`);
  assert.deepEqual(parse(text), file);
});

const known = (code, extra = {}) => ({ code, name: `Materia ${code}`, snies: null, credits: 0, offered: true, plans: [], ...extra });
const planned = (code, extra = {}) => ({ code, level: null, type: null, prerequisites: [], ...extra });
const PLAN = { code: '1', name: 'Uno', number: 10, isNew: false };
/** Lo que Nexo sabe. `plan` es el contenido del plan 1-10; `more`, el de otros. */
const state = (subjects = [], plan = [], more = {}) => ({ semester: '2099-1', subjects, plans: new Map([['1-10', plan], ...Object.entries(more)]) });
const upload = (content, extra = {}) => ({ file: 0, plan: PLAN, content, problems: [], ...extra });
const choose = (choices = {}) => new Map(Object.entries(choices));
/** Revisión de un solo archivo para el plan 1-10. */
function review(file, now, choices) {
  const { reviews: [result], writes: [write] } = reviewPlans([upload(file)], now, choose(choices));
  return { ...result, rows: write?.rows, remove: write?.remove };
}
const codes = (list) => list.map(({ code }) => code);
const short = ({ kind, code, suggested, chosen }) => [kind, code, suggested, chosen];

test('R130: distingue lo que entra, lo que cambia y lo que queda igual', () => {
  const file = rows('A1,Materia A1,,3,1,NINGUNA,', 'A2,Materia A2,,4,2,,', 'A3,Materia A3,,2,,,');
  const result = review(file, state([known('A1'), known('A2', { credits: 4 }), known('A3', { credits: 2 })],
    [planned('A2', { level: 1, type: 'INTRINSECA' }), planned('A3', { level: 5 })]));
  assert.deepEqual(result.added, [{ line: 2, code: 'A1', name: 'Materia A1', changes: [
    { field: 'credits', before: null, after: 3 }, { field: 'level', before: null, after: 1 }, { field: 'type', before: null, after: 'NINGUNA' }] }]);
  assert.deepEqual(result.changed, [{ line: 3, code: 'A2', name: 'Materia A2', changes: [{ field: 'level', before: 1, after: 2 }] }]);
  // A3 no trae semestre ni tipo: es «sin dato», no un cambio (R041).
  assert.deepEqual([result.unchanged, result.cases, result.warnings, result.errors, result.removed], [1, [], [], [], []]);
});

test('R130: lo que el archivo no trae sale del plan, salvo que se elija dejarlo', () => {
  const now = state([known('A1'), known('A2'), known('A3')], [planned('A1'), planned('A2'), planned('A3')]);
  const file = rows('A1,Materia A1,,,,,');
  const leaves = review(file, now);
  assert.deepEqual(leaves.cases.map(short), [['LEAVING', 'A2', 'SACAR', 'SACAR'], ['LEAVING', 'A3', 'SACAR', 'SACAR']]);
  assert.deepEqual([codes(leaves.removed), leaves.remove], [['A2', 'A3'], ['A2', 'A3']]);
  const stays = review(file, now, { '1-10/LEAVING/A2': 'CONSERVAR' });
  assert.deepEqual([codes(stays.removed), stays.remove], [['A3'], ['A3']]);
  assert.deepEqual(stays.cases.map(short)[0], ['LEAVING', 'A2', 'SACAR', 'CONSERVAR']);
  // Una elección que no es una opción se rechaza; la de un caso que no existe no estorba.
  assert.throws(() => review(file, now, { '1-10/LEAVING/A2': 'OTRA' }), InvalidChoice);
  assert.equal(review(file, now, { '1-10/LEAVING/ZZ': 'OTRA' }).cases.length, 2);
});

test('R131: con créditos distintos sugiere conservar los registrados y dice qué planes la comparten', () => {
  const plans = [{ code: '1', name: 'Uno', number: null }, { code: '2', name: 'Dos', number: null }, { code: '2', name: 'Dos', number: 7 },
    { code: '3', name: 'Tres', number: null }, { code: '1', name: 'Uno', number: 10 }];
  const file = rows('A1,Materia A1,,3,1,,', 'A2,Materia A2,,3,1,,');
  const now = state([known('A1', { credits: 4, plans }), known('A2', { credits: 3 })], [planned('A1', { level: 1 }), planned('A2', { level: 1 })]);
  const kept = review(file, now);
  assert.deepEqual(kept.cases.map(short), [['CREDITS', 'A1', 'CONSERVAR', 'CONSERVAR']]);
  assert.match(kept.cases[0].message, /^Nexo tiene 4 créditos y este archivo dice 3 créditos\..* También está en 2 · Dos, plan 7; 3 · Tres\.$/);
  assert.deepEqual(kept.cases[0].options.map(({ text }) => text), ['Conservar 4 créditos', 'Cambiar a 3 créditos']);
  assert.deepEqual([kept.changed, kept.unchanged, kept.rows.map((row) => row.credits)], [[], 2, [null, 3]]);
  const changed = review(file, now, { '1-10/CREDITS/A1': 'ARCHIVO' });
  assert.deepEqual([changed.changed[0].changes, changed.rows.map((row) => row.credits)], [[{ field: 'credits', before: 4, after: 3 }], [3, 3]]);
});

test('R132: avisa del nombre, la oferta, los prerrequisitos y las asignaturas nuevas', () => {
  const file = rows('A1,MATERIA  Á1,,,,,', 'A2,Otra materia,,,,,ZZ', 'A3,Materia A3,,,,,"A1;ZZ"', '914,Nueva,,,,,');
  const subjects = [known('A1'), known('A2'), known('A3', { offered: false }), known('0913')];
  const result = review(file, state(subjects));
  assert.deepEqual(result.warnings.map(({ line, kind }) => [line, kind]), [
    [3, 'NAME'], [3, 'UNKNOWN_PREREQUISITE'], [4, 'NOT_OFFERED'], [4, 'UNKNOWN_PREREQUISITE'], [5, 'NEW_SUBJECT']]);
  assert.match(result.warnings[4].message, /^914 no está en la oferta ni en Nexo: se creará/);
  assert.deepEqual(result.cases, []);
  assert.deepEqual(result.added.find(({ code }) => code === 'A3').changes, [{ field: 'prerequisites', before: null, after: ['A1'] }]);
  // Sin semestre activo no hay oferta con la que comparar.
  assert.deepEqual(review(file, { ...state(subjects), semester: null }).warnings.filter((w) => w.kind === 'NOT_OFFERED'), []);
  // Sin nombre no se puede crear, y el archivo completo se queda por fuera.
  const unnamed = review(rows('A1,Materia A1,,3,,,', 'A5,,,,,,'), state([known('A1')]));
  assert.deepEqual(messages(unnamed), ['3: La asignatura A5 no existe en Nexo y le falta el nombre para crearla.']);
  assert.deepEqual([unnamed.added, unnamed.cases, unnamed.rows], [[], [], undefined]);
});

test('R132: reconoce un nombre escrito de otra forma y descubre un código de otra asignatura', () => {
  for (const [a, b] of [['Física II: Electromagnetismo', 'FISICA II'], ['PROG. ORIENTADA A OBJETOS', 'Programación Orientada a Objetos'],
    ['TIC', 'tic'], ['Cálculo (énfasis en música)', 'CALCULO DIFERENCIAL']]) assert.equal(sameSubject(a, b), true, `${a} / ${b}`);
  for (const [a, b] of [['Química General', 'Dibujo Técnico'], ['Música (piano)', 'Danza (piano)'], ['Taller para niños', 'Guía para adultos'],
    ['Arte I', 'TIC']]) assert.equal(sameSubject(a, b), false, `${a} / ${b}`);

  const now = state([known('A1', { name: 'Química General', credits: 3 }), known('A2')], [planned('A1')]);
  const file = rows('A1,Dibujo Técnico,,5,2,,A2', 'A2,Materia A2,,2,1,,');
  const skipped = review(file, now);
  assert.deepEqual(skipped.cases.map(short), [['NAME', 'A1', 'OMITIR', 'OMITIR']]);
  assert.match(skipped.cases[0].message, /«Química General».*«Dibujo Técnico»/);
  // La fila no se carga, y como el archivo sí la nombra tampoco sale del plan.
  assert.deepEqual([codes(skipped.rows), skipped.remove], [['A2'], []]);
  const loaded = review(file, now, { '1-10/NAME/A1': 'CARGAR' });
  assert.deepEqual(codes(loaded.rows), ['A1', 'A2']);
  assert.deepEqual(loaded.cases.map(short), [['NAME', 'A1', 'OMITIR', 'CARGAR'], ['CREDITS', 'A1', 'CONSERVAR', 'CONSERVAR']]);
});

test('R132: un código que solo se diferencia en los ceros es la asignatura de Nexo, y nunca se crea otra', () => {
  const file = rows('913,Materia 0913,,3,1,,', '915,Otra,,,,,913');
  const now = state([known('0913')]);
  const result = review(file, now);
  assert.deepEqual(result.cases.map(short), [['ZEROS', '913', '0913', '0913']]);
  assert.match(result.cases[0].message, /^El código 913 no existe en Nexo y solo se diferencia de 0913 en los ceros a la izquierda/);
  assert.deepEqual(result.rows.map(({ code, prerequisites }) => [code, prerequisites]), [['0913', null], ['915', ['0913']]]);
  // Sin esa fila, el prerrequisito que la nombraba pregunta por su cuenta.
  const skipped = review(file, now, { '1-10/ZEROS/913': 'OMITIR' });
  assert.deepEqual(codes(skipped.rows), ['915']);
  assert.deepEqual(skipped.cases.map(short), [['ZEROS', '913', '0913', 'OMITIR'], ['PREREQUISITE_ZEROS', '913', '0913', '0913']]);
  const none = review(file, now, { '1-10/ZEROS/913': 'OMITIR', '1-10/PREREQUISITE_ZEROS/913': 'OMITIR' });
  assert.deepEqual([none.rows[0].prerequisites, none.warnings.map(({ kind }) => kind)], [null, ['NEW_SUBJECT']]);
});

test('R132: con varios códigos parecidos sugiere el único que se llama parecido, o no cargar', () => {
  const subjects = [known('0913', { name: 'Química General' }), known('00913', { name: 'Dibujo Técnico' })];
  const one = review(rows('913,Dibujo,,3,1,,'), state(subjects));
  assert.deepEqual(one.cases.map(short), [['ZEROS', '913', '00913', '00913']]);
  assert.deepEqual(one.cases[0].options.map(({ value }) => value), ['00913', '0913', 'OMITIR']);
  const none = review(rows('913,Historia,,3,1,,'), state(subjects));
  assert.deepEqual([none.cases.map(short), none.rows], [[['ZEROS', '913', 'OMITIR', 'OMITIR']], []]);
  assert.deepEqual(codes(review(rows('913,Dibujo,,3,1,,'), state(subjects), { '1-10/ZEROS/913': '0913', '1-10/NAME/0913': 'CARGAR' }).rows), ['0913']);
  // Como prerrequisito no hay nombre con el que decidir.
  assert.deepEqual(review(rows('A1,Una,,3,1,,913'), state([known('A1', { name: 'Una' }), ...subjects])).cases.map(short),
    [['PREREQUISITE_ZEROS', '913', 'OMITIR', 'OMITIR']]);
});

test('R132: si el código exacto existe en Nexo se usa, aunque haya otro parecido', () => {
  const result = review(rows('913,Materia 913,,3,,,', '0913,Materia 0913,,4,,,913'), state([known('0913'), known('913')]));
  assert.deepEqual([result.errors, result.warnings, result.cases], [[], [], []]);
  assert.deepEqual(result.rows.map(({ code, prerequisites }) => [code, prerequisites]), [['913', null], ['0913', ['913']]]);
});

test('R132: la misma asignatura dos veces en el archivo se carga una sola', () => {
  const file = rows('913,Materia 0913,,3,1,,', '0913,Materia 0913,,4,2,,', 'A1,Una,,,,,"913;0913"');
  const existing = review(file, state([known('0913')]));
  assert.deepEqual(existing.cases.map(short), [['DUPLICATE', '0913', '0913', '0913']]);
  assert.deepEqual(existing.rows.map(({ code, level, prerequisites }) => [code, level, prerequisites]), [['0913', 2, null], ['A1', null, ['0913']]]);
  // Sin ninguna en Nexo vale la primera, y con cualquiera de las dos queda una sola.
  assert.deepEqual(review(file, state()).cases.map(short), [['DUPLICATE', '913', '913', '913']]);
  for (const code of ['913', '0913']) {
    const result = review(file, state(), { '1-10/DUPLICATE/913': code });
    assert.deepEqual(result.rows.map((row) => [row.code, row.prerequisites]), [[code, null], ['A1', [code]]]);
  }
});

test('R132: una asignatura que se exige a sí misma se carga sin ese prerrequisito, o no se carga', () => {
  const file = rows('913,Materia 0913,,3,1,,"913;0913;A1"', 'A1,Materia A1,,,,,');
  const now = state([known('0913'), known('A1')]);
  const loaded = review(file, now);
  assert.deepEqual(loaded.cases.map(short), [['ZEROS', '913', '0913', '0913'], ['SELF', '0913', 'CARGAR', 'CARGAR']]);
  assert.deepEqual(loaded.rows[0].prerequisites, ['A1']);
  assert.deepEqual(codes(review(file, now, { '1-10/SELF/0913': 'OMITIR' }).rows), ['A1']);
});

test('R132: si ningún prerrequisito existe se conservan los que hubiera', () => {
  const result = review(rows('A1,Materia A1,,,,,ZZ', 'A2,Materia A2,,,,,'), state([known('A1'), known('A2')], [planned('A1', { prerequisites: ['A2'] }), planned('A2')]));
  assert.deepEqual([result.changed, result.rows[0].prerequisites], [[], null]);
});

test('R132: un ciclo se guarda como viene o se quita, contando lo que ya tenía el plan', () => {
  const subjects = [known('A1'), known('A2'), known('A3'), known('A9')];
  const all = rows('A1,Materia A1,,,,,"A2;A9"', 'A2,Materia A2,,,,,A3', 'A3,Materia A3,,,,,A1', 'A9,Materia A9,,,,,');
  const kept = review(all, state(subjects));
  assert.deepEqual(kept.cases.map(short), [['CYCLE', 'A1', 'CONSERVAR', 'CONSERVAR']]);
  assert.equal(kept.cases[0].message, 'Los prerrequisitos forman un ciclo: A1 → A2 → A3 → A1.');
  assert.deepEqual(kept.rows.map((row) => row.prerequisites), [['A2', 'A9'], ['A3'], ['A1'], null]);
  // Solo se quitan los que lo forman.
  const broken = review(all, state(subjects), { '1-10/CYCLE/A1': 'QUITAR' });
  assert.deepEqual(broken.rows.map((row) => row.prerequisites), [['A9'], [], [], null]);

  const stored = [planned('A1', { prerequisites: ['A2'] }), planned('A2', { prerequisites: ['A3'] }), planned('A3')];
  const some = rows('A1,Materia A1,,,,,', 'A2,Materia A2,,,,,', 'A3,Materia A3,,,,,A1');
  assert.equal(review(some, state(subjects, stored)).cases[0].message, 'Los prerrequisitos forman un ciclo: A1 → A2 → A3 → A1.');
  assert.deepEqual(review(some, state(subjects, stored), { '1-10/CYCLE/A1': 'QUITAR' }).changed, []);
  // Si el ciclo ya se había guardado y ahora se quita, también sale de Nexo.
  const again = [planned('A1', { prerequisites: ['A2'] }), planned('A2', { prerequisites: ['A1', 'A9'] })];
  const both = rows('A1,Materia A1,,,,,A2', 'A2,Materia A2,,,,,A1');
  assert.deepEqual(review(both, state(subjects, again), { '1-10/CYCLE/A1': 'QUITAR' }).rows.map((row) => row.prerequisites), [[], ['A9']]);
  // Dos caminos a la misma asignatura no son un ciclo, y el archivo puede romper el que habría formado con lo guardado.
  assert.deepEqual(review(rows('A1,Materia A1,,,,,"A2;A3"', 'A2,Materia A2,,,,,A3', 'A3,Materia A3,,,,,'), state(subjects)).cases, []);
  assert.deepEqual(review(rows('A3,Materia A3,,,,,A1', 'A1,Materia A1,,,,,A2', 'A2,Materia A2,,,,,A9'), state(subjects, stored)).cases, []);
});

const plan = (number, extra = {}) => ({ ...PLAN, number, ...extra });

test('R130: varios archivos dan lo mismo en cualquier orden, y un prerrequisito puede estar en otro', () => {
  const first = { plan: plan(5, { isNew: true }), content: rows('A1,Nueva uno,,3,1,,A2') };
  const second = { plan: plan(10), content: rows('A2,Nueva dos,,2,1,,', '0A1,Nueva uno,,4,2,,') };
  const bad = { plan: { code: '0', name: 'Cero', number: 1, isNew: true }, content: rows('A3,,,3,1,,', 'A2,Otra cosa,,9,1,,') };
  const run = (...list) => reviewPlans(list.map((item, file) => upload(item.content, { ...item, file })), state());
  const one = run(first, second, bad);
  const strip = ({ reviews, writes }) => ({ writes, reviews: reviews.map(({ file, ...rest }) => rest) });
  assert.deepEqual(strip(run(bad, second, first)), strip(one));
  assert.deepEqual(one.reviews.map(({ file, plan: { code, number }, errors }) => [file, code, number, errors.length]), [[2, '0', 1, 1], [0, '1', 5, 0], [1, '1', 10, 0]]);
  // El que tiene errores no se carga ni deja nada para los demás.
  assert.deepEqual(one.writes.map(({ rows: list }) => list.map(({ code, credits, prerequisites }) => [code, credits, prerequisites])),
    [[['A1', 3, ['A2']]], [['A2', 2, null], ['A1', null, null]]]);
  assert.deepEqual(one.reviews[2].cases.map(short), [['ZEROS', '0A1', 'A1', 'A1'], ['CREDITS', 'A1', 'CONSERVAR', 'CONSERVAR']]);
});

test('R130: cada archivo cuenta con lo que dejan los anteriores, y cambiar una opción se nota en los demás', () => {
  const files = [[5, 'A1,Materia A1,,3,1,,'], [10, 'A1,Materia A1,,4,1,,'], [20, 'A1,Materia A1,,3,1,,']]
    .map(([number, line], file) => upload(rows(line), { file, plan: plan(number, { isNew: true }) }));
  const cases = (choices) => reviewPlans(files, state([known('A1')]), choose(choices)).reviews.map((item) => item.cases.map(({ message, chosen }) => [message.split(' y ')[0], chosen]));
  // Los del plan 5 son los primeros que se conocen; el 10 los contradice y el 20 no.
  assert.deepEqual(cases(), [[], [['El plan 5 de Uno tiene 3 créditos', 'CONSERVAR']], []]);
  assert.deepEqual(cases({ '1-10/CREDITS/A1': 'ARCHIVO' }), [[], [['El plan 5 de Uno tiene 3 créditos', 'ARCHIVO']], [['El plan 10 de Uno tiene 4 créditos', 'CONSERVAR']]]);
  const { writes } = reviewPlans(files, state([known('A1')]), choose({ '1-10/CREDITS/A1': 'ARCHIVO' }));
  assert.deepEqual(writes.map((write) => write.rows[0].credits), [3, 4, null]);
});

test('R130: dos archivos del mismo plan se señalan los dos', () => {
  const { reviews, writes } = reviewPlans([upload(rows('A1,Una,,,,,')), upload(rows('A2,Dos,,,,,'), { file: 1 }),
    upload(rows('A3,Tres,,,,,'), { file: 2, plan: plan(11, { isNew: true }) }), upload(rows('A4,Cuatro,,,,,'), { file: 3, plan: null, problems: ['Sin plan'] })], state());
  assert.deepEqual(reviews.map(({ file, errors }) => [file, errors.map(({ line, message }) => [line, message])]), [
    [3, [[null, 'Sin plan']]], [0, [[null, 'Hay otro archivo para este mismo plan. Quita uno.']]], [1, [[null, 'Hay otro archivo para este mismo plan. Quita uno.']]], [2, []]]);
  assert.deepEqual(writes.map((write) => write.plan.number), [11]);
});
