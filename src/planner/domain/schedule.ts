import { creditSummary, MAX_CREDITS, sumCredits } from './credits.js';
import { InvalidValue, NotInSchedule, RuleViolation } from './errors.js';
import type { Conflict, Evaluation, GroupCount, GroupOption, SlotRef, Violation } from './evaluation.js';
import { TimeSlot, type SlotTime } from './time-slot.js';

export { MAX_CREDITS };
/** Materias que admite un horario, con grupo o sin él. Es también lo que admite el de un visitante. */
export const MAX_SUBJECTS = 30;
// Colores de quien no envía uno. La base tiene los mismos valores por defecto (migración 0002).
export const DEFAULT_GROUP_COLOR = '#3F51B5';
export const DEFAULT_BLOCK_COLOR = '#9E9E9E';

/** Materia de la oferta con lo que las reglas necesitan saber de ella. */
export interface OfferedSubject {
  subjectId: number;
  subjectName: string;
  /** 0 significa que la oferta no los trae registrados; no cuentan para el tope (R072). */
  credits: number;
}

/** Grupo de la oferta, con los datos de su materia. */
export interface OfferedGroup extends OfferedSubject {
  groupId: number;
  groupCode: string;
  semesterId: number;
  sessions: SlotTime[];
}

/** Grupo elegido en un horario, con el color que le puso el estudiante. */
export interface PlannedGroup extends OfferedGroup {
  color: string;
}

/** Materia de un horario sin grupo elegido: no ocupa horas ni suma créditos (R170). */
export interface PlannedSubject extends OfferedSubject {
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
  | { type: 'subjectAdded'; subject: PlannedSubject }
  /** null deja la materia sin grupo. */
  | { type: 'groupChanged'; subjectId: number; groupId: number | null }
  | { type: 'groupRecolored'; groupId: number; color: string }
  | { type: 'groupRemoved'; groupId: number }
  | { type: 'subjectRecolored'; subjectId: number; color: string }
  | { type: 'subjectRemoved'; subjectId: number }
  /** Las materias van en orden. Los bloques sin id son nuevos; los que ya no están se borran. */
  | { type: 'contentsRestored'; subjects: { subjectId: number; groupId: number | null; color: string }[]; blocks: PlannedBlock[] }
  | { type: 'blockAdded'; block: PlannedBlock }
  | { type: 'blockUpdated'; block: PlannedBlock }
  | { type: 'blockRemoved'; blockId: number };

interface ScheduleContents {
  semesterId: number;
  /** Un horario de un semestre que ya no está activo es de solo lectura (HOR-10). */
  closed?: boolean;
  /** Cuántas veces ha cambiado su contenido. En el de un visitante no significa nada. */
  version?: number;
  groups?: PlannedGroup[];
  /** Materias sin grupo. */
  ungrouped?: PlannedSubject[];
  blocks?: PlannedBlock[];
}

/** Materias y bloques de un horario, las tres partes que revisan las reglas. */
type Content = Required<Pick<ScheduleContents, 'groups' | 'ungrouped' | 'blocks'>>;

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
 * Horario de un estudiante en un semestre: sus materias, sus bloques y las reglas que los limitan.
 *
 * Es la única forma de cambiarlos. Cada método comprueba cómo quedaría el horario antes de adoptarlo: si
 * incumple una regla lanza RuleViolation y todo sigue igual. Los cambios aceptados se acumulan en `changes`.
 *
 * Los prerrequisitos no se validan: solo se informan y nunca bloquean (RF-2.5).
 */
export class Schedule {
  readonly semesterId: number;
  readonly closed: boolean;
  readonly version: number;
  private groups: PlannedGroup[];
  private ungrouped: PlannedSubject[];
  private blocks: PlannedBlock[];
  private readonly pending: ScheduleChange[] = [];

