import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CatalogRepository } from '../catalog/catalog.repository.js';
import type { GroupDetail, GroupView, SemesterView, SubjectInfo } from '../catalog/catalog.types.js';
import { SQL_EXECUTOR, sqlState, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import type { AddGroupDto, BlockDto, CreateScheduleDto, UpdateBlockDto, UpdateScheduleDto, ValidatePlanDto } from './planner.dto.js';
import { assertHourRange, PlannerRuleException, rejectIfInvalid } from './planner.errors.js';
import {
  evaluate, MAX_CREDITS, MAX_SCHEDULES, type Evaluation, type PlannedBlock, type PlannedGroup,
} from './planner-rules.js';

type Row = Record<string, unknown>;

export interface ScheduleBlockView {
  id: number;
  label: string;
  day: number;
  startHour: number;
  endHour: number;
  color: string;
}

export interface ScheduleEntryView {
  groupId: number;
  color: string;
  subject: SubjectInfo;
  group: GroupView;
}

export interface ScheduleView {
  id: number;
  name: string;
  notes: string;
  semester: SemesterView;
  readOnly: boolean;
  totalCredits: number;
  maxCredits: number;
  createdAt: Date;
  updatedAt: Date;
  entries: ScheduleEntryView[];
  blocks: ScheduleBlockView[];
}

export interface ScheduleSummary {
  id: number;
  name: string;
  semester: SemesterView;
  readOnly: boolean;
  totalCredits: number;
  groupCount: number;
  blockCount: number;
  updatedAt: Date;
}

interface ScheduleState {
  semesterId: number;
  groups: (PlannedGroup & { color: string })[];
  blocks: (PlannedBlock & { id: number; color: string })[];
}

const DEFAULT_GROUP_COLOR = '#3F51B5';
const DEFAULT_BLOCK_COLOR = '#9E9E9E';

export function toPlanned(detail: GroupDetail): PlannedGroup {
  return {
    groupId: detail.group.id, subjectId: detail.subject.id, subjectName: detail.subject.name,
    groupCode: detail.group.code, credits: detail.subject.credits, semesterId: detail.group.semesterId,
    sessions: detail.group.sessions.map(({ day, startHour, endHour }) => ({ day, startHour, endHour })),
  };
}

function blockFrom(row: Row): ScheduleBlockView {
  return { id: Number(row.id), label: String(row.label), day: Number(row.day), startHour: Number(row.start_hour),
    endHour: Number(row.end_hour), color: String(row.color) };
}

@Injectable()
export class PlannerService {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    private readonly catalog: CatalogRepository,
  ) {}

  /** Horarios del estudiante en todos los semestres; los no activos son histórico (RF-37). */
  async list(userId: string): Promise<ScheduleSummary[]> {
    const rows = await this.sql.query<Row>(`SELECT s.id, s.name, s.updated_at, se.id AS semester_id, se.code, se.active,
        (SELECT coalesce(sum(su.credits), 0) FROM schedule_groups sg JOIN subjects su ON su.id = sg.subject_id
          WHERE sg.schedule_id = s.id) AS credits,
        (SELECT count(*) FROM schedule_groups sg WHERE sg.schedule_id = s.id) AS group_count,
        (SELECT count(*) FROM schedule_blocks b WHERE b.schedule_id = s.id) AS block_count
      FROM schedules s JOIN semesters se ON se.id = s.semester_id
      WHERE s.user_id = $1
      ORDER BY se.code DESC, s.created_at, s.id`, [userId]);
    return rows.map((r) => ({
      id: Number(r.id), name: String(r.name),
      semester: { id: Number(r.semester_id), code: String(r.code), active: Boolean(r.active) },
      readOnly: !r.active, totalCredits: Number(r.credits), groupCount: Number(r.group_count),
      blockCount: Number(r.block_count), updatedAt: r.updated_at as Date,
    }));
  }

  async get(userId: string, scheduleId: number): Promise<ScheduleView> {
    return this.view(this.sql, userId, scheduleId);
  }

  /** Crea un horario del semestre activo; máximo cinco por estudiante (RF-38). */
  async create(userId: string, input: CreateScheduleDto): Promise<ScheduleView> {
    const name = this.cleanName(input.name);
    return this.sql.transaction(async (tx) => {
      const semester = await this.catalog.activeSemester(tx);
      if (!semester) throw new NotFoundException('No hay un semestre activo');
      // Serializa las creaciones del mismo estudiante para que el conteo sea fiable.
      await tx.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
      const [{ total }] = await tx.query<Row>(
        'SELECT count(*) AS total FROM schedules WHERE user_id = $1 AND semester_id = $2', [userId, semester.id]);
      if (Number(total) >= MAX_SCHEDULES) {
        throw new PlannerRuleException('SCHEDULE_LIMIT_REACHED',
          `Ya tienes ${MAX_SCHEDULES} horarios en el semestre ${semester.code}; elimina uno para crear otro`);
      }
      const [{ id }] = await tx.query<Row>(`INSERT INTO schedules (user_id, semester_id, name, notes)
        VALUES ($1, $2, $3, $4) RETURNING id`, [userId, semester.id, name, input.notes ?? '']);
      return this.view(tx, userId, Number(id));
    });
  }

  update(userId: string, scheduleId: number, input: UpdateScheduleDto): Promise<ScheduleView> {
    return this.mutate(userId, scheduleId, async (tx) => {
      if (input.name !== undefined) {
        await tx.query('UPDATE schedules SET name = $2 WHERE id = $1', [scheduleId, this.cleanName(input.name)]);
      }
      if (input.notes !== undefined) {
        await tx.query('UPDATE schedules SET notes = $2 WHERE id = $1', [scheduleId, input.notes]);
      }
    });
  }

  async remove(userId: string, scheduleId: number): Promise<void> {
    await this.sql.transaction(async (tx) => {
      await this.lock(tx, userId, scheduleId);
      await tx.query('DELETE FROM schedules WHERE id = $1', [scheduleId]);
    });
  }

  /** Agrega un grupo si no genera cruces, no supera 21 créditos y la asignatura no está (RF-25, RF-29). */
  addGroup(userId: string, scheduleId: number, input: AddGroupDto): Promise<ScheduleView> {
    return this.mutate(userId, scheduleId, async (tx, state) => {
      const [detail] = await this.catalog.findGroups([input.groupId], null, tx);
      if (!detail) throw new NotFoundException('Grupo no encontrado');
      if (state.groups.some((group) => group.groupId === input.groupId)) {
        throw new PlannerRuleException('SUBJECT_ALREADY_IN_SCHEDULE', 'El grupo ya está en el horario');
      }
      rejectIfInvalid(evaluate([...state.groups, toPlanned(detail)], state.blocks, state.semesterId));
      try {
        await tx.query(`INSERT INTO schedule_groups (schedule_id, group_id, subject_id, color)
          VALUES ($1, $2, $3, $4)`, [scheduleId, detail.group.id, detail.subject.id, input.color ?? DEFAULT_GROUP_COLOR]);
      } catch (error) {
        if (sqlState(error) === '23505') {
          throw new PlannerRuleException('SUBJECT_ALREADY_IN_SCHEDULE', `${detail.subject.name} ya está en el horario`);
        }
        throw error;
      }
    });
  }

  /** Un grupo ofertado solo cambia de color; su horario es oficial (RF-36, RF-52). */
  updateGroup(userId: string, scheduleId: number, groupId: number, color: string): Promise<ScheduleView> {
    return this.mutate(userId, scheduleId, async (tx) => {
      const rows = await tx.query('UPDATE schedule_groups SET color = $3 WHERE schedule_id = $1 AND group_id = $2 RETURNING group_id',
        [scheduleId, groupId, color]);
      if (rows.length === 0) throw new NotFoundException('El grupo no está en el horario');
    });
  }

  removeGroup(userId: string, scheduleId: number, groupId: number): Promise<ScheduleView> {
    return this.mutate(userId, scheduleId, async (tx) => {
      const rows = await tx.query('DELETE FROM schedule_groups WHERE schedule_id = $1 AND group_id = $2 RETURNING group_id',
        [scheduleId, groupId]);
      if (rows.length === 0) throw new NotFoundException('El grupo no está en el horario');
    });
  }

  addBlock(userId: string, scheduleId: number, input: BlockDto): Promise<ScheduleView> {
    assertHourRange(input.startHour, input.endHour);
    const label = this.cleanLabel(input.label);
    return this.mutate(userId, scheduleId, async (tx, state) => {
      const block = { id: null, label, day: input.day, startHour: input.startHour, endHour: input.endHour };
      rejectIfInvalid(evaluate(state.groups, [...state.blocks, block], state.semesterId));
      await tx.query(`INSERT INTO schedule_blocks (schedule_id, label, day, start_hour, end_hour, color)
        VALUES ($1, $2, $3, $4, $5, $6)`,
      [scheduleId, label, input.day, input.startHour, input.endHour, input.color ?? DEFAULT_BLOCK_COLOR]);
    });
  }

  /** Mueve o edita un bloque manual; es lo único arrastrable (RF-36). */
  updateBlock(userId: string, scheduleId: number, blockId: number, input: UpdateBlockDto): Promise<ScheduleView> {
    return this.mutate(userId, scheduleId, async (tx, state) => {
      const current = state.blocks.find((block) => block.id === blockId);
      if (!current) throw new NotFoundException('Bloque no encontrado');
      const next = {
        ...current,
        label: input.label === undefined ? current.label : this.cleanLabel(input.label),
        day: input.day ?? current.day,
        startHour: input.startHour ?? current.startHour,
        endHour: input.endHour ?? current.endHour,
        color: input.color ?? current.color,
      };
      assertHourRange(next.startHour, next.endHour);
      rejectIfInvalid(evaluate(state.groups,
        state.blocks.map((block) => block.id === blockId ? next : block), state.semesterId));
      await tx.query(`UPDATE schedule_blocks SET label = $3, day = $4, start_hour = $5, end_hour = $6, color = $7
        WHERE schedule_id = $1 AND id = $2`,
      [scheduleId, blockId, next.label, next.day, next.startHour, next.endHour, next.color]);
    });
  }

  removeBlock(userId: string, scheduleId: number, blockId: number): Promise<ScheduleView> {
    return this.mutate(userId, scheduleId, async (tx) => {
      const rows = await tx.query('DELETE FROM schedule_blocks WHERE schedule_id = $1 AND id = $2 RETURNING id',
        [scheduleId, blockId]);
      if (rows.length === 0) throw new NotFoundException('Bloque no encontrado');
    });
  }

  /** Validación sin sesión ni persistencia (RF-44): devuelve todas las violaciones. */
  async validate(input: ValidatePlanDto): Promise<Evaluation & { semester: SemesterView }> {
    const semester = input.semesterId
      ? await this.catalog.findSemester(input.semesterId)
      : await this.catalog.activeSemester();
    if (!semester) throw new NotFoundException(input.semesterId ? 'Semestre no encontrado' : 'No hay un semestre activo');
    const details = await this.catalog.findGroups(input.groupIds, null);
    if (details.length !== input.groupIds.length) {
      const found = new Set(details.map((detail) => detail.group.id));
      throw new BadRequestException(`Grupos inexistentes: ${input.groupIds.filter((id) => !found.has(id)).join(', ')}`);
    }
    const blocks = (input.blocks ?? []).map((block, index) => {
      assertHourRange(block.startHour, block.endHour);
      return { id: null, label: block.label?.trim() || `Bloque ${index + 1}`, day: block.day,
        startHour: block.startHour, endHour: block.endHour };
    });
    return { ...evaluate(details.map(toPlanned), blocks, semester.id), semester };
  }

  /** Bloquea el horario del propietario y exige un semestre activo (RF-37). */
  private async lock(tx: SqlQuery, userId: string, scheduleId: number): Promise<{ semesterId: number }> {
    const [row] = await tx.query<Row>(`SELECT s.id, s.semester_id, se.active
      FROM schedules s JOIN semesters se ON se.id = s.semester_id
      WHERE s.id = $1 AND s.user_id = $2 FOR UPDATE OF s`, [scheduleId, userId]);
    if (!row) throw new NotFoundException('Horario no encontrado');
    if (!row.active) {
      throw new PlannerRuleException('SEMESTER_CLOSED', 'El horario pertenece a un semestre cerrado y es de solo lectura');
    }
    return { semesterId: Number(row.semester_id) };
  }

  private mutate(userId: string, scheduleId: number,
    work: (tx: SqlQuery, state: ScheduleState) => Promise<void>): Promise<ScheduleView> {
    return this.sql.transaction(async (tx) => {
      const { semesterId } = await this.lock(tx, userId, scheduleId);
      await work(tx, await this.state(tx, scheduleId, semesterId));
      await tx.query('UPDATE schedules SET updated_at = now() WHERE id = $1', [scheduleId]);
      return this.view(tx, userId, scheduleId);
    });
  }

  private async state(tx: SqlQuery, scheduleId: number, semesterId: number): Promise<ScheduleState> {
    const groupRows = await tx.query<Row>('SELECT group_id, color FROM schedule_groups WHERE schedule_id = $1', [scheduleId]);
    const colors = new Map(groupRows.map((row) => [Number(row.group_id), String(row.color)]));
    const details = await this.catalog.findGroups([...colors.keys()], null, tx);
    const blockRows = await tx.query<Row>(`SELECT id, label, day, start_hour, end_hour, color
      FROM schedule_blocks WHERE schedule_id = $1`, [scheduleId]);
    return {
      semesterId,
      groups: details.map((detail) => ({ ...toPlanned(detail), color: colors.get(detail.group.id)! })),
      blocks: blockRows.map(blockFrom),
    };
  }

  private async view(db: SqlQuery, userId: string, scheduleId: number): Promise<ScheduleView> {
    const [row] = await db.query<Row>(`SELECT s.id, s.name, s.notes, s.created_at, s.updated_at,
        se.id AS semester_id, se.code, se.active, usp.study_plan_id
      FROM schedules s JOIN semesters se ON se.id = s.semester_id
      LEFT JOIN user_study_plans usp ON usp.user_id = s.user_id
      WHERE s.id = $1 AND s.user_id = $2`, [scheduleId, userId]);
    if (!row) throw new NotFoundException('Horario no encontrado');
    const groupRows = await db.query<Row>(
      'SELECT group_id, color FROM schedule_groups WHERE schedule_id = $1 ORDER BY added_at, group_id', [scheduleId]);
    const planId = row.study_plan_id === null || row.study_plan_id === undefined ? null : Number(row.study_plan_id);
    const details = new Map((await this.catalog.findGroups(groupRows.map((r) => Number(r.group_id)), planId, db))
      .map((detail) => [detail.group.id, detail]));
    const entries = groupRows.map((r) => {
      const detail = details.get(Number(r.group_id))!;
      return { groupId: detail.group.id, color: String(r.color), subject: detail.subject, group: detail.group };
    });
    const blocks = (await db.query<Row>(`SELECT id, label, day, start_hour, end_hour, color
      FROM schedule_blocks WHERE schedule_id = $1 ORDER BY day, start_hour, id`, [scheduleId])).map(blockFrom);
    return {
      id: Number(row.id), name: String(row.name), notes: String(row.notes),
      semester: { id: Number(row.semester_id), code: String(row.code), active: Boolean(row.active) },
      readOnly: !row.active, totalCredits: entries.reduce((sum, entry) => sum + entry.subject.credits, 0),
      maxCredits: MAX_CREDITS, createdAt: row.created_at as Date, updatedAt: row.updated_at as Date, entries, blocks,
    };
  }

  private cleanName(name: string): string {
    const clean = name.trim();
    if (!clean) throw new BadRequestException('El nombre del horario no puede estar vacío');
    return clean;
  }

  private cleanLabel(label: string): string {
    const clean = label.trim();
    if (!clean) throw new BadRequestException('La etiqueta del bloque no puede estar vacía');
    return clean;
  }
}
