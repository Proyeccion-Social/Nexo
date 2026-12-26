import { api } from '../api/client.ts';
import type { GroupOption, Schedule, ScheduleSummary } from '../api/types.ts';
import { changeGuest, guestOptions, guestSchedule } from '../guest/guest.ts';
import type { Operation } from '../guest/operations.ts';
import { saveActivity } from './activity.ts';
import { offer } from './offer.ts';
import { session } from './session.ts';
import { createStore } from './store.ts';

const CURRENT_KEY = 'nexo.currentSchedule';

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
 * Abre el horario con el que se va a trabajar. Con sesión, el último que se usó en este navegador o el primero
 * del semestre activo; sin sesión, el de invitado. No lanza: si algo falla deja el estado en `failed`.
 */
export async function loadPlanner(): Promise<void> {
  const { user } = session.get();
  const { semester } = offer.get();
  try {
    if (!user) {
      planner.set({ status: 'ready', error: null, saved: [], schedule: semester && guestSchedule(semester) });
      return;
    }
    const saved = await api.schedules();
    const options = saved.filter(({ readOnly }) => !readOnly);
    const last = Number(localStorage.getItem(CURRENT_KEY));
    const current = options.find(({ id }) => id === last) ?? options[0];
    planner.set({ status: 'ready', error: null, saved, schedule: current ? await api.schedule(current.id) : null });
  } catch (error) {
    planner.set({ status: 'failed', error });
  }
}

/** Marca el horario que abrirá el planificador la próxima vez en este navegador. */
export function rememberSchedule(id: number): void {
  localStorage.setItem(CURRENT_KEY, String(id));
}

/** Cambia a otro horario guardado. Si no se puede abrir, lanza el motivo y sigue el actual. */
export async function openSchedule(id: number): Promise<void> {
  planner.set({ schedule: await api.schedule(id) });
  rememberSchedule(id);
}

/** Crea un horario en el semestre activo y lo deja abierto. */
export async function createSchedule(name: string, notes: string): Promise<void> {
  const { id } = await api.createSchedule(name, notes);
  rememberSchedule(id as number);
  await loadPlanner();
}

export async function renameSchedule(id: number, name: string): Promise<void> {
  await api.updateSchedule(id, { name });
  await loadPlanner();
}

/** Elimina un horario. Si era el abierto, se abre otro. */
export async function deleteSchedule(id: number): Promise<void> {
  await api.deleteSchedule(id);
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
export function send(operation: Exclude<Operation, { type: 'setNotes' }>): Promise<boolean> {
  return enqueue(() => perform(operation));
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

/** Grupos de una materia y si cada uno se puede elegir en el horario actual. */
export function groupOptions(subjectId: number): Promise<GroupOption[]> {
  const schedule = current();
  return schedule.id === 'guest' ? guestOptions(schedule.semester, subjectId) : api.options(schedule.id, subjectId);
}

function current(): Schedule {
  const { schedule } = planner.get();
  if (!schedule) throw new Error('Crea un horario para poder agregar materias.');
  return schedule;
}

async function perform(operation: Exclude<Operation, { type: 'setNotes' }>): Promise<boolean> {
  const { id, semester, entries } = current();
  if (operation.type === 'changeGroup' && entries.some(({ group }) => group.id === operation.group.id)) return false;
  if (id === 'guest') replace(await changeGuest(semester, operation));
  else if (operation.type === 'changeActivity') await saveActivity(id, operation.change, replace);
  else replace(await changeSaved(id, operation));
  return true;
}

/** Pone el horario nuevo y actualiza su resumen en la lista, para no pedirla otra vez. */
function replace(schedule: Schedule): void {
  const { name, totalCredits, entries, blocks } = schedule;
  planner.set({ schedule, saved: planner.get().saved.map((summary) => summary.id === schedule.id
    ? { ...summary, name, totalCredits, groupCount: entries.length, blockCount: blocks.length } : summary) });
}

function changeSaved(id: number, operation: Exclude<Operation, { type: 'changeActivity' | 'setNotes' }>): Promise<Schedule> {
  switch (operation.type) {
    case 'addGroup': return api.addGroup(id, operation.group.id, operation.color);
    case 'changeGroup': return api.changeGroup(id, operation.subjectId, operation.group.id);
    case 'recolorGroup': return api.recolorGroup(id, operation.groupId, operation.color);
    case 'removeGroup': return api.removeGroup(id, operation.groupId);
    case 'updateBlock': return api.updateBlock(id, operation.blockId, operation.changes);
  }
}
