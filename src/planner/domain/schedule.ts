import { InvalidValue, NotInSchedule, RuleViolation } from './errors.js';
import type { Conflict, Evaluation, GroupOption, SlotRef, Violation } from './evaluation.js';
import { TimeSlot, type SlotTime } from './time-slot.js';

/** Tope de créditos de un horario (HOR-03). */
export const MAX_CREDITS = 21;
// Colores de quien no envía uno. La base tiene los mismos valores por defecto (migración 0002).
export const DEFAULT_GROUP_COLOR = '#3F51B5';
export const DEFAULT_BLOCK_COLOR = '#9E9E9E';

/** Grupo de la oferta con lo que las reglas necesitan saber de él. */
export interface OfferedGroup {
  groupId: number;
  subjectId: number;
  subjectName: string;
  groupCode: string;
  /** 0 significa que la oferta no los trae registrados; no cuentan para el tope (R072). */
  credits: number;
  semesterId: number;
  sessions: SlotTime[];
}

/** Grupo elegido en un horario, con el color que le puso el estudiante. */
export interface PlannedGroup extends OfferedGroup {
  color: string;
}

/** Bloque personal de un horario: trabajo, estudio, transporte. */
export interface PlannedBlock extends SlotTime {
  /** null hasta que la base le asigna uno. */
  id: number | null;
  label: string;
  color: string;
}

/** Datos para crear un bloque. Sin color, toma DEFAULT_BLOCK_COLOR. */
export type NewBlock = SlotTime & { label: string; color?: string };

/** Lo que hay que guardar después de modificar un horario. */
export type ScheduleChange =
  | { type: 'renamed'; name: string }
  | { type: 'annotated'; notes: string }
  | { type: 'groupAdded'; group: PlannedGroup }
  | { type: 'groupChanged'; subjectId: number; groupId: number }
  | { type: 'groupRecolored'; groupId: number; color: string }
  | { type: 'groupRemoved'; groupId: number }
  | { type: 'blockAdded'; block: PlannedBlock }
  | { type: 'blockUpdated'; block: PlannedBlock }
  | { type: 'blockRemoved'; blockId: number };

interface ScheduleContents {
  semesterId: number;
  /** Un horario de un semestre que ya no está activo es de solo lectura (HOR-10). */
  closed?: boolean;
  groups?: PlannedGroup[];
  blocks?: PlannedBlock[];
}

/** Franja que ocupa una sesión de un grupo o un bloque. */
interface OccupiedSlot {
  slot: TimeSlot;
  ref: SlotRef;
  /** A quién pertenece. A diferencia de `ref.id`, distingue también los bloques sin guardar, que no tienen id. */
  owner: string;
}

function required(text: string, message: string): string {
  const clean = text.trim();
  if (!clean) throw new InvalidValue(message);
  return clean;
}

/** Nombre sin espacios sobrantes. Lanza InvalidValue si queda vacío. */
export function scheduleName(name: string): string {
  return required(name, 'El nombre del horario no puede estar vacío');
}

function blockLabel(label: string): string {
  return required(label, 'La etiqueta del bloque no puede estar vacía');
}

/** Bloque personal todavía sin guardar. Lanza InvalidValue si las horas o la etiqueta no sirven. */
export function personalBlock({ label, day, startHour, endHour, color = DEFAULT_BLOCK_COLOR }: NewBlock): PlannedBlock {
  const slot = new TimeSlot({ day, startHour, endHour });
  return { id: null, label: blockLabel(label), ...slot, color };
}

/**
 * Horario de un estudiante en un semestre: sus grupos, sus bloques y las reglas que los limitan.
 *
 * Es la única forma de cambiarlos. Cada método comprueba cómo quedaría el horario antes de adoptarlo: si
 * incumple una regla lanza RuleViolation y todo sigue igual. Los cambios aceptados se acumulan en `changes`.
 *
 * Los prerrequisitos no se validan: solo se informan y nunca bloquean (RF-2.5).
 */
export class Schedule {
  readonly semesterId: number;
  readonly closed: boolean;
  private groups: PlannedGroup[];
  private blocks: PlannedBlock[];
  private readonly pending: ScheduleChange[] = [];

  constructor({ semesterId, closed = false, groups = [], blocks = [] }: ScheduleContents) {
    this.semesterId = semesterId;
    this.closed = closed;
    this.groups = [...groups];
    this.blocks = [...blocks];
  }

