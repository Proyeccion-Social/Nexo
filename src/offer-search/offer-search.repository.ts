import { Inject, Injectable } from '@nestjs/common';
import { campusStatus } from '../catalog/campus-status.js';
import type { ElectiveType, SubjectInfo } from '../catalog/catalog.types.js';
import { OPEN_REPORT, PROJECT_COLUMNS, PROJECT_JOIN, projectFrom } from '../catalog/group-columns.js';
import { planMembers } from '../catalog/plan-members.js';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import type { BusySlot } from './offer-search-rules.js';
import type { SearchGroupView } from './offer-search.types.js';
import type { SearchPosition } from './search-cursor.js';

type Row = Record<string, unknown>;

/** Filtros ya validados y normalizados. Los de grupo se cumplen todos en un mismo grupo (R030). */
export interface OfferFilters {
  semesterId: number;
  /** Términos de LIKE ya escapados, sobre nombre, código y SNIES. */
  terms: string[];
  /** Planes o carreras: basta con estar en uno (R165). */
  studyPlanIds?: number[];
  /** Lo cumple una materia que tenga alguno de esos tipos en al menos uno de los planes pedidos. */
  electiveTypes?: ElectiveType[];
  subjectIds?: number[];
  /** Sedes: basta con una clase en cualquiera de ellas. */
  campusIds?: number[];
  days?: number[];
  ranges?: { a: number; b: number }[];
  teacherTerms: string[];
  group?: { full: boolean; value: string };
  /** Facultad del proyecto que ofrece el grupo: basta con una. */
  faculties?: string[];
  busy?: BusySlot[];
}

export interface FoundSubject {
  subject: SubjectInfo;
  /** Su lugar en el orden: con el de la última se pide la página siguiente. */
  position: SearchPosition;
  groups: SearchGroupView[];
}

export interface FoundPage {
  /** De toda la búsqueda, no de la página. */
  totals: { subjects: number; groups: number };
  subjects: FoundSubject[];
  hasMore: boolean;
}

const numOrNull = (value: unknown): number | null => value === null || value === undefined ? null : Number(value);

