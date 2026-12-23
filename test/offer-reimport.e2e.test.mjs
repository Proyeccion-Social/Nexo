// Volver a importar la oferta corrige Macarena B sin perder grupos ni horarios guardados (HOR-02, R034, D063).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { createTestDatabase, insertStudent } from './support/database.mjs';

const MAC_A = 'Sede Macarena A';
const MAC_B = 'Sede Macarena B';

const hour = (dia, horaInicio, ubicacion) => ({ dia, horaInicio, horaFin: horaInicio + 2, ubicacion });
const subject = (codigo, grupos) => ({ codigo, nombre: `ASIGNATURA ${codigo}`, facultad: 'Ciencias', carrera: 'Matemáticas',
  carrera_codigo: '167', grupos: grupos.map(([grupo, horarios]) => ({ grupo, docente: 'X', horarios })) });

// «IMPL-n» es lo que entrega el extractor cuando el PDF no trae número de grupo.
const offer = [
  subject('900', [['167-1', [hour('LUNES', 6, 'MACARENA - A AULA 1')]], ['167-2', [hour('LUNES', 8, 'MACARENA - B AULA 2')]]]),
  subject('901', [['IMPL-1', [hour('MARTES', 6, 'MACARENA - B AULA 3'), hour('JUEVES', 6, 'MACARENA - A AULA 4')]]]),
  subject('902', [['IMPL-2', [hour('VIERNES', 10, 'MACARENA - B AULA 5')]]]),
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
