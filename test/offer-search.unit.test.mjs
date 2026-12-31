import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { campusFor } from '../dist/offer/offer-normalize.js';
import { OfferSearchQuery } from '../dist/offer-search/offer-search.dto.js';
import { campusStatus } from '../dist/catalog/campus-status.js';
import { bandRanges, busySlots, groupTerm, parseBlock, sectionOf } from '../dist/offer-search/offer-search-rules.js';
import { decodeCursor, encodeCursor, fingerprint } from '../dist/offer-search/search-cursor.js';

const errors = (query) => validateSync(plainToInstance(OfferSearchQuery, query),
  { whitelist: true, forbidNonWhitelisted: true }).map((error) => error.property);

test('R030: las franjas contiguas se unen y las separadas no', () => {
  assert.deepEqual(bandRanges(['TARDE', 'MANANA']), [{ a: 6, b: 18 }]);
  assert.deepEqual(bandRanges(['NOCHE', 'MANANA']), [{ a: 6, b: 12 }, { a: 18, b: 22 }]);
  assert.deepEqual(bandRanges(['MANANA', 'TARDE', 'NOCHE']), [{ a: 6, b: 22 }]);
});

test('R030: el grupo se busca por código completo o por número; los bloques se leen de la URL', () => {
  assert.deepEqual(groupTerm('020-81'), { full: true, value: '020-81' });
  assert.deepEqual(groupTerm('81'), { full: false, value: '81' });
  assert.deepEqual(parseBlock('3-14-16'), { day: 3, startHour: 14, endHour: 16 });
  assert.deepEqual(busySlots({ groups: [{ subjectId: 7, sessions: [{ day: 1, startHour: 6, endHour: 8 }] }],
    blocks: [{ day: 2, startHour: 9, endHour: 10 }] }),
  [{ subject: 7, day: 1, a: 6, z: 8 }, { subject: null, day: 2, a: 9, z: 10 }]);
});

test('R034: una sesión es de la sede pedida, de otra o sin sede conocida', () => {
  assert.equal(campusStatus(1, undefined), null);
  assert.equal(campusStatus(1, [1]), 'REQUESTED');
  assert.equal(campusStatus(2, [1]), 'OTHER');
  assert.equal(campusStatus(null, [1]), 'UNKNOWN');
  assert.deepEqual([1, 2, 3, null].map((id) => campusStatus(id, [1, 3])), ['REQUESTED', 'OTHER', 'REQUESTED', 'UNKNOWN']);
});

test('R034: la carga distingue Macarena A de B y no adivina un «MACARENA» sin letra', () => {
  assert.equal(campusFor('MACARENA - A BLOQUE 1 AULA 101'), 'Sede Macarena A');
  assert.equal(campusFor('Macarena - B Aula 2'), 'Sede Macarena B');
  assert.equal(campusFor('MACARENA AULA 3'), null);
});

test('R177: cada lugar del plan es un semestre, las electivas o las que no tienen semestre', () => {
  assert.deepEqual([0, 1, 10, 100, 200, 250, 300].map(sectionOf), [null, 1, 10, 'ELECTIVES', 'UNPLACED', 'UNPLACED', 'UNPLACED']);
});

test('R029: el cursor se lee con los mismos filtros y se rechaza con otros o mal formado', () => {
  const filters = fingerprint({ semesterId: 1, terms: ['%a%'], days: undefined });
  assert.equal(filters, fingerprint({ terms: ['%a%'], semesterId: 1 }));
  const position = { rank: 300, name: 'cálculo', code: '1001' };
  const cursor = encodeCursor(filters, position);
  assert.deepEqual(decodeCursor(cursor, filters), position);
  for (const other of [fingerprint({ semesterId: 2, terms: ['%a%'] }), fingerprint({ semesterId: 1, terms: ['%b%'] })]) {
    assert.equal(decodeCursor(cursor, other), null);
  }
  const forged = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  for (const bad of ['', '%%%', 'abc', 'x'.repeat(1025), forged({}), forged([2, filters, 0, 'a', 'b']),
    forged([3, filters, -1, 'a', 'b']), forged([3, filters, 301, 'a', 'b']), forged([3, filters, 0.5, 'a', 'b']), forged([3, filters, 0, 1, 'b']),
    forged([3, filters, 0, 'a\0', 'b'])]) {
    assert.equal(decodeCursor(bad, filters), null, bad.slice(0, 30));
  }
});