@Injectable()
export class OfferSearchRepository {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  /**
   * Una sola consulta filtra, cuenta y pagina, así que los totales no pueden contradecir los resultados
   * (D058). Otra trae el detalle de los grupos de la página.
   */
  async search(filters: OfferFilters, after: SearchPosition | null, limit: number): Promise<FoundPage> {
    const params: unknown[] = [];
    // El tipo va siempre explícito: los valores llegan como texto y la base no puede adivinarlo.
    const bind = (value: unknown, type: string): string => `$${params.push(value)}::${type}`;
    const groupWhere = [`g.semester_id = ${bind(filters.semesterId, 'bigint')}`];
    const subjectWhere: string[] = [];
    const plans = filters.studyPlanIds && bind(filters.studyPlanIds, 'bigint[]');

    for (const term of filters.terms) {
      const p = bind(term, 'text');
      subjectWhere.push(`(s.name_search LIKE ${p} OR lower(s.internal_code) LIKE ${p} OR lower(coalesce(s.snies_code, '')) LIKE ${p})`);
    }
    if (filters.electiveTypes) subjectWhere.push(`m.types::text[] && ${bind(filters.electiveTypes, 'text[]')}`);
    if (filters.subjectIds) groupWhere.push(`g.subject_id = ANY(${bind(filters.subjectIds, 'bigint[]')})`);
    if (filters.campusIds) {
      groupWhere.push(`EXISTS (SELECT 1 FROM course_sessions x WHERE x.group_id = g.id
        AND x.campus_id = ANY(${bind(filters.campusIds, 'bigint[]')}))`);
    }
    if (filters.days || filters.ranges) {
      // Todas las sesiones deben caber; un grupo sin sesiones no cumple.
      const outside: string[] = [];
      if (filters.days) outside.push(`x.day <> ALL(${bind(filters.days, 'smallint[]')})`);
      if (filters.ranges) {
        // Comparaciones directas: con una subconsulta por sesión, este filtro tardaba más de 500 ms (R061).
        const inside = filters.ranges.map((r) =>
          `(x.start_hour >= ${bind(r.a, 'int')} AND x.end_hour <= ${bind(r.b, 'int')})`);
        outside.push(`NOT (${inside.join(' OR ')})`);
      }
      groupWhere.push('EXISTS (SELECT 1 FROM course_sessions x WHERE x.group_id = g.id)');
      groupWhere.push(`NOT EXISTS (SELECT 1 FROM course_sessions x WHERE x.group_id = g.id AND (${outside.join(' OR ')}))`);
    }
    for (const term of filters.teacherTerms) groupWhere.push(`g.teacher_search LIKE ${bind(term, 'text')}`);
    if (filters.group) {
      // Sin el sufijo ~…, que distingue números repetidos y no aparece en el PDF.
      const code = "split_part(g.code, '~', 1)";
      groupWhere.push(`${filters.group.full ? code : `split_part(${code}, '-', 2)`} = ${bind(filters.group.value, 'text')}`);
    }
    if (filters.faculties) {
      groupWhere.push(`g.project_code IN (SELECT code FROM study_plans WHERE faculty = ANY(${bind(filters.faculties, 'text[]')}))`);
    }
    if (filters.busy && filters.busy.length > 0) {
      // La misma regla de TimeSlot.overlaps: intervalos semiabiertos del mismo día (D060).
      groupWhere.push(`NOT EXISTS (SELECT 1 FROM course_sessions x
        JOIN jsonb_to_recordset(${bind(JSON.stringify(filters.busy), 'jsonb')}) AS o(subject bigint, day int, a int, z int)
          ON o.day = x.day AND x.start_hour < o.z AND o.a < x.end_hour
        WHERE x.group_id = g.id AND (o.subject IS NULL OR o.subject <> g.subject_id))`);
    }

    const seek = after
      ? `WHERE (rank, sort_name, sort_code) > (${bind(after.rank, 'int')}, ${bind(after.name, 'text')} COLLATE "C",
          ${bind(after.code, 'text')} COLLATE "C")`
      : '';
    const order = 'rank, sort_name, sort_code';
    // Un plan sin ningún semestre registrado no se puede separar por semestres: sale por nombre, como si no hubiera plan.
    const placed = plans && `${planMembers(plans)}, placed AS (SELECT bool_or(position BETWEEN 1 AND 99) AS by_level FROM members),`;
    const rows = await this.sql.query<Row>(`WITH ${placed ?? ''} hits AS MATERIALIZED (
        SELECT s.id AS subject_id, s.internal_code, s.snies_code, s.name, s.credits,
          ${plans ? 'm.elective_type, m.level, CASE WHEN placed.by_level THEN m.position ELSE 0 END' : "CASE WHEN s.common_elective THEN 'EXTRINSECA' END AS elective_type, NULL::int AS level, 0"} AS rank,
          s.name_search COLLATE "C" AS sort_name, s.internal_code COLLATE "C" AS sort_code,
          array_agg(g.id) AS group_ids
        FROM course_groups g JOIN subjects s ON s.id = g.subject_id
        ${plans ? 'JOIN members m ON m.subject_id = s.id CROSS JOIN placed' : ''}
        WHERE ${[...groupWhere, ...subjectWhere].join(' AND ')}
        GROUP BY s.id${plans ? ', m.elective_type, m.level, m.position, placed.by_level' : ''}),
      totals AS (SELECT count(*)::int AS total_subjects, coalesce(sum(cardinality(group_ids)), 0)::int AS total_groups FROM hits),
      page AS (SELECT * FROM hits ${seek} ORDER BY ${order} LIMIT ${bind(limit + 1, 'int')})
      SELECT t.total_subjects, t.total_groups, p.* FROM totals t LEFT JOIN page p ON TRUE ORDER BY ${order}`, params);

    const found = rows.filter((row) => row.subject_id !== null);
    const page = found.slice(0, limit);
    const groups = await this.groups(page.flatMap((row) => (row.group_ids as unknown[]).map(Number)), filters.campusIds);
    return {
      totals: { subjects: Number(rows[0].total_subjects), groups: Number(rows[0].total_groups) },
      hasMore: found.length > limit,
      subjects: page.map((row) => ({
        subject: {
          id: Number(row.subject_id), internalCode: String(row.internal_code), sniesCode: (row.snies_code as string) ?? null,
          name: String(row.name), credits: Number(row.credits),
          electiveType: (row.elective_type as ElectiveType) ?? null, level: numOrNull(row.level),
        },
        position: { rank: Number(row.rank), name: String(row.sort_name), code: String(row.sort_code) },
        groups: groups.get(Number(row.subject_id)) ?? [],
      })),
    };
  }

  /** Grupos con su proyecto y sus sesiones, por asignatura y ordenados por código. */
  private async groups(ids: number[], campusIds: number[] | undefined): Promise<Map<number, SearchGroupView[]>> {
    const bySubject = new Map<number, SearchGroupView[]>();
    if (ids.length === 0) return bySubject;
    const rows = await this.sql.query<Row>(`SELECT g.id, g.code, g.teacher, g.semester_id, g.subject_id, ${PROJECT_COLUMNS},
        cs.day, cs.start_hour, cs.end_hour, cs.room, c.id AS campus_id, c.name AS campus_name,
        ${OPEN_REPORT} AS open_report
      FROM course_groups g
      ${PROJECT_JOIN}
      LEFT JOIN course_sessions cs ON cs.group_id = g.id
      LEFT JOIN campuses c ON c.id = cs.campus_id
      WHERE g.id = ANY($1::bigint[])
      ORDER BY g.code, g.id, cs.day, cs.start_hour`, [ids]);
    const byId = new Map<number, SearchGroupView>();
    for (const row of rows) {
      const id = Number(row.id);
      let group = byId.get(id);
      if (!group) {
        group = {
          id, code: String(row.code), teacher: String(row.teacher), semesterId: Number(row.semester_id),
          project: projectFrom(row),
          sessions: [], openReport: row.open_report === true,
        };
        byId.set(id, group);
        const subjectId = Number(row.subject_id);
        if (!bySubject.has(subjectId)) bySubject.set(subjectId, []);
        bySubject.get(subjectId)!.push(group);
      }
      if (row.day !== null) {
        const campus = numOrNull(row.campus_id);
        group.sessions.push({ day: Number(row.day), startHour: Number(row.start_hour), endHour: Number(row.end_hour),
          campus: campus === null ? null : { id: campus, name: String(row.campus_name) }, room: String(row.room ?? ''),
          campusStatus: campusStatus(campus, campusIds) });
      }
    }
    return bySubject;
  }
}
