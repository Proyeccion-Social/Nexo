// Reglas que arman los planes (R167; D174, D178). Los nombres y números de plan son los de los escenarios; las materias son
// inventadas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planFiles } from '../dist/study-plans/plan-files.js';
import { normalizeCareers, normalizePlans } from '../dist/study-plans/plan-normalize.js';

const nexo = (code, name, faculty = 'Facultad A') => ({ code, name, faculty, kind: null, sgaCode: null, repeats: null });
const sga = (code, name, faculty = 'FACULTAD A') => ({ code, name, faculty });
const subject = (code, credits = 3, kind = 'Obligatorio Básico', option = false) => ({ code, name: `Materia ${code}`, credits, kind, option });
/** Sección cuyo total cuadra, salvo que se dé otro. */
const section = (level, subjects, { slots = [], total } = {}) => ({ level, subjects, slots,
  total: total ?? [...subjects.filter(({ option }) => !option).map(({ credits }) => credits), ...slots].reduce((sum, credits) => sum + credits, 0) });
/** Plan completo de 18 créditos, salvo que se cambie algo. */
const plan = (career, number, name, changes = {}) => ({ career, number, name, savedOn: '2026-12-24', declared: 18, requirements: [],
  sections: [section(1, [subject('1', 9), subject('2', 9)])], ...changes });
const requirement = (code, prerequisite, mustPass = true) => ({ code, prerequisite, mustPass });
/** Una carrera que está igual en las dos listas. */
const one = (plans, { code = '020', name = 'Ingeniería de Sistemas', electives = [] } = {}) =>
  normalizePlans({ careers: [sga(code, name.toUpperCase())], plans, electives }, [nexo(code, name)]);

const current = ({ plans }) => plans.filter((item) => item.current).map(({ number }) => number);
const listed = ({ plans }, number) => plans.find((item) => item.number === number);
const row = ({ files }, code, number = files[0].number) => files.find((file) => file.number === number).rows.find((item) => item.code === code);
const noticesOf = ({ notices }, kind) => notices.filter((notice) => notice.kind === kind);

test('R167: con los planes 205, 325 y 335 completos, arma un archivo para cada uno y el vigente es el 335', () => {
  const result = one([plan('020', 325, 'Ingeniería de Sistemas'), plan('020', 335, 'INGENIERIA DE SISTEMAS'), plan('020', 205, 'Ingeniería de Sistemas')]);
  assert.deepEqual([...planFiles(result).keys()].filter((name) => name.startsWith('plan-')), ['plan-020-205.csv', 'plan-020-325.csv', 'plan-020-335.csv']);
  assert.deepEqual(current(result), [335]);
  assert.deepEqual(result.plans.map(({ name }) => name), Array(3).fill('Ingeniería de Sistemas'));
});

test('R167: Artes Escénicas tiene un vigente por énfasis, y no los anteriores de los mismos énfasis', () => {
  const direction = 'Artes Escénicas Opción Teatro Énfasis Dirección', acting = 'Artes Escénicas Opción Teatro Énfasis Actuación';
  const result = one([plan('104', 311, direction), plan('104', 312, acting), plan('104', 317, direction), plan('104', 318, acting)],
    { code: '104', name: 'Artes Escénicas' });
  assert.deepEqual(current(result), [317, 318]);
  assert.equal(listed(result, 318).name, acting);
});

test('D174: un énfasis de otra época no es vigente: la distancia es de menos de 10', () => {
  const plans = (older) => [plan('104', older, 'Artes Escénicas Énfasis Uno'), plan('104', 318, 'Artes Escénicas Énfasis Dos')];
  assert.deepEqual(current(one(plans(309), { code: '104', name: 'Artes Escénicas' })), [309, 318]);
  assert.deepEqual(current(one(plans(308), { code: '104', name: 'Artes Escénicas' })), [318]);
});

test('D174: si el plan más nuevo se llama como la carrera, los demás no son énfasis', () => {
  const result = one([plan('016', 330, 'Artes Plásticas'), plan('016', 336, 'Artes Plásticas y Visuales')], { code: '016', name: 'Artes Plásticas y Visuales' });
  assert.deepEqual(current(result), [336]);
  assert.equal(listed(result, 330).name, 'Artes Plásticas');
});

test('R167: el plan 350 trae 16 de 136 créditos: queda incompleto hasta el semestre 1, con su CSV y sin ser vigente', () => {
  const result = one([plan('109', 330, 'Física'), plan('109', 350, 'Física', { declared: 136,
    sections: [section(1, [subject('1', 16)]), section(2, []), section(null, [])] })], { code: '109', name: 'Física' });
  assert.deepEqual([listed(result, 350).state, listed(result, 350).incompleteTo, listed(result, 350).read], ['INCOMPLETO', 1, 16]);
  assert.equal(row(result, '1', 350).credits, 16);
  assert.deepEqual(current(result), [330]);
});

