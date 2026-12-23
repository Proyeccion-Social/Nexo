import { Inject, Injectable } from '@nestjs/common';
import { CatalogRepository } from '../catalog/catalog.repository.js';
import type { GroupDetail, SemesterView } from '../catalog/catalog.types.js';
import { SQL_EXECUTOR, sqlState, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { RuleViolation } from './domain/errors.js';
import { MAX_CREDITS, Schedule, type OfferedGroup, type ScheduleChange } from './domain/schedule.js';
import { SemesterPlan, type NewSchedule } from './domain/semester-plan.js';
import type { ScheduleBlockView, ScheduleSummary, ScheduleView } from './planner.types.js';

type Row = Record<string, unknown>;

// El dueño va en la consulta: un horario ajeno se ve igual que uno que no existe (R023).
const OWNED_SCHEDULE = `SELECT s.id, s.semester_id, se.active
  FROM schedules s JOIN semesters se ON se.id = s.semester_id
  WHERE s.id = $1 AND s.user_id = $2`;

/** Lo que las reglas necesitan de un grupo del catálogo. */
export function toOffered({ group, subject }: GroupDetail): OfferedGroup {
  return {
    groupId: group.id, subjectId: subject.id, subjectName: subject.name, groupCode: group.code,
    credits: subject.credits, semesterId: group.semesterId,
    sessions: group.sessions.map(({ day, startHour, endHour }) => ({ day, startHour, endHour })),
  };
}

function blockFrom(row: Row): ScheduleBlockView {
  return { id: Number(row.id), label: String(row.label), day: Number(row.day), startHour: Number(row.start_hour),
    endHour: Number(row.end_hour), color: String(row.color) };
}

/** SQL de los horarios. Los métodos que reciben `tx` corren dentro de la transacción del servicio. */
@Injectable()
export class ScheduleRepository {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    private readonly catalog: CatalogRepository,
  ) {}

  transaction<T>(work: (tx: SqlQuery) => Promise<T>): Promise<T> {
    return this.sql.transaction(work);
  }

  /**
   * Resumen de todos los horarios: del semestre más reciente al más antiguo y, en cada uno, por orden de
   * creación.
   */
  async summaries(userId: string): Promise<ScheduleSummary[]> {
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

  /**
   * Horario con el detalle de la oferta, para mostrarlo; null si no existe o es ajeno. El tipo de electiva sale
   * del plan de estudios guardado en la cuenta.
   */
  async view(userId: string, scheduleId: number, db: SqlQuery = this.sql): Promise<ScheduleView | null> {
    const [row] = await db.query<Row>(`SELECT s.id, s.name, s.notes, s.created_at, s.updated_at,
        se.id AS semester_id, se.code, se.active, usp.study_plan_id
      FROM schedules s JOIN semesters se ON se.id = s.semester_id
      LEFT JOIN user_study_plans usp ON usp.user_id = s.user_id
      WHERE s.id = $1 AND s.user_id = $2`, [scheduleId, userId]);
    if (!row) return null;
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

  /**
   * Carga un horario para modificarlo y bloquea su fila hasta el fin de la transacción, para que dos cambios
   * simultáneos no se pisen. null si no existe o es ajeno.
   */
  async lock(tx: SqlQuery, userId: string, scheduleId: number): Promise<Schedule | null> {
    const [row] = await tx.query<Row>(`${OWNED_SCHEDULE} FOR UPDATE OF s`, [scheduleId, userId]);
    return row ? this.load(tx, scheduleId, row) : null;
  }

  /** Carga un horario solo para consultarlo, sin bloquearlo; null si no existe o es ajeno. */
  async read(userId: string, scheduleId: number): Promise<Schedule | null> {
    const [row] = await this.sql.query<Row>(OWNED_SCHEDULE, [scheduleId, userId]);
    return row ? this.load(this.sql, scheduleId, row) : null;
  }

  /** Grupos de una asignatura en un semestre, ordenados por código. */
  async subjectGroups(semesterId: number, subjectId: number): Promise<GroupDetail[]> {
    const rows = await this.sql.query<Row>(
      'SELECT id FROM course_groups WHERE semester_id = $1 AND subject_id = $2 ORDER BY code, id', [semesterId, subjectId]);
    const ids = rows.map((row) => Number(row.id));
    const details = new Map((await this.catalog.findGroups(ids, null)).map((detail) => [detail.group.id, detail]));
    return ids.map((id) => details.get(id)!);
  }

  /** Bloquea al estudiante para que el conteo de sus horarios sea fiable con creaciones simultáneas. */
  async lockPlan(tx: SqlQuery, userId: string, semester: SemesterView): Promise<SemesterPlan> {
    await tx.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const [{ total }] = await tx.query<Row>(
      'SELECT count(*) AS total FROM schedules WHERE user_id = $1 AND semester_id = $2', [userId, semester.id]);
    return new SemesterPlan(semester, Number(total));
  }

  async insert(tx: SqlQuery, userId: string, schedule: NewSchedule): Promise<number> {
    const [{ id }] = await tx.query<Row>(`INSERT INTO schedules (user_id, semester_id, name, notes)
      VALUES ($1, $2, $3, $4) RETURNING id`, [userId, schedule.semesterId, schedule.name, schedule.notes]);
    return Number(id);
  }

  /** Escribe solo lo que cambió: conserva el id de cada bloque y el orden de los grupos. */
  async save(tx: SqlQuery, scheduleId: number, schedule: Schedule): Promise<void> {
    for (const change of schedule.changes) await this.write(tx, scheduleId, change);
    await tx.query('UPDATE schedules SET updated_at = now() WHERE id = $1', [scheduleId]);
  }

  /** Borra el horario; sus grupos y bloques se borran en cascada (migración 0002). */
  async remove(tx: SqlQuery, scheduleId: number): Promise<void> {
    await tx.query('DELETE FROM schedules WHERE id = $1', [scheduleId]);
  }

  private async load(db: SqlQuery, scheduleId: number, row: Row): Promise<Schedule> {
    const groupRows = await db.query<Row>('SELECT group_id, color FROM schedule_groups WHERE schedule_id = $1', [scheduleId]);
    const colors = new Map(groupRows.map((r) => [Number(r.group_id), String(r.color)]));
    const details = await this.catalog.findGroups([...colors.keys()], null, db);
    const blockRows = await db.query<Row>(`SELECT id, label, day, start_hour, end_hour, color
      FROM schedule_blocks WHERE schedule_id = $1`, [scheduleId]);
    return new Schedule({
      semesterId: Number(row.semester_id), closed: !row.active,
      groups: details.map((detail) => ({ ...toOffered(detail), color: colors.get(detail.group.id)! })),
      blocks: blockRows.map(blockFrom),
    });
  }

  private async write(tx: SqlQuery, scheduleId: number, change: ScheduleChange): Promise<void> {
    switch (change.type) {
      case 'renamed':
        await tx.query('UPDATE schedules SET name = $2 WHERE id = $1', [scheduleId, change.name]);
        return;
      case 'annotated':
        await tx.query('UPDATE schedules SET notes = $2 WHERE id = $1', [scheduleId, change.notes]);
        return;
      case 'groupAdded': {
        const { groupId, subjectId, subjectName, color } = change.group;
        try {
          await tx.query('INSERT INTO schedule_groups (schedule_id, group_id, subject_id, color) VALUES ($1, $2, $3, $4)',
            [scheduleId, groupId, subjectId, color]);
        } catch (error) {
          // Segunda barrera: la restricción única de la base, por si el bloqueo no bastara.
          if (sqlState(error) !== '23505') throw error;
          throw new RuleViolation('SUBJECT_ALREADY_IN_SCHEDULE', `${subjectName} ya está en el horario`);
        }
        return;
      }
      case 'groupChanged':
        await tx.query('UPDATE schedule_groups SET group_id = $3 WHERE schedule_id = $1 AND subject_id = $2',
          [scheduleId, change.subjectId, change.groupId]);
        return;
      case 'groupRecolored':
        await tx.query('UPDATE schedule_groups SET color = $3 WHERE schedule_id = $1 AND group_id = $2',
          [scheduleId, change.groupId, change.color]);
        return;
      case 'groupRemoved':
        await tx.query('DELETE FROM schedule_groups WHERE schedule_id = $1 AND group_id = $2', [scheduleId, change.groupId]);
        return;
      case 'blockAdded': {
        const { label, day, startHour, endHour, color } = change.block;
        await tx.query(`INSERT INTO schedule_blocks (schedule_id, label, day, start_hour, end_hour, color)
          VALUES ($1, $2, $3, $4, $5, $6)`, [scheduleId, label, day, startHour, endHour, color]);
        return;
      }
      case 'blockUpdated': {
        const { id, label, day, startHour, endHour, color } = change.block;
        await tx.query(`UPDATE schedule_blocks SET label = $3, day = $4, start_hour = $5, end_hour = $6, color = $7
          WHERE schedule_id = $1 AND id = $2`, [scheduleId, id, label, day, startHour, endHour, color]);
        return;
      }
      case 'blockRemoved':
        await tx.query('DELETE FROM schedule_blocks WHERE schedule_id = $1 AND id = $2', [scheduleId, change.blockId]);
    }
  }
}
