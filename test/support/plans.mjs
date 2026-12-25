// Plan y oferta ficticios: ningún código, nombre ni crédito corresponde a la universidad.
import { readFile } from 'node:fs/promises';

export const FICTITIOUS_PLAN = 'F99';
export const fictitiousCsv = () => readFile(new URL('../fixtures/plan-ficticio.csv', import.meta.url), 'utf8');

const NAMES = ['UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE'];

/** Salida del extractor con un grupo sin cruces por cada materia del CSV ficticio, sin créditos ni semestre. */
export const fictitiousOffer = (career = FICTITIOUS_PLAN) => NAMES.map((name, index) => ({
  codigo: `099000${index + 1}`, nombre: `MATERIA FICTICIA ${name}`, facultad: 'Pruebas',
  carrera: 'PROYECTO FICTICIO', carrera_codigo: career,
  grupos: [{ grupo: `${career}-1`, docente: 'DOCENTE FICTICIO', horarios: [
    { dia: ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'LUNES'][index], horaInicio: index < 6 ? 8 : 14,
      horaFin: index < 6 ? 10 : 16, ubicacion: 'POR ASIGNAR' }] }],
}));

/** Formulario de la vista previa; con `token`, el de la confirmación. */
export function planForm(csv, { planCode = FICTITIOUS_PLAN, version = 'NUEVO', token, decisions } = {}) {
  const form = new FormData();
  form.set('planCode', planCode);
  form.set('version', version);
  if (token) form.set('token', token);
  if (decisions) form.set('decisions', JSON.stringify(decisions));
  if (csv !== null) form.append('file', new Blob([csv]), 'plan-ficticio.csv');
  return form;
}
