import { Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import type {
  CampusView, ElectiveType, GroupDetail, GroupView, PlanSubjectView, PlanVersion, SemesterView,
  StudyPlanView, SubjectInfo,
} from './catalog.types.js';

type Row = Record<string, unknown>;
const num = (value: unknown): number => Number(value);
const numOrNull = (value: unknown): number | null => value === null || value === undefined ? null : Number(value);

/** Minúsculas, sin tildes y con comodines de LIKE escapados. */
export function searchTerms(q: string | undefined): string[] {
  if (!q) return [];
  return q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .split(/\s+/).filter(Boolean).slice(0, 6)
    .map((term) => `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
}

function subjectFrom(row: Row): SubjectInfo {
  return {
    id: num(row.subject_id), internalCode: String(row.internal_code), sniesCode: (row.snies_code as string) ?? null,
    name: String(row.subject_name), credits: num(row.credits),
    electiveType: (row.elective_type as ElectiveType) ?? null, level: numOrNull(row.level),
  };
}

function groupsFrom(rows: Row[]): Map<number, GroupView> {
  const groups = new Map<number, GroupView>();
  for (const row of rows) {
    const id = num(row.group_id);
    let group = groups.get(id);
    if (!group) {
      group = { id, code: String(row.group_code), teacher: String(row.teacher), semesterId: num(row.semester_id), sessions: [] };
      groups.set(id, group);
    }
    if (row.day !== null && row.day !== undefined) {
      group.sessions.push({ day: num(row.day), startHour: num(row.start_hour), endHour: num(row.end_hour),
        campus: row.campus_id === null ? null : { id: num(row.campus_id), name: String(row.campus_name) },
        room: String(row.room ?? '') });
    }
  }
  return groups;
}

const SUBJECT_COLUMNS = `s.id AS subject_id, s.internal_code, s.snies_code, s.name AS subject_name, s.credits`;
const GROUP_COLUMNS = `g.id AS group_id, g.code AS group_code, g.teacher, g.semester_id, g.subject_id,
  cs.day, cs.start_hour, cs.end_hour, cs.room, c.id AS campus_id, c.name AS campus_name`;
const GROUP_JOINS = `LEFT JOIN course_sessions cs ON cs.group_id = g.id LEFT JOIN campuses c ON c.id = cs.campus_id`;

@Injectable()
export class CatalogRepository {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  async listSemesters(): Promise<SemesterView[]> {
    const rows = await this.sql.query<Row>('SELECT id, code, active FROM semesters ORDER BY code DESC');
    return rows.map((r) => ({ id: num(r.id), code: String(r.code), active: Boolean(r.active) }));
  }

  async activeSemester(db: SqlQuery = this.sql): Promise<SemesterView | null> {
    const rows = await db.query<Row>('SELECT id, code, active FROM semesters WHERE active');
    return rows[0] ? { id: num(rows[0].id), code: String(rows[0].code), active: true } : null;
  }

  async findSemester(id: number): Promise<SemesterView | null> {
    const rows = await this.sql.query<Row>('SELECT id, code, active FROM semesters WHERE id = $1', [id]);
    return rows[0] ? { id: num(rows[0].id), code: String(rows[0].code), active: Boolean(rows[0].active) } : null;
  }

  async listCampuses(): Promise<CampusView[]> {
    const rows = await this.sql.query<Row>('SELECT id, name, faculty, address FROM campuses ORDER BY name');
    return rows.map((r) => ({ id: num(r.id), name: String(r.name), faculty: String(r.faculty),
      address: (r.address as string) ?? null }));
  }

  async listStudyPlans(): Promise<StudyPlanView[]> {
    const rows = await this.sql.query<Row>(
      'SELECT id, code, name, faculty, version FROM study_plans ORDER BY faculty, name, code, version DESC');
    return rows.map((r) => this.plan(r));
  }

  async findStudyPlan(id: number, db: SqlQuery = this.sql): Promise<StudyPlanView | null> {
    const rows = await db.query<Row>('SELECT id, code, name, faculty, version FROM study_plans WHERE id = $1', [id]);
    return rows[0] ? this.plan(rows[0]) : null;
  }

  /** Pensum de un plan, ordenado por nivel. */
  async listPlanSubjects(studyPlanId: number, db: SqlQuery = this.sql): Promise<SubjectInfo[]> {
    const rows = await db.query<Row>(`SELECT ${SUBJECT_COLUMNS}, ps.elective_type, ps.level
      FROM plan_subjects ps JOIN subjects s ON s.id = ps.subject_id
      WHERE ps.study_plan_id = $1 ORDER BY ps.level NULLS LAST, s.name`, [studyPlanId]);
    return rows.map(subjectFrom);
  }

  /** Prerrequisitos del plan, por id de la materia que los pide (R134). */
  async listPrerequisites(studyPlanId: number): Promise<Map<number, PlanSubjectView['prerequisites']>> {
    const rows = await this.sql.query<Row>(`SELECT r.subject_id AS requires, s.id, s.internal_code, s.name
      FROM plan_prerequisites r JOIN subjects s ON s.id = r.prerequisite_id
      WHERE r.study_plan_id = $1 ORDER BY s.name, s.internal_code`, [studyPlanId]);
    const bySubject = new Map<number, PlanSubjectView['prerequisites']>();
    for (const row of rows) {
      const list = bySubject.get(num(row.requires)) ?? [];
      list.push({ id: num(row.id), internalCode: String(row.internal_code), name: String(row.name) });
      bySubject.set(num(row.requires), list);
    }
    return bySubject;
  }

  /** Grupos con su asignatura; el tipo de electiva se resuelve respecto de studyPlanId. */
  async findGroups(groupIds: number[], studyPlanId: number | null, db: SqlQuery = this.sql): Promise<GroupDetail[]> {
    if (groupIds.length === 0) return [];
    const rows = await db.query<Row>(`SELECT ${GROUP_COLUMNS}, ${SUBJECT_COLUMNS}, ps.elective_type, ps.level
      FROM course_groups g
      JOIN subjects s ON s.id = g.subject_id
      LEFT JOIN plan_subjects ps ON ps.subject_id = s.id AND ps.study_plan_id = $2::bigint
      ${GROUP_JOINS}
      WHERE g.id = ANY($1::bigint[])
      ORDER BY g.id, cs.day, cs.start_hour`, [groupIds, studyPlanId]);
    const groups = groupsFrom(rows);
    const subjects = new Map(rows.map((row) => [num(row.group_id), subjectFrom(row)]));
    return [...groups.values()].map((group) => ({ group, subject: subjects.get(group.id)! }));
  }

  private plan(r: Row): StudyPlanView {
    return { id: num(r.id), code: String(r.code), name: String(r.name), faculty: String(r.faculty),
      version: r.version as PlanVersion };
  }
}
