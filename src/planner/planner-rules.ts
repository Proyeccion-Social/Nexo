/**
 * Reglas académicas del planeador (RF-25, RF-29, RF-32, RF-38). Son funciones puras
 * compartidas por la validación pública y por los horarios persistidos.
 * Los prerrequisitos no se validan: su verificación es manual (RF-27).
 */
export const MAX_CREDITS = 21;
export const MAX_SCHEDULES = 5;

export type ViolationCode =
  | 'SCHEDULE_CONFLICT'
  | 'CREDIT_LIMIT_EXCEEDED'
  | 'SUBJECT_ALREADY_IN_SCHEDULE'
  | 'GROUP_NOT_IN_SEMESTER';

export interface TimeSlot {
  day: number;
  startHour: number;
  endHour: number;
}

export interface PlannedGroup {
  groupId: number;
  subjectId: number;
  subjectName: string;
  groupCode: string;
  credits: number;
  semesterId: number;
  sessions: TimeSlot[];
}

export interface PlannedBlock extends TimeSlot {
  /** Identificador del bloque; null para un bloque aún no guardado. */
  id: number | null;
  label: string;
}

export interface SlotRef {
  kind: 'group' | 'block';
  id: number | null;
  label: string;
}

export interface Conflict {
  day: number;
  first: SlotRef & TimeSlot;
  second: SlotRef & TimeSlot;
}

export interface Violation {
  code: ViolationCode;
  message: string;
}

export interface Evaluation {
  valid: boolean;
  totalCredits: number;
  maxCredits: number;
  conflicts: Conflict[];
  violations: Violation[];
}

const DAY_NAMES = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export function dayName(day: number): string {
  return DAY_NAMES[day] ?? `día ${day}`;
}

/** Intervalos semiabiertos [inicio, fin): 7-9 y 9-11 no se cruzan. */
export function overlaps(a: TimeSlot, b: TimeSlot): boolean {
  return a.day === b.day && a.startHour < b.endHour && b.startHour < a.endHour;
}

type LabeledSlot = TimeSlot & SlotRef & { owner: string };

function slotsOf(groups: PlannedGroup[], blocks: PlannedBlock[]): LabeledSlot[] {
  const slots: LabeledSlot[] = [];
  for (const group of groups) {
    for (const session of group.sessions) {
      slots.push({ ...session, kind: 'group', id: group.groupId,
        label: `${group.subjectName} (${group.groupCode})`, owner: `g${group.groupId}` });
    }
  }
  blocks.forEach((block, index) => {
    slots.push({ day: block.day, startHour: block.startHour, endHour: block.endHour, kind: 'block',
      id: block.id, label: block.label, owner: `b${block.id ?? `new${index}`}` });
  });
  return slots;
}

/** Cruces entre sesiones y bloques de dueños distintos dentro del mismo horario. */
export function findConflicts(groups: PlannedGroup[], blocks: PlannedBlock[]): Conflict[] {
  const slots = slotsOf(groups, blocks);
  const conflicts: Conflict[] = [];
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.owner === b.owner || !overlaps(a, b)) continue;
      const strip = ({ owner: _owner, ...slot }: LabeledSlot) => slot;
      conflicts.push({ day: a.day, first: strip(a), second: strip(b) });
    }
  }
  return conflicts;
}

export function totalCredits(groups: PlannedGroup[]): number {
  return groups.reduce((sum, group) => sum + group.credits, 0);
}

function describeConflict(conflict: Conflict): string {
  const { first, second } = conflict;
  return `${first.label} (${first.startHour}-${first.endHour} h) se cruza con ${second.label} `
    + `(${second.startHour}-${second.endHour} h) el ${dayName(conflict.day)}`;
}

/** Evalúa un horario completo y devuelve todas sus violaciones. */
export function evaluate(groups: PlannedGroup[], blocks: PlannedBlock[], semesterId: number): Evaluation {
  const violations: Violation[] = [];
  const seen = new Map<number, PlannedGroup>();
  for (const group of groups) {
    const previous = seen.get(group.subjectId);
    if (previous) {
      violations.push({ code: 'SUBJECT_ALREADY_IN_SCHEDULE',
        message: `${group.subjectName} ya está en el horario con el grupo ${previous.groupCode}` });
    } else {
      seen.set(group.subjectId, group);
    }
    if (group.semesterId !== semesterId) {
      violations.push({ code: 'GROUP_NOT_IN_SEMESTER',
        message: `El grupo ${group.groupCode} de ${group.subjectName} no pertenece al semestre del horario` });
    }
  }
  const credits = totalCredits(groups);
  if (credits > MAX_CREDITS) {
    violations.push({ code: 'CREDIT_LIMIT_EXCEEDED',
      message: `El horario suma ${credits} créditos y el máximo por semestre es ${MAX_CREDITS}` });
  }
  const conflicts = findConflicts(groups, blocks);
  if (conflicts.length > 0) {
    violations.push({ code: 'SCHEDULE_CONFLICT', message: conflicts.map(describeConflict).join('; ') });
  }
  return { valid: violations.length === 0, totalCredits: credits, maxCredits: MAX_CREDITS, conflicts, violations };
}
