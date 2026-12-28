import { Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import type {
  CampusView, ElectiveType, GroupDetail, GroupView, PlanPrerequisitesView, PrerequisiteView, SemesterView,
  StudyPlanListItem, StudyPlanView, SubjectInfo,
} from './catalog.types.js';
import { OPEN_REPORT, PROJECT_COLUMNS, PROJECT_JOIN, projectFrom } from './group-columns.js';
import { planMembers } from './plan-members.js';

type Row = Record<string, unknown>;
const num = (value: unknown): number => Number(value);
const numOrNull = (value: unknown): number | null => value === null || value === undefined ? null : Number(value);

/** Palabras de la búsqueda, listas para LIKE: en minúsculas, sin tildes y con sus comodines escapados. Solo cuentan las seis primeras. */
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
      group = { id, code: String(row.group_code), teacher: String(row.teacher), semesterId: num(row.semester_id),
        project: projectFrom(row), sessions: [], openReport: Boolean(row.open_report) };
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

function prerequisiteFrom(row: Row): PrerequisiteView {
  return { id: num(row.id), internalCode: String(row.internal_code), name: String(row.name) };
}

const SUBJECT_COLUMNS = `s.id AS subject_id, s.internal_code, s.snies_code, s.name AS subject_name, s.credits`;
// Tipo y semestre según el plan de `$2`, que puede ser null. Van con `members`, de planMembers.
const PLAN_DATA = `m.level, CASE WHEN $2::bigint IS NULL AND s.common_elective THEN 'EXTRINSECA' ELSE m.elective_type END AS elective_type`;
const GROUP_COLUMNS = `g.id AS group_id, g.code AS group_code, g.teacher, g.semester_id, g.subject_id,
  cs.day, cs.start_hour, cs.end_hour, cs.room, c.id AS campus_id, c.name AS campus_name`;
const PLAN_COLUMNS = 'p.id, p.code, p.name, p.faculty, p.number, p.is_current, p.incomplete_to';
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

  async findSemester(id: number, db: SqlQuery = this.sql): Promise<SemesterView | null> {
    const rows = await db.query<Row>('SELECT id, code, active FROM semesters WHERE id = $1', [id]);
    return rows[0] ? { id: num(rows[0].id), code: String(rows[0].code), active: Boolean(rows[0].active) } : null;
  }

  async listCampuses(): Promise<CampusView[]> {
    const rows = await this.sql.query<Row>('SELECT id, name, faculty, address FROM campuses ORDER BY name');
    return rows.map((r) => ({ id: num(r.id), name: String(r.name), faculty: String(r.faculty),
      address: (r.address as string) ?? null }));
  }

  /**
   * Carreras y planes en una lista plana: cada carrera, y enseguida sus planes con el vigente primero (D171). Las sedes
   * salen de los grupos que abre la carrera en ese semestre, así que siempre son las de la oferta cargada (R166).
   */
  async listStudyPlans(semesterId: number | null): Promise<StudyPlanListItem[]> {
    const rows = await this.sql.query<Row>(`SELECT ${PLAN_COLUMNS}, o.campus_ids
      FROM study_plans p
      LEFT JOIN study_plans career ON career.code = p.code AND career.number IS NULL
      LEFT JOIN (SELECT g.project_code, array_agg(DISTINCT cs.campus_id) AS campus_ids
        FROM course_groups g JOIN course_sessions cs ON cs.group_id = g.id
        WHERE g.semester_id = $1::bigint AND cs.campus_id IS NOT NULL
        GROUP BY g.project_code) o ON o.project_code = p.code
      ORDER BY p.faculty, career.name, p.code, p.number IS NOT NULL, p.is_current DESC, p.number DESC`, [semesterId]);
    return rows.map((r) => ({ ...this.plan(r),
      campusIds: ((r.campus_ids as unknown[] | null) ?? []).map(Number).sort((a, b) => a - b) }));
  }

  async findStudyPlan(id: number, db: SqlQuery = this.sql): Promise<StudyPlanView | null> {
    const rows = await db.query<Row>(`SELECT ${PLAN_COLUMNS} FROM study_plans p WHERE p.id = $1`, [id]);
    return rows[0] ? this.plan(rows[0]) : null;
  }

  /** Materias de un plan o de una carrera: por semestre si hay un plan guía, con las que no están en él al final (D170). */
  async listPlanSubjects(studyPlanId: number, db: SqlQuery = this.sql): Promise<SubjectInfo[]> {
    const rows = await db.query<Row>(`WITH ${planMembers('ARRAY[$1::bigint]')}
      SELECT ${SUBJECT_COLUMNS}, m.elective_type, m.level
      FROM members m JOIN subjects s ON s.id = m.subject_id
      ORDER BY m.position IN (0, 300), CASE WHEN m.position NOT IN (0, 300) THEN m.level END NULLS LAST, s.name`, [studyPlanId]);
    return rows.map(subjectFrom);
  }

  /** Prerrequisitos por id de la materia que los pide (R134). En una carrera, solo los que coinciden en sus planes. */
  async listPrerequisites(studyPlanId: number): Promise<Map<number, PrerequisiteView[]>> {
    const bySubject = new Map<number, PrerequisiteView[]>();
    for (const row of await this.prerequisites([studyPlanId], null)) {
      const list = bySubject.get(num(row.requires)) ?? [];
      list.push(prerequisiteFrom(row));
      bySubject.set(num(row.requires), list);
    }
    return bySubject;
  }

  /** Lo mismo de una sola materia, en cada plan pedido. Un plan que no los tiene registrados no sale (R179). */
  async subjectPrerequisites(subjectId: number, studyPlanIds: number[]): Promise<PlanPrerequisitesView[]> {
    const byPlan = new Map<number, PlanPrerequisitesView>();
    for (const row of await this.prerequisites(studyPlanIds, subjectId)) {
      const id = num(row.plan_id);
      const found = byPlan.get(id) ?? { prerequisites: [],
        studyPlan: { id, code: String(row.plan_code), name: String(row.plan_name), number: numOrNull(row.plan_number) } };
      found.prerequisites.push(prerequisiteFrom(row));
      byPlan.set(id, found);
    }
    return [...byPlan.values()];
  }

  async subjectExists(id: number): Promise<boolean> {
    return (await this.sql.query('SELECT 1 FROM subjects WHERE id = $1', [id])).length > 0;
  }

  /** Una fila por prerrequisito. Cada plan se resuelve por separado: juntos, `planMembers` solo daría lo que coincide en todos. */
  private prerequisites(studyPlanIds: number[], subjectId: number | null): Promise<Row[]> {
    return this.sql.query<Row>(`SELECT p.id AS plan_id, p.code AS plan_code, p.name AS plan_name, p.number AS plan_number,
        a.subject_id AS requires, s.id, s.internal_code, s.name
      FROM study_plans p
      CROSS JOIN LATERAL (WITH ${planMembers('ARRAY[p.id]', '($2::bigint IS NULL OR ps.subject_id = $2)')}
        SELECT m.subject_id, (SELECT CASE WHEN count(DISTINCT x.ids) = 1 THEN min(x.ids) END FROM (
            SELECT ARRAY(SELECT r.prerequisite_id FROM plan_prerequisites r
              WHERE r.study_plan_id = plan AND r.subject_id = m.subject_id ORDER BY 1) AS ids FROM unnest(m.sources) AS plan) x) AS ids
        FROM members m) a
      JOIN subjects s ON s.id = ANY(a.ids)
      WHERE p.id = ANY($1::bigint[])
      ORDER BY p.name, p.code, p.number NULLS FIRST, s.name, s.internal_code`, [studyPlanIds, subjectId]);
  }

  /** Grupos con su asignatura. El tipo y el semestre son los de `studyPlanId`, un plan o una carrera; null si no hay. */
  async findGroups(groupIds: number[], studyPlanId: number | null, db: SqlQuery = this.sql): Promise<GroupDetail[]> {
    if (groupIds.length === 0) return [];
    const members = planMembers('ARRAY[$2::bigint]', 'ps.subject_id IN (SELECT subject_id FROM course_groups WHERE id = ANY($1::bigint[]))');
    const rows = await db.query<Row>(`WITH ${members}
      SELECT ${GROUP_COLUMNS}, ${PROJECT_COLUMNS}, ${SUBJECT_COLUMNS}, ${PLAN_DATA},
        ${OPEN_REPORT} AND se.active AS open_report
      FROM course_groups g
      JOIN semesters se ON se.id = g.semester_id
      JOIN subjects s ON s.id = g.subject_id
      ${PROJECT_JOIN}
      LEFT JOIN members m ON m.subject_id = s.id
      ${GROUP_JOINS}
      WHERE g.id = ANY($1::bigint[])
      ORDER BY g.id, cs.day, cs.start_hour`, [groupIds, studyPlanId]);
    const groups = groupsFrom(rows);
    const subjects = new Map(rows.map((row) => [num(row.group_id), subjectFrom(row)]));
    return [...groups.values()].map((group) => ({ group, subject: subjects.get(group.id)! }));
  }

  /**
   * Materias por id, sin sus grupos. Las que no existen no salen.
   *
   * @param offeredIn si se pasa, solo las que tienen algún grupo en ese semestre.
   */
  async findSubjects(subjectIds: number[], studyPlanId: number | null, db: SqlQuery = this.sql,
    offeredIn: number | null = null): Promise<SubjectInfo[]> {
    if (subjectIds.length === 0) return [];
    const rows = await db.query<Row>(`WITH ${planMembers('ARRAY[$2::bigint]', 'ps.subject_id = ANY($1::bigint[])')}
      SELECT ${SUBJECT_COLUMNS}, ${PLAN_DATA}
      FROM subjects s
      LEFT JOIN members m ON m.subject_id = s.id
      WHERE s.id = ANY($1::bigint[])
        AND ($3::bigint IS NULL OR EXISTS (SELECT 1 FROM course_groups g WHERE g.subject_id = s.id AND g.semester_id = $3))`,
    [subjectIds, studyPlanId, offeredIn]);
    return rows.map(subjectFrom);
  }

  private plan(r: Row): StudyPlanView {
    return { id: num(r.id), code: String(r.code), name: String(r.name), faculty: String(r.faculty),
      number: numOrNull(r.number), current: Boolean(r.is_current), incompleteTo: numOrNull(r.incomplete_to) };
  }
}
