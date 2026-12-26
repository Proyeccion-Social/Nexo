// Volver a importar la oferta corrige Macarena B sin perder grupos ni horarios guardados (HOR-02, R034, D063).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { place } from './support/offer.mjs';

const MAC_A = 'Sede Macarena A';
const MAC_B = 'Sede Macarena B';

const hour = (dia, horaInicio, sede, salon) => ({ dia, horaInicio, horaFin: horaInicio + 2, ...place(sede, sede, salon) });
const subject = (codigo, grupos) => ({ codigo, nombre: `ASIGNATURA ${codigo}`, facultad: 'Ciencias', carrera: 'Matemáticas',
  carrera_codigo: '167', grupos: grupos.map(([grupo, horarios]) => ({ grupo, docente: 'X', horarios })) });

// «IMPL-n» es lo que entrega el extractor cuando el PDF no trae número de grupo.
const offer = [
  subject('900', [['167-1', [hour('LUNES', 6, 'MACARENA - A', 'AULA 1')]], ['167-2', [hour('LUNES', 8, 'MACARENA - B', 'AULA 2')]]]),
  subject('901', [['IMPL-1', [hour('MARTES', 6, 'MACARENA - B', 'AULA 3'), hour('JUEVES', 6, 'MACARENA - A', 'AULA 4')]]]),
  subject('902', [['IMPL-2', [hour('VIERNES', 10, 'MACARENA - B', 'AULA 5')]]]),
];

test('R034: al importar otra vez, las sesiones de B se corrigen y los grupos conservan su id y sus horarios', async () => {
  const database = await createTestDatabase();
  const sql = database.executor;
  try {
    await importOffer(sql, '2031-1', offer, false);
    // Estado anterior a D063: la carga guardaba las sesiones de B como Macarena A.
    await sql.query(`UPDATE course_sessions SET campus_id = (SELECT id FROM campuses WHERE name = $1)
      WHERE campus_id = (SELECT id FROM campuses WHERE name = $2)`, [MAC_A, MAC_B]);

    const groups = () => sql.query(`SELECT g.id::int AS id, s.internal_code AS subject, g.code FROM course_groups g
      JOIN subjects s ON s.id = g.subject_id JOIN semesters m ON m.id = g.semester_id WHERE m.code = '2031-1' ORDER BY g.id`);
    const sessions = () => sql.query(`SELECT cs.group_id::int AS group_id, cs.day, cs.start_hour AS start, c.name AS campus
      FROM course_sessions cs JOIN course_groups g ON g.id = cs.group_id JOIN semesters m ON m.id = g.semester_id
      JOIN campuses c ON c.id = cs.campus_id WHERE m.code = '2031-1' ORDER BY 1, 2, 3`);
    const saved = () => sql.query(`SELECT group_id::int AS group_id, subject_id::int AS subject_id, color
      FROM schedule_groups ORDER BY group_id`);

    const before = await groups();
    const byCode = (code) => before.find((group) => group.subject === code && group.code !== '167-1');
    assert.match(byCode('901').code, /^167-S[0-9a-f]{6}$/);
    const [{ id: scheduleId }] = await sql.query(`INSERT INTO schedules (user_id, semester_id, name)
      SELECT $1, id, 'Guardado' FROM semesters WHERE code = '2031-1' RETURNING id`, [await insertStudent(sql)]);
    for (const [code, color] of [['900', '#112233'], ['901', '#445566']]) {
      await sql.query(`INSERT INTO schedule_groups (schedule_id, group_id, subject_id, color)
        SELECT $1, id, subject_id, $3 FROM course_groups WHERE id = $2`, [scheduleId, byCode(code).id, color]);
    }
    const savedBefore = await saved();
    const wrong = await sessions();
    assert.ok(wrong.every((session) => session.campus === MAC_A));

    const report = await importOffer(sql, '2031-1', offer, false);
    assert.equal(report.removedGroups, 0);
    assert.deepEqual(await groups(), before);
    assert.deepEqual(await saved(), savedBefore);

    const after = await sessions();
    const inB = new Set([`900:167-2:1`, `901:${byCode('901').code}:2`, `902:${byCode('902').code}:5`]);
    assert.equal(after.length, wrong.length);
    for (const session of after) {
      const group = before.find((row) => row.id === session.group_id);
      const expected = inB.has(`${group.subject}:${group.code}:${session.day}`) ? MAC_B : MAC_A;
      assert.equal(session.campus, expected, `${group.subject} ${group.code} día ${session.day}`);
    }
    assert.equal(after.filter((session) => session.campus === MAC_B).length, 3);
  } finally {
    await database.db.close();
  }
});

