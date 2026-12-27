import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activities, activityOf, crossingText } from '../../src/format/activity.ts';
import { parseCreditLines, parseCredits } from '../../src/format/credits.ts';
import { classLines, groupParts, hoursSummary, teachersOf } from '../../src/format/groupCard.ts';
import { calendarItems, meetings, sessionText } from '../../src/format/items.ts';
import { groupGhosts } from '../../src/views/schedule/preview.ts';
import { fromHsv, PALETTE, suggestedColor, toHsv, usedColors } from '../../src/format/swatch.ts';
import { creditsText, dayLabel, electiveNote, electiveText, highlight, plural, slotSpoken, slotText } from '../../src/format/text.ts';
import { freeHours, scheduleSlots, stretches, visibleWeek } from '../../src/format/week.ts';

const slot = (day, startHour, endHour) => ({ day, startHour, endHour });

test('R042: del primer al último día ocupado, sin quitar los libres de en medio', () => {
  assert.deepEqual(visibleWeek([slot(1, 8, 10), slot(2, 8, 10), slot(5, 8, 10)]).days, [1, 2, 3, 4, 5]);
  assert.deepEqual(visibleWeek([slot(2, 8, 10), slot(4, 8, 10)]).days, [2, 3, 4]);
  assert.deepEqual(visibleWeek([slot(6, 8, 10)]).days, [6]);
  assert.deepEqual(visibleWeek([slot(7, 8, 10), slot(5, 8, 10)]).days, [5, 6, 7]);
});

test('R042: un horario vacío va de lunes a viernes y de 7 a 18', () => {
  assert.deepEqual(visibleWeek([]), { days: [1, 2, 3, 4, 5], fromHour: 7, toHour: 18 });
});

test('R042: las horas se extienden hasta lo ocupado', () => {
  const { fromHour, toHour } = visibleWeek([slot(1, 6, 8), slot(2, 20, 22)]);
  assert.deepEqual([fromHour, toHour], [6, 22]);
});

test('R042: la semana cuenta clases, bloques y los grupos que se van a mostrar', () => {
  const entries = [{ group: { sessions: [slot(2, 6, 8)] } }];
  const slots = scheduleSlots({ entries, blocks: [slot(3, 18, 20)] }, [{ sessions: [slot(5, 9, 11)] }]);
  assert.deepEqual(visibleWeek(slots), { days: [2, 3, 4, 5], fromHour: 6, toHour: 20 });
});

test('una clase se parte en los tramos que se cruzan y los que no', () => {
  const parts = (one, taken) => stretches(one, taken).map(({ startHour, endHour, crossed }) => [startHour, endHour, crossed]);
  assert.deepEqual(parts(slot(1, 8, 12), [slot(1, 9, 11)]), [[8, 9, false], [9, 11, true], [11, 12, false]]);
  assert.deepEqual(parts(slot(1, 8, 10), [slot(1, 6, 8), slot(1, 10, 12), slot(2, 8, 10)]), [[8, 10, false]]);
  assert.deepEqual(parts(slot(1, 8, 10), [slot(1, 6, 9), slot(1, 9, 20)]), [[8, 10, true]]);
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
  assert.equal(dayLabel(3), 'Mié, miércoles');
  assert.equal(plural(1, 'materia'), '1 materia');
  assert.equal(plural(0, 'materia'), '0 materias');
  assert.equal(electiveText('INTRINSECA'), 'Electiva intrínseca');
  assert.equal(electiveText('NINGUNA'), null);
});

test('R014: solo la propedéutica necesita aclararse', () => {
  assert.equal(electiveText('PROPEDEUTICA'), 'Propedéutica');
  assert.match(electiveNote('PROPEDEUTICA'), /título de tecnólogo .* ingeniería/);
  for (const type of ['INTRINSECA', 'EXTRINSECA', 'NINGUNA', null]) assert.equal(electiveNote(type), null);
});

const nbsp = (words) => words.replaceAll('_', '\u00a0');
const session = (day, startHour, endHour, campus, room) => ({ ...slot(day, startHour, endHour), campus: campus && { id: 1, name: campus }, room });

test('R036: cada clase dice su grupo, su sede y su salón, y el salón nunca se omite', () => {
  const at = (campus, room) => sessionText('Física', { code: '020-81' }, [session(1, 8, 10, campus, room)]);
  assert.deepEqual(at('Sede Ingeniería (Calle 40)', 'Aula 301'), { title: 'Física', detail: nbsp('Grupo_020-81 · Calle_40'), rooms: [nbsp('Aula_301')] });
  // Un nombre largo se puede partir entre palabras.
  assert.equal(at('Ciudadela Universitaria Bosa Porvenir', 'Laboratorio de Física 2').detail, nbsp('Grupo_020-81 · Ciudadela Universitaria Bosa Porvenir'));
  assert.deepEqual(at(null, 'Laboratorio de Física 2').rooms, [nbsp('Laboratorio de Física_2')]);
  assert.deepEqual(at(null, ''), { title: 'Física', detail: nbsp('Grupo_020-81'), rooms: [] });
});

