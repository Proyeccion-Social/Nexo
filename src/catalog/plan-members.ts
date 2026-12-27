/**
 * Qué materias traen uno o varios planes, con qué tipo y en qué semestre (R014, R165; D170). Es la única consulta que une
 * planes y materias: la usan la búsqueda, los horarios, el catálogo y el progreso, y por eso responden siempre lo mismo.
 *
 * Una carrera completa vale por su fila más todos sus planes. Si hay un plan guía, manda en el tipo, el semestre y el
 * orden: es el plan pedido, el único vigente de la carrera pedida, o la propia carrera cuando aún no tiene planes con
 * número. Con dos o más opciones no hay guía. Una materia que no está en el guía solo tiene los datos en los que
 * coinciden todos los planes que la traen.
 *
 * Devuelve expresiones para ir después de `WITH`. La que importa es `members`, con una fila por materia:
 * - `elective_type` y `level`: null si no se conocen o los planes no coinciden.
 * - `types`: todos los tipos que tiene en los planes pedidos.
 * - `sources`: los planes de los que salen esos datos.
 * - `position`: el orden por plan guía. El semestre; 100, electivas; 200, sin semestre; 250, en ningún plan con número; 300, solo en
 *   otros planes con número. 0 sin guía.
 *
 * @param ids expresión SQL de tipo `bigint[]` con los planes o carreras. Los que no existen no traen nada.
 * @param subjects condición opcional sobre `ps.subject_id`, para no leer el plan completo.
 */
export function planMembers(ids: string, subjects = 'TRUE'): string {
  return `picked AS (SELECT id, code, number FROM study_plans WHERE id = ANY(${ids})),
    scope AS (SELECT DISTINCT p.id, p.number, p.is_current FROM picked k
      JOIN study_plans p ON p.id = k.id OR (k.number IS NULL AND p.code = k.code)),
    guide AS (SELECT CASE WHEN k.number IS NOT NULL OR count(p.number) = 0 THEN k.id
        WHEN count(*) FILTER (WHERE p.is_current) = 1 THEN max(p.id) FILTER (WHERE p.is_current) END AS id
      FROM picked k CROSS JOIN scope p WHERE (SELECT count(*) FROM picked) = 1 GROUP BY k.id, k.number),
    ${/* La lista común solo decide cuando ningún plan con número habla de la materia: en ellos manda su CSV. */''}
    listed AS (SELECT ps.subject_id, ps.study_plan_id, ps.level, ps.elective_type AS own_type, p.number IS NOT NULL AS numbered,
        CASE WHEN p.number IS NULL AND s.common_elective THEN 'EXTRINSECA' ELSE ps.elective_type END AS elective_type,
        coalesce(ps.study_plan_id = (SELECT id FROM guide), FALSE) AS guides
      FROM scope p JOIN plan_subjects ps ON ps.study_plan_id = p.id JOIN subjects s ON s.id = ps.subject_id
      WHERE ${subjects}),
    ${/* La fila de la carrera sale de los horarios, que no dicen tipo ni semestre: no opina si algún plan sí la trae. */''}
    votes AS (SELECT *, numbered OR NOT bool_or(numbered) OVER same AS votes, bool_or(guides) OVER same AS guided
      FROM listed WINDOW same AS (PARTITION BY subject_id)),
    heard AS (SELECT *, CASE WHEN guided THEN guides ELSE votes END AS counts FROM votes),
    members AS (SELECT subject_id,
        CASE WHEN count(*) FILTER (WHERE counts) = count(elective_type) FILTER (WHERE counts)
          AND min(elective_type) FILTER (WHERE counts) = max(elective_type) FILTER (WHERE counts)
          THEN min(elective_type) FILTER (WHERE counts) END AS elective_type,
        CASE WHEN count(*) FILTER (WHERE counts) = count(level) FILTER (WHERE counts)
          AND min(level) FILTER (WHERE counts) = max(level) FILTER (WHERE counts)
          THEN min(level) FILTER (WHERE counts) END AS level,
        array_agg(elective_type) FILTER (WHERE votes) AS types,
        array_agg(study_plan_id) FILTER (WHERE counts) AS sources,
        CASE WHEN (SELECT id FROM guide) IS NULL THEN 0 WHEN NOT bool_or(guides) THEN CASE WHEN bool_or(numbered) THEN 300 ELSE 250 END
          ELSE min(CASE WHEN own_type IN ('INTRINSECA', 'EXTRINSECA') THEN 100 ELSE coalesce(level, 200) END) FILTER (WHERE guides)
        END::int AS position
      FROM heard GROUP BY subject_id)`;
}

/** Mayor `position` que devuelve `planMembers`: la de lo que solo está en otros planes de la carrera. */
export const LAST_POSITION = 300;
