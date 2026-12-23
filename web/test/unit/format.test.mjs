import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCreditLines, parseCredits } from '../../src/format/credits.ts';
import { shortPlace } from '../../src/format/items.ts';
import { creditsText, electiveText, highlight, plural, slotSpoken, slotText } from '../../src/format/text.ts';
import { freeHours, scheduleSlots, visibleWeek } from '../../src/format/week.ts';

const slot = (day, startHour, endHour) => ({ day, startHour, endHour });

test('R042: de lunes a sábado y de 7 a 18 si nada lo cambia', () => {
  const expected = { days: [1, 2, 3, 4, 5, 6], fromHour: 7, toHour: 18 };
  assert.deepEqual(visibleWeek([]), expected);
  assert.deepEqual(visibleWeek([slot(1, 8, 10), slot(6, 16, 18)]), expected);
});

test('R042: el domingo aparece solo si se usa', () => {
  assert.deepEqual(visibleWeek([slot(7, 8, 10)]).days, [1, 2, 3, 4, 5, 6, 7]);
});

test('R042: las horas se extienden hasta lo ocupado', () => {
  const { fromHour, toHour } = visibleWeek([slot(1, 6, 8), slot(2, 20, 22)]);
  assert.deepEqual([fromHour, toHour], [6, 22]);
});

test('la semana cuenta clases, bloques y los grupos que se van a mostrar', () => {
  const entries = [{ group: { sessions: [slot(1, 6, 8)] } }];
  const slots = scheduleSlots({ entries, blocks: [slot(3, 18, 20)] }, [{ sessions: [slot(7, 9, 11)] }]);
  assert.deepEqual(visibleWeek(slots), { days: [1, 2, 3, 4, 5, 6, 7], fromHour: 6, toHour: 20 });
});

test('una hora está libre solo si nadie la usa ningún día', () => {
  const week = { days: [1, 2], fromHour: 7, toHour: 13 };
  assert.deepEqual(freeHours(week, [slot(1, 7, 9), slot(2, 10, 11)]), [9, 11, 12]);
  assert.deepEqual(freeHours(week, []), [7, 8, 9, 10, 11, 12]);
});

test('R072: cero créditos se muestra como sin registrar', () => {
  assert.equal(creditsText(0), 'Créditos sin registrar');
  assert.equal(creditsText(1), '1 crédito');
  assert.equal(creditsText(3), '3 créditos');
});

test('horas, plurales y tipos de electiva', () => {
  assert.equal(slotText(slot(3, 7, 9)), 'Mié 7:00 a 9:00');
  assert.equal(slotSpoken(slot(6, 14, 16)), 'Sábado de 14:00 a 16:00');
  assert.equal(plural(1, 'materia'), '1 materia');
  assert.equal(plural(0, 'materia'), '0 materias');
  assert.equal(electiveText('INTRINSECA'), 'Electiva intrínseca');
  assert.equal(electiveText('NINGUNA'), null);
});

test('el lugar se abrevia para el calendario', () => {
  assert.equal(shortPlace({ campus: { name: 'Sede Ingeniería (Calle 40)' }, room: 'Aula 301' }), 'Calle 40 · Aula 301');
  assert.equal(shortPlace({ campus: null, room: 'POR ASIGNAR' }), 'POR ASIGNAR');
});

test('el resaltado ignora tildes y mayúsculas y conserva el texto', () => {
  const marked = (text, query) => highlight(text, query).filter(({ hit }) => hit).map((part) => part.text);
  assert.deepEqual(marked('CÁLCULO DIFERENCIAL', 'calculo'), ['CÁLCULO']);
  assert.deepEqual(marked('Física de campos', 'campos fisica'), ['Física', 'campos']);
  assert.deepEqual(marked('Física de campos', 'de'), []);
  for (const text of ['Cálculo', 'Ca\u0301lculo', 'ﬁn de año', '<b>Álgebra</b>']) {
    assert.equal(highlight(text, 'calculo algebra').map((part) => part.text).join(''), text.normalize('NFC'));
  }
});

test('los créditos en bloque se leen por líneas y se rechazan si una no vale', () => {
  assert.deepEqual(parseCreditLines('8236,2\n 8240 ; 3 \n\n8241\t1'),
    [{ internalCode: '8236', credits: 2 }, { internalCode: '8240', credits: 3 }, { internalCode: '8241', credits: 1 }]);
  for (const text of ['', '8236', '8236,0', '8236,31', '8236,2.5', ',2', '8236,2\nmal']) assert.equal(parseCreditLines(text), null);
  assert.equal(parseCredits('30'), 30);
  for (const text of ['', '0', '31', '1.5', 'x']) assert.equal(parseCredits(text), null);
});
