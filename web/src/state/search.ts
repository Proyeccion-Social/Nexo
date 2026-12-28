import { api, ApiError, type Compared, type Search } from '../api/client.ts';
import type { Campus, GroupCount, OfferedSubject, Schedule, StudyPlan } from '../api/types.ts';
import { readCareer, rememberCareer, type CareerPlan } from './career.ts';
import { offer } from './offer.ts';
import { comparedPlan, planner } from './planner.ts';
import { session } from './session.ts';
import { createStore } from './store.ts';
import { visit } from './visit.ts';

/** Una búsqueda sin texto ni filtros. */
export const NO_FILTERS: Search = { q: '', campusIds: [], studyPlanIds: [], fits: false, days: [], bands: [], types: [], teacher: '', group: '', faculties: [] };

/** Si algún filtro descarta grupos, y no solo materias. */
export const filtersGroups = ({ campusIds, fits, days, bands, teacher, group, faculties }: Search): boolean =>
  fits || group !== '' || teacher.trim() !== '' || [campusIds, days, bands, faculties].some((list) => list.length > 0);

interface SearchState extends Search {
  /** Mientras busca, `results` conserva los de antes. */
  status: 'loading' | 'ready' | 'failed';
  /** Las que se han cargado. */
  results: OfferedSubject[];
  /** Sube cuando la lista empieza de nuevo. Al cargar más o al actualizar las cantidades no cambia. */
  round: number;
  /** Texto con el que se encontraron. Mientras se escribe, `q` ya es otro. */
  searched: string;
  /** Cuántas materias y cuántos grupos se encontraron, aunque se muestren menos. */
  total: number;
  groups: number;
  /** Lo que hay que enviar para cargar más; null si ya están todas. */
  next: string | null;
  more: 'idle' | 'loading' | 'failed';
  /** Sedes que se desmarcaron solas porque ningún plan elegido tiene clases en ellas. Se vacía con el siguiente cambio. */
  dropped: Campus[];
  /** El tipo se desmarcó solo, porque se quitó el último plan. */
  droppedTypes: boolean;
  /** Hay que preguntar «¿Qué estudias?» (R182). */
  asking: boolean;
}

/**
 * Filtros y resultados de la búsqueda. Cambiar un filtro no busca por sí solo: de eso se encarga el
 * planificador.
 */
export const search = createStore<SearchState>({ ...NO_FILTERS, status: 'loading', results: [], round: 0, searched: '', total: 0, groups: 0, next: null, more: 'idle',
  dropped: [], droppedTypes: false, asking: false });

/** Solo los filtros, sin los resultados. */
export function filtersOf({ q, campusIds, studyPlanIds, fits, days, bands, types, teacher, group, faculties }: Search): Search {
  return { q, campusIds, studyPlanIds, fits, days, bands, types, teacher, group, faculties };
}

/**
 * Cuántos grupos tiene cada materia del horario y cuántos sirven. Va aparte de `search` para que «Mis materias» no se dibuje otra vez con
 * cada letra que se escribe. Mientras una no se conozca, no está.
 */
export const ownCounts = createStore<{ counts: ReadonlyMap<number, GroupCount> }>({ counts: new Map() });
/**
 * Los de una materia del horario. Una recién agregada trae ya los de la búsqueda: se dicen desde el primer momento, sin dibujar la
 * lista otra vez, y la respuesta los pone al día.
 */
export const ownCount = (id: number): GroupCount | null => ownCounts.get().counts.get(id) ?? search.get().results.find((subject) => subject.id === id)?.counts ?? null;
const ownIds = (): number[] => {
  const { schedule } = planner.get();
  return schedule ? [...schedule.entries, ...schedule.ungrouped].map(({ subject }) => subject.id) : [];
};

// Número de la última búsqueda enviada. Lo que responda una anterior se descarta.
let asked = 0;
/**
 * Lo que decide si un grupo cabe en un horario: sus materias, sus grupos y las horas de sus bloques. Con un color o un nombre
 * distinto es la misma clave, y no hay nada que volver a contar.
 */
