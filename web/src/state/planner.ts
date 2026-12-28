import { api, ApiError, type Compared, type GuestPlan } from '../api/client.ts';
import type { Contents, Entry, Group, GroupOption, Schedule, ScheduleSummary, Subject } from '../api/types.ts';
import { changeGuest, guestOptions, guestSchedule, planOf } from '../guest/guest.ts';
import { changedBlocks, type ActivityChange, type Content, type Operation } from '../guest/operations.ts';
import { forgetHistory, history, record, stepsOf } from './history.ts';
import { offer } from './offer.ts';
import { CURRENT_KEY, session } from './session.ts';
import { createStore } from './store.ts';

interface Planner {
  status: 'loading' | 'ready' | 'failed';
  /** Motivo, si el estado es `failed`. */
  error: unknown;
  /** null si el estudiante aún no tiene horarios en el semestre, o si no hay semestre activo. */
  schedule: Schedule | null;
  /** Horarios guardados del estudiante, incluidos los de semestres anteriores. */
  saved: ScheduleSummary[];
}

/** Horario que se está armando. Se reemplaza completo con cada cambio aceptado (D040). */
export const planner = createStore<Planner>({ status: 'loading', error: null, schedule: null, saved: [] });

/** Horarios del semestre activo; los demás son de solo lectura. */
export const editable = ({ saved }: Planner): ScheduleSummary[] => saved.filter(({ readOnly }) => !readOnly);

/**
 * Abre el horario con el que se va a trabajar. Con sesión, el que se pide en `wanted`; si no se puede abrir aquí, porque no
 * existe, es de otra persona o de otro semestre, el último que se usó en este navegador o el primero del semestre activo. Sin
 * sesión, el de invitado. No lanza: si algo falla deja el estado en `failed`.
 */
export function loadPlanner(wanted?: number): Promise<void> {
  // Espera a los cambios que van en camino: si no, podría traer el horario sin ellos.
  return enqueue(async () => {
    const { user } = session.get();
    const { semester } = offer.get();
    try {
      if (!user) {
        planner.set({ status: 'ready', error: null, saved: [], schedule: semester && guestSchedule(semester) });
        void askCredits();
        return;
      }
      const saved = await api.schedules();
      const options = saved.filter(({ readOnly }) => !readOnly);
      const last = Number(localStorage.getItem(CURRENT_KEY));
      const current = options.find(({ id }) => id === wanted) ?? options.find(({ id }) => id === last) ?? options[0];
      const schedule = current ? await api.schedule(current.id) : null;
      // Si salió mientras llegaba, no puede quedar guardado cuál tenía: `endSession` ya limpió (R186).
      if (session.get().user?.id !== user.id) return;
      planner.set({ status: 'ready', error: null, saved, schedule });
      if (current) rememberSchedule(current.id);
    } catch (error) {
      if (session.get().user?.id !== user?.id) return;
      planner.set({ status: 'failed', error });
    }
  });
}

/**
 * Pregunta el estado de los créditos de un invitado y lo pone en el horario. No lanza: sin conexión, el contador se queda con
 * los números (D230).
 */
async function askCredits(): Promise<void> {
  const { schedule } = planner.get();
  if (schedule?.id !== 'guest' || !schedule.entries.length) return;
  const { status } = await api.validate(planOf(schedule)).then(({ credits }) => credits, () => ({ status: null }));
  const now = planner.get().schedule;
  if (now?.id === 'guest' && now.version === schedule.version) planner.set({ schedule: { ...now, credits: { ...now.credits, status } } });
}

/** Marca el horario que abrirá el planificador la próxima vez en este navegador. */
export function rememberSchedule(id: number): void {
  localStorage.setItem(CURRENT_KEY, String(id));
}

/**
 * Cambia a otro horario guardado. Si no se puede abrir, lanza el motivo y sigue el actual.
 *
 * @param apply cómo se pasa de uno a otro cuando ya llegó: con un fundido, por ejemplo.
 */
export function openSchedule(id: number, apply: (change: () => void) => void | Promise<void> = (change) => change()): Promise<void> {
  // Un cambio pendiente es del horario que se deja: se guarda antes de abrir el otro.
  const owner = session.get().user?.id;
  return enqueue(async () => {
    const schedule = await api.schedule(id);
    // Como en `loadPlanner`: pudo salir mientras llegaba.
    if (session.get().user?.id !== owner) return;
    await apply(() => planner.set({ schedule }));
    rememberSchedule(id);
  });
}

/**
 * Dos horarios del semestre activo y la lista para elegir otros. No cambia el que está abierto. Lanza el motivo si alguno no existe,
 * es de otra persona o de otro semestre, o si son el mismo.
 */
export function schedulesToCompare(first: number, second: number): Promise<{ saved: ScheduleSummary[]; pair: [Schedule, Schedule] }> {
  // Un cambio pendiente se guarda antes de leerlos.
  return enqueue(async () => {
    const saved = (await api.schedules()).filter(({ readOnly }) => !readOnly);
    if (first === second || [first, second].some((id) => !saved.some((one) => one.id === id))) throw new Error('No encontramos esos dos horarios entre los de este semestre.');
    return { saved, pair: await Promise.all([api.schedule(first), api.schedule(second)]) };
  });
}

