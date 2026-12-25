import type { SqlExecutor, SqlQuery } from '../database/sql-executor.js';
import { lockCatalog } from './catalog-lock.js';
import { normalizeOffer, type RawSubject } from './offer-normalize.js';

export interface ImportReport {
  semester: string;
  active: boolean;
  plans: number;
  subjects: number;
  groups: number;
  sessions: number;
  removedGroups: number;
  subjectsWithoutCredits: number;
}

/**
 * Carga la oferta en una transacción. Es idempotente: actualiza grupos y sesiones, conserva los
 * créditos ya registrados. Con `prune` borra además los grupos desaparecidos que no estén en ningún
 * horario; solo tiene sentido si se suben todos los PDF del semestre.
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
    ON CONFLICT (code, version) DO NOTHING`, [json(offer.plans)]);
  await tx.query(`INSERT INTO subjects (internal_code, name, credits)
    SELECT code, name, 0 FROM jsonb_to_recordset($1::jsonb) AS v(code text, name text)
    ON CONFLICT (internal_code) DO UPDATE SET name = EXCLUDED.name`, [json(offer.subjects)]);
  await tx.query(`INSERT INTO plan_subjects (study_plan_id, subject_id)
    SELECT p.id, s.id FROM jsonb_to_recordset($1::jsonb) AS v(plan text, subject text)
    JOIN study_plans p ON p.code = v.plan AND p.version = 'NUEVO'
    JOIN subjects s ON s.internal_code = v.subject
    ON CONFLICT (study_plan_id, subject_id) DO NOTHING`, [json(offer.planSubjects)]);

  const groups = json(offer.groups.map(({ subject, code, teacher, career }) => ({ subject, code, teacher, career })));
  const ids = (await tx.query<{ id: string }>(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
    SELECT $1::bigint, s.id, v.code, v.teacher
    FROM jsonb_to_recordset($2::jsonb) AS v(subject text, code text, teacher text)
    JOIN subjects s ON s.internal_code = v.subject
    ON CONFLICT (semester_id, subject_id, code) DO UPDATE SET teacher = EXCLUDED.teacher
    RETURNING id`, [semesterId, groups])).map((row) => Number(row.id));

  const sessions = offer.groups.flatMap((g) => g.sessions.map((s) => ({ subject: g.subject, code: g.code, ...s })));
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
