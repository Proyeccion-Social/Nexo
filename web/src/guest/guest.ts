import { api, ApiError, type GuestPlan } from '../api/client.ts';
import type { Block, Credits, Entry, Group, GroupOption, Schedule, Semester, Ungrouped } from '../api/types.ts';
import { GUEST_MAX_CREDITS } from './limits.ts';
import { changedBlocks, type Content, type Operation } from './operations.ts';

const GUEST_KEY = 'nexo.guest';

/** Horario de invitado, tal como se guarda en el navegador. */
export interface GuestData {
  semesterId: number;
  notes: string;
  entries: Entry[];
  ungrouped: Ungrouped[];
  blocks: Block[];
  /** Id del próximo bloque: en el navegador no hay una base que lo asigne. */
  nextId: number;
  version: number;
}
/** Lo que pudo guardar una versión anterior, que no conocía las materias sin grupo (D230). */
type SavedGuest = Omit<GuestData, 'entries' | 'ungrouped' | 'version'> & Partial<Pick<GuestData, 'ungrouped' | 'version'>> & {
  entries: (Omit<Entry, 'position'> & Partial<Entry>)[];
};

/** Horario guardado, o uno vacío si no hay, si está dañado o si es de otro semestre. */
export function readGuest(semester: Pick<Semester, 'id'>): GuestData {
  try {
    const data = JSON.parse(localStorage.getItem(GUEST_KEY) ?? 'null') as SavedGuest | null;
    if (data?.semesterId === semester.id && Array.isArray(data.entries) && Array.isArray(data.blocks)) {
      return { ...data, entries: data.entries.map((entry, index) => ({ ...entry, position: entry.position ?? index })),
        ungrouped: data.ungrouped ?? [], version: data.version ?? 0 };
    }
  } catch { /* dañado: se empieza de nuevo */ }
  return { semesterId: semester.id, notes: '', entries: [], ungrouped: [], blocks: [], nextId: 1, version: 0 };
}

/** Si hay algo que valga la pena pasar a una cuenta: una materia, un bloque o una nota. */
export function hasGuestSchedule(semester: Semester): boolean {
  const { entries, ungrouped, blocks, notes } = readGuest(semester);
  return entries.length + ungrouped.length + blocks.length > 0 || notes.trim() !== '';
}

/** Borra el horario que ya se guardó en otra parte. Si en otra pestaña cambió después de leer `saved`, no toca nada. */
export function clearGuest(saved: GuestData): void {
  // Se comparan ya leídos: a uno guardado por una versión anterior, leerlo le completa datos.
  if (JSON.stringify(readGuest({ id: saved.semesterId })) === JSON.stringify(saved)) localStorage.removeItem(GUEST_KEY);
}

const creditsOf = (list: { subject: { credits: number } }[]): number => list.reduce((sum, { subject }) => sum + subject.credits, 0);

/**
 * Horario de invitado con la forma de uno guardado, para que las vistas no los distingan (D040). `status` es el estado de sus
 * créditos si el servidor ya lo dijo.
 */
export function guestSchedule(semester: Semester, data = readGuest(semester), status: Credits['status'] = null): Schedule {
  const { notes, version, entries, ungrouped, blocks } = data;
  return {
    id: 'guest', name: 'Horario de invitado', notes, semester, readOnly: false, version, maxCredits: GUEST_MAX_CREDITS,
    totalCredits: creditsOf(entries), credits: { status, ungroupedSubjects: ungrouped.length, ungroupedCredits: creditsOf(ungrouped) },
    entries, ungrouped, blocks,
  };
}

/** Un horario como lo espera la API para revisarlo. */
export const planOf = ({ entries, ungrouped, blocks }: Content): GuestPlan => ({
  groupIds: entries.map(({ groupId }) => groupId),
  subjectIds: ungrouped.map(({ subject }) => subject.id),
  blocks: blocks.map(({ label, day, startHour, endHour }) => ({ label, day, startHour, endHour })),
});

/** Grupos de una materia y si cada uno se puede elegir. Lo decide el servidor. */
export function guestOptions(semester: Semester, subjectId: number, campusIds: number[] = []): Promise<GroupOption[]> {
  return api.guestOptions(subjectId, planOf(readGuest(semester)), campusIds);
}

/**
 * Aplica un cambio y lo guarda. Si el servidor lo rechaza, lanza su mensaje y no guarda nada. El estado de los créditos solo
 * viene si hizo falta preguntarle.
 */
