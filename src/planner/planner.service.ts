import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CatalogRepository } from '../catalog/catalog.repository.js';
import type { SemesterView } from '../catalog/catalog.types.js';
import type { SqlQuery } from '../database/sql-executor.js';
import type { Evaluation } from './domain/evaluation.js';
import { DEFAULT_GROUP_COLOR, personalBlock, Schedule, scheduleName, type OfferedGroup } from './domain/schedule.js';
import type {
  AddGroupDto, BlockDto, ChangeGroupDto, CreateScheduleDto, GroupOptionsDto, UpdateBlockDto, UpdateScheduleDto, ValidatePlanDto,
} from './planner.dto.js';
import type { GroupOptionView, ScheduleSummary, ScheduleView } from './planner.types.js';
import { ScheduleRepository, toOffered } from './schedule.repository.js';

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
      const plan = await this.schedules.lockPlan(tx, userId, semester);
      const id = await this.schedules.insert(tx, userId, plan.open(name, input.notes));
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

  /** Grupos de una asignatura y si cada uno se puede elegir en un horario propio. */
  async groupOptions(userId: string, scheduleId: number, subjectId: number): Promise<GroupOptionView[]> {
    const schedule = await this.schedules.read(userId, scheduleId);
    if (!schedule) throw new NotFoundException('Horario no encontrado');
    return this.optionsIn(schedule, subjectId);
  }

  /** Lo mismo para un visitante, sin sesión ni persistencia. */
  async guestGroupOptions(input: GroupOptionsDto): Promise<GroupOptionView[]> {
    const { schedule } = await this.guestSchedule(input);
    return this.optionsIn(schedule, input.subjectId);
  }

  /** Contenido de un horario propio, de cualquier semestre, para buscar lo que no se cruce con él (HOR-02). */
  async occupation(userId: string, scheduleId: number) {
    const schedule = await this.schedules.read(userId, scheduleId);
    if (!schedule) throw new NotFoundException('Horario no encontrado');
    return schedule.contents();
  }

  /** Lo mismo con el horario que envía un visitante. */
  async guestOccupation(input: ValidatePlanDto) {
    const { schedule } = await this.guestSchedule(input);
    return schedule.contents();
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

  private async optionsIn(schedule: Schedule, subjectId: number): Promise<GroupOptionView[]> {
    const details = await this.schedules.subjectGroups(schedule.semesterId, subjectId);
    const options = schedule.optionsFor(details.map(toOffered));
    // `optionsFor` responde en el orden de `details`: cada estado es el del grupo de la misma posición.
    return details.map(({ group }, index) => ({ ...group, status: options[index].status, reason: options[index].reason }));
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
   * Horario que envía un visitante; no existe en la base (HOR-01). Sin semestre se usa el activo. El color no
   * influye en ninguna regla, así que todos los grupos llevan el mismo.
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
    const schedule = new Schedule({
      semesterId: semester.id,
      groups: details.map((detail) => ({ ...toOffered(detail), color: DEFAULT_GROUP_COLOR })),
      blocks: (input.blocks ?? []).map((block, index) =>
        personalBlock({ ...block, label: block.label?.trim() || `Bloque ${index + 1}` })),
    });
    return { schedule, semester };
  }
}