  /** Cambios aceptados, en orden, para que la persistencia escriba solo eso. */
  get changes(): readonly ScheduleChange[] {
    return this.pending;
  }

  /** Lanza RuleViolation si el semestre ya se cerró. Todo cambio empieza por aquí. */
  ensureOpen(): void {
    if (this.closed) {
      throw new RuleViolation('SEMESTER_CLOSED', 'El horario pertenece a un semestre cerrado y es de solo lectura');
    }
  }

  rename(name: string): void {
    this.ensureOpen();
    this.pending.push({ type: 'renamed', name: scheduleName(name) });
  }

  annotate(notes: string): void {
    this.ensureOpen();
    this.pending.push({ type: 'annotated', notes });
  }

  /**
   * Agrega un grupo si es del semestre, no se cruza con nada, no pasa el tope de créditos y su asignatura no
   * está ya en el horario (HOR-03).
   */
  addGroup(offered: OfferedGroup, color = DEFAULT_GROUP_COLOR): void {
    this.ensureOpen();
    if (this.groups.some((group) => group.groupId === offered.groupId)) {
      throw new RuleViolation('SUBJECT_ALREADY_IN_SCHEDULE', 'El grupo ya está en el horario');
    }
    const group = { ...offered, color };
    this.accept([...this.groups, group], this.blocks);
    this.pending.push({ type: 'groupAdded', group });
  }

  /**
   * Cambia el grupo de una asignatura sin quitarla: conserva su color y su lugar (R035). El grupo nuevo se
   * compara con todo menos con el que reemplaza. Elegir el que ya tenía no hace nada.
   */
  changeGroup(subjectId: number, offered: OfferedGroup): void {
    this.ensureOpen();
    const current = this.groups.find((group) => group.subjectId === subjectId);
    if (!current) throw new NotInSchedule('La asignatura no está en el horario');
    if (offered.subjectId !== subjectId) throw new InvalidValue('El grupo es de otra asignatura');
    if (offered.groupId === current.groupId) return;
    this.accept(this.replacing(current, offered), this.blocks);
    this.pending.push({ type: 'groupChanged', subjectId, groupId: offered.groupId });
  }

  /**
   * Dice de cada grupo si es el elegido, si se puede elegir o qué regla lo impide (R035, R036). Responde en el
   * mismo orden que recibe. Prueba cada uno sobre una copia, así que este horario no cambia.
   */
  optionsFor(offered: OfferedGroup[]): GroupOption[] {
    return offered.map((candidate) => {
      const { groupId } = candidate;
      const current = this.groups.find((group) => group.subjectId === candidate.subjectId);
      if (current?.groupId === groupId) return { groupId, status: 'CHOSEN', reason: null };
      const attempt = new Schedule(this.contents());
      try {
        if (current) attempt.changeGroup(candidate.subjectId, candidate);
        else attempt.addGroup(candidate);
        return { groupId, status: 'AVAILABLE', reason: null };
      } catch (error) {
        if (!(error instanceof RuleViolation)) throw error;
        return { groupId, status: 'BLOCKED', reason: error.message };
      }
    });
  }

  /** De un grupo ofertado solo se elige el color; su horario es oficial (HOR-03). */
  recolorGroup(groupId: number, color: string): void {
    this.ensureOpen();
    this.ensureGroup(groupId);
    this.groups = this.groups.map((group) => group.groupId === groupId ? { ...group, color } : group);
    this.pending.push({ type: 'groupRecolored', groupId, color });
  }

  removeGroup(groupId: number): void {
    this.ensureOpen();
    this.ensureGroup(groupId);
    this.groups = this.groups.filter((group) => group.groupId !== groupId);
    this.pending.push({ type: 'groupRemoved', groupId });
  }

  /** Agrega un bloque creado con `personalBlock`. */
  addBlock(block: PlannedBlock): void {
    this.ensureOpen();
    this.accept(this.groups, [...this.blocks, block]);
    this.pending.push({ type: 'blockAdded', block });
  }

  /** Mueve o edita un bloque personal; es lo único que se puede mover (HOR-17). */
  updateBlock(blockId: number, changes: Partial<NewBlock>): void {
    this.ensureOpen();
    const current = this.findBlock(blockId);
    const block = {
      ...current,
      label: changes.label === undefined ? current.label : blockLabel(changes.label),
      day: changes.day ?? current.day,
      startHour: changes.startHour ?? current.startHour,
      endHour: changes.endHour ?? current.endHour,
      color: changes.color ?? current.color,
    };
    this.accept(this.groups, this.blocks.map((other) => other === current ? block : other));
    this.pending.push({ type: 'blockUpdated', block });
  }

