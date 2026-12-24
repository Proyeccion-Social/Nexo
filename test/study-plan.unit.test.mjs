import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planChanges, planWrites, undecided } from '../dist/offer/plan-changes.js';
import { parsePlanCsv } from '../dist/offer/plan-csv.js';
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
    '2: El tipo debe ser NINGUNA, INTRINSECA o EXTRINSECA, y dice «OTRO».',
    '2: La columna creditos debe ser un número entero de 1 a 30, y dice «0».',
    '2: La columna semestre debe ser un número entero de 1 a 12, y dice «13».',
    '3: Falta el código.',
    '4: El código «A 3» no es válido: usa solo letras, números y guiones, hasta 20.',
    '5: La asignatura no puede ser prerrequisito de sí misma.',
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

const known = (code, extra = {}) => ({ code, name: `Materia ${code}`, snies: null, credits: 0, offered: true, plans: [], ...extra });
const planned = (code, extra = {}) => ({ code, level: null, type: null, prerequisites: [], ...extra });
const state = (subjects = [], plan = []) => ({ semester: '2099-1', subjects, plan });

test('R130: distingue lo que entra, lo que cambia y lo que queda igual', () => {
  const file = rows('A1,Materia A1,,3,1,NINGUNA,', 'A2,Materia A2,,4,2,,', 'A3,Materia A3,,2,,,');
  const changes = planChanges(file, state([known('A1'), known('A2', { credits: 4 }), known('A3', { credits: 2 })],
    [planned('A2', { level: 1, type: 'INTRINSECA' }), planned('A3', { level: 5 }), planned('A9')]));
  assert.deepEqual(changes.added, [{ line: 2, code: 'A1', name: 'Materia A1', changes: [
    { field: 'credits', before: null, after: 3 }, { field: 'level', before: null, after: 1 }, { field: 'type', before: null, after: 'NINGUNA' }] }]);
  assert.deepEqual(changes.changed, [{ line: 3, code: 'A2', name: 'Materia A2', changes: [{ field: 'level', before: 1, after: 2 }] }]);
  // A3 no trae semestre ni tipo: es «sin dato», no un cambio (R041).
  assert.deepEqual([changes.unchanged, changes.untouched, changes.warnings, changes.errors], [1, 1, [], []]);
});

test('R131: los créditos que se contradicen no se anuncian como cambio y exigen decidir', () => {
  const other = { code: '888', name: 'Otro proyecto', version: 'NUEVO' };
  const file = rows('A1,Materia A1,,3,1,,', 'A2,Materia A2,,3,1,,');
  const now = state([known('A1', { credits: 4, plans: [other] }), known('A2', { credits: 3 })], [planned('A1', { level: 1 }), planned('A2', { level: 1 })]);
  const changes = planChanges(file, now);
  assert.deepEqual(changes.creditConflicts, [{ line: 2, code: 'A1', name: 'Materia A1', current: 4, proposed: 3, plans: [other] }]);
  assert.deepEqual([changes.changed, changes.unchanged], [[], 1]);
  assert.deepEqual(undecided(changes, new Map()), ['A1']);
  assert.deepEqual(undecided(changes, new Map([['A1', 'NEXO']])), []);
  assert.deepEqual(planWrites(file, now, new Map([['A1', 'NEXO']])).map((row) => row.credits), [null, 3]);
  assert.deepEqual(planWrites(file, now, new Map([['A1', 'ARCHIVO']])).map((row) => row.credits), [3, 3]);
});

test('R132: avisa del nombre, la oferta, los prerrequisitos y las asignaturas nuevas', () => {
  const file = rows('A1,MATERIA  Á1,,,,,', 'A2,Otro nombre,,,,,ZZ', 'A3,Materia A3,,,,,"A1;ZZ"', '914,Nueva,,,,,', 'A5,,,,,,');
  const changes = planChanges(file, state([known('A1'), known('A2'), known('A3', { offered: false }), known('0913')]));
  assert.deepEqual(changes.warnings.map(({ line, kind }) => [line, kind]), [
    [3, 'NAME'], [3, 'UNKNOWN_PREREQUISITE'], [4, 'NOT_OFFERED'], [4, 'UNKNOWN_PREREQUISITE'], [5, 'NEW_SUBJECT'], [6, 'NEW_SUBJECT']]);
  assert.match(changes.warnings[4].message, /^914 no está en la oferta ni en Nexo: se creará/);
  assert.deepEqual(messages(changes), ['6: La asignatura A5 no existe en Nexo y le falta el nombre para crearla.']);
  assert.deepEqual(changes.added.find(({ code }) => code === 'A3').changes, [{ field: 'prerequisites', before: null, after: ['A1'] }]);
  // Sin semestre activo no hay oferta con la que comparar.
  assert.deepEqual(planChanges(file, { ...state([known('A3', { offered: false })]), semester: null }).warnings.filter((w) => w.kind === 'NOT_OFFERED'), []);
});