test('R169: volver a cargar corrige salones y docentes sin repetir grupos ni sacarlos de los horarios guardados', async () => {
  const database = await createTestDatabase();
  const sql = database.executor;
  const hours = (dia, inicio, ...where) => ({ dia, horaInicio: inicio, horaFin: inicio + 1, ...place(...where) });
  const LUQUE = 'EDIFICIO CRISANTO LUQUE';
  const load = (groups) => importOffer(sql, '2031-3', [{ codigo: '910', nombre: 'ASIGNATURA 910', facultad: 'Ciencias', carrera: 'Matemáticas',
    carrera_codigo: '167', grupos: groups.map(([grupo, docente, ...horarios]) => ({ grupo, docente, horarios })) }], false);
  const rows = () => sql.query(`SELECT g.id::int AS id, g.code, g.teacher, string_agg(concat_ws(' ', x.day, x.start_hour || '-' || x.end_hour, c.name, '«' || x.room || '»'), ', '
      ORDER BY x.day, x.start_hour) AS classes FROM course_groups g JOIN semesters m ON m.id = g.semester_id AND m.code = '2031-3'
      LEFT JOIN course_sessions x ON x.group_id = g.id LEFT JOIN campuses c ON c.id = x.campus_id GROUP BY g.id ORDER BY g.id`);
  const saved = () => sql.query('SELECT schedule_id::int AS schedule, group_id::int AS "group", color FROM schedule_groups ORDER BY 1, 2');
  const offer = [
    ['167-1', 'ANA FICTICIA', hours('LUNES', 6, LUQUE, LUQUE, 'AULA 809')],
    ['IMPL-1', 'LUZ FICTICIA', hours('MARTES', 6, 'CALLE 40', 'SABIO CALDAS', 'LABORATORIO DE FISICA 02'), hours('MARTES', 7)],
    ['IMPL-2', 'RAUL INVENTADO', hours('MARTES', 8, 'CALLE 42', 'CALLE 42', 'AULA 101')],
    ['167-2', 'EVA INVENTADA', hours('JUEVES', 6, LUQUE, LUQUE, 'AULA 1')],
    ['167-2', 'IVAN INVENTADO', hours('VIERNES', 6, LUQUE, LUQUE, 'AULA 2')],
  ];
  try {
    await load(offer);
    const good = await rows();
    // Como los dejaba la carga anterior: palabras repetidas, un trozo del salón en el docente, la sede perdida y otros códigos.
    await sql.query(`UPDATE course_sessions x SET room = coalesce((SELECT upper(c.name) FROM campuses c WHERE c.id = x.campus_id), 'EDIFICIO') || ' EDIFICIO ' || x.room,
      campus_id = NULL FROM course_groups g WHERE g.id = x.group_id AND g.semester_id = (SELECT id FROM semesters WHERE code = '2031-3')`);
    const [plain, first, second, repeated, completed] = ['167-1', /^167-S/, /^167-S/, '167-2', /^167-2~/].map((code, index) =>
      good.filter((group) => (typeof code === 'string' ? group.code === code : code.test(group.code)))[index === 2 ? 1 : 0]);
    for (const [group, code] of [[first, '167-S00aa11'], [second, '167-S22bb33'], [repeated, 'x'], [completed, '167-2'], [repeated, '167-2~44cc55']]) {
      await sql.query("UPDATE course_groups SET code = $2, teacher = 'LABORATORIO DOCENTE' WHERE id = $1", [group.id, code]);
    }
    const [{ id: schedule }] = await sql.query(`INSERT INTO schedules (user_id, semester_id, name)
      SELECT $1, id, 'Guardado' FROM semesters WHERE code = '2031-3' RETURNING id`, [await insertStudent(sql)]);
    await sql.query(`INSERT INTO schedule_groups (schedule_id, group_id, subject_id, color)
      SELECT $1, id, subject_id, '#112233' FROM course_groups WHERE id = $2`, [schedule, first.id]);
    const kept = await saved();
    assert.ok((await rows()).every((group, index) => group.classes !== good[index].classes));

    assert.equal((await load(offer)).removedGroups, 0);
    assert.deepEqual(await rows(), good, 'los mismos grupos, con todo corregido');
    assert.deepEqual(await saved(), kept);
    assert.equal(good.find(({ id }) => id === first.id).classes, '2 6-7 Sede Ingeniería (Calle 40) «SABIO CALDAS LABORATORIO DE FISICA 02», 2 7-8 «POR ASIGNAR»');
    assert.equal(good.find(({ id }) => id === plain.id).classes, '1 6-7 Edificio Crisanto Luque «AULA 809»');
    await load(offer);
    assert.deepEqual(await rows(), good, 'cargar otra vez no cambia nada');

    // Con otras horas no se sabe cuál era: entra uno nuevo y el anterior se queda.
    await load(offer.with(1, ['IMPL-1', 'LUZ FICTICIA', hours('SABADO', 6)]));
    const changed = await rows();
    assert.deepEqual(changed.slice(0, good.length), good);
    assert.equal(changed.length, good.length + 1);
  } finally {
    await database.db.close();
  }
});