  constructor({ semesterId, closed = false, version = 0, groups = [], ungrouped = [], blocks = [] }: ScheduleContents) {
    this.semesterId = semesterId;
    this.closed = closed;
    this.version = version;
    this.groups = [...groups];
    this.ungrouped = [...ungrouped];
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

  /** Lanza RuleViolation si el horario cambió después de que se leyó esa versión, por ejemplo en otra ventana (R038). */
  ensureVersion(version: number): void {
    if (version !== this.version) {
      throw new RuleViolation('SCHEDULE_CHANGED', 'El horario cambió en otra ventana o en otro dispositivo');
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
   * está ya en el horario, ni siquiera sin grupo: en ese caso lo que corresponde es `changeGroup` (HOR-03).
   */
  addGroup(offered: OfferedGroup, color = DEFAULT_GROUP_COLOR): void {
    this.ensureOpen();
    if (this.groups.some((group) => group.groupId === offered.groupId)) {
      throw new RuleViolation('SUBJECT_ALREADY_IN_SCHEDULE', 'El grupo ya está en el horario');
    }
    const group = { ...offered, color };
    this.accept({ groups: [...this.groups, group] }, { fits: true });
    this.pending.push({ type: 'groupAdded', group });
  }

  /** Agrega una materia sin elegirle grupo (R170). Que se ofrezca en el semestre lo comprueba quien llama. */
  addSubject(offered: OfferedSubject, color = DEFAULT_GROUP_COLOR): void {
    this.ensureOpen();
    const subject = { ...offered, color };
    this.accept({ ungrouped: [...this.ungrouped, subject] });
    this.pending.push({ type: 'subjectAdded', subject });
  }

  /**
   * Cambia el grupo de una asignatura sin quitarla, o le pone uno si no tenía: conserva su color y su lugar (R035,
   * R170). El grupo nuevo se compara con todo menos con el que reemplaza. Elegir el que ya tenía no hace nada.
   */
  changeGroup(subjectId: number, offered: OfferedGroup): void {
    this.ensureOpen();
    const { color } = this.findSubject(subjectId);
    if (offered.subjectId !== subjectId) throw new InvalidValue('El grupo es de otra asignatura');
    const current = this.groupOf(subjectId);
    if (offered.groupId === current?.groupId) return;
    const group = { ...offered, color };
    if (current) {
      this.accept({ groups: this.groups.map((other) => other === current ? group : other) });
    } else {
      this.accept({ groups: [...this.groups, group], ungrouped: this.ungroupedWithout(subjectId) }, { fits: true });
    }
    this.pending.push({ type: 'groupChanged', subjectId, groupId: offered.groupId });
  }

  /** Saca una materia del calendario: queda en el horario sin grupo (R170). Si ya no tenía, no hace nada. */
  releaseGroup(subjectId: number): void {
    this.ensureOpen();
    const { subjectName, credits, color } = this.findSubject(subjectId);
    const current = this.groupOf(subjectId);
    if (!current) return;
    this.groups = this.groups.filter((group) => group !== current);
    this.ungrouped = [...this.ungrouped, { subjectId, subjectName, credits, color }];
    this.pending.push({ type: 'groupChanged', subjectId, groupId: null });
  }

  /**
   * Dice de cada grupo si es el elegido, si se puede elegir o qué regla lo impide (R035, R036). Responde en el
   * mismo orden que recibe. Prueba cada uno sobre una copia, así que este horario no cambia.
   */
  optionsFor(offered: OfferedGroup[]): GroupOption[] {
    return offered.map((candidate) => {
      const { groupId, subjectId } = candidate;
      const free = { groupId, reason: null, blockedBy: null, conflicts: [] };
      if (this.groupOf(subjectId)?.groupId === groupId) return { ...free, status: 'CHOSEN' };
      const attempt = new Schedule(this.contents());
      try {
        if (this.has(subjectId)) attempt.changeGroup(subjectId, candidate);
        else attempt.addGroup(candidate);
        return { ...free, status: 'AVAILABLE' };
      } catch (error) {
        if (!(error instanceof RuleViolation)) throw error;
        return { groupId, status: 'BLOCKED', reason: error.message, blockedBy: error.code, conflicts: error.conflicts };
      }
    });
  }

  /**
   * Cuántos de esos grupos se pueden elegir (R174). Sale de `optionsFor`, así que nunca contradice el estado de cada uno.
   *
   * @param offered todos los grupos de una misma materia.
   */
  countFor(offered: OfferedGroup[]): GroupCount {
    const options = this.optionsFor(offered);
    const selectable = options.filter(({ status }) => status !== 'BLOCKED').length;
    const reasons = selectable > 0 ? [] : options.map(({ blockedBy }) => blockedBy);
    // Un cruce es de cada grupo; cualquier otra regla vale para la materia completa, y es la que hay que decir.
    return { total: options.length, selectable, blockedBy: reasons.find((code) => code !== 'SCHEDULE_CONFLICT') ?? reasons[0] ?? null };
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

  /** Cambia el color de una materia, con grupo o sin él. */
  recolorSubject(subjectId: number, color: string): void {
    this.ensureOpen();
    this.findSubject(subjectId);
    const paint = <T extends PlannedSubject>(subject: T): T => subject.subjectId === subjectId ? { ...subject, color } : subject;
    this.groups = this.groups.map(paint);
    this.ungrouped = this.ungrouped.map(paint);
    this.pending.push({ type: 'subjectRecolored', subjectId, color });
  }

  /** Quita una materia del horario, con grupo o sin él. */
  removeSubject(subjectId: number): void {
    this.ensureOpen();
    this.findSubject(subjectId);
    this.groups = this.groups.filter((group) => group.subjectId !== subjectId);
    this.ungrouped = this.ungroupedWithout(subjectId);
    this.pending.push({ type: 'subjectRemoved', subjectId });
  }

  /**
   * Reemplaza todas las materias y los bloques de una vez, con las mismas reglas (D223). Sirve para deshacer. El tope de
   * créditos solo se revisa si el total sube. Quien llama ya comprobó la versión con `ensureVersion`.
   *
   * @param subjects en el orden de la lista; las que no llevan `groupId` quedan sin grupo.
   * @param blocks conservan su id los que siguen en el horario. Uno que ya se había borrado vuelve como nuevo.
   */
  restore(subjects: (PlannedGroup | PlannedSubject)[], blocks: PlannedBlock[]): void {
    this.ensureOpen();
    const current = new Set(this.blocks.map(({ id }) => id));
    const next = blocks.map((block) => current.has(block.id) ? block : { ...block, id: null });
    this.accept({ groups: subjects.filter(hasGroup), ungrouped: subjects.filter((subject) => !hasGroup(subject)), blocks: next });
    this.pending.push({ type: 'contentsRestored', blocks: next, subjects: subjects.map((subject) => (
      { subjectId: subject.subjectId, groupId: hasGroup(subject) ? subject.groupId : null, color: subject.color })) });
  }

  /** Agrega un bloque creado con `personalBlock`. */
  addBlock(block: PlannedBlock): void {
    this.ensureOpen();
    this.accept({ blocks: [...this.blocks, block] });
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
    this.accept({ blocks: this.blocks.map((other) => other === current ? block : other) });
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
    return evaluate(this.semesterId, this.content());
  }

  /** Contenido actual. Las listas son copias: agregar o quitar en ellas no afecta al horario. */
  contents(): Required<ScheduleContents> {
    return { semesterId: this.semesterId, closed: this.closed, version: this.version, groups: [...this.groups],
      ungrouped: [...this.ungrouped], blocks: [...this.blocks] };
  }

  /**
   * Adopta el cambio solo si no incumple nada; de varias violaciones, lanza la primera. Lo que no se pasa sigue igual.
   *
   * @param fits exige respetar el tope de créditos aunque el total no suba. Sin eso, un horario excedido se puede seguir
   *   usando mientras no sume más: mover un bloque, cambiar de grupo o quitar (R172).
   */
  private accept(change: Partial<Content>, { fits = false } = {}): void {
    const next = { ...this.content(), ...change };
    const { violations, conflicts, totalCredits } = evaluate(this.semesterId, next);
    const mustFit = fits || totalCredits > sumCredits(this.groups);
    const first = violations.find(({ code }) => mustFit || code !== 'CREDIT_LIMIT_EXCEEDED');
    if (first) throw new RuleViolation(first.code, first.message, first.code === 'SCHEDULE_CONFLICT' ? conflicts : []);
    const count = next.groups.length + next.ungrouped.length;
    if (count > MAX_SUBJECTS && count > this.groups.length + this.ungrouped.length) {
      throw new RuleViolation('SUBJECT_LIMIT_REACHED', `Un horario admite hasta ${MAX_SUBJECTS} materias; quita una para agregar otra`);
    }
    this.groups = next.groups;
    this.ungrouped = next.ungrouped;
    this.blocks = next.blocks;
  }

  private content(): Content {
    return { groups: this.groups, ungrouped: this.ungrouped, blocks: this.blocks };
  }

  private groupOf(subjectId: number): PlannedGroup | undefined {
    return this.groups.find((group) => group.subjectId === subjectId);
  }

  private has(subjectId: number): boolean {
    return [...this.groups, ...this.ungrouped].some((subject) => subject.subjectId === subjectId);
  }

  private findSubject(subjectId: number): PlannedSubject {
    const subject = [...this.groups, ...this.ungrouped].find((other) => other.subjectId === subjectId);
    if (!subject) throw new NotInSchedule('La asignatura no está en el horario');
    return subject;
  }

  private ungroupedWithout(subjectId: number): PlannedSubject[] {
    return this.ungrouped.filter((subject) => subject.subjectId !== subjectId);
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

function hasGroup(subject: PlannedGroup | PlannedSubject): subject is PlannedGroup {
  return 'groupId' in subject;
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
  return `${first.label} (${first.startHour}:00 a ${first.endHour}:00) se cruza con ${second.label} `
    + `(${second.startHour}:00 a ${second.endHour}:00) el ${new TimeSlot(first).dayName}`;
}

/**
 * Todas las violaciones de un horario. El orden de las revisiones importa: `accept` informa solo la primera.
 */
function evaluate(semesterId: number, { groups, ungrouped, blocks }: Content): Evaluation {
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
  const waiting = new Set<number>();
  for (const { subjectId, subjectName } of ungrouped) {
    if (seen.has(subjectId) || waiting.has(subjectId)) {
      violations.push({ code: 'SUBJECT_ALREADY_IN_SCHEDULE', message: `${subjectName} ya está en el horario` });
    }
    waiting.add(subjectId);
  }
  const totalCredits = sumCredits(groups);
  if (totalCredits > MAX_CREDITS) {
    violations.push({ code: 'CREDIT_LIMIT_EXCEEDED',
      message: `El horario suma ${totalCredits} créditos y el máximo por semestre es ${MAX_CREDITS}` });
  }
  const conflicts = findConflicts(groups, blocks);
  if (conflicts.length > 0) {
    violations.push({ code: 'SCHEDULE_CONFLICT', message: conflicts.map(describeConflict).join('; ') });
  }
  return { valid: violations.length === 0, totalCredits, maxCredits: MAX_CREDITS,
    credits: creditSummary(totalCredits, ungrouped), conflicts, violations };
}
