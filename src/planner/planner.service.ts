import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { campusStatus } from '../catalog/campus-status.js';
import { CatalogRepository } from '../catalog/catalog.repository.js';
import type { SemesterView } from '../catalog/catalog.types.js';
import type { SqlQuery } from '../database/sql-executor.js';
import type { Evaluation } from './domain/evaluation.js';
import { InvalidValue } from './domain/errors.js';
import {
  DEFAULT_GROUP_COLOR, personalBlock, Schedule, scheduleName, type OfferedGroup, type PlannedGroup, type PlannedSubject,
} from './domain/schedule.js';
import { copyName } from './domain/semester-plan.js';
import type {
  AddGroupDto, AddSubjectDto, BlockDto, ChangeGroupDto, ContentsDto, ContentSubjectDto, CreateScheduleDto, GroupOptionsDto,
  GuestSelectableDto, UpdateBlockDto, UpdateScheduleDto, ValidatePlanDto,
} from './planner.dto.js';
import type { GroupOptionView, ScheduleSummary, ScheduleView, SelectableView } from './planner.types.js';
import { ScheduleRepository, toOffered, toOfferedSubject } from './schedule.repository.js';

/**
 * Casos de uso de los horarios: carga uno, le pide el cambio y lo guarda, todo en una transacción. Las reglas
 * están en `domain/` y sus errores los traduce PlannerErrorFilter; aquí solo se responde por lo que no existe.
 */
@Injectable()
export class PlannerService {
  constructor(
    private readonly schedules: ScheduleRepository,
    private readonly catalog: CatalogRepository,
  ) {}

  /** Horarios del estudiante en todos los semestres; los no activos son histórico (HOR-09). */
  list(userId: string): Promise<ScheduleSummary[]> {
    return this.schedules.summaries(userId);
  }

  /** Un horario propio, de cualquier semestre. Uno ajeno responde igual que uno que no existe (R023). */
  get(userId: string, scheduleId: number): Promise<ScheduleView> {
    return this.view(userId, scheduleId);
  }

  /** Crea un horario vacío en el semestre activo. */
  async create(userId: string, input: CreateScheduleDto): Promise<ScheduleView> {
    const name = scheduleName(input.name);
    return this.schedules.transaction(async (tx) => {
      const semester = await this.catalog.activeSemester(tx);
      if (!semester) throw new NotFoundException('No hay un semestre activo');
      await this.schedules.lockOwner(tx, userId);
      const plan = await this.schedules.plan(tx, userId, semester);
      const id = await this.schedules.insert(tx, userId, plan.open(name, input.notes));
      return this.view(userId, id, tx);
    });
  }

  /**
   * Copia un horario del semestre activo, con sus materias, bloques y notas (R171). No revisa cruces ni créditos: lo que
   * ya existe se puede copiar, aunque se haya pasado del tope.
   */
  duplicate(userId: string, scheduleId: number): Promise<ScheduleView> {
    return this.schedules.transaction(async (tx) => {
      await this.schedules.lockOwner(tx, userId);
      const source = await this.lock(tx, userId, scheduleId);
      const semester = await this.catalog.findSemester(source.semesterId, tx);
      const { name, notes } = await this.schedules.text(tx, scheduleId);
      const copy = (await this.schedules.plan(tx, userId, semester!)).open(copyName(name), notes);
      const id = await this.schedules.insert(tx, userId, copy);
      await this.schedules.copyContents(tx, scheduleId, id);
      return this.view(userId, id, tx);
    });
  }

