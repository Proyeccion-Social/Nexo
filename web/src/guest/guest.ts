import { api, ApiError, type GuestSlots } from '../api/client.ts';
import type { Block, Entry, Group, GroupOption, Schedule, Semester } from '../api/types.ts';
import { GUEST_MAX_CREDITS } from './limits.ts';
import type { Operation } from './operations.ts';

const GUEST_KEY = 'nexo.guest';

/** Lo que se guarda en el navegador. El formato es el de siempre: no cambia con la interfaz nueva. */
export interface GuestData {
  semesterId: number;
  notes: string;
  entries: Entry[];
  blocks: Block[];
  /** Id del próximo bloque: en el navegador no hay una base que lo asigne. */
  nextId: number;
}

/** Horario guardado, o uno vacío si no hay, si está dañado o si es de otro semestre. */
export function readGuest(semester: Semester): GuestData {
  try {
    const data = JSON.parse(localStorage.getItem(GUEST_KEY) ?? 'null') as GuestData | null;
    if (data?.semesterId === semester.id && Array.isArray(data.entries) && Array.isArray(data.blocks)) return data;
  } catch { /* dañado: se empieza de nuevo */ }
  return { semesterId: semester.id, notes: '', entries: [], blocks: [], nextId: 1 };
}

/** Horario de invitado con la forma de uno guardado, para que las vistas no los distingan (D040). */
export function guestSchedule(semester: Semester, data = readGuest(semester)): Schedule {
  return {
    id: 'guest', name: 'Horario de invitado', notes: data.notes, semester, readOnly: false, maxCredits: GUEST_MAX_CREDITS,
    totalCredits: data.entries.reduce((sum, { subject }) => sum + subject.credits, 0),
    entries: data.entries, blocks: data.blocks,
  };
}

const groupIds = ({ entries }: GuestData): number[] => entries.map(({ groupId }) => groupId);
const slots = ({ blocks }: GuestData): GuestSlots =>
  blocks.map(({ label, day, startHour, endHour }) => ({ label, day, startHour, endHour }));

/** Grupos de una materia y si cada uno se puede elegir. Lo decide el servidor. */
export function guestOptions(semester: Semester, subjectId: number): Promise<GroupOption[]> {
  const data = readGuest(semester);
  return api.guestOptions(subjectId, groupIds(data), slots(data));
}

/** Aplica un cambio y lo guarda. Si el servidor lo rechaza, lanza su mensaje y no guarda nada. */
export async function changeGuest(semester: Semester, operation: Operation): Promise<Schedule> {
  const next = applied(readGuest(semester), operation);
  if (needsValidation(operation)) {
    const { violations: [first] } = await api.validate(groupIds(next), slots(next));
    if (first) throw new ApiError(409, first);
  }
  localStorage.setItem(GUEST_KEY, JSON.stringify(next));
  return guestSchedule(semester, next);
}

/** Quitar, cambiar colores y escribir notas no puede incumplir ninguna regla: funciona sin conexión. */
function needsValidation(operation: Operation): boolean {
  if (operation.type === 'updateBlock') {
    const { day, startHour, endHour } = operation.changes;
    return day !== undefined || startHour !== undefined || endHour !== undefined;
  }
  return ['addGroup', 'changeGroup', 'addBlock'].includes(operation.type);
}

function applied(data: GuestData, operation: Operation): GuestData {
  switch (operation.type) {
    case 'addGroup': {
      const { subject, color } = operation;
      const group = plainGroup(operation.group);
      return { ...data, entries: [...data.entries, { groupId: group.id, color, subject, group }] };
    }
    case 'changeGroup': {
      const group = plainGroup(operation.group);
      return { ...data, entries: data.entries.map((entry) =>
        entry.subject.id === operation.subjectId ? { ...entry, groupId: group.id, group } : entry) };
    }
    case 'recolorGroup':
      return { ...data, entries: data.entries.map((entry) =>
        entry.groupId === operation.groupId ? { ...entry, color: operation.color } : entry) };
    case 'removeGroup':
      return { ...data, entries: data.entries.filter(({ groupId }) => groupId !== operation.groupId) };
    case 'addBlock':
      return { ...data, blocks: [...data.blocks, { ...operation.block, id: data.nextId }], nextId: data.nextId + 1 };
    case 'updateBlock':
      return { ...data, blocks: data.blocks.map((block) =>
        block.id === operation.blockId ? { ...block, ...operation.changes } : block) };
    case 'removeBlock':
      return { ...data, blocks: data.blocks.filter(({ id }) => id !== operation.blockId) };
    case 'setNotes':
      return { ...data, notes: operation.notes };
  }
}

/** El estado de un grupo depende del momento: no se guarda. */
function plainGroup({ id, code, teacher, semesterId, sessions }: Group): Group {
  return { id, code, teacher, semesterId, sessions };
}