test('R030: las listas con valores inválidos, repetidos o vacíos se rechazan', () => {
  assert.deepEqual(errors({ days: '1,7', bands: 'NOCHE', groupIds: '3,4', blocks: '1-6-8,7-23-24', teacher: ' ana  gómez ' }), []);
  const list = (length) => Array.from({ length }, (_, index) => index + 1).join(',');
  assert.deepEqual(errors({ campusId: list(100), studyPlanId: list(300), type: 'PROPEDEUTICA' }), []);
  assert.deepEqual(errors({ campusId: '3', studyPlanId: '7,2' }), []);
  assert.deepEqual(errors({ type: 'INTRINSECA,OBLIGATORIA', faculty: 'Facultad de Ingeniería,Facultad Tecnológica', subjectId: list(100), ungroupedIds: list(30), counts: 'true', onlyCompatible: 'false' }), []);
  const invalid = {
    days: ['8', '1,1', '', '1,', ['1', '2']], bands: ['noche', 'MANANA,MANANA', ''], groupIds: ['0', 'a', '1,1', ''],
    blocks: ['8-6-8', '1-6', '1-6-25', '1-6-8,1-6-8', ''], teacher: ['', '   ', 'a b c d e f g'],
    group: ['', '81%', 'a'.repeat(21)], faculty: ['', '  ', 'a,', 'a,a', 'a'.repeat(121), ['a', 'b']], type: ['', 'NINGUNA', 'INTRINSECA,x', 'INTRINSECA,INTRINSECA'],
    subjectId: ['', '0', '1,1', list(101)], ungroupedIds: ['', '1,1', list(31)], counts: ['', '1', 'si', ['true', 'true']], onlyCompatible: ['0', 'TRUE'], cursor: [''], scheduleId: ['0', 'x'],
    campusId: ['', '0', 'a', '1,', '1,1', '1,x', '1.5', ['1', '2'], list(101)], studyPlanId: ['', '0', '1,1', ['1', '2'], list(301)],
  };
  for (const [property, values] of Object.entries(invalid)) {
    for (const value of values) assert.deepEqual(errors({ [property]: value }), [property], `${property}=${JSON.stringify(value)}`);
  }
});

test('R014: 0003 pasa a sin registrar solo la NINGUNA que no tiene semestre', async () => {
  const db = new PGlite();
  const sql = (name) => readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
  try {
    await db.exec(await sql('0001_create_users.sql'));
    await db.exec(await sql('0002_academic_planner.sql'));
    await db.exec(`INSERT INTO study_plans (code, name, faculty) VALUES ('020', 'Sistemas', 'Ingeniería');
      INSERT INTO subjects (internal_code, name, credits) VALUES ('1', 'a', 3), ('2', 'b', 3), ('3', 'c', 3);
      INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level)
        SELECT 1, id, CASE internal_code WHEN '3' THEN 'INTRINSECA' ELSE 'NINGUNA' END,
          CASE internal_code WHEN '2' THEN 1 END FROM subjects;`);
    await db.exec(await sql('0003_offer_search.sql'));
    const rows = (await db.query(`SELECT s.internal_code AS code, ps.elective_type AS type FROM plan_subjects ps
      JOIN subjects s ON s.id = ps.subject_id ORDER BY 1`)).rows;
    assert.deepEqual(rows, [{ code: '1', type: null }, { code: '2', type: 'NINGUNA' }, { code: '3', type: 'INTRINSECA' }]);
  } finally {
    await db.close();
  }
});
