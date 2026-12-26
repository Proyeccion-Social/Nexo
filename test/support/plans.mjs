// Plan y oferta ficticios: ningún código, nombre ni crédito corresponde a la universidad.
import { readFile } from 'node:fs/promises';
import { place } from './offer.mjs';

export const FICTITIOUS_PLAN = 'F99';
export const fictitiousCsv = () => readFile(new URL('../fixtures/plan-ficticio.csv', import.meta.url), 'utf8');

const NAMES = ['UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE'];

/** Salida del extractor con un grupo sin cruces por cada materia del CSV ficticio, sin créditos ni semestre. */
export const fictitiousOffer = (career = FICTITIOUS_PLAN) => NAMES.map((name, index) => ({
  codigo: `099000${index + 1}`, nombre: `MATERIA FICTICIA ${name}`, facultad: 'Pruebas',
  carrera: 'PROYECTO FICTICIO', carrera_codigo: career,
  grupos: [{ grupo: `${career}-1`, docente: 'DOCENTE FICTICIO', horarios: [
    { dia: ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'LUNES'][index], horaInicio: index < 6 ? 8 : 14,
      horaFin: index < 6 ? 10 : 16, ...place() }] }],
}));

/** El nombre dice a qué plan va: el 1 de la carrera ficticia. */
export const PLAN_FILE = `plan-${FICTITIOUS_PLAN}-1.csv`;

/**
 * Formulario de la vista previa; con `token`, el de la confirmación.
 *
 * @param files el contenido de `PLAN_FILE`, o una lista de `[nombre, contenido]`.
 */
export function planForm(files, { token, targets, choices, detail } = {}) {
  const form = new FormData();
  if (token) form.set('token', token);
  if (detail !== undefined) form.set('detail', String(detail));
  for (const [name, value] of Object.entries({ targets, choices })) {
    if (value !== undefined) form.set(name, typeof value === 'string' ? value : JSON.stringify(value));
  }
  const list = typeof files === 'string' || Buffer.isBuffer(files) ? [[PLAN_FILE, files]] : files;
  for (const [name, content] of list) form.append('files', new Blob([content]), name);
  return form;
}