  /** Cambia el nombre, las notas o ambos; lo que no se envía queda igual. */
  update(userId: string, scheduleId: number, input: UpdateScheduleDto): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => {
      if (input.name !== undefined) schedule.rename(input.name);
      if (input.notes !== undefined) schedule.annotate(input.notes);
    });
  }

  /**
   * Elimina un horario con todo su contenido. Los de semestres cerrados no se eliminan: son el histórico
   * (HOR-10).
   */
  remove(userId: string, scheduleId: number): Promise<void> {
    return this.schedules.transaction(async (tx) => {
      await this.lock(tx, userId, scheduleId);
      await this.schedules.remove(tx, scheduleId);
    });
  }

  addGroup(userId: string, scheduleId: number, input: AddGroupDto): Promise<ScheduleView> {
    return this.change(userId, scheduleId, async (schedule, tx) => {
      schedule.addGroup(await this.offeredGroup(input.groupId, tx), input.color);
    });
  }

  changeGroup(userId: string, scheduleId: number, subjectId: number, input: ChangeGroupDto): Promise<ScheduleView> {
    return this.change(userId, scheduleId, async (schedule, tx) => {
      schedule.changeGroup(subjectId, await this.offeredGroup(input.groupId, tx));
    });
  }

  /** Agrega sin grupo una materia que se ofrece en el semestre del horario (R170). */
  addSubject(userId: string, scheduleId: number, input: AddSubjectDto): Promise<ScheduleView> {
    return this.change(userId, scheduleId, async (schedule, tx) => {
      const [subject] = await this.catalog.findSubjects([input.subjectId], null, tx, schedule.semesterId);
      if (!subject) throw new NotFoundException('La asignatura no se ofrece en este semestre');
      schedule.addSubject(toOfferedSubject(subject), input.color);
    });
  }

  updateSubject(userId: string, scheduleId: number, subjectId: number, color: string): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.recolorSubject(subjectId, color));
  }

  removeSubject(userId: string, scheduleId: number, subjectId: number): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.removeSubject(subjectId));
  }

  /** Saca la materia del calendario y la deja en el horario, sin grupo. */
  releaseGroup(userId: string, scheduleId: number, subjectId: number): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.releaseGroup(subjectId));
  }

  /**
   * Reemplaza todo el contenido, o nada (D223). La versión se revisa primero: si el horario cambió en otra ventana, ese
   * es el motivo que importa, aunque lo que llega tenga además otro problema.
   */
  replaceContents(userId: string, scheduleId: number, input: ContentsDto): Promise<ScheduleView> {
    return this.change(userId, scheduleId, async (schedule, tx) => {
      schedule.ensureVersion(input.version);
      const blocks = input.blocks.map((block) => ({ ...personalBlock(block), id: block.id ?? null }));
      schedule.restore(await this.plannedSubjects(schedule, input.subjects, tx), blocks);
    });
  }

  /** Grupos de una asignatura y si cada uno se puede elegir en un horario propio. */
  async groupOptions(userId: string, scheduleId: number, subjectId: number, campusIds?: number[]): Promise<GroupOptionView[]> {
    return this.optionsIn(await this.saved(userId, scheduleId), subjectId, campusIds);
  }

  /** Lo mismo para un visitante, sin sesión ni persistencia. */
  async guestGroupOptions(input: GroupOptionsDto): Promise<GroupOptionView[]> {
    return this.optionsIn(await this.guest(input), input.subjectId, input.campusIds);
  }

  /** Cuántos grupos de cada materia se pueden elegir en un horario propio (R174). */
  async selectable(userId: string, scheduleId: number, subjectIds: number[]): Promise<SelectableView[]> {
    return this.countIn(await this.saved(userId, scheduleId), subjectIds);
  }

  /** Lo mismo para un visitante. */
  async guestSelectable(input: GuestSelectableDto): Promise<SelectableView[]> {
    return this.countIn(await this.guest(input), input.candidateIds);
  }

  /** Cuenta sobre todos los grupos que cada materia tiene en el semestre del horario. Responde en el orden pedido. */
  async countIn(schedule: Schedule, subjectIds: number[]): Promise<SelectableView[]> {
    const groups = await this.schedules.offeredGroups(schedule.semesterId, subjectIds);
    return subjectIds.map((subjectId) => ({ subjectId, ...schedule.countFor(groups.get(subjectId) ?? []) }));
  }

  /** Un horario propio, de cualquier semestre, para consultarlo sin cambiarlo. Uno ajeno responde como uno que no existe. */
  async saved(userId: string, scheduleId: number): Promise<Schedule> {
    const schedule = await this.schedules.read(userId, scheduleId);
    if (!schedule) throw new NotFoundException('Horario no encontrado');
    return schedule;
  }

  /** Lo mismo con el horario que envía un visitante. */
  async guest(input: ValidatePlanDto): Promise<Schedule> {
    return (await this.guestSchedule(input)).schedule;
  }

  /** De un grupo solo se cambia el color (HOR-03). */
  updateGroup(userId: string, scheduleId: number, groupId: number, color: string): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.recolorGroup(groupId, color));
  }

  removeGroup(userId: string, scheduleId: number, groupId: number): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.removeGroup(groupId));
  }

  async addBlock(userId: string, scheduleId: number, input: BlockDto): Promise<ScheduleView> {
    const block = personalBlock(input);
    return this.change(userId, scheduleId, (schedule) => schedule.addBlock(block));
  }

  updateBlock(userId: string, scheduleId: number, blockId: number, input: UpdateBlockDto): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.updateBlock(blockId, input));
  }

  removeBlock(userId: string, scheduleId: number, blockId: number): Promise<ScheduleView> {
    return this.change(userId, scheduleId, (schedule) => schedule.removeBlock(blockId));
  }

  /** Validación sin sesión ni persistencia (HOR-01): devuelve todas las violaciones. */
  async validate(input: ValidatePlanDto): Promise<Evaluation & { semester: SemesterView }> {
    const { schedule, semester } = await this.guestSchedule(input);
    return { ...schedule.evaluate(), semester };
  }

  /** @param campusIds sedes buscadas: con ellas, cada clase dice si es en una de esas (R034). */
  private async optionsIn(schedule: Schedule, subjectId: number, campusIds?: number[]): Promise<GroupOptionView[]> {
    const details = await this.schedules.subjectGroups(schedule.semesterId, subjectId);
    const options = schedule.optionsFor(details.map(toOffered));
    // `optionsFor` responde en el orden de `details`: cada estado es el del grupo de la misma posición.
    return details.map(({ group }, index) => {
      const { status, reason, blockedBy, conflicts } = options[index];
      const sessions = group.sessions.map((session) => ({ ...session, campusStatus: campusStatus(session.campus?.id ?? null, campusIds) }));
      return { ...group, sessions, status, reason, blockedBy, conflicts };
    });
  }

  /**
   * Camino de todos los cambios: bloquea el horario, aplica `work`, guarda lo que cambió y devuelve cómo quedó.
   */
  private async change(userId: string, scheduleId: number,
    work: (schedule: Schedule, tx: SqlQuery) => void | Promise<void>): Promise<ScheduleView> {
    return this.schedules.transaction(async (tx) => {
      const schedule = await this.lock(tx, userId, scheduleId);
      await work(schedule, tx);
      await this.schedules.save(tx, scheduleId, schedule);
      return this.view(userId, scheduleId, tx);
    });
  }

  /** El semestre cerrado se informa antes que cualquier otro error del cambio. */
  private async lock(tx: SqlQuery, userId: string, scheduleId: number): Promise<Schedule> {
    const schedule = await this.schedules.lock(tx, userId, scheduleId);
    if (!schedule) throw new NotFoundException('Horario no encontrado');
    schedule.ensureOpen();
    return schedule;
  }

  private async view(userId: string, scheduleId: number, tx?: SqlQuery): Promise<ScheduleView> {
    const view = await this.schedules.view(userId, scheduleId, tx);
    if (!view) throw new NotFoundException('Horario no encontrado');
    return view;
  }

  /** Grupo ofertado en cualquier semestre: rechazar los de otro es tarea de `Schedule`. */
  private async offeredGroup(groupId: number, tx: SqlQuery): Promise<OfferedGroup> {
    const [detail] = await this.catalog.findGroups([groupId], null, tx);
    if (!detail) throw new NotFoundException('Grupo no encontrado');
    return toOffered(detail);
  }

  /**
   * Materias que se piden al reemplazar un horario, con lo que las reglas necesitan. Una sin grupo tiene que ofrecerse en
   * el semestre, salvo que ya estuviera en el horario: pudo perder sus grupos en una carga posterior.
   */
  private async plannedSubjects(schedule: Schedule, wanted: ContentSubjectDto[], tx: SqlQuery): Promise<(PlannedGroup | PlannedSubject)[]> {
    const groupIds = wanted.flatMap(({ groupId }) => groupId ?? []);
    const groups = new Map((await this.catalog.findGroups(groupIds, null, tx)).map((detail) => [detail.group.id, toOffered(detail)]));
    const { groups: chosen, ungrouped } = schedule.contents();
    const known = [...chosen, ...ungrouped].map(({ subjectId, subjectName, credits }) => ({ subjectId, subjectName, credits }));
    const waiting = wanted.filter(({ groupId }) => groupId === null).map(({ subjectId }) => subjectId);
    const offered = (await this.catalog.findSubjects(waiting, null, tx, schedule.semesterId)).map(toOfferedSubject);
    const subjects = new Map([...known, ...offered].map((subject) => [subject.subjectId, subject]));
    return wanted.map(({ subjectId, groupId, color }) => {
      if (groupId === null) {
        const subject = subjects.get(subjectId);
        if (!subject) throw new NotFoundException('La asignatura no se ofrece en este semestre');
        return { ...subject, color };
      }
      const group = groups.get(groupId);
      if (!group) throw new NotFoundException('Grupo no encontrado');
      if (group.subjectId !== subjectId) throw new InvalidValue('El grupo es de otra asignatura');
      return { ...group, color };
    });
  }

  /**
   * Horario que envía un visitante; no existe en la base (HOR-01). Sin semestre se usa el activo. El color no
   * influye en ninguna regla, así que todas las materias llevan el mismo.
   */
  private async guestSchedule(input: ValidatePlanDto): Promise<{ schedule: Schedule; semester: SemesterView }> {
    const semester = input.semesterId
      ? await this.catalog.findSemester(input.semesterId)
      : await this.catalog.activeSemester();
    if (!semester) throw new NotFoundException(input.semesterId ? 'Semestre no encontrado' : 'No hay un semestre activo');
    const details = await this.catalog.findGroups(input.groupIds, null);
    if (details.length !== input.groupIds.length) {
      const found = new Set(details.map((detail) => detail.group.id));
      throw new BadRequestException(`Grupos inexistentes: ${input.groupIds.filter((id) => !found.has(id)).join(', ')}`);
    }
    const subjectIds = input.subjectIds ?? [];
    const subjects = await this.catalog.findSubjects(subjectIds, null, undefined, semester.id);
    if (subjects.length !== subjectIds.length) {
      const found = new Set(subjects.map(({ id }) => id));
      throw new BadRequestException(`Asignaturas que no se ofrecen en el semestre: ${subjectIds.filter((id) => !found.has(id)).join(', ')}`);
    }
    const schedule = new Schedule({
      semesterId: semester.id,
      ungrouped: subjects.map((subject) => ({ ...toOfferedSubject(subject), color: DEFAULT_GROUP_COLOR })),
      groups: details.map((detail) => ({ ...toOffered(detail), color: DEFAULT_GROUP_COLOR })),
      blocks: (input.blocks ?? []).map((block, index) =>
        personalBlock({ ...block, label: block.label?.trim() || `Bloque ${index + 1}` })),
    });
    return { schedule, semester };
  }
}