test('R167: el límite de un plan incompleto es el 90 % de lo que declara, sin contarlo', () => {
  const state = (read) => listed(one([plan('020', 1, '', { declared: 100, sections: [section(1, [subject('1', 30), subject('2', read - 30)])] })]), 1).state;
  assert.deepEqual([state(89), state(90), state(105)], ['INCOMPLETO', 'LISTO', 'LISTO']);
});

test('R167: cuando el SGA completa el plan 367, pasa a ser el vigente y el 327 deja de serlo, sin nada más', () => {
  const with367 = (changes) => one([plan('107', 327, 'Matemáticas'), plan('107', 367, 'Matemáticas', changes)], { code: '107', name: 'Matemáticas' });
  assert.deepEqual(current(with367({ sections: [section(1, [subject('1', 4)])] })), [327]);
  assert.deepEqual(current(with367({})), [367]);
});

test('R167: los créditos de un semestre que no suman lo del reporte dejan ese plan por fuera, y los demás se arman', () => {
  const result = one([plan('020', 325, 'Ingeniería de Sistemas'), plan('020', 335, 'Ingeniería de Sistemas', {
    sections: [section(1, [subject('1', 9)]), section(2, [subject('2', 9)], { total: 12 }), section(null, [subject('3', 2)], { total: 1 })] })]);
  assert.equal(listed(result, 335).state, 'NO_CUADRA');
  assert.equal(listed(result, 335).detail, 'Semestre 2: se leyeron 9 créditos y el reporte dice 12. Componente propedéutico: se leyeron 2 créditos y el reporte dice 1.');
  // Su CSV sí queda, para poder revisarlo.
  assert.deepEqual([current(result), result.files.map(({ number }) => number)], [[325], [325, 335]]);
});

test('R167: el plan 292 del ILUD, que no declara créditos, se arma completo y no se trata como incompleto', () => {
  const result = one([plan('106', 292, 'ILUD - Instituto de Lenguas', { declared: null })], { code: '106', name: 'Instituto de Lenguas - ILUD' });
  assert.deepEqual([listed(result, 292).state, current(result), result.files[0].rows.length], ['LISTO', [], 2]);
  assert.equal(result.careers[0].kind, 'OFICINA');
});

test('R167: un plan sin materias no tiene CSV y queda en la lista', () => {
  const result = one([plan('020', 335, 'Ingeniería de Sistemas'), plan('020', 253, 'Ingeniería de Sistemas', { declared: null, sections: [section(1, [])] })]);
  assert.equal(listed(result, 253).state, 'SIN_MATERIAS');
  assert.deepEqual(result.files.map(({ number }) => number), [335]);
});

test('R167: «Electivo» sin aclarar es intrínseca, queda anotado, y sigue en la lista común si también está ahí', () => {
  const extrinsic = { code: '2', name: 'Materia 2', credits: 2, kind: 'Electivo Extrínseco' };
  const result = one([plan('020', 335, 'Ingeniería de Sistemas', { declared: 6,
    sections: [section(1, [subject('1', 3), subject('2', 2, 'Electivo', true)], { slots: [3] })] })], { electives: [extrinsic, extrinsic] });
  assert.equal(row(result, '2').type, 'INTRINSECA');
  assert.deepEqual(noticesOf(result, 'TIPO_DEDUCIDO').map(({ career, number, code }) => [career, number, code]), [['020', 335, '2']]);
  assert.deepEqual(result.electives.map(({ code, type, credits }) => [code, type, credits]), [['2', 'EXTRINSECA', 2]]);
});

test('D174: cada clasificación del SGA tiene su tipo', () => {
  const type = (kind, declared = 18) => row(one([plan('020', 1, '', { declared, sections: [section(1, [subject('1', 18, kind)])] })]), '1').type;
  assert.deepEqual(['Obligatorio Básico', 'Obligatorio Complementario', 'Electivo Intrínseco', 'Electivo Extrínseco', 'Otra cosa'].map((kind) => type(kind)),
    ['NINGUNA', 'NINGUNA', 'INTRINSECA', 'EXTRINSECA', null]);
  // En una oficina no hay cómo saberlo.
  assert.equal(type('Electivo', null), null);
});

test('R167: el componente propedéutico es propedéutica en una tecnología y obligatoria en una ingeniería', () => {
  const type = (name) => row(one([plan('020', 239, name, { sections: [section(1, [subject('1', 18)]), section(null, [subject('2', 3, 'Componente Propedéutico')])] })],
    { name }), '2');
  assert.deepEqual([type('Tecnología en Sistematización de Datos').type, type('Tecnología en Sistematización de Datos').level], ['PROPEDEUTICA', null]);
  assert.equal(type('Ingeniería en Telemática').type, 'NINGUNA');
});