export function countingKey(schedule: Schedule | null): string {
  if (!schedule) return '';
  const { id, maxCredits, entries, ungrouped, blocks } = schedule;
  return JSON.stringify([id, maxCredits, entries.map(({ group }) => group.id), ungrouped.map(({ subject }) => subject.id),
    blocks.map(({ day, startHour, endHour }) => [day, startHour, endHour])]);
}
/** El horario con el que se contaron los grupos. Si cambia mientras responde, hay que contar otra vez. */
const scheduleKey = (): string => countingKey(planner.get().schedule);
/** Las que la API acepta contar en una sola solicitud. */
const MAX_COUNTED = 500;
/** Las que la API entrega como máximo en una página. */
const MAX_PAGE = 50;

async function countGroups(compared: Compared, ids: number[]): Promise<Map<number, GroupCount>> {
  const parts = Array.from({ length: Math.ceil(ids.length / MAX_COUNTED) }, (_, index) => ids.slice(index * MAX_COUNTED, (index + 1) * MAX_COUNTED));
  const answers = await Promise.all(parts.map((part) => api.selectable(compared, part)));
  return new Map(answers.flat().map(({ subjectId, total, selectable, blockedBy }) => [subjectId, { total, selectable, blockedBy }]));
}

/** Cuenta solo las materias del horario, cuando no van en la petición de la lista. No lanza. */
export async function countOwn(): Promise<void> {
  const ids = ownIds();
  if (!ids.length) return;
  const key = scheduleKey();
  const counts = await countGroups(comparedPlan(), ids).catch(() => null);
  if (scheduleKey() === key) ownCounts.set({ counts: counts ?? new Map() });
}

/** Una página con las cantidades de cada materia. Un horario sin nada no se puede comparar al buscar, así que se cuentan aparte. */
async function page(filters: Search, cursor: string | null, limit?: number) {
  const compared = comparedPlan();
  const found = await api.searchSubjects(filters, { compared, cursor, limit });
  if (found.items.every(({ counts }) => counts)) return found;
  const counts = filtersGroups(filters) ? await countGroups(compared, found.items.map(({ id }) => id)) : null;
  return { ...found, items: found.items.map((item) => (
    { ...item, counts: counts ? counts.get(item.id) ?? null : { total: item.groups.length, selectable: item.groups.length, blockedBy: null } })) };
}

/** Busca desde el comienzo con los filtros actuales. No lanza: si falla deja el estado en `failed`. */
export async function runSearch(): Promise<void> {
  const turn = ++asked;
  const before = scheduleKey();
  const filters = filtersOf(search.get());
  search.set({ status: 'loading', more: 'idle' });
  const outcome = await page(filters, null).then(
    ({ items, totals, nextCursor }) => ({ status: 'ready' as const, results: items, total: totals.subjects, groups: totals.groups, next: nextCursor }),
    () => ({ status: 'failed' as const, results: [], total: 0, groups: 0, next: null }));
  // Una respuesta que llega tarde no reemplaza a la de una búsqueda más nueva.
  if (turn !== asked) return;
  search.set({ ...outcome, searched: filters.q.trim(), round: search.get().round + 1 });
  if (scheduleKey() !== before) void followSchedule();
}

/** Carga la página siguiente, si la hay. No lanza: si falla, lo que ya estaba se conserva y se puede reintentar. */
export async function loadMore(): Promise<void> {
  const { status, next, more } = search.get();
  if (status !== 'ready' || !next || more === 'loading') return;
  const turn = asked;
  const before = scheduleKey();
  search.set({ more: 'loading' });
  try {
    const { items, totals, nextCursor } = await page(filtersOf(search.get()), next);
    // Si entre tanto se puso al día la lista, esta página se pidió desde donde iba antes.
    if (turn !== asked || search.get().next !== next) return;
    const { results } = search.get();
    const known = new Set(results.map(({ id }) => id));
    search.set({ more: 'idle', next: nextCursor, total: totals.subjects, groups: totals.groups, results: [...results, ...items.filter(({ id }) => !known.has(id))] });
    if (scheduleKey() !== before) void followSchedule();
  } catch (error) {
    if (turn !== asked) return;
    // El cursor dejó de valer, por ejemplo porque se actualizó el servidor: solo queda empezar de nuevo.
    if (error instanceof ApiError && error.status === 400) await runSearch();
    else search.set({ more: 'failed' });
  }
}

/**
 * Pone la lista al día cuando cambia el horario, sin llevarla al comienzo (D237, D239). Con «que quepan en mi horario» cambia
 * qué materias salen, y se vuelve a pedir todo lo cargado; si no, basta con las cantidades. No lanza.
 */
