import type { PlanChanges, PlanField, StudyPlan } from '../api/types.ts';
import { plural } from './text.ts';

/** Tamaño máximo del CSV que acepta la API. */
export const MAX_PLAN_BYTES = 1024 * 1024;

export const PLAN_FIELDS: Record<PlanField, string> = {
  snies: 'SNIES', credits: 'Créditos', level: 'Semestre', type: 'Tipo', prerequisites: 'Prerrequisitos',
};

const TYPES: Record<string, string> = { NINGUNA: 'obligatoria', INTRINSECA: 'electiva intrínseca', EXTRINSECA: 'electiva extrínseca' };

/** Valor de un dato del plan, para mostrar el cambio. */
export function planValue(field: PlanField, value: string | number | string[] | null): string {
  if (value === null) return 'sin dato';
  if (Array.isArray(value)) return value.join(', ');
  return field === 'type' ? TYPES[value] : String(value);
}

/** «020 · Ingeniería de Sistemas»; la versión antigua se distingue. */
export const planName = ({ code, name, version }: Pick<StudyPlan, 'code' | 'name' | 'version'>): string =>
  `${code} · ${name}${version === 'ANTIGUO' ? ' (pensum antiguo)' : ''}`;

/** Resumen de la vista previa. */
export function planSummary({ added, changed, creditConflicts, unchanged, untouched }: PlanChanges): string {
  const parts = [
    added.length > 0 && `${plural(added.length, 'asignatura')} ${added.length === 1 ? 'entra' : 'entran'} al plan`,
    changed.length > 0 && `${plural(changed.length, 'asignatura')} ${changed.length === 1 ? 'cambia' : 'cambian'}`,
    creditConflicts.length > 0 && `${plural(creditConflicts.length, 'asignatura')} con créditos distintos`,
    unchanged > 0 && `${plural(unchanged, 'asignatura')} sin cambios`,
    untouched > 0 && `${plural(untouched, 'asignatura')} del plan que el archivo no nombra: se ${untouched === 1 ? 'conserva' : 'conservan'}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join('. ')}.` : 'El archivo no tiene asignaturas que se puedan leer.';
}
