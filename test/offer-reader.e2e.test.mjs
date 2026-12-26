// El lector de los PDF de horarios toma cada dato de su columna (R169, D193). Corre sin pdfplumber: las páginas se escriben
// aquí, palabra por palabra, con las posiciones que trae el PDF oficial. Los nombres son inventados.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { extractionFailure } from '../dist/offer/extractor.js';
import { runPython } from '../dist/offer/python-process.js';

let folder;
before(async () => { folder = await mkdtemp(join(tmpdir(), 'nexo-horarios-')); });
after(() => rm(folder, { recursive: true, force: true }));

const STARTS = [38, 72, 298, 365, 398, 469, 596, 724];
const TITLES = [['Cod.', 41], ['Espacio', 74], ['Academico', 110], ['Dia', 300], ['Hora', 367], ['Sede', 400], ['Edificio', 471], ['Salon', 598], ['Docente', 726]];

/** Palabras de un renglón. Cada texto va en su columna, y '' deja la suya vacía. */
const cells = (...texts) => texts.flatMap((text, column) =>
  text.split(' ').filter(Boolean).map((word, index) => ({ text: word, x0: STARTS[column] + index * 9 })));
const heading = (text) => text.split(' ').map((word, index) => ({ text: word, x0: 30 + index * 40 }));
const titles = TITLES.map(([text, x0]) => ({ text, x0 }));
/** Página con estos renglones. Las palabras de uno pueden diferir en décimas de altura, como en el PDF. */
const page = (...lines) => lines.flatMap((line, row) => line.map((word, index) => ({ ...word, top: 40 + row * 9 + (index % 2) * 0.4 })));

async function read(...pages) {
  const [input, output] = [join(folder, 'paginas.json'), join(folder, 'data.json')];
  await rm(output, { force: true });
  await writeFile(input, JSON.stringify(pages));
  await runPython('../test/support/schedule_pages.py', [input, '--out', output]);
  return JSON.parse(await readFile(output, 'utf8'));
}

const START = [heading('FACULTAD FACULTAD DE PRUEBAS'), heading('PROYECTO CURRICULAR CARRERA DE PRUEBA'), heading('ESPACIO ACADEMICO MATERIA DE PRUEBA'),
  heading('GRP. 020-81'), heading('INSCRITOS 30'), titles];
const CLASS = ['7001', 'MATERIA DE PRUEBA'];
const [SEDE, EDIFICIO] = ['CALLE 40', 'SABIO CALDAS'];
const place = ({ sede, edificio, salon }) => [sede, edificio, salon];

test('R169: cada dato sale de su columna, aunque el salón o el docente ocupen varios renglones', async () => {
  const [subject, ...others] = await read(page(...START,
    cells(...CLASS, 'LUNES', '6-7', SEDE, EDIFICIO, 'LABORATORIO DE', 'ANA MARIA DEL'),
    cells('', '', '', '', '', '', 'INSTRUMENTACION', 'PRADO FICTICIA'),
    cells('', '', '', '', '', '', 'ELECTRONICA', ''),
    cells(...CLASS, 'SABADO', '14-15', 'EDIFICIO CRISANTO', 'EDIFICIO CRISANTO', 'AULA 809', ''),
    cells('', '', '', '', 'LUQUE', 'LUQUE', '', '')));
  assert.equal(others.length, 0);
  assert.deepEqual([subject.codigo, subject.nombre, subject.facultad, subject.carrera, subject.carrera_codigo],
    ['7001', 'MATERIA DE PRUEBA', 'Pruebas', 'CARRERA DE PRUEBA', '020']);
  assert.deepEqual(subject.grupos, [{ grupo: '020-81', inscritos: 30, docente: 'ANA MARIA DEL PRADO FICTICIA', horarios: [
    { dia: 'LUNES', horaInicio: 6, horaFin: 7, sede: SEDE, edificio: EDIFICIO, salon: 'LABORATORIO DE INSTRUMENTACION ELECTRONICA' },
    { dia: 'SABADO', horaInicio: 14, horaFin: 15, sede: 'EDIFICIO CRISANTO LUQUE', edificio: 'EDIFICIO CRISANTO LUQUE', salon: 'AULA 809' },
  ] }]);
});