export async function followSchedule(): Promise<void> {
  const { status, fits, results } = search.get();
  if (status !== 'ready' || fits) {
    // Cuántos grupos tiene una materia no depende del horario; cuántos sirven solo se dice de las que no tienen grupo.
    if (planner.get().schedule?.ungrouped.length || ownIds().some((id) => !ownCounts.get().counts.has(id))) void countOwn();
    if (status === 'loading') return runSearch();
    return status === 'failed' ? undefined : reload(results.length);
  }
  const own = ownIds();
  const turn = asked;
  const key = scheduleKey();
  // Las del horario van de primeras en la misma petición (D253).
  const counts = await countGroups(comparedPlan(), [...new Set([...own, ...results.map(({ id }) => id)])]).catch(() => null);
  if (scheduleKey() !== key) return;
  ownCounts.set({ counts: counts ?? new Map() });
  if (turn !== asked) return;
  search.set({ results: search.get().results.map((subject) => {
    // Las que se cargaron entre tanto ya traen las suyas.
    if (counts && !counts.has(subject.id)) return subject;
    // Si no se pudo preguntar no se dice ninguna: las de antes ya no son ciertas.
    const next = counts?.get(subject.id) ?? null;
    // El mismo objeto si no cambió nada, para que su ficha no se dibuje otra vez.
    return JSON.stringify(next) === JSON.stringify(subject.counts) ? subject : { ...subject, counts: next };
  }) });
}

/** Vuelve a pedir las primeras `count` materias y las reemplaza de una vez. */
async function reload(count: number): Promise<void> {
  const turn = ++asked;
  const key = scheduleKey();
  const filters = filtersOf(search.get());
  const results: OfferedSubject[] = [];
  try {
    let found = await page(filters, null, MAX_PAGE);
    results.push(...found.items);
    while (found.nextCursor && results.length < count && turn === asked) {
      found = await page(filters, found.nextCursor, MAX_PAGE);
      results.push(...found.items);
    }
    if (turn !== asked) return;
    search.set({ results, next: found.nextCursor, total: found.totals.subjects, groups: found.totals.groups, more: 'idle' });
    if (scheduleKey() !== key) void followSchedule();
  } catch {
    // Mostrar las de antes sería decir que caben.
    if (turn === asked) search.set({ status: 'failed', results: [], total: 0, groups: 0, next: null });
  }
}

/** Filtro rápido de los grupos de una materia. Vacío es «sin filtrar». */
export type GroupFilter = Pick<Search, 'days' | 'campusIds' | 'teacher'>;

/** Ids de los grupos de una materia que cumplen el filtro, con las mismas reglas de la búsqueda (D238). */
export async function matchingGroups(subjectId: number, filter: GroupFilter): Promise<number[]> {
  const { items } = await api.searchSubjects(filter, { subjectIds: [subjectId] });
  return items.flatMap(({ groups }) => groups.map(({ id }) => id));
}

/** Sedes que ofrece el filtro según los planes marcados. */
export interface CampusChoices {
  campuses: Campus[];
  /** Planes marcados. */
  chosen: StudyPlan[];
  /** De los marcados, los que no tienen sedes conocidas. Si son todos, `campuses` trae todas las sedes. */
  unknown: StudyPlan[];
}

/** Junta las sedes de los planes marcados, que dice el servidor. Sin planes, o si no se conoce ninguna, son todas. */
export function campusChoices(campuses: Campus[], plans: StudyPlan[], studyPlanIds: number[]): CampusChoices {
  const chosen = plans.filter(({ id }) => studyPlanIds.includes(id));
  const known = new Set(chosen.flatMap(({ campusIds }) => campusIds));
  return {
    chosen, unknown: chosen.filter(({ campusIds }) => campusIds.length === 0),
    campuses: known.size ? campuses.filter(({ id }) => known.has(id)) : campuses,
  };
}

const SAID: Pick<SearchState, 'dropped' | 'droppedTypes'> = { dropped: [], droppedTypes: false };

/** Cambia cualquier filtro, menos los planes. Cierra los avisos de lo que se había quitado. */
export function filterBy(changes: Partial<Omit<Search, 'studyPlanIds'>>): void {
  search.set({ ...SAID, ...changes });
}