test('R081: el salón une sus dos últimas palabras solo si la última es un número o una letra suelta', () => {
  const room = (text) => sessionText('Física', { code: '020-81' }, [session(1, 8, 10, null, text)]).rooms[0];
  assert.equal(room('SABIO CALDAS AULA 804'), nbsp('SABIO CALDAS AULA_804'));
  assert.equal(room('LABORATORIO DE MAQUINAS A'), nbsp('LABORATORIO DE MAQUINAS_A'));
  assert.equal(room('SALA 3-01B'), nbsp('SALA_3-01B'));
  assert.equal(room('LABORATORIO DE FOTOGRAMETRIA DIGITAL'), 'LABORATORIO DE FOTOGRAMETRIA DIGITAL');
});

test('R081: las clases seguidas de un grupo son una sola, y una hora libre en medio las separa', () => {
  const hours = (list) => meetings(list).map(({ day, startHour, endHour, parts }) => [day, startHour, endHour, parts.length]);
  assert.deepEqual(hours([session(3, 7, 8, null, 'B'), session(3, 6, 7, null, 'A'), session(1, 6, 8, null, 'A')]), [[1, 6, 8, 1], [3, 6, 8, 2]]);
  assert.deepEqual(hours([session(3, 6, 7, null, 'A'), session(3, 8, 9, null, 'A')]), [[3, 6, 7, 1], [3, 8, 9, 1]]);
  assert.deepEqual(hours([session(3, 6, 7, null, 'A'), session(4, 7, 8, null, 'A')]), [[3, 6, 7, 1], [4, 7, 8, 1]]);
  const items = calendarItems({ entries: [{ subject: { id: 5, name: 'Física' }, color: '#CFB9FF', group: { code: '020-81', sessions: [session(3, 6, 7, null, 'A'), session(3, 7, 8, null, 'B')] } }], blocks: [] });
  assert.deepEqual(items.map(({ title, day, startHour, endHour, rooms }) => [title, day, startHour, endHour, rooms]), [['Física', 3, 6, 8, ['6:00 A', '7:00 B']]]);
});

test('R081: si el salón cambia, cada hora dice el suyo; si cambia la sede, también', () => {
  const [C40, LUQUE] = ['Sede Ingeniería (Calle 40)', 'Edificio Crisanto Luque'];
  const text = (...places) => { const { detail, rooms } = sessionText('Física', { code: '020-81' }, places.map(([campus, room], index) => session(1, 6 + index, 7 + index, campus, room))); return [detail, rooms]; };
  assert.deepEqual(text([C40, 'AULA 804'], [C40, 'AULA 804']), [nbsp('Grupo_020-81 · Calle_40'), [nbsp('AULA_804')]]);
  assert.deepEqual(text([C40, 'AULA 804'], [C40, 'AULA 804'], [C40, 'AULA 805']), [nbsp('Grupo_020-81 · Calle_40'), [nbsp('6:00 AULA_804'), nbsp('8:00 AULA_805')]]);
  assert.deepEqual(text([C40, 'SABIO CALDAS AULA 804'], [null, 'POR ASIGNAR']), [nbsp('Grupo_020-81 · Calle_40'), [nbsp('6:00 SABIO CALDAS AULA_804'), '7:00 POR ASIGNAR']]);
  assert.deepEqual(text([C40, 'AULA 804'], [LUQUE, 'AULA 804']), [nbsp('Grupo_020-81'), [nbsp('6:00 Calle_40, AULA_804'), nbsp('7:00 Crisanto Luque, AULA_804')]]);
  // Una sede que Nexo no conoce la dice el salón: no se puede leer como si fuera de la otra.
  assert.deepEqual(text([C40, 'AULA 804'], [null, 'CALLE 42 AULA 101']), [nbsp('Grupo_020-81'), [nbsp('6:00 Calle_40, AULA_804'), nbsp('7:00 CALLE 42 AULA_101')]]);
  assert.deepEqual(text([C40, ''], [C40, 'AULA 1']), [nbsp('Grupo_020-81 · Calle_40'), ['6:00 Sin salón', nbsp('7:00 AULA_1')]]);
  assert.deepEqual(text([null, 'POR ASIGNAR'], [null, 'POR ASIGNAR']), [nbsp('Grupo_020-81'), ['POR ASIGNAR']]);
});

test('R036, R081: la vista previa junta las clases seguidas, y un tramo que se cruza va aparte con lo de sus horas', () => {
  const group = { code: '020-81', sessions: [session(1, 6, 8, null, 'A'), session(1, 8, 10, null, 'B')] };
  const ghosts = (blocked, taken) => groupGhosts({ subject: { id: 5, name: 'Física' }, group, color: '#CFB9FF', blocked }, taken)
    .map(({ startHour, endHour, crossed, rooms, note }) => [startHour, endHour, crossed, rooms, note]);
  assert.deepEqual(ghosts(false, []), [[6, 10, false, ['6:00 A', '8:00 B'], undefined]]);
  assert.deepEqual(ghosts(true, [slot(1, 9, 12)]), [[6, 9, false, ['6:00 A', '8:00 B'], undefined], [9, 10, true, ['B'], undefined]]);
  assert.deepEqual(ghosts(true, [slot(1, 6, 7)]), [[6, 7, true, ['A'], undefined], [7, 10, false, ['7:00 A', '8:00 B'], undefined]]);
  assert.deepEqual(ghosts(true, []), [[6, 10, false, ['6:00 A', '8:00 B'], 'No se puede']]);
});

