import type { Band, Search, SearchType } from '../api/client.ts';
import type { Campus, GroupCount, Section, StudyPlan } from '../api/types.ts';
import { fold } from './text.ts';

/** Franjas con las horas que cubren. */
export const BANDS: { value: Band; text: string; hours: string }[] = [
  { value: 'MANANA', text: 'Mañana', hours: '6 a 12' },
  { value: 'TARDE', text: 'Tarde', hours: '12 a 18' },
  { value: 'NOCHE', text: 'Noche', hours: '18 a 22' },
];
export const TYPES: { value: SearchType; text: string }[] = [
  { value: 'OBLIGATORIA', text: 'Obligatoria' },
  { value: 'INTRINSECA', text: 'Electiva intrínseca' },
  { value: 'EXTRINSECA', text: 'Electiva extrínseca' },
  { value: 'PROPEDEUTICA', text: 'Propedéutica' },
];

/** Cuántas opciones hay puestas de los filtros que van en «Más filtros». */
export const moreCount = ({ days, bands, types, teacher, group, faculties }: Search): number =>
  days.length + bands.length + types.length + faculties.length + (teacher.trim() ? 1 : 0) + (group ? 1 : 0);
/** Cuántas opciones hay puestas en total. Lo escrito en el campo no cuenta. */
export const filterCount = (search: Search): number =>
  search.campusIds.length + search.studyPlanIds.length + (search.fits ? 1 : 0) + moreCount(search);

export const PREVIOUS_PLANS = 'De planes anteriores';

/**
 * Título de la parte de la lista donde va una materia: «Semestre 3». Lo que no tiene semestre va al final, y de último lo que ya no está
 * en el plan vigente (R177). null si la lista no se separa por semestres.
 */
export function sectionTitle({ section, outsidePlan }: { section: Section | null; outsidePlan?: boolean }): string | null {
  if (section === null) return null;
  if (outsidePlan) return PREVIOUS_PLANS;
  if (section === 'ELECTIVES') return 'Electivas';
  return section === 'UNPLACED' ? 'Sin semestre registrado' : `Semestre ${section}`;
}

/**
 * Planes vigentes entre los que hay que elegir para ver los semestres (R177). Vacía si no se filtra por una sola carrera, o si esa
 * carrera no tiene varios.
 */
export function plansToChoose(plans: StudyPlan[], studyPlanIds: number[]): StudyPlan[] {
  const career = studyPlanIds.length === 1 && plans.find(({ id }) => id === studyPlanIds[0]);
  if (!career || career.number !== null) return [];
  const current = plans.filter(({ code, number, current }) => code === career.code && number !== null && current);
  return current.length > 1 ? current.sort((a, b) => a.number! - b.number!) : [];
}

/**
 * «3 te sirven». Va debajo del total, y por eso no lo repite. Si no sirve ninguno, dice por qué. null si el horario no tiene nada
 * (`empty`): entonces sirven todos y basta con el total.
 */
export function fitText({ total, selectable, blockedBy }: GroupCount, empty = false): string | null {
  if (empty) return null;
  if (total > 1 && selectable === total) return 'Todos te sirven';
  if (selectable > 0) return `${selectable} te ${selectable === 1 ? 'sirve' : 'sirven'}`;
  const none = total === 1 ? 'No te sirve' : 'Ninguno te sirve';
  if (blockedBy === 'CREDIT_LIMIT_EXCEEDED') return `${none}: pasarías de 21 créditos`;
  if (blockedBy === 'SCHEDULE_CONFLICT') return `${none}: se cruza${total === 1 ? '' : 'n'} con tu horario`;
  return none;
}

/** Listas con las que se entiende una dirección. */
interface Lists {
  campuses: Campus[];
  plans: StudyPlan[];
}

/** «020» es la carrera completa y «020-335», uno de sus planes. No cambia al volver a cargar los datos, y el id sí podría. */
export const planCode = ({ code, number }: Pick<StudyPlan, 'code' | 'number'>): string => (number === null ? code : `${code}-${number}`);
/** «Facultad de Ingeniería» como va en la dirección: «facultad-de-ingenieria». */
const slug = (text: string): string => fold(text).replace(/[^a-z0-9ñ]+/g, '-').replace(/^-|-$/g, '');
/** Las facultades con carreras, una sola vez cada una y en el orden en que llegan. */
export const facultiesOf = (plans: StudyPlan[]): string[] => [...new Set(plans.map(({ faculty }) => faculty))];