export async function changeGuest(semester: Semester, operation: Operation): Promise<Schedule> {
  const before = readGuest(semester);
  if (operation.type === 'restore' && operation.version !== before.version) {
    throw new ApiError(409, { code: 'SCHEDULE_CHANGED', message: 'El horario cambió en otra ventana' });
  }
  const changed = applied(before, operation);
  const same = JSON.stringify(changed) === JSON.stringify(before);
  const next = same || operation.type === 'setNotes' ? changed : { ...changed, version: before.version + 1 };
  let status: Credits['status'] = null;
  if (needsValidation(operation)) {
    const { violations: [first], credits } = await api.validate(planOf(next));
    if (first) throw new ApiError(409, first);
    ({ status } = credits);
  }
  localStorage.setItem(GUEST_KEY, JSON.stringify(next));
  return guestSchedule(semester, next, status);
}

/** Quitar, sacar del calendario, cambiar colores y escribir notas no puede incumplir ninguna regla: funciona sin conexión. */
function needsValidation(operation: Operation): boolean {
  if (operation.type === 'updateBlock') {
    const { day, startHour, endHour } = operation.changes;
    return day !== undefined || startHour !== undefined || endHour !== undefined;
  }
  if (operation.type === 'changeActivity') return operation.change.create.length > 0;
  return ['addGroup', 'addSubject', 'changeGroup', 'restore'].includes(operation.type);
}

const byPosition = <T extends { position: number }>(list: T[]): T[] => [...list].sort((a, b) => a.position - b.position);

function applied(data: GuestData, operation: Operation): GuestData {
  const { entries, ungrouped } = data;
  const nextPosition = Math.max(-1, ...[...entries, ...ungrouped].map(({ position }) => position)) + 1;
  switch (operation.type) {
    case 'addGroup': {
      const { subject, color } = operation;
      const group = plainGroup(operation.group);
      return { ...data, entries: [...entries, { groupId: group.id, color, position: nextPosition, subject, group }] };
    }
    case 'addSubject':
      return { ...data, ungrouped: [...ungrouped, { color: operation.color, position: nextPosition, subject: operation.subject }] };
    case 'changeGroup': {
      const group = plainGroup(operation.group);
      const waiting = ungrouped.find(({ subject }) => subject.id === operation.subjectId);
      if (waiting) {
        return { ...data, entries: byPosition([...entries, { ...waiting, groupId: group.id, group }]), ungrouped: ungrouped.filter((one) => one !== waiting) };
      }
      return { ...data, entries: entries.map((entry) => (entry.subject.id === operation.subjectId ? { ...entry, groupId: group.id, group } : entry)) };
    }
    case 'releaseGroup': {
      const entry = entries.find(({ subject }) => subject.id === operation.subjectId);
      if (!entry) return data;
      const { color, position, subject } = entry;
      return { ...data, entries: entries.filter((one) => one !== entry), ungrouped: byPosition([...ungrouped, { color, position, subject }]) };
    }
    case 'recolorSubject': {
      const recolored = <T extends Ungrouped>(list: T[]): T[] =>
        list.map((one) => (one.subject.id === operation.subjectId ? { ...one, color: operation.color } : one));
      return { ...data, entries: recolored(entries), ungrouped: recolored(ungrouped) };
    }
    case 'removeSubject': {
      const others = <T extends Ungrouped>(list: T[]): T[] => list.filter(({ subject }) => subject.id !== operation.subjectId);
      return { ...data, entries: others(entries), ungrouped: others(ungrouped) };
    }
    case 'updateBlock':
      return { ...data, blocks: data.blocks.map((block) =>
        block.id === operation.blockId ? { ...block, ...operation.changes } : block) };
    case 'changeActivity': {
      let { nextId } = data;
      const blocks = changedBlocks(data.blocks, operation.change).map((block) => ({ ...block, id: block.id ?? nextId++ }));
      return { ...data, blocks, nextId };
    }
    case 'restore':
      return { ...data, ...operation.content };
    case 'setNotes':
      return { ...data, notes: operation.notes };
  }
}

/** Ni el estado de un grupo ni sus reportes se guardan: dependen del momento. */
function plainGroup({ id, code, teacher, semesterId, sessions, project }: Group): Group {
  return { id, code, teacher, semesterId, sessions, ...(project && { project }) };
}