test('R169: una clase por asignar, un docente vacío y una «?» donde va la «Ñ»', async () => {
  const [{ grupos: [group] }] = await read(page(...START,
    cells(...CLASS, 'MARTES', '8-9', 'POR ASIGNAR', 'POR ASIGNAR', 'POR ASIGNAR', ''),
    cells(...CLASS, 'JUEVES', '8-9', SEDE, EDIFICIO, '', '')));
  assert.equal(group.docente, 'POR ASIGNAR');
  assert.deepEqual(group.horarios.map(place), [Array(3).fill('POR ASIGNAR'), [SEDE, EDIFICIO, 'POR ASIGNAR']]);
  const [{ grupos: [named] }] = await read(page(...START, cells(...CLASS, 'MARTES', '8-9', SEDE, 'EDIFICIO NI?OS', 'AULA 1', 'LUZ PE?A')));
  assert.deepEqual([named.docente, named.horarios[0].edificio], ['LUZ PEÑA', 'EDIFICIO NIÑOS']);
});

test('R169: una fila que sigue en otra página queda completa, y un encabezado la termina', async () => {
  const [{ grupos }] = await read(
    page(...START, cells(...CLASS, 'LUNES', '6-7', SEDE, EDIFICIO, 'SALA DE', 'LUZ')),
    page(titles, cells('', '', '', '', '', '', 'INFORMATICA 501', 'FICTICIA'), heading('GRP. 020-82'), heading('INSCRITOS 12'), titles,
      cells(...CLASS, 'LUNES', '8-9', SEDE, EDIFICIO, 'AULA 2', 'RAUL INVENTADO')));
  assert.deepEqual(grupos.map((group) => [group.grupo, group.docente, group.horarios.length, group.horarios[0].salon]),
    [['020-81', 'LUZ FICTICIA', 1, 'SALA DE INFORMATICA 501'], ['020-82', 'RAUL INVENTADO', 1, 'AULA 2']]);
});

test('R169: el nombre largo de una materia y un edificio que se llama Facultad no se confunden con otra cosa', async () => {
  const [subject] = await read(page(heading('FACULTAD FACULTAD DE PRUEBAS'), heading('PROYECTO CURRICULAR CARRERA DE PRUEBA'),
    heading('ESPACIO ACADEMICO TALLER DE'), heading('PRUEBAS LARGAS'), heading('GRP. 020-81'), heading('INSCRITOS 30'), titles,
    cells('7001', 'TALLER DE', 'LUNES', '6-7', SEDE, 'ANTIGUA', 'AULA 1', 'LUZ FICTICIA'),
    cells('', 'PRUEBAS LARGAS', '', '', '', 'FACULTAD DE PRUEBAS', '', '')));
  assert.equal(subject.nombre, 'TALLER DE PRUEBAS LARGAS');
  assert.deepEqual(place(subject.grupos[0].horarios[0]), [SEDE, 'ANTIGUA FACULTAD DE PRUEBAS', 'AULA 1']);
});

test('R169: un PDF sin los títulos de esas columnas no entrega nada y explica qué hacer', async () => {
  const row = cells(...CLASS, 'LUNES', '6-7', SEDE, EDIFICIO, 'AULA 1', 'LUZ FICTICIA');
  const partial = titles.filter(({ text }) => text !== 'Edificio');
  const failures = await Promise.allSettled([page(...START.slice(0, -1), row), page(...START.slice(0, -1), partial, row), page(heading('Otro documento'))]
    .map(async (words, index) => {
      const input = join(folder, `sin-titulos-${index}.json`);
      await writeFile(input, JSON.stringify([words]));
      await runPython('../test/support/schedule_pages.py', [input, '--out', join(folder, `sin-titulos-${index}-data.json`)]);
    }));
  for (const [index, { reason }] of failures.entries()) {
    assert.equal(extractionFailure(reason).message, 'El PDF no trae las columnas de sede, edificio, salón y docente. Descarga otra vez el horario oficial.');
    await assert.rejects(readFile(join(folder, `sin-titulos-${index}-data.json`)), { code: 'ENOENT' });
  }
  assert.match(extractionFailure(Object.assign(new Error('otra cosa'), { code: 1 })).message, /^No se pudo procesar el PDF/);
});