test('R036: la tarjeta de un grupo dice una vez el docente y la sede, y una línea por clase con su salón', () => {
  const sessions = [session(3, 8, 10, 'Sede Macarena A', 'Salón 2'), session(1, 8, 10, 'Sede Macarena A', 'Salón 1'), session(5, 14, 16, 'Edificio Calle 34', 'Lab 9')];
  const line = (day, startHour, endHour, room) => ({ day, startHour, endHour, room });
  assert.deepEqual(groupParts({ teacher: 'Ana', sessions: [...sessions, sessions[0]] }), [{ teacher: 'Ana', places: [
    { campus: 'Sede Macarena A', classes: [line(1, 8, 10, 'Salón 1'), line(3, 8, 10, 'Salón 2')] },
    { campus: 'Edificio Calle 34', classes: [line(5, 14, 16, 'Lab 9')] }] }]);
  assert.deepEqual(groupParts({ teacher: 'Ana', sessions: [] }), []);
  // Si la oferta llega a traer un docente por clase, cada uno va con lo suyo.
  const shared = { teacher: 'Ana', sessions: [sessions[1], { ...sessions[0], teacher: 'Luis' }] };
  assert.deepEqual(groupParts(shared).map(({ teacher, places }) => [teacher, places[0].classes.length]), [['Ana', 1], ['Luis', 1]]);
  assert.equal(teachersOf(shared), 'Ana y Luis');
});

test('las horas iguales se dicen juntas, y la tabla suma el lugar de cada una', () => {
  assert.deepEqual(hoursSummary([slot(3, 8, 10), slot(1, 8, 10), slot(5, 14, 16), slot(4, 8, 10)]), ['Lun, Mié y Jue 8:00 a 10:00', 'Vie 14:00 a 16:00']);
  assert.deepEqual(classLines([session(1, 8, 10, 'Sede Macarena A', 'Salón 1'), session(3, 8, 10, 'Sede Macarena A', 'Salón 1'), session(4, 8, 10, null, '')]),
    ['Lun y Mié 8:00 a 10:00 · Macarena A, Salón 1', 'Jue 8:00 a 10:00 · Sin salón']);
});

test('R162: los bloques con el mismo nombre y color son una sola actividad', () => {
  const block = (id, label, color, day, startHour) => ({ id, label, color, day, startHour, endHour: startHour + 2 });
  const blocks = [block(4, 'Gimnasio', '#CFB9FF', 3, 6), block(2, 'Gimnasio', '#cfb9ff', 5, 6), block(3, 'Trabajo', '#CFB9FF', 1, 14), block(5, 'Gimnasio', '#E8E8E8', 2, 6)];
  assert.deepEqual(activities(blocks).map(({ key, label, blocks: own }) => [key, label, own.map(({ id }) => id)]),
    [['a3', 'Trabajo', [3]], ['a5', 'Gimnasio', [5]], ['a2', 'Gimnasio', [4, 2]]]);
  assert.equal(activityOf(blocks, blocks[0]).key, 'a2');
});

test('R162: un cruce dice con qué', () => {
  assert.equal(crossingText({ ...slot(1, 8, 10), kind: 'group', id: 1, label: 'Física (020-81)' }), 'Se cruza con Física (020-81), de 8:00 a 10:00.');
  assert.equal(crossingText('own'), 'Se cruza con otra hora de este mismo bloque.');
});

test('R160: un color propio va y vuelve entre el selector y su código', () => {
  for (const color of ['#000000', '#FFFFFF', '#8751FF', '#CDFF8E', '#808080', '#FF0000', '#FF0001', '#123456', ...PALETTE.map(({ color }) => color)]) assert.equal(fromHsv(toHsv(color)), color);
  assert.deepEqual(toHsv('#FF0000'), { hue: 0, saturation: 1, brightness: 1 });
});

test('R160, R170: los colores en uso dicen quién los usa, también una materia sin grupo, y se propone uno libre', () => {
  const entries = [{ color: '#CFB9FF', subject: { name: 'Física' } }];
  const blocks = [{ id: 1, color: '#cfb9ff', label: 'Trabajo' }, { id: 2, color: '#cfb9ff', label: 'Trabajo' }];
  const ungrouped = [{ color: PALETTE[1].color, subject: { name: 'Química' } }];
  assert.deepEqual([...usedColors({ entries, ungrouped, blocks })], [['#CFB9FF', ['Física', 'Trabajo']], [PALETTE[1].color, ['Química']]]);
  assert.equal(suggestedColor({ entries, ungrouped: [], blocks }), PALETTE[1].color);
  assert.equal(suggestedColor({ entries, ungrouped, blocks }), PALETTE[2].color);
  assert.equal(suggestedColor({ entries: [], ungrouped: [], blocks: [] }), PALETTE[0].color);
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
