import { Inject, Injectable } from '@nestjs/common';
import { CatalogRepository } from '../catalog/catalog.repository.js';
import type { GroupDetail, SemesterView, SubjectInfo } from '../catalog/catalog.types.js';
import { SQL_EXECUTOR, sqlState, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { RuleViolation } from './domain/errors.js';
import { creditSummary, sumCredits } from './domain/credits.js';
import { MAX_CREDITS, Schedule, type OfferedGroup, type OfferedSubject, type ScheduleChange } from './domain/schedule.js';
import { SemesterPlan, type NewSchedule } from './domain/semester-plan.js';
import type { ScheduleBlockView, ScheduleSummary, ScheduleView } from './planner.types.js';

type Row = Record<string, unknown>;

// El dueño va en la consulta: un horario ajeno se ve igual que uno que no existe (R023).
const OWNED_SCHEDULE = `SELECT s.id, s.semester_id, s.version, se.active
  FROM schedules s JOIN semesters se ON se.id = s.semester_id
  WHERE s.id = $1 AND s.user_id = $2`;

/** Lo que las reglas necesitan de una materia del catálogo. */
export function toOfferedSubject({ id, name, credits }: SubjectInfo): OfferedSubject {
  return { subjectId: id, subjectName: name, credits };
}

/** Lo mismo de un grupo. */
export function toOffered({ group, subject }: GroupDetail): OfferedGroup {
  return {
    ...toOfferedSubject(subject), groupId: group.id, groupCode: group.code, semesterId: group.semesterId,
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
          WHERE sg.schedule_id = s.id AND sg.group_id IS NOT NULL) AS credits,
        (SELECT count(sg.group_id) FROM schedule_groups sg WHERE sg.schedule_id = s.id) AS group_count,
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
    const [row] = await db.query<Row>(`SELECT s.id, s.name, s.notes, s.version, s.created_at, s.updated_at,
        se.id AS semester_id, se.code, se.active, usp.study_plan_id
      FROM schedules s JOIN semesters se ON se.id = s.semester_id
      LEFT JOIN user_study_plans usp ON usp.user_id = s.user_id
      WHERE s.id = $1 AND s.user_id = $2`, [scheduleId, userId]);
    if (!row) return null;
    const { chosen, waiting } = await this.subjectRows(db, scheduleId);
    const planId = row.study_plan_id === null || row.study_plan_id === undefined ? null : Number(row.study_plan_id);
    const details = new Map((await this.catalog.findGroups(chosen.map((r) => Number(r.group_id)), planId, db))
      .map((detail) => [detail.group.id, detail]));
    const entries = chosen.map((r) => {
      const { group, subject } = details.get(Number(r.group_id))!;
      return { groupId: group.id, color: String(r.color), position: Number(r.position), subject, group };
    });
    const subjects = new Map((await this.catalog.findSubjects(waiting.map((r) => Number(r.subject_id)), planId, db))
      .map((subject) => [subject.id, subject]));
    const ungrouped = waiting.map((r) => (
      { color: String(r.color), position: Number(r.position), subject: subjects.get(Number(r.subject_id))! }));
    const totalCredits = sumCredits(entries.map(({ subject }) => subject));
    const blocks = (await db.query<Row>(`SELECT id, label, day, start_hour, end_hour, color
      FROM schedule_blocks WHERE schedule_id = $1 ORDER BY day, start_hour, id`, [scheduleId])).map(blockFrom);
    return {
      id: Number(row.id), name: String(row.name), notes: String(row.notes),
      semester: { id: Number(row.semester_id), code: String(row.code), active: Boolean(row.active) },
      readOnly: !row.active, version: Number(row.version), totalCredits, maxCredits: MAX_CREDITS,
      credits: creditSummary(totalCredits, ungrouped.map(({ subject }) => subject)),
      createdAt: row.created_at as Date, updatedAt: row.updated_at as Date, entries, ungrouped, blocks,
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

  /** Todos los grupos de esas materias en un semestre, por materia y solo con lo que miran las reglas (D226). */
  async offeredGroups(semesterId: number, subjectIds: number[]): Promise<Map<number, OfferedGroup[]>> {
    const rows = subjectIds.length === 0 ? [] : await this.sql.query<Row>(`SELECT g.id, g.code, s.id AS subject_id, s.name, s.credits,
        cs.day, cs.start_hour, cs.end_hour
      FROM course_groups g JOIN subjects s ON s.id = g.subject_id LEFT JOIN course_sessions cs ON cs.group_id = g.id
      WHERE g.semester_id = $1 AND g.subject_id = ANY($2::bigint[]) ORDER BY g.id`, [semesterId, subjectIds]);
    const groups = new Map<number, OfferedGroup>();
    for (const row of rows) {
      const groupId = Number(row.id);
      const group = groups.get(groupId) ?? { groupId, groupCode: String(row.code), semesterId, subjectId: Number(row.subject_id),
        subjectName: String(row.name), credits: Number(row.credits), sessions: [] };
      if (row.day !== null) group.sessions.push({ day: Number(row.day), startHour: Number(row.start_hour), endHour: Number(row.end_hour) });
      groups.set(groupId, group);
    }
    const bySubject = new Map<number, OfferedGroup[]>();
    for (const group of groups.values()) bySubject.set(group.subjectId, [...(bySubject.get(group.subjectId) ?? []), group]);
    return bySubject;
  }

  /** Grupos de una asignatura en un semestre, ordenados por código. */
  async subjectGroups(semesterId: number, subjectId: number): Promise<GroupDetail[]> {
    const rows = await this.sql.query<Row>(
      'SELECT id FROM course_groups WHERE semester_id = $1 AND subject_id = $2 ORDER BY code, id', [semesterId, subjectId]);
    const ids = rows.map((row) => Number(row.id));
    const details = new Map((await this.catalog.findGroups(ids, null)).map((detail) => [detail.group.id, detail]));
    return ids.map((id) => details.get(id)!);
  }

  /**
   * Bloquea al estudiante, para que el conteo de sus horarios sea fiable con creaciones simultáneas. Va antes que
   * cualquier bloqueo de un horario, igual que al eliminar la cuenta: en otro orden podrían esperarse entre sí.
   */
  async lockOwner(tx: SqlQuery, userId: string): Promise<void> {
    await tx.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  }

  /** Cupo de horarios del estudiante, que ya debe estar bloqueado con `lockOwner`. */
  async plan(tx: SqlQuery, userId: string, semester: SemesterView): Promise<SemesterPlan> {
    const [{ total }] = await tx.query<Row>(
      'SELECT count(*) AS total FROM schedules WHERE user_id = $1 AND semester_id = $2', [userId, semester.id]);
    return new SemesterPlan(semester, Number(total));
  }

  async insert(tx: SqlQuery, userId: string, schedule: NewSchedule): Promise<number> {
    const [{ id }] = await tx.query<Row>(`INSERT INTO schedules (user_id, semester_id, name, notes)
      VALUES ($1, $2, $3, $4) RETURNING id`, [userId, schedule.semesterId, schedule.name, schedule.notes]);
    return Number(id);
  }

  /** Nombre y notas de un horario que ya se bloqueó. */
  async text(tx: SqlQuery, scheduleId: number): Promise<{ name: string; notes: string }> {
    const [row] = await tx.query<Row>('SELECT name, notes FROM schedules WHERE id = $1', [scheduleId]);
    return { name: String(row.name), notes: String(row.notes) };
  }

  /** Copia las materias y los bloques de un horario a otro que está vacío. */
  async copyContents(tx: SqlQuery, fromId: number, toId: number): Promise<void> {
    await tx.query(`INSERT INTO schedule_groups (schedule_id, subject_id, group_id, color, position)
      SELECT $2, subject_id, group_id, color, position FROM schedule_groups WHERE schedule_id = $1`, [fromId, toId]);
    await tx.query(`INSERT INTO schedule_blocks (schedule_id, label, day, start_hour, end_hour, color)
      SELECT $2, label, day, start_hour, end_hour, color FROM schedule_blocks WHERE schedule_id = $1 ORDER BY id`, [fromId, toId]);
  }

  /**
   * Escribe solo lo que cambió: conserva el id de cada bloque y el orden de las materias. La versión sube si cambió el
   * contenido; el nombre y las notas no se deshacen y no la suben (D220).
   */
  async save(tx: SqlQuery, scheduleId: number, schedule: Schedule): Promise<void> {
    for (const change of schedule.changes) await this.write(tx, scheduleId, change);
    const changed = schedule.changes.some(({ type }) => type !== 'renamed' && type !== 'annotated');
    await tx.query('UPDATE schedules SET updated_at = now(), version = version + $2 WHERE id = $1', [scheduleId, changed ? 1 : 0]);
  }

  /** Borra el horario; sus grupos y bloques se borran en cascada (migración 0002). */
  async remove(tx: SqlQuery, scheduleId: number): Promise<void> {
    await tx.query('DELETE FROM schedules WHERE id = $1', [scheduleId]);
  }

  private async load(db: SqlQuery, scheduleId: number, row: Row): Promise<Schedule> {
    const { chosen, waiting } = await this.subjectRows(db, scheduleId);
    const colors = new Map([...chosen, ...waiting].map((r) => [Number(r.subject_id), String(r.color)]));
    const details = await this.catalog.findGroups(chosen.map((r) => Number(r.group_id)), null, db);
    const subjects = await this.catalog.findSubjects(waiting.map((r) => Number(r.subject_id)), null, db);
    const blockRows = await db.query<Row>(`SELECT id, label, day, start_hour, end_hour, color
      FROM schedule_blocks WHERE schedule_id = $1`, [scheduleId]);
    return new Schedule({
      semesterId: Number(row.semester_id), closed: !row.active, version: Number(row.version),
      groups: details.map((detail) => ({ ...toOffered(detail), color: colors.get(detail.subject.id)! })),
      ungrouped: subjects.map((subject) => ({ ...toOfferedSubject(subject), color: colors.get(subject.id)! })),
      blocks: blockRows.map(blockFrom),
    });
  }

  /** Materias guardadas, por su puesto: las que tienen grupo y las que no. */
  private async subjectRows(db: SqlQuery, scheduleId: number): Promise<{ chosen: Row[]; waiting: Row[] }> {
    const rows = await db.query<Row>(`SELECT subject_id, group_id, color, position FROM schedule_groups
      WHERE schedule_id = $1 ORDER BY position, added_at, subject_id`, [scheduleId]);
    return { chosen: rows.filter((r) => r.group_id !== null), waiting: rows.filter((r) => r.group_id === null) };
  }

  /** Agrega una materia al final de la lista. `groupId` es null si va sin grupo. */
  private async insertSubject(tx: SqlQuery, scheduleId: number, groupId: number | null,
    { subjectId, subjectName, color }: OfferedSubject & { color: string }): Promise<void> {
    try {
      await tx.query(`INSERT INTO schedule_groups (schedule_id, group_id, subject_id, color, position)
        SELECT $1, $2, $3, $4, coalesce(max(position), 0) + 1 FROM schedule_groups WHERE schedule_id = $1`,
      [scheduleId, groupId, subjectId, color]);
    } catch (error) {
      // Segunda barrera: la llave de la base, por si el bloqueo no bastara.
      if (sqlState(error) !== '23505') throw error;
      throw new RuleViolation('SUBJECT_ALREADY_IN_SCHEDULE', `${subjectName} ya está en el horario`);
    }
  }

  /** Deja las materias y los bloques exactamente como vienen. Los bloques que siguen conservan su id. */
  private async replace(tx: SqlQuery, scheduleId: number,
    { subjects, blocks }: Extract<ScheduleChange, { type: 'contentsRestored' }>): Promise<void> {
    await tx.query('DELETE FROM schedule_groups WHERE schedule_id = $1 AND subject_id <> ALL($2::bigint[])',
      [scheduleId, subjects.map(({ subjectId }) => subjectId)]);
    const rows = subjects.map(({ subjectId, groupId, color }, index) => ({ subject: subjectId, grp: groupId, color, position: index + 1 }));
    await tx.query(`INSERT INTO schedule_groups (schedule_id, subject_id, group_id, color, position)
      SELECT $1, x.subject, x.grp, x.color, x.position
      FROM jsonb_to_recordset($2::jsonb) AS x(subject bigint, grp bigint, color text, position int)
      ON CONFLICT (schedule_id, subject_id) DO UPDATE
        SET group_id = EXCLUDED.group_id, color = EXCLUDED.color, position = EXCLUDED.position`, [scheduleId, JSON.stringify(rows)]);
    await tx.query('DELETE FROM schedule_blocks WHERE schedule_id = $1 AND id <> ALL($2::bigint[])',
      [scheduleId, blocks.flatMap(({ id }) => id ?? [])]);
    for (const block of blocks) await this.write(tx, scheduleId, { type: block.id === null ? 'blockAdded' : 'blockUpdated', block });
  }

  private async write(tx: SqlQuery, scheduleId: number, change: ScheduleChange): Promise<void> {
    switch (change.type) {
      case 'renamed':
        await tx.query('UPDATE schedules SET name = $2 WHERE id = $1', [scheduleId, change.name]);
        return;
      case 'annotated':
        await tx.query('UPDATE schedules SET notes = $2 WHERE id = $1', [scheduleId, change.notes]);
        return;
      case 'groupAdded':
        return this.insertSubject(tx, scheduleId, change.group.groupId, change.group);
      case 'subjectAdded':
        return this.insertSubject(tx, scheduleId, null, change.subject);
      case 'contentsRestored':
        return this.replace(tx, scheduleId, change);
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
      case 'subjectRecolored':
        await tx.query('UPDATE schedule_groups SET color = $3 WHERE schedule_id = $1 AND subject_id = $2',
          [scheduleId, change.subjectId, change.color]);
        return;
      case 'subjectRemoved':
        await tx.query('DELETE FROM schedule_groups WHERE schedule_id = $1 AND subject_id = $2', [scheduleId, change.subjectId]);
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
