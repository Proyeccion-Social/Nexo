// D012: fija el JSON que produce extractor_horarios.py. Cualquier adaptador de OfferExtractor
// (el subproceso local o la función HTTP de la feature 14) debe entregar este mismo formato.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { normalizeOffer } from '../dist/offer/offer-normalize.js';

// Extracto real de horarios_20261_Facultad_Ciencias_Salud.pdf, con los docentes anonimizados.
const sample = JSON.parse(await readFile(new URL('./fixtures/extractor-sample.json', import.meta.url), 'utf8'));

test('el JSON del extractor cumple el contrato de normalizeOffer', () => {
  for (const subject of sample) {
    assert.deepEqual(Object.keys(subject).sort(), ['carrera', 'carrera_codigo', 'codigo', 'facultad', 'grupos', 'nombre']);
    for (const group of subject.grupos) {
      assert.equal(typeof group.grupo, 'string');
      assert.equal(typeof group.docente, 'string');
      for (const hour of group.horarios) {
        assert.deepEqual(Object.keys(hour).sort(), ['dia', 'horaFin', 'horaInicio', 'ubicacion']);
        assert.ok(Number.isInteger(hour.horaInicio) && hour.horaFin > hour.horaInicio);
      }
    }
  }

  const offer = normalizeOffer(sample);
  assert.deepEqual(offer.plans.map((plan) => plan.code), ['042']);
  assert.deepEqual(offer.subjects.map((subject) => subject.code).sort(), ['26225', '26226', '26227']);

  // El grupo IMPL sin número recibe un código estable derivado de su horario.
  const again = normalizeOffer(structuredClone(sample));
  const unnumbered = offer.groups.filter((group) => /-S[0-9a-f]{6}$/.test(group.code));
  assert.equal(unnumbered.length, 1);
  assert.deepEqual(unnumbered.map((g) => g.code), again.groups.filter((g) => /-S[0-9a-f]{6}$/.test(g.code)).map((g) => g.code));

  // Las horas seguidas en el mismo salón forman una sola sesión: 042-1 de 26227 tiene martes 9–11.
  const anatomy = offer.groups.find((group) => group.subject === '26227' && group.code === '042-1');
  assert.ok(anatomy.sessions.some((s) => s.day === 2 && s.startHour === 9 && s.endHour === 11));
  assert.ok(anatomy.sessions.every((s) => s.endHour - s.startHour >= 1));

  // Una ubicación sin sede reconocible queda con sede null.
  const unknown = offer.groups.flatMap((group) => group.sessions).filter((s) => s.campus === null);
  assert.ok(unknown.length > 0);
  assert.ok(unknown.every((s) => /^POR ASIGNAR/.test(s.room ?? 'POR ASIGNAR')));
});