/** Deja unos planes marcados y desmarca lo que ya no puede ir con ellos, sin callarlo: queda en `dropped` y `droppedTypes`. */
function applyPlans(studyPlanIds: number[]): void {
  const { campuses, plans } = offer.get();
  const offered = new Set(campusChoices(campuses, plans, studyPlanIds).campuses.map(({ id }) => id));
  const { campusIds, types } = search.get();
  const untyped = studyPlanIds.length === 0 && types.length > 0;
  search.set({ studyPlanIds, campusIds: campusIds.filter((id) => offered.has(id)), types: untyped ? [] : types, droppedTypes: untyped,
    dropped: campuses.filter(({ id }) => campusIds.includes(id) && !offered.has(id)) });
}

/** Cambia los planes porque la persona lo pidió. Sin cuenta, el navegador los recuerda. */
export function filterByPlan(studyPlanIds: number[]): void {
  applyPlans(studyPlanIds);
  search.set({ asking: false });
  rememberCareer({ asked: true, ...(!session.get().user && { plans: codesOf(studyPlanIds) }) });
}

const codesOf = (studyPlanIds: number[]): CareerPlan[] =>
  offer.get().plans.filter(({ id }) => studyPlanIds.includes(id)).map(({ code, number }) => ({ code, number }));

/** Quita todos los filtros. Lo escrito en el campo se conserva. */
export function clearFilters(): void {
  if (search.get().studyPlanIds.length) filterByPlan([]);
  search.set({ ...NO_FILTERS, ...SAID, q: search.get().q });
}

/** Reemplaza todos los filtros por los que trae la dirección (R176). El navegador no los recuerda como la carrera propia. */
export function applySearch(filters: Search): void {
  search.set({ ...filters, ...SAID });
  // También la dirección puede traer una sede que no es de la carrera.
  if (filters.studyPlanIds.length) {
    applyPlans(filters.studyPlanIds);
    search.set({ asking: false });
  }
}

/** Cuentas a las que ya se les puso su carrera. Si la quitan, no se vuelve a poner hasta que recarguen. */
const placed = new Set<string>();

// Termina la visita: no queda nada para la siguiente persona, y lo que venga en camino se descarta.
visit.subscribe(() => {
  asked++;
  placed.clear();
  ownCounts.set({ counts: new Map() });
  search.set({ ...NO_FILTERS, ...SAID, status: 'loading', results: [], searched: '', total: 0, groups: 0, next: null, more: 'idle', asking: false });
});

/**
 * Filtra por la carrera que se conoce, la de la cuenta o la que recuerda el navegador, salvo que ya haya otra elegida. Si no se
 * conoce ninguna y no se ha preguntado, pide preguntarla (D240). No lanza.
 *
 * @param given la búsqueda viene de la dirección: se deja como está, aunque no tenga carrera.
 */
export async function placeCareer(given: boolean): Promise<void> {
  const { user } = session.get();
  const owner = user?.id ?? '';
  if (placed.has(owner)) return;
  placed.add(owner);
  const { plans, asked: answered } = readCareer();
  // Si no se puede consultar la cuenta, no se pregunta: podría tener una.
  const saved = user ? await api.myStudyPlan().catch(() => 'unknown' as const) : { studyPlan: null };
  if ((session.get().user?.id ?? '') !== owner) return;
  const known = saved === 'unknown' ? [] : saved.studyPlan ? [saved.studyPlan.id]
    : offer.get().plans.filter(({ code, number }) => plans.some((plan) => plan.code === code && plan.number === number)).map(({ id }) => id);
  if (search.get().studyPlanIds.length) return;
  if (known.length && !given) applyPlans(known);
  search.set({ asking: known.length === 0 && saved !== 'unknown' && !answered });
}

/**
 * Responde «¿Qué estudias?»: filtra por esa carrera y, con cuenta, la guarda en ella. Lanza el motivo si no se pudo guardar; el
 * filtro queda puesto igual.
 *
 * @returns si quedó guardada en la cuenta. Es falso sin cuenta, o si la cuenta ya tenía una: esa no se cambia aquí.
 */
export async function answerCareer(studyPlanId: number): Promise<boolean> {
  filterByPlan([studyPlanId]);
  if (!session.get().user) return false;
  // Pudo elegirla en otro equipo, y cambiarla quitaría las materias aprobadas que no son del plan nuevo.
  if ((await api.myStudyPlan()).studyPlan) return false;
  await api.chooseStudyPlan(studyPlanId);
  return true;
}

/** «Ahora no»: no se vuelve a preguntar en este navegador. */
export function skipCareer(): void {
  search.set({ asking: false });
  rememberCareer({ asked: true });
}
