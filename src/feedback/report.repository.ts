import { Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { REPORTS_PER_DAY, type ReportStatus, type ReportType } from './report-rules.js';
import type { AdminReport, ReportContext, ReportEvent, ReportPage, ReportTarget } from './report.types.js';

export interface ReportFilters {
  userId?: string;
  id?: number;
  status?: ReportStatus;
  type?: ReportType;
  /** Términos de LIKE ya escapados, sobre el nombre y el código de la asignatura. */
  subjectTerms?: string[];
}

export interface NewReport {
  userId: string;
  type: ReportType;
  description: string;
  context: ReportContext;
  target: FoundTarget | null;
}

export interface FoundTarget {
  subjectId: string;
  groupId: string | null;
  copy: ReportTarget;
}

@Injectable()
export class ReportRepository {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  transaction<T>(work: (tx: SqlQuery) => Promise<T>): Promise<T> {
    return this.sql.transaction(work);
  }

  /**
   * Segundos que faltan para poder reportar otra vez; 0 si aún cabe. Bloquea la fila del usuario hasta el
   * final de la transacción: sus envíos simultáneos se cuentan uno por uno (D123).
   */
  async waitFor(tx: SqlQuery, userId: string): Promise<number> {
    await tx.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
    const [tenth] = await tx.query<{ wait: number }>(`SELECT ceil(extract(epoch FROM created_at + interval '24 hours' - now()))::int AS wait
      FROM reports WHERE user_id = $1 AND created_at > now() - interval '24 hours'
      ORDER BY created_at DESC OFFSET ${REPORTS_PER_DAY - 1} LIMIT 1`, [userId]);
    return tenth ? Math.max(tenth.wait, 1) : 0;
  }

  /** Asignatura con grupos en el semestre activo. */
  async subjectTarget(tx: SqlQuery, subjectId: number): Promise<FoundTarget | null> {
    const [row] = await tx.query<{ subjectId: string; semester: string; code: string; name: string }>(
      `SELECT s.id::text AS "subjectId", m.code AS semester, s.internal_code AS code, s.name
        FROM subjects s JOIN semesters m ON m.active
        WHERE s.id = $1 AND EXISTS (SELECT 1 FROM course_groups g WHERE g.subject_id = s.id AND g.semester_id = m.id)
        FOR KEY SHARE OF s`, [subjectId]);
    return row ? { subjectId: row.subjectId, groupId: null,
      copy: { kind: 'SUBJECT', semester: row.semester, subject: { code: row.code, name: row.name } } } : null;
  }

  /** Grupo del semestre activo, con todas sus sesiones o solo la indicada. */
  async groupTarget(tx: SqlQuery, groupId: number, session?: { day: number; startHour: number }): Promise<FoundTarget | null> {
    const [row] = await tx.query<{ subjectId: string; groupId: string; semester: string; subjectCode: string; name: string;
      code: string; teacher: string; sessions: NonNullable<ReportTarget['sessions']> }>(
      `SELECT s.id::text AS "subjectId", g.id::text AS "groupId", m.code AS semester, s.internal_code AS "subjectCode", s.name,
          g.code, g.teacher,
          (SELECT coalesce(json_agg(json_build_object('day', x.day, 'startHour', x.start_hour, 'endHour', x.end_hour,
              'campus', c.name, 'room', x.room) ORDER BY x.day, x.start_hour), '[]')
            FROM course_sessions x LEFT JOIN campuses c ON c.id = x.campus_id
            WHERE x.group_id = g.id AND ($2::int IS NULL OR (x.day = $2::int AND x.start_hour = $3::int))) AS sessions
        FROM course_groups g JOIN semesters m ON m.id = g.semester_id AND m.active JOIN subjects s ON s.id = g.subject_id
        WHERE g.id = $1 FOR KEY SHARE OF g`, [groupId, session?.day ?? null, session?.startHour ?? null]);
    if (!row || (session && row.sessions.length === 0)) return null;
    return { subjectId: row.subjectId, groupId: row.groupId,
      copy: { kind: session ? 'SESSION' : 'GROUP', semester: row.semester, subject: { code: row.subjectCode, name: row.name },
        group: { code: row.code, teacher: row.teacher }, sessions: row.sessions } };
  }

  async insert(tx: SqlQuery, { userId, type, description, context, target }: NewReport): Promise<number> {
    const [{ id }] = await tx.query<{ id: string }>(`INSERT INTO reports (user_id, type, description, subject_id, group_id, target, context)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb) RETURNING id`,
    [userId, type, description, target?.subjectId ?? null, target?.groupId ?? null,
      target ? JSON.stringify(target.copy) : null, JSON.stringify(context)]);
    return Number(id);
  }

  /** Del más reciente al más antiguo. Total y página salen de la misma consulta (D124). */
  async list(filters: ReportFilters, before: number | undefined, limit: number): Promise<ReportPage<AdminReport>> {
    const params: unknown[] = [];
    const bind = (value: unknown, type: string): string => `$${params.push(value)}::${type}`;
    const where = ['TRUE'];
    if (filters.userId !== undefined) where.push(`r.user_id = ${bind(filters.userId, 'bigint')}`);
    if (filters.id !== undefined) where.push(`r.id = ${bind(filters.id, 'bigint')}`);
    if (filters.status) where.push(`r.status = ${bind(filters.status, 'text')}`);
    if (filters.type) where.push(`r.type = ${bind(filters.type, 'text')}`);
    for (const term of filters.subjectTerms ?? []) {
      const p = bind(term, 'text');
      where.push(`EXISTS (SELECT 1 FROM subjects s WHERE s.id = r.subject_id AND (s.name_search LIKE ${p} OR lower(s.internal_code) LIKE ${p}))`);
    }
    const seek = before === undefined ? '' : `WHERE h.id < ${bind(before, 'bigint')}`;
    const rows = await this.sql.query<Record<string, unknown>>(`WITH hits AS MATERIALIZED (SELECT r.id FROM reports r WHERE ${where.join(' AND ')}),
        page AS (SELECT h.id FROM hits h ${seek} ORDER BY h.id DESC LIMIT ${bind(limit + 1, 'int')})
      SELECT t.total, r.id, r.type, r.description, r.target, r.context, r.status, r.version, r.created_at, e.note, e.created_at AS updated_at
      FROM (SELECT count(*)::int AS total FROM hits) t LEFT JOIN page p ON TRUE LEFT JOIN reports r ON r.id = p.id
      LEFT JOIN LATERAL (SELECT note, created_at FROM report_events WHERE report_id = r.id ORDER BY id DESC LIMIT 1) e ON TRUE
      ORDER BY r.id DESC`, params);
    const found = rows.filter((row) => row.id !== null);
    const items = found.slice(0, limit).map((row): AdminReport => ({
      id: Number(row.id), type: row.type as ReportType, description: String(row.description),
      target: row.target as ReportTarget | null, status: row.status as ReportStatus, createdAt: row.created_at as Date,
      note: row.note as string | null, updatedAt: row.updated_at as Date | null,
      context: row.context as ReportContext, version: Number(row.version),
    }));
    return { total: Number(rows[0].total), nextCursor: found.length > limit ? items[items.length - 1].id : null, items };
  }

  /** Historial de un reporte, del cambio más antiguo al más reciente. */
  events(reportId: number): Promise<ReportEvent[]> {
    return this.sql.query<ReportEvent>(`SELECT e.from_status AS "from", e.to_status AS "to", e.note, e.created_at AS at, u.nickname AS by
      FROM report_events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.report_id = $1 ORDER BY e.id`, [reportId]);
  }

  /** Bloquea el reporte hasta el final de la transacción. */
  async lock(tx: SqlQuery, id: number): Promise<{ status: ReportStatus; version: number } | null> {
    const [row] = await tx.query<{ status: ReportStatus; version: number }>(
      'SELECT status, version FROM reports WHERE id = $1 FOR UPDATE', [id]);
    return row ?? null;
  }

  /** Cambia el estado y lo apunta en el historial. */
  async changeStatus(tx: SqlQuery, id: number, change: { from: ReportStatus; to: ReportStatus; note: string; actorId: string }): Promise<void> {
    await tx.query('UPDATE reports SET status = $2, version = version + 1 WHERE id = $1', [id, change.to]);
    await tx.query('INSERT INTO report_events (report_id, actor_id, from_status, to_status, note) VALUES ($1, $2, $3, $4, $5)',
      [id, change.actorId, change.from, change.to, change.note]);
  }
}
