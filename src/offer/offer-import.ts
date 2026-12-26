import type { SqlExecutor, SqlQuery } from '../database/sql-executor.js';
import { lockCatalog } from './catalog-lock.js';
import { isCompleted, recognize, type KnownGroup } from './group-codes.js';
import { normalizeOffer, type GroupRow, type RawSubject } from './offer-normalize.js';

export interface ImportReport {
  semester: string;
  /** Si el semestre es ahora el activo. */
  active: boolean;
  /** Carreras que abren grupos en los archivos. */
  plans: number;
  subjects: number;
  groups: number;
  sessions: number;
  removedGroups: number;
  /** En todo Nexo, no solo en estos archivos. */
  subjectsWithoutCredits: number;
}

/**
 * Carga la oferta en una transacción. Es idempotente: actualiza grupos y sesiones, conserva los
 * créditos ya registrados. Los grupos que ya estaban conservan su id, y por eso también los horarios guardados, aunque los
 * archivos traigan otro salón u otro docente (R169). Con `prune` borra además los grupos desaparecidos que no estén en ningún
 * horario; solo tiene sentido si se suben todos los PDF del semestre.
 *
 * @throws Error si los archivos no traen ningún grupo.
 */
export function importOffer(sql: SqlExecutor, semester: string, raw: RawSubject[], activate: boolean, prune = false): Promise<ImportReport> {
  return sql.transaction((tx) => importOfferIn(tx, semester, raw, activate, prune));
}