/** Crea un horario en el semestre activo y lo deja abierto. */
export async function createSchedule(name: string, notes: string): Promise<void> {
  const { id } = await api.createSchedule(name, notes);
  await loadPlanner(id as number);
}

/** Copia un horario con todo lo que tiene y deja abierta la copia. Espera a los cambios que van en camino. */
export async function duplicateSchedule(id: number): Promise<void> {
  const copy = await enqueue(() => api.duplicateSchedule(id));
  await loadPlanner(copy.id as number);
}

export async function renameSchedule(id: number, name: string): Promise<void> {
  await api.updateSchedule(id, { name });
  await loadPlanner();
}

/** Elimina un horario. Si era el abierto, se abre otro. */
export async function deleteSchedule(id: number): Promise<void> {
  await api.deleteSchedule(id);
  forgetHistory(id);
  await loadPlanner();
}

// Último cambio enviado. El siguiente espera a que termine, bien o mal.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Único punto de salida de los cambios del horario (D040). Van uno tras otro. Si uno se rechaza, lanza el
 * motivo y el horario no cambia.
 *
 * @returns false si el horario ya estaba así cuando le tocó el turno, y entonces no se envió nada.
 */
export function send(operation: Change): Promise<boolean> {
  return enqueue(() => perform(operation));
}
/** Un cambio que se puede deshacer. */
type Change = Exclude<Operation, { type: 'setNotes' | 'restore' }>;

/** Deshace el último cambio hecho aquí. Lanza el motivo si el servidor lo rechaza, y entonces el horario no cambia. */
export const undo = (): Promise<boolean> => enqueue(() => step('undo'));
/** Vuelve a hacer el último que se deshizo. */
export const redo = (): Promise<boolean> => enqueue(() => step('redo'));

/** @returns false si no había nada por deshacer o rehacer. */
async function step(kind: 'undo' | 'redo'): Promise<boolean> {
  const { schedule } = planner.get();
  const content = schedule && stepsOf(history.get(), schedule)[kind].at(-1);
  if (!content) return false;
  try {
    const { id, semester, version } = schedule;
    const next = id === 'guest' ? await changeGuest(semester, { type: 'restore', content, version })
      : await api.replaceContents(id, contentsOf(content, version));
    record(schedule, next, kind);
    replace(next);
    return true;
  } catch (error) {
    // Se muestra como quedó en la otra ventana. Lo que se podía deshacer ya no vale: era sobre otro contenido.
    if (hasChanged(error)) await refresh(schedule);
    throw error;
  }
}

const hasChanged = (error: unknown): boolean => error instanceof ApiError && error.code === 'SCHEDULE_CHANGED';

/** Vuelve a leer el horario abierto. */
async function refresh({ id, semester }: Schedule): Promise<Schedule> {
  const schedule = id === 'guest' ? guestSchedule(semester) : await api.schedule(id);
  replace(schedule);
  return schedule;
}

/** Un horario como lo recibe la API para reemplazarlo completo (D223). */
export function contentsOf({ entries, ungrouped, blocks }: Omit<Content, 'blocks'> & Pick<Contents, 'blocks'>, version: number): Contents {
  const subjects = [...entries, ...ungrouped.map((one) => ({ ...one, groupId: null }))].sort((a, b) => a.position - b.position)
    .map(({ subject, groupId, color }) => ({ subjectId: subject.id, groupId, color }));
  return { version, subjects, blocks: blocks.map(({ id, label, color, day, startHour, endHour }) => ({ ...(id !== undefined && { id }), label, color, day, startHour, endHour })) };
}

function enqueue<Result>(work: () => Promise<Result>): Promise<Result> {
  const change = queue.then(work);
  queue = change.catch(() => {});
  return change;
}

/**
 * Guarda las notas de un horario, que pudo dejar de ser el que está abierto mientras se escribían. Con `leaving`, la
 * solicitud termina aunque se cierre la página.
 */
export function sendNotes(id: Schedule['id'], notes: string, leaving = false): Promise<void> {
  return enqueue(async () => {
    const { semester } = offer.get();
    const saved = id === 'guest' ? await changeGuest(semester!, { type: 'setNotes', notes }) : await api.updateNotes(id, notes, leaving);
    // Solo cambian las notas: lo demás pudo cambiar mientras respondía.
    const { schedule } = planner.get();
    if (schedule?.id === id) planner.set({ schedule: { ...schedule, notes: saved.notes } });
  });
}

/** Un horario sin nada, para consultar la oferta cuando la cuenta todavía no tiene ninguno. */
const EMPTY: GuestPlan = { groupIds: [], subjectIds: [], blocks: [] };

/**
 * Grupos de una materia y si cada uno se puede elegir en el horario actual. Si no hay horario, como si estuviera vacío.
 *
 * @param campusIds sedes buscadas: con ellas, cada clase dice si es en una de esas.
 */
