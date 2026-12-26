/** Las listas de `data/study-plans/` que acompañan a los planes (D175, D178). Funciones puras. */
import { readTable, writeTable, type LineError } from './plan-csv.js';

export const CAREER_COLUMNS = ['codigo', 'nombre', 'facultad', 'clase', 'codigo_sga', 'repite'] as const;

export const CAREER_KINDS = ['TECNOLOGIA', 'PROFESIONAL', 'OFICINA'] as const;
/** OFICINA abre grupos pero no es una carrera: ninguno de sus planes declara créditos. */
export type CareerKind = typeof CAREER_KINDS[number];

/** Fila de `carreras.csv`, la única lista de carreras de Nexo. */
export interface Career {
  /** Con el que la universidad abre los grupos, con sus ceros a la izquierda. */
  code: string;
  name: string;
  faculty: string;
  /** null si todavía no se ha comparado con el SGA. */
  kind: CareerKind | null;
  /** Código de la misma carrera en el SGA, si es otro. */
  sgaCode: string | null;
  /** Código de la carrera a la que repite: es la misma con otro código, y no se ofrece aparte. */
  repeats: string | null;
}

/** Lee `carreras.csv`. Una fila con errores no se devuelve. */
export function parseCareers(content: Uint8Array): { careers: Career[]; errors: LineError[] } {
  const { rows, errors } = readTable(content, CAREER_COLUMNS, 'carreras');
  const careers: Career[] = [];
  const seen = new Set<string>();
  for (const { line, cell } of rows) {
    const career: Career = { code: cell('codigo'), name: cell('nombre'), faculty: cell('facultad'),
      kind: (cell('clase') || null) as CareerKind | null, sgaCode: cell('codigo_sga') || null, repeats: cell('repite') || null };
    const problem = !/^[0-9A-Z]{1,10}$/.test(career.code) ? `El código «${career.code}» no es válido.`
      : seen.has(career.code) ? `El código ${career.code} está repetido.`
        : !career.name || !career.faculty ? `A la carrera ${career.code} le falta el nombre o la facultad.`
          : career.kind && !CAREER_KINDS.includes(career.kind) ? `La clase «${career.kind}» no existe.` : null;
    if (problem) errors.push({ line, message: problem });
    else careers.push(career);
    seen.add(career.code);
  }
  return { careers, errors };
}

/** El contrario de `parseCareers`. */
export function writeCareers(careers: readonly Career[]): string {
  return writeTable(CAREER_COLUMNS, careers.map((career) => ({ codigo: career.code, nombre: career.name, facultad: career.faculty,
    clase: career.kind, codigo_sga: career.sgaCode, repite: career.repeats })));
}

const PLAN_COLUMNS = ['carrera', 'numero', 'nombre', 'vigente', 'estado', 'hasta_semestre', 'creditos_declarados', 'creditos_leidos',
  'fecha', 'detalle'] as const;

export const PLAN_STATES = ['LISTO', 'INCOMPLETO', 'NO_CUADRA', 'SIN_MATERIAS'] as const;
/**
 * - LISTO: trae sus materias. También los de una oficina, que no declaran créditos.
 * - INCOMPLETO: el SGA trae menos del 90 % de los créditos que él mismo declara. Se carga, pero nunca es vigente.
 * - NO_CUADRA: lo leído no suma lo que dice el reporte. Tiene CSV para revisarlo, y no se carga.
 * - SIN_MATERIAS: no tiene CSV.
 */
export type PlanState = typeof PLAN_STATES[number];

/** Fila de `planes.csv`: qué se sabe de cada plan, y cuáles son vigentes. */
export interface ListedPlan {
  /** Código de la carrera en Nexo. */
  career: string;
  number: number;
  name: string;
  /** Una carrera puede tener varios, uno por énfasis, o ninguno. */
  current: boolean;
  state: PlanState;
  /** Último semestre que trae un plan INCOMPLETO; null en los demás. */
  incompleteTo: number | null;
  /** null si el plan no declara un total. */
  declared: number | null;
  read: number;
  /** Día en que se guardó la página, AAAA-MM-DD. */
  savedOn: string;
  /** Por qué no cuadra; null en los demás. */
  detail: string | null;
}

/** Lee `planes.csv`. Una fila con errores no se devuelve. */
export function parsePlanList(content: Uint8Array): { plans: ListedPlan[]; errors: LineError[] } {
  const { rows, errors } = readTable(content, PLAN_COLUMNS, 'planes');
  const plans: ListedPlan[] = [];
  const seen = new Set<string>();
  for (const { line, cell } of rows) {
    const integer = (name: typeof PLAN_COLUMNS[number]) => (cell(name) ? Number(cell(name)) : null);
    const plan: ListedPlan = { career: cell('carrera'), number: Number(cell('numero')), name: cell('nombre'), current: cell('vigente') === 'SI',
      state: cell('estado') as PlanState, incompleteTo: integer('hasta_semestre'), declared: integer('creditos_declarados'),
      read: Number(cell('creditos_leidos')), savedOn: cell('fecha'), detail: cell('detalle') || null };
    const key = `${plan.career}-${plan.number}`;
    const problem = !/^[0-9A-Z]{1,10}$/.test(plan.career) || !/^[1-9]\d{0,8}$/.test(cell('numero')) ? 'La carrera o el número del plan no son válidos.'
      : seen.has(key) ? `El plan ${key} está repetido.`
        : !plan.name ? `Al plan ${key} le falta el nombre.`
          : !PLAN_STATES.includes(plan.state) ? `El estado «${plan.state}» no existe.`
            : ![plan.incompleteTo ?? 1, plan.declared ?? 1, plan.read].every(Number.isInteger) ? `El plan ${key} tiene un número que no es válido.`
              : plan.current && plan.state !== 'LISTO' ? `El plan ${key} no puede ser vigente: su estado es ${plan.state}.` : null;
    if (problem) errors.push({ line, message: problem });
    else plans.push(plan);
    seen.add(key);
  }
  return { plans, errors };
}

/** El contrario de `parsePlanList`. */
export function writePlanList(plans: readonly ListedPlan[]): string {
  return writeTable(PLAN_COLUMNS, plans.map((plan) => ({ carrera: plan.career, numero: plan.number, nombre: plan.name,
    vigente: plan.current ? 'SI' : 'NO', estado: plan.state, hasta_semestre: plan.incompleteTo, creditos_declarados: plan.declared,
    creditos_leidos: plan.read, fecha: plan.savedOn, detalle: plan.detail })));
}
