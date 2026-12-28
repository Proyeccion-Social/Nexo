import type { ProjectView } from './catalog.types.js';

// Partes que comparten las consultas de grupos: la búsqueda, los horarios y las opciones de una materia. Todas llaman `g`
// a course_groups y reciben en `$1` los ids de los grupos.

/** Carrera que ofrece el grupo (R033). Va con PROJECT_JOIN y se lee con `projectFrom`. */
export const PROJECT_COLUMNS = 'g.project_code, pr.name AS project_name, pr.faculty AS project_faculty';
export const PROJECT_JOIN = 'LEFT JOIN study_plans pr ON pr.code = g.project_code AND pr.number IS NULL';

/** Si el grupo tiene un reporte de horario sin cerrar (R054). La lista se calcula una sola vez para todos los grupos. */
export const OPEN_REPORT = `g.id = ANY(ARRAY(SELECT r.group_id FROM reports r WHERE r.group_id = ANY($1::bigint[])
  AND r.type IN ('ERROR_HORARIO', 'CAMBIO_SALON') AND r.status IN ('PENDIENTE', 'EN_REVISION')))`;

/** null si el código del grupo no empieza por el de una carrera conocida. */
export function projectFrom(row: Record<string, unknown>): ProjectView | null {
  return row.project_name === null ? null
    : { code: String(row.project_code), name: String(row.project_name), faculty: String(row.project_faculty) };
}