/** Lo mismo que `importOffer`, dentro de una transacción ya abierta. */
export async function importOfferIn(tx: SqlQuery, semester: string, raw: RawSubject[], activate: boolean, prune: boolean): Promise<ImportReport> {
  const offer = normalizeOffer(raw);
  if (offer.groups.length === 0) throw new Error('Los archivos no contienen horarios reconocibles.');
  const json = (value: unknown) => JSON.stringify(value);

  await lockCatalog(tx);
  await tx.query('INSERT INTO semesters (code) VALUES ($1) ON CONFLICT (code) DO NOTHING', [semester]);
  const [{ id: semesterId }] = await tx.query<{ id: string }>('SELECT id FROM semesters WHERE code = $1 FOR UPDATE', [semester]);

  await tx.query(`INSERT INTO study_plans (code, name, faculty)
    SELECT code, name, faculty FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text, faculty text)
    ON CONFLICT (code) WHERE number IS NULL DO NOTHING`, [json(offer.plans)]);
  // Un plan cargado antes pudo crear la asignatura con otros ceros a la izquierda. Toma el código de los horarios y conserva
  // sus créditos y sus planes; si hay más de una así, o los horarios traen las dos formas, no se sabe cuál es (R168).
  await tx.query(`WITH offered AS (SELECT v.code, count(*) OVER (PARTITION BY ltrim(v.code, '0')) AS alike
        FROM jsonb_to_recordset($1::jsonb) AS v(code text)),
      renamed AS (SELECT o.code, min(s.id) AS id FROM offered o JOIN subjects s ON ltrim(s.internal_code, '0') = ltrim(o.code, '0')
        WHERE o.alike = 1 GROUP BY o.code HAVING count(*) = 1)
    UPDATE subjects s SET internal_code = r.code FROM renamed r WHERE s.id = r.id AND s.internal_code <> r.code`, [json(offer.subjects)]);
  await tx.query(`INSERT INTO subjects (internal_code, name, credits)
    SELECT code, name, 0 FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text)
    ON CONFLICT (internal_code) DO UPDATE SET name = EXCLUDED.name`, [json(offer.subjects)]);
  await tx.query(`INSERT INTO plan_subjects (study_plan_id, subject_id)
    SELECT p.id, s.id FROM jsonb_to_recordset($1::jsonb) AS v(plan text, subject text)
    JOIN study_plans p ON p.code = v.plan AND p.number IS NULL
    JOIN subjects s ON s.internal_code = v.subject
    ON CONFLICT (study_plan_id, subject_id) DO NOTHING`, [json(offer.planSubjects)]);

  const offered = await keepKnownGroups(tx, semesterId, offer.groups);
  const groups = json(offered.map(({ subject, code, teacher }) => ({ subject, code, teacher })));
  const ids = (await tx.query<{ id: string }>(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
    SELECT $1::bigint, s.id, v.code, v.teacher
    FROM jsonb_to_recordset($2::jsonb) AS v(subject text, code text, teacher text)
    JOIN subjects s ON s.internal_code = v.subject
    ON CONFLICT (semester_id, subject_id, code) DO UPDATE SET teacher = EXCLUDED.teacher
    RETURNING id`, [semesterId, groups])).map((row) => Number(row.id));

  const sessions = offered.flatMap((g) => g.sessions.map((s) => ({ subject: g.subject, code: g.code, ...s })));
  await tx.query('DELETE FROM course_sessions WHERE group_id = ANY($1::bigint[])', [ids]);
  await tx.query(`INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
    SELECT g.id, v.day, v."startHour", v."endHour", c.id, v.room
    FROM jsonb_to_recordset($2::jsonb)
      AS v(subject text, code text, day smallint, "startHour" smallint, "endHour" smallint, campus text, room text)
    JOIN subjects s ON s.internal_code = v.subject
    JOIN course_groups g ON g.semester_id = $1::bigint AND g.subject_id = s.id AND g.code = v.code
    LEFT JOIN campuses c ON c.name = v.campus`, [semesterId, json(sessions)]);

  // Solo se limpian grupos de las mismas asignaturas y carreras incluidas en los archivos.
  const removed = !prune ? [] : await tx.query(`DELETE FROM course_groups g
    USING subjects s, jsonb_to_recordset($2::jsonb) AS v(subject text, career text)
    WHERE g.semester_id = $1::bigint AND g.subject_id = s.id AND s.internal_code = v.subject
      AND split_part(g.code, '-', 1) = v.career AND NOT (g.id = ANY($3::bigint[]))
      AND NOT EXISTS (SELECT 1 FROM schedule_groups sg WHERE sg.group_id = g.id)
    RETURNING g.id`, [semesterId, json(offer.planSubjects.map((p) => ({ subject: p.subject, career: p.plan }))), ids]);

  if (activate) {
    await tx.query('UPDATE semesters SET active = FALSE WHERE active AND id <> $1::bigint', [semesterId]);
    await tx.query('UPDATE semesters SET active = TRUE WHERE id = $1::bigint', [semesterId]);
  }
  const [summary] = await tx.query<{ active: boolean; missing: number }>(`SELECT
    (SELECT active FROM semesters WHERE id = $1::bigint) AS active,
    (SELECT count(*)::int FROM subjects WHERE credits = 0) AS missing`, [semesterId]);

  return { semester, active: summary.active, plans: offer.plans.length, subjects: offer.subjects.length,
    groups: ids.length, sessions: sessions.length, removedGroups: removed.length, subjectsWithoutCredits: summary.missing };
}

/**
 * Pone a los grupos de la base el código que les toca ahora, si lo había completado Nexo con otra regla o con otros salones, y
 * devuelve los de los archivos con el código con el que se guardan. Va antes de guardarlos: se guardan por su código.
 */
async function keepKnownGroups(tx: SqlQuery, semesterId: string, offered: GroupRow[]): Promise<GroupRow[]> {
  // Basta con las materias donde algún grupo, de la base o de los archivos, tiene un código completado por Nexo.
  const known = await tx.query<KnownGroup>(`SELECT g.id::int AS id, s.internal_code AS subject, g.code, coalesce(
        jsonb_agg(jsonb_build_object('day', x.day, 'startHour', x.start_hour, 'endHour', x.end_hour)) FILTER (WHERE x.id IS NOT NULL), '[]') AS sessions
      FROM course_groups g JOIN subjects s ON s.id = g.subject_id LEFT JOIN course_sessions x ON x.group_id = g.id
      WHERE g.semester_id = $1::bigint AND (s.internal_code = ANY($2::text[]) OR EXISTS (SELECT 1 FROM course_groups o
        WHERE o.semester_id = g.semester_id AND o.subject_id = g.subject_id AND o.code ~ '(-S|~)[0-9a-f]{6}$'))
      GROUP BY g.id, s.internal_code`, [semesterId, [...new Set(offered.filter(({ code }) => isCompleted(code)).map(({ subject }) => subject))]]);
  const { renames, groups } = recognize(offered, known);
  if (renames.length) {
    // En dos pasos, porque dos grupos pueden intercambiar su código y la base no admite repetirlo ni por un momento.
    await tx.query("UPDATE course_groups SET code = '~' || id WHERE id = ANY($1::bigint[])", [renames.map(({ id }) => id)]);
    await tx.query(`UPDATE course_groups g SET code = v.code FROM jsonb_to_recordset($1::jsonb) AS v(id bigint, code text)
      WHERE g.id = v.id`, [JSON.stringify(renames)]);
  }
  return groups;
}