  removeBlock(blockId: number): void {
    this.ensureOpen();
    const current = this.findBlock(blockId);
    this.blocks = this.blocks.filter((block) => block !== current);
    this.pending.push({ type: 'blockRemoved', blockId });
  }

  /**
   * Revisa el horario completo y devuelve todas las violaciones a la vez, sin lanzar, para la validación sin
   * sesión (HOR-01).
   */
  evaluate(): Evaluation {
    return evaluate(this.semesterId, this.groups, this.blocks);
  }

  /** Contenido actual. Las listas son copias: agregar o quitar en ellas no afecta al horario. */
  contents(): Required<ScheduleContents> {
    return { semesterId: this.semesterId, closed: this.closed, groups: [...this.groups], blocks: [...this.blocks] };
  }

  /** Adopta estos grupos y bloques solo si no incumplen nada; de varias violaciones, lanza la primera. */
  private accept(groups: PlannedGroup[], blocks: PlannedBlock[]): void {
    const { violations: [first], conflicts } = evaluate(this.semesterId, groups, blocks);
    if (first) throw new RuleViolation(first.code, first.message, first.code === 'SCHEDULE_CONFLICT' ? conflicts : []);
    this.groups = groups;
    this.blocks = blocks;
  }

  private replacing(current: PlannedGroup, offered: OfferedGroup): PlannedGroup[] {
    return this.groups.map((group) => group === current ? { ...offered, color: current.color } : group);
  }

  private ensureGroup(groupId: number): void {
    if (!this.groups.some((group) => group.groupId === groupId)) {
      throw new NotInSchedule('El grupo no está en el horario');
    }
  }

  private findBlock(blockId: number): PlannedBlock {
    const block = this.blocks.find(({ id }) => id === blockId);
    if (!block) throw new NotInSchedule('Bloque no encontrado');
    return block;
  }
}

function occupiedSlots(groups: PlannedGroup[], blocks: PlannedBlock[]): OccupiedSlot[] {
  return [
    ...groups.flatMap((group) => group.sessions.map((session) => ({
      slot: new TimeSlot(session), owner: `g${group.groupId}`,
      ref: { kind: 'group' as const, id: group.groupId, label: `${group.subjectName} (${group.groupCode})` },
    }))),
    ...blocks.map((block, index) => ({
      slot: new TimeSlot(block), owner: `b${block.id ?? `new${index}`}`,
      ref: { kind: 'block' as const, id: block.id, label: block.label },
    })),
  ];
}

/** Cruces entre dueños distintos; las sesiones de un mismo grupo no se comparan entre sí. */
function findConflicts(groups: PlannedGroup[], blocks: PlannedBlock[]): Conflict[] {
  const occupied = occupiedSlots(groups, blocks);
  return occupied.flatMap((a, index) => occupied.slice(index + 1)
    .filter((b) => a.owner !== b.owner && a.slot.overlaps(b.slot))
    .map((b) => ({ day: a.slot.day, first: { ...a.slot, ...a.ref }, second: { ...b.slot, ...b.ref } })));
}

function describeConflict({ first, second }: Conflict): string {
  return `${first.label} (${first.startHour}-${first.endHour} h) se cruza con ${second.label} `
    + `(${second.startHour}-${second.endHour} h) el ${new TimeSlot(first).dayName}`;
}

/**
 * Todas las violaciones de un horario. El orden de las revisiones importa: `accept` informa solo la primera.
 */
function evaluate(semesterId: number, groups: PlannedGroup[], blocks: PlannedBlock[]): Evaluation {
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
  const totalCredits = groups.reduce((sum, group) => sum + group.credits, 0);
  if (totalCredits > MAX_CREDITS) {
    violations.push({ code: 'CREDIT_LIMIT_EXCEEDED',
      message: `El horario suma ${totalCredits} créditos y el máximo por semestre es ${MAX_CREDITS}` });
  }
  const conflicts = findConflicts(groups, blocks);
  if (conflicts.length > 0) {
    violations.push({ code: 'SCHEDULE_CONFLICT', message: conflicts.map(describeConflict).join('; ') });
  }
  return { valid: violations.length === 0, totalCredits, maxCredits: MAX_CREDITS, conflicts, violations };
}