/**
 * La búsqueda como va en la dirección, sin el signo de pregunta (R176). Solo lleva el texto y los filtros: `caben` dice que se
 * compare con el horario, pero no con cuál.
 */
export function writeSearch(search: Search, { plans }: Lists): string {
  const { q, campusIds, studyPlanIds, fits, days, bands, types, teacher, group, faculties } = search;
  const given: [string, string | string[]][] = [
    ['q', q.trim()], ['plan', plans.filter(({ id }) => studyPlanIds.includes(id)).map(planCode)], ['sede', campusIds.map(String)], ['caben', fits ? 'si' : ''],
    ['dias', days.map(String)], ['franja', bands.map((band) => band.toLowerCase())], ['tipo', types.map((type) => type.toLowerCase())],
    ['docente', teacher.trim()], ['grupo', group], ['facultad', faculties.map(slug)],
  ];
  // La coma no hace falta codificarla, y así la dirección se puede leer.
  return new URLSearchParams(given.filter(([, value]) => value.length).map(([name, value]) => [name, String(value)])).toString().replaceAll('%2C', ',');
}

/** Lo que la API admite en un campo de texto. */
export const MAX_TEXT = 100;
/** Deja en un código de grupo solo lo que puede tener: letras, números y guion. */
export const cleanGroup = (text: string): string => text.replace(/[^A-Za-z0-9-]/g, '').slice(0, 20);

/**
 * Lee la búsqueda de una dirección. Lo que no se reconoce se ignora y queda en `unknown`, como se le puede decir a la persona:
 * «plan 999». `given` es falso si la dirección no trae nada de la búsqueda.
 */
export function readSearch(address: string, { campuses, plans }: Lists): { search: Search; given: boolean; unknown: string[] } {
  const params = new URLSearchParams(address);
  const unknown: string[] = [];
  /** Los valores de una lista que existen, sin repetir y en el orden de `options`. */
  function pick<T>(name: string, label: string, options: { key: string; value: T }[]): T[] {
    const asked = new Set((params.get(name) ?? '').split(',').map((text) => text.trim().toLowerCase()).filter(Boolean));
    for (const key of asked) if (!options.some((option) => option.key.toLowerCase() === key)) unknown.push(`${label} ${key}`);
    return options.filter(({ key }) => asked.has(key.toLowerCase())).map(({ value }) => value);
  }
  const text = (name: string): string => (params.get(name) ?? '').trim().slice(0, MAX_TEXT);
  const studyPlanIds = pick('plan', 'plan', plans.map((plan) => ({ key: planCode(plan), value: plan.id })));
  const types = pick('tipo', 'tipo', TYPES.map(({ value }) => ({ key: value, value })));
  // El tipo depende del plan: sin uno no se puede aplicar.
  if (types.length && !studyPlanIds.length) unknown.push('tipo sin plan');
  const fits = text('caben');
  if (fits && fits !== 'si') unknown.push(`caben ${fits}`);
  const group = text('grupo');
  if (group !== cleanGroup(group)) unknown.push(`grupo ${group}`);
  const search: Search = {
    q: text('q'), studyPlanIds, types: studyPlanIds.length ? types : [], fits: fits === 'si', teacher: text('docente'),
    campusIds: pick('sede', 'sede', campuses.map(({ id }) => ({ key: String(id), value: id }))),
    days: pick('dias', 'día', [1, 2, 3, 4, 5, 6, 7].map((day) => ({ key: String(day), value: day }))),
    bands: pick('franja', 'franja', BANDS.map(({ value }) => ({ key: value, value }))),
    group: group === cleanGroup(group) ? group : '',
    faculties: pick('facultad', 'facultad', facultiesOf(plans).map((faculty) => ({ key: slug(faculty), value: faculty }))),
  };
  return { search, unknown, given: ['q', 'plan', 'sede', 'caben', 'dias', 'franja', 'tipo', 'docente', 'grupo', 'facultad'].some((name) => params.get(name)) };
}