test('D174: requisitos: el propio se quita, los de un círculo y los que no exigen aprobar se quedan, y todos se avisan', () => {
  const result = one([plan('020', 335, 'Ingeniería de Sistemas', { sections: [section(1, ['1', '2', '3', '4', '5'].map((code) => subject(code, 4)))],
    requirements: [requirement('1', '1'), requirement('2', '3'), requirement('3', '2'), requirement('4', '1', false), requirement('4', '1', false),
      requirement('5', '99'), requirement('88', '1')] })]);
  assert.deepEqual(['1', '2', '3', '4', '5'].map((code) => row(result, code).prerequisites), [null, ['3'], ['2'], ['1'], ['99']]);
  assert.deepEqual(result.notices.map(({ kind, code }) => [kind, code]).sort(),
    [['REQUISITOS_EN_CIRCULO', '2'], ['REQUISITO_PROPIO', '1'], ['REQUISITO_SIN_APROBAR', '4'], ['REQUISITO_SIN_MATERIA', '88']]);
});

test('D174: dos círculos separados son dos avisos, y una materia que solo depende de uno no entra', () => {
  const result = one([plan('020', 335, '', { sections: [section(1, ['1', '2', '3', '4', '5'].map((code) => subject(code, 4)))],
    requirements: [requirement('1', '2'), requirement('2', '1'), requirement('3', '4'), requirement('4', '3'), requirement('4', '1'), requirement('5', '1')] })]);
  assert.deepEqual(noticesOf(result, 'REQUISITOS_EN_CIRCULO').map(({ detail }) => detail), ['Se exigen entre sí: 1, 2.', 'Se exigen entre sí: 3, 4.']);
});

test('R167: un dato que no aparece o se contradice queda vacío, y no se supone', () => {
  const result = one([plan('020', 335, '', { declared: 10, sections: [section(0, [subject('1', 4)]), section(1, [subject('2', 3), subject('3', 0), subject('4', 40, 'Electivo', true)]),
    section(2, [subject('2', 5), subject('4', 40, 'Electivo', true)], { slots: [3] })] })]);
  // La 1 no tiene un semestre; la 2 sale con dos créditos y en dos semestres; la 3 y la 4 traen créditos que el CSV no admite.
  assert.deepEqual(['1', '2', '3', '4'].map((code) => [row(result, code).level, row(result, code).credits]), [[null, 4], [null, null], [1, null], [null, null]]);
  assert.ok(['1', '2', '3', '4'].every((code) => row(result, code).snies === null && row(result, code).prerequisites === null));
  assert.deepEqual(noticesOf(result, 'DATO_SIN_RESOLVER').map(({ code, detail }) => [code, detail.split(': ')[1]]),
    [['2', 'créditos 3 y 5.'], ['2', 'semestres 1 y 2.'], ['3', 'créditos 0.'], ['4', 'créditos 40.']]);
});

test('D174: una electiva que se escoge en varios semestres no tiene uno; si además es fija, vale el fijo', () => {
  const option = (code) => subject(code, 3, 'Electivo Intrínseco', true);
  const result = one([plan('020', 335, '', { declared: 9, sections: [section(1, [option('1')], { slots: [3] }), section(2, [option('1'), option('2')], { slots: [3] }),
    section(3, [subject('2', 3)])] })]);
  assert.deepEqual([row(result, '1').level, row(result, '2').level, row(result, '2').type], [null, 3, 'NINGUNA']);
  assert.deepEqual(noticesOf(result, 'DATO_SIN_RESOLVER'), []);
});

// ── Lista de carreras (D178) ────────────────────────────────────────────────────────────────────────────────────────

const careers = (fromSga, fromNexo, plans = []) => normalizeCareers({ careers: fromSga, electives: [],
  plans: fromSga.flatMap(({ code, name }) => (plans.some((item) => item.career === code) ? [] : [plan(code, 1, name)])).concat(plans) }, fromNexo);
const summary = (result) => result.careers.map(({ code, name, sgaCode, repeats }) => [code, name, sgaCode, repeats]);

test('R167: Telemática, 378 en el reporte y 678 en Nexo, es la misma: queda el 678 y se anota el otro', () => {
  // La 579 está en las dos listas: por ella se sabe cuál es la facultad.
  const fromSga = [sga('378', 'INGENIERIA EN TELEMATICA'), sga('579', 'INGENIERIA CIVIL')];
  const fromNexo = [nexo('579', 'Ingeniería Civil'), nexo('678', 'Ingeniería en Telemática')];
  const result = careers(fromSga, fromNexo);
  assert.deepEqual(summary(result), [['579', 'Ingeniería Civil', null, null], ['678', 'Ingeniería en Telemática', '378', null]]);
  assert.deepEqual(result.notices, []);
  // Los planes del 378 van a la 678.
  const { files } = normalizePlans({ careers: fromSga, plans: [plan('378', 231, 'Ingeniería en Telemática')], electives: [] }, fromNexo);
  assert.deepEqual(files.map(({ career, number }) => [career, number]), [['678', 231]]);
});