export function groupOptions(subjectId: number, campusIds: number[] = []): Promise<GroupOption[]> {
  const { schedule } = planner.get();
  if (!schedule) return api.guestOptions(subjectId, EMPTY, campusIds);
  return schedule.id === 'guest' ? guestOptions(schedule.semester, subjectId, campusIds) : api.options(schedule.id, subjectId, campusIds);
}

/** Horario con el que se compara la oferta. El de una cuenta sigue abierto un momento después de salir, y ya no se puede consultar. */
export function comparedPlan(): Compared {
  const { schedule } = planner.get();
  if (!schedule) return EMPTY;
  if (typeof schedule.id === 'number') return session.get().user ? schedule.id : EMPTY;
  return planOf(schedule);
}

/** Un grupo del horario con su carrera y si tiene un reporte abierto. El invitado no guarda lo segundo, porque cambia: se pregunta. */
export async function currentGroup({ subject, group }: Entry): Promise<Group> {
  if (group.openReport !== undefined) return group;
  return (await groupOptions(subject.id)).find(({ id }) => id === group.id) ?? group;
}

/**
 * Agrega una materia sin que la persona haya elegido grupo (D231). Si solo uno se puede elegir, entra con ese; si no, entra sin
 * grupo. Lanza el motivo si el servidor lo rechaza.
 *
 * @returns el grupo con el que quedó y cuántos se podían elegir, o null si la materia ya estaba.
 */
export function addSubject(subject: Subject, color: string): Promise<{ group: Group | null; available: number } | null> {
  // En la fila, para que la respuesta sea sobre el horario al que va a entrar.
  return enqueue(async () => {
    if (scheduleHas(current(), subject.id)) return null;
    const available = (await groupOptions(subject.id)).filter(({ status }) => status === 'AVAILABLE');
    const [group] = available;
    if (available.length === 1) await perform({ type: 'addGroup', subject, group, color });
    else await perform({ type: 'addSubject', subject, color });
    return { group: available.length === 1 ? group : null, available: available.length };
  });
}

const scheduleHas = ({ entries, ungrouped }: Schedule, subjectId: number): boolean =>
  [...entries, ...ungrouped].some(({ subject }) => subject.id === subjectId);

function current(): Schedule {
  const { schedule } = planner.get();
  if (!schedule) throw new Error('Crea un horario para poder agregar materias.');
  return schedule;
}

async function perform(operation: Change): Promise<boolean> {
  const schedule = current();
  const { id, semester, entries } = schedule;
  if (operation.type === 'changeGroup' && entries.some(({ group }) => group.id === operation.group.id)) return false;
  const after = id === 'guest' ? await changeGuest(semester, operation)
    : operation.type === 'changeActivity' ? await saveActivity(schedule, id, operation.change) : await changeSaved(id, operation);
  // Se vuelve a leer: al guardar una actividad pudo llegar lo que cambió en otra ventana.
  record(current(), after, 'change');
  replace(after);
  return true;
}

/**
 * Guarda una actividad completa en una sola petición: todos sus días o ninguno (R162). Si el horario cambió en otra ventana, lo
 * trae y lo intenta una vez más sobre lo nuevo.
 */
async function saveActivity(schedule: Schedule, id: number, change: ActivityChange, again = true): Promise<Schedule> {
  const { version, blocks } = schedule;
  try {
    return await api.replaceContents(id, contentsOf({ ...schedule, blocks: changedBlocks(blocks, change) }, version));
  } catch (error) {
    if (!again || !hasChanged(error)) throw error;
    return saveActivity(await refresh(schedule), id, change, false);
  }
}

/** Pone el horario nuevo y actualiza su resumen en la lista, para no pedirla otra vez. */
function replace(next: Schedule): void {
  const before = planner.get().schedule;
  let schedule = next;
  if (next.credits.status === null && before?.id === next.id && before.totalCredits === next.totalCredits) {
    // Con los mismos créditos, su estado es el mismo.
    schedule = { ...next, credits: { ...next.credits, status: before.credits.status } };
  }
  const { name, totalCredits, entries, blocks } = schedule;
  planner.set({ schedule, saved: planner.get().saved.map((summary) => summary.id === schedule.id
    ? { ...summary, name, totalCredits, groupCount: entries.length, blockCount: blocks.length } : summary) });
  if (schedule.credits.status === null) void askCredits();
}

function changeSaved(id: number, operation: Exclude<Change, { type: 'changeActivity' }>): Promise<Schedule> {
  switch (operation.type) {
    case 'addGroup': return api.addGroup(id, operation.group.id, operation.color);
    case 'addSubject': return api.addSubject(id, operation.subject.id, operation.color);
    case 'changeGroup': return api.changeGroup(id, operation.subjectId, operation.group.id);
    case 'releaseGroup': return api.releaseGroup(id, operation.subjectId);
    case 'recolorSubject': return api.recolorSubject(id, operation.subjectId, operation.color);
    case 'removeSubject': return api.removeSubject(id, operation.subjectId);
    case 'updateBlock': return api.updateBlock(id, operation.blockId, operation.changes);
  }
}