test('R132: un código que solo se diferencia en los ceros de uno de Nexo es un error, no una asignatura nueva', () => {
  const file = rows('913,Nueva,,3,1,,', '0914,,,,,,', '915,Otra,,,,,');
  const changes = planChanges(file, state([known('0913'), known('914')]));
  assert.deepEqual(messages(changes), [
    '2: El código 913 no existe en Nexo y solo se diferencia de 0913, Materia 0913, en los ceros a la izquierda. Excel suele quitarlos: corrige el código en el archivo.',
    '3: El código 0914 no existe en Nexo y solo se diferencia de 914, Materia 914, en los ceros a la izquierda. Excel suele quitarlos: corrige el código en el archivo.']);
  // No se anuncian como altas ni se avisa de que se crearán.
  assert.deepEqual(changes.added.map(({ code }) => code), ['915']);
  assert.deepEqual(changes.warnings.map(({ line, kind }) => [line, kind]), [[4, 'NEW_SUBJECT']]);
});

test('R132: un prerrequisito que solo se diferencia en los ceros también es un error', () => {
  // Aunque el archivo traiga ese mismo código, que también es un error en su línea.
  const file = rows('A1,Materia A1,,,,,"913;ZZ"', '913,Nueva,,,,,914');
  const changes = planChanges(file, state([known('A1'), known('0913'), known('0914')]));
  assert.deepEqual(messages(changes).map((text) => text.split(',')[0]), [
    '2: El prerrequisito 913 no existe en Nexo y solo se diferencia de 0913',
    '3: El código 913 no existe en Nexo y solo se diferencia de 0913',
    '3: El prerrequisito 914 no existe en Nexo y solo se diferencia de 0914']);
  assert.deepEqual(changes.warnings.map(({ line, kind }) => [line, kind]), [[2, 'UNKNOWN_PREREQUISITE']]);
});

test('R132: si el código exacto existe en Nexo se acepta aunque haya otro parecido', () => {
  const file = rows('913,Materia 913,,3,,,', '0913,Materia 0913,,4,,,913');
  const now = state([known('0913'), known('913')]);
  const changes = planChanges(file, now);
  assert.deepEqual([changes.errors, changes.warnings], [[], []]);
  assert.deepEqual(changes.added.map(({ code }) => code), ['913', '0913']);
  assert.deepEqual(planWrites(file, now, new Map()).map((row) => row.prerequisites), [null, ['913']]);
});

test('R132: si ningún prerrequisito existe se conservan los que hubiera', () => {
  const now = state([known('A1'), known('A2')], [planned('A1', { prerequisites: ['A2'] }), planned('A2')]);
  const file = rows('A1,Materia A1,,,,,ZZ');
  assert.deepEqual(planChanges(file, now).changed, []);
  assert.equal(planWrites(file, now, new Map())[0].prerequisites, null);
});

test('R132: detecta ciclos dentro del archivo y con lo que ya tenía el plan', () => {
  const subjects = [known('A1'), known('A2'), known('A3')];
  assert.deepEqual(messages(planChanges(rows('A1,Materia A1,,,,,A2', 'A2,Materia A2,,,,,A3', 'A3,Materia A3,,,,,A1'), state(subjects))),
    ['2: Los prerrequisitos forman un ciclo: A1 → A2 → A3 → A1.']);
  const stored = [planned('A1', { prerequisites: ['A2'] }), planned('A2', { prerequisites: ['A3'] }), planned('A3')];
  assert.deepEqual(messages(planChanges(rows('A3,Materia A3,,,,,A1'), state(subjects, stored))),
    ['2: Los prerrequisitos forman un ciclo: A3 → A1 → A2 → A3.']);
  // Dos caminos a la misma asignatura no son un ciclo, y el archivo puede romper el que habría formado con lo guardado.
  assert.deepEqual(planChanges(rows('A1,Materia A1,,,,,"A2;A3"', 'A2,Materia A2,,,,,A3'), state(subjects)).errors, []);
  assert.deepEqual(planChanges(rows('A3,Materia A3,,,,,A1', 'A1,Materia A1,,,,,A2', 'A2,Materia A2,,,,,A9'), state([...subjects, known('A9')], stored)).errors, []);
});
