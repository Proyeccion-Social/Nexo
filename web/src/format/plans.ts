import type { PlanCaseKind, PlanField, PlanPreview, PlanRef, PlansImported, PlansPreview, PlanTotals } from '../api/types.ts';
import { plural } from './text.ts';

/** Topes de una carga: cada archivo, todos juntos y cuántos. La API también los comprueba. */
export const MAX_PLAN_BYTES = 1024 * 1024;
export const MAX_PLANS_BYTES = 4 * MAX_PLAN_BYTES;
export const MAX_PLAN_FILES = 200;

export const PLAN_FIELDS: Record<PlanField, string> = {
  snies: 'SNIES', credits: 'Créditos', level: 'Semestre', type: 'Tipo', prerequisites: 'Prerrequisitos',
};

const TYPES: Record<string, string> = {
  NINGUNA: 'obligatoria', INTRINSECA: 'electiva intrínseca', EXTRINSECA: 'electiva extrínseca', PROPEDEUTICA: 'propedéutica',
};

/** Títulos de los casos, en el orden en que se muestran. */
export const PLAN_CASES: [PlanCaseKind, string][] = [
  ['NAME', 'Nombres que no se parecen'],
  ['ZEROS', 'Códigos que solo cambian en los ceros'],
  ['DUPLICATE', 'Asignaturas que salen dos veces'],
  ['CREDITS', 'Créditos que no coinciden'],
  ['PREREQUISITE_ZEROS', 'Prerrequisitos que solo cambian en los ceros'],
  ['SELF', 'Asignaturas que se exigen a sí mismas'],
  ['CYCLE', 'Prerrequisitos en círculo'],
  ['LEAVING', 'Asignaturas que el archivo no trae'],
];

/** Valor de un dato del plan, para mostrar el cambio. */
export function planValue(field: PlanField, value: string | number | string[] | null): string {
  if (value === null) return 'sin dato';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'ninguno';
  return field === 'type' ? TYPES[value] : String(value);
}

/** «020 · Ingeniería de Sistemas, plan 335»; sin número, la carrera completa. */
export const planName = ({ code, name, number }: PlanRef): string => `${code} · ${name}${number === null ? '' : `, plan ${number}`}`;

/**
 * Carrera y número que dice el nombre de un archivo, para mostrarlos al elegirlo. null si no los dice y hay que pedirlos.
 * La API vuelve a leerlos del nombre, y lo que decida es lo que vale.
 */
export function planInFileName(name: string): { code: string; number: number } | null {
  const [, code, number] = /^plan-([0-9a-z]{1,10})-([1-9]\d{0,8})\.csv$/i.exec(name) ?? [];
  return code ? { code: code.toUpperCase(), number: Number(number) } : null;
}

/** «3 asignaturas entran al plan. 1 asignatura cambia.» */
export function planSummary({ added, changed, removed, unchanged }: PlanTotals): string {
  const parts = [
    added > 0 && `${plural(added, 'asignatura')} ${added === 1 ? 'entra' : 'entran'} al plan`,
    changed > 0 && `${plural(changed, 'asignatura')} ${changed === 1 ? 'cambia' : 'cambian'}`,
    removed > 0 && `${plural(removed, 'asignatura')} ${removed === 1 ? 'sale' : 'salen'} del plan`,
    unchanged > 0 && `${plural(unchanged, 'asignatura')} sin cambios`,
  ].filter(Boolean);
  return parts.length ? `${parts.join('. ')}.` : 'No hay asignaturas para cargar.';
}

/** Si aplicar ese archivo cambiaría algo. */
export const changesPlan = ({ plan, totals }: PlanPreview): boolean =>
  Boolean(plan?.isNew) || totals.added + totals.changed + totals.removed > 0;

/** Resumen de una revisión de varios archivos. */
export function plansSummary({ plans, ready }: PlansPreview): string {
  const failed = plans.filter(({ errors }) => errors.length > 0).length;
  const same = plans.length - failed - ready;
  const cases = plans.reduce((sum, plan) => sum + plan.cases.length, 0);
  const parts = [
    ready > 0 && `${plural(ready, 'plan', 'planes')} con cambios`,
    same > 0 && `${plural(same, 'plan', 'planes')} sin cambios`,
    failed > 0 && `${plural(failed, 'archivo')} con errores, que no se ${failed === 1 ? 'cargará' : 'cargarán'}`,
    cases > 0 && `${plural(cases, 'caso')} con sugerencia, que puedes cambiar`,
  ].filter(Boolean);
  return `${parts.join('. ')}.`;
}

/** Aviso de lo que quedó guardado. Cuenta solo los planes que cambiaron, como el botón de aplicar. */
export function importSummary({ plans, skipped }: PlansImported): string {
  const sum = (field: 'added' | 'changed' | 'removed') => plans.reduce((total, plan) => total + plan[field], 0);
  const updated = plans.filter(({ added, changed, removed }) => added + changed + removed > 0);
  // Un plan nuevo puede quedar sin asignaturas, si se eligió no cargar ninguna.
  const [first, ...others] = updated.length > 0 ? updated : plans;
  const title = others.length === 0 ? `Plan ${first.plan.number} de ${first.plan.name} actualizado` : `${others.length + 1} planes actualizados`;
  const counts = [plural(sum('added'), 'asignatura agregada', 'asignaturas agregadas'), `${sum('changed')} con cambios`,
    plural(sum('removed'), 'retirada')];
  return `${title}: ${counts[0]}, ${counts[1]} y ${counts[2]}.${skipped > 0 ? ` ${plural(skipped, 'archivo')} con errores sin cargar.` : ''}`;
}
