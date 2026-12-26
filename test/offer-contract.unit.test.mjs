// D012, D193: fija el JSON que produce extractor_horarios.py. Cualquier adaptador de OfferExtractor
// (el subproceso local o la función HTTP de la feature 15) debe entregar este mismo formato.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { normalizeOffer, placeOf } from '../dist/offer/offer-normalize.js';
import { place } from './support/offer.mjs';

// Extracto real de los horarios de Ingeniería del 2025-1, con los docentes anonimizados.
const sample = JSON.parse(await readFile(new URL('./fixtures/extractor-sample.json', import.meta.url), 'utf8'));
const placed = (...columns) => { const { campus, room } = placeOf(place(...columns)); return [campus, room]; };

test('el JSON del extractor cumple el contrato de normalizeOffer', () => {
  for (const subject of sample) {
    assert.deepEqual(Object.keys(subject).sort(), ['carrera', 'carrera_codigo', 'codigo', 'facultad', 'grupos', 'nombre']);
    for (const group of subject.grupos) {
      assert.equal(typeof group.grupo, 'string');
      assert.equal(typeof group.docente, 'string');
      for (const hour of group.horarios) {
        assert.deepEqual(Object.keys(hour).sort(), ['dia', 'edificio', 'horaFin', 'horaInicio', 'salon', 'sede']);
        assert.ok(Number.isInteger(hour.horaInicio) && hour.horaFin > hour.horaInicio);
      }
    }
  }

  const offer = normalizeOffer(sample);
  assert.deepEqual(offer.plans.map((plan) => plan.code), ['025', '015', '007']);
  assert.deepEqual(offer.subjects.map((subject) => subject.code).sort(), ['136', '236', '335']);

  // El grupo IMPL sin número recibe un código estable derivado de su horario.
  const again = normalizeOffer(structuredClone(sample));
  const unnumbered = offer.groups.filter((group) => /-S[0-9a-f]{6}$/.test(group.code));
  assert.equal(unnumbered.length, 1);
  assert.deepEqual(unnumbered.map((g) => g.code), again.groups.filter((g) => /-S[0-9a-f]{6}$/.test(g.code)).map((g) => g.code));

  // Las horas seguidas en el mismo lugar forman una sola sesión.
  const [economics] = offer.groups.filter((group) => group.subject === '335' && group.code !== unnumbered[0].code);
  const hours = sample.find((subject) => subject.codigo === '335').grupos.find((group) => group.grupo === economics.code).horarios;
  assert.ok(economics.sessions.length < hours.length);
  assert.equal(economics.sessions.reduce((sum, s) => sum + s.endHour - s.startHour, 0), hours.length);

  // Sin sede solo quedan las clases por asignar y las de una sede que Nexo no conoce, que la dicen en el salón.
  const rooms = offer.groups.flatMap((group) => group.sessions).filter((s) => s.campus === null).map((s) => s.room);
  assert.ok(rooms.includes('POR ASIGNAR') && rooms.some((room) => room.startsWith('CALLE 42 ')));
  assert.ok(rooms.every((room) => room === 'POR ASIGNAR' || room.startsWith('CALLE 42 ')), rooms.join());
});

test('R169: el salón dice el edificio solo si es distinto de la sede, y nada se repite', () => {
  assert.deepEqual(placed('EDIFICIO CRISANTO LUQUE', 'EDIFICIO CRISANTO LUQUE', 'AULA 809'), ['Edificio Crisanto Luque', 'AULA 809']);
  assert.deepEqual(placed('CALLE 40', 'SABIO CALDAS', 'AULA 206'), ['Sede Ingeniería (Calle 40)', 'SABIO CALDAS AULA 206']);
  assert.deepEqual(placed('Calle  34', ' CALLE 34 ', 'AULA 1'), ['Edificio Calle 34', 'AULA 1'], 'solo cambian espacios y mayúsculas');
});

test('R169: una sede que Nexo no conoce queda escrita en el salón', () => {
  assert.deepEqual(placed('CALLE 42', 'CALLE 42', 'AULA 101'), [null, 'CALLE 42 AULA 101']);
  assert.deepEqual(placed('CALLE 42', 'TORRE NORTE', 'AULA 101'), [null, 'CALLE 42 TORRE NORTE AULA 101']);
});

test('R169: lo que está por asignar se dice una sola vez', () => {
  assert.deepEqual(placed(), [null, 'POR ASIGNAR']);
  assert.deepEqual(placed('CALLE 40', 'SABIO CALDAS'), ['Sede Ingeniería (Calle 40)', 'SABIO CALDAS POR ASIGNAR']);
  assert.deepEqual(placed('POR ASIGNAR', 'POR ASIGNAR', 'AULA 7'), [null, 'AULA 7']);
  assert.deepEqual(placed('CALLE 40', 'POR ASIGNAR', 'POR ASIGNAR'), ['Sede Ingeniería (Calle 40)', 'POR ASIGNAR']);
  assert.deepEqual(placed('', '', ''), [null, 'POR ASIGNAR']);
});

test('R169: dos horas seguidas en salones que se llaman igual, pero de sedes distintas, son dos clases', () => {
  const hours = [['CALLE 34', 6], ['EDIFICIO CRISANTO LUQUE', 7]].map(([sede, start]) => ({ dia: 'LUNES', horaInicio: start, horaFin: start + 1, ...place(sede, sede, 'AULA 101') }));
  const [group] = normalizeOffer([{ codigo: '1', nombre: 'PRUEBA', facultad: 'X', carrera: 'X', carrera_codigo: '020', grupos: [{ grupo: '020-1', docente: 'X', horarios: hours }] }]).groups;
  assert.deepEqual(group.sessions.map((s) => [s.startHour, s.endHour, s.campus]), [[6, 7, 'Edificio Calle 34'], [7, 8, 'Edificio Crisanto Luque']]);
});