test('R167: la carrera 097, que no está en Nexo, se agrega al final con el nombre del reporte y su facultad', () => {
  const result = careers([sga('097', 'ARTES ESCENICAS', 'FACULTAD DE ARTES'), sga('104', 'ARTES ESCÉNICAS', 'FACULTAD DE ARTES')],
    [nexo('104', 'Artes Escénicas', 'Facultad de Artes - ASAB')], [plan('097', 269, 'Artes Escénicas Opción Danza Énfasis Interpretación')]);
  assert.deepEqual(summary(result), [['104', 'Artes Escénicas', null, null], ['097', 'Artes Escénicas', null, null]]);
  assert.equal(result.careers[1].faculty, 'Facultad de Artes - ASAB');
});

test('R167: Química con el código 168, que no está en el reporte, repite al 108', () => {
  const result = careers([sga('108', 'QUIMICA')], [nexo('168', 'Química (Resolución 9)'), nexo('108', 'Química'), nexo('170', 'Química', 'Facultad B')]);
  assert.deepEqual(summary(result).map(([code, , , repeats]) => [code, repeats]), [['168', '108'], ['108', null], ['170', null]]);
  // La de otra facultad no es la misma: se conserva y se avisa.
  assert.deepEqual(result.notices.map(({ career, kind }) => [career, kind]), [['170', 'CARRERA']]);
});

test('D178: con el mismo nombre se conserva el de Nexo, sin «(plan …)»; con otro, el del plan más nuevo', () => {
  const result = careers([sga('245', 'LICENCIATURA EN MATEMATICAS'), sga('573', 'TECNOLOGIA EN ELECTRONICA'), sga('379', 'TECNOLOGÍA EN CONSTRUC. CIVILES'),
    sga('106', 'ILUD - INSTITUTO DE LENGUAS')],
  [nexo('245', 'Licenciatura en Matemáticas (plan 245)'), nexo('573', 'Ingeniería Eléctrica (por ciclos)'), nexo('379', 'Tecnología en Construcciones Civiles'),
    nexo('106', 'Instituto de Lenguas - ILUD')],
  [plan('573', 235, 'Tecnología Electrónica Antigua'), plan('573', 336, 'Tecnología en Electrónica (Ciclos Propedéuticos).')]);
  assert.deepEqual(summary(result).map(([, name]) => name), ['Licenciatura en Matemáticas', 'Tecnología en Electrónica (Ciclos Propedéuticos)',
    'Tecnología en Construcciones Civiles', 'Instituto de Lenguas - ILUD']);
});

test('D178: la clase sale de los créditos declarados y del nombre', () => {
  const { careers: found } = careers([sga('1', 'TECNOLOGIA MECANICA'), sga('2', 'INGENIERIA CIVIL'), sga('3', 'VICERRECTORÍA')],
    [nexo('1', 'Tecnología Mecánica'), nexo('2', 'Ingeniería Civil'), nexo('3', 'Vicerrectoría')], [plan('3', 292, 'Vicerrectoría', { declared: null })]);
  assert.deepEqual(found.map(({ kind }) => kind), ['TECNOLOGIA', 'PROFESIONAL', 'OFICINA']);
});

test('D178: con más de una candidata no se escoge ninguna, y una facultad desconocida deja la carrera por fuera', () => {
  const result = careers([sga('100', 'FISICA'), sga('200', 'QUIMICA'), sga('300', 'MUSICA', 'FACULTAD NUEVA')],
    [nexo('100', 'Física'), nexo('501', 'Química'), nexo('502', 'Química')]);
  assert.deepEqual(result.careers.map(({ code }) => code), ['100', '501', '502', '200']);
  assert.equal(result.bySga.has('300'), false);
  assert.deepEqual(result.notices.map(({ career }) => career).sort(), ['200', '300', '501', '502']);
});

test('R167: aplicar las reglas otra vez sobre su resultado no cambia nada', () => {
  const raw = { careers: [sga('378', 'INGENIERIA EN TELEMATICA'), sga('108', 'QUIMICA'), sga('097', 'MUSICA')], electives: [],
    plans: [plan('378', 231, 'Ingeniería en Telemática'), plan('108', 300, 'Química Pura'), plan('097', 269, 'Música Énfasis Piano')] };
  const first = normalizePlans(raw, [nexo('678', 'Ingeniería en Telemática (plan 678)'), nexo('168', 'Química'), nexo('108', 'Química')]);
  assert.deepEqual(normalizePlans(raw, first.careers), first);
});
