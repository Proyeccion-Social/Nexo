-- Modelo académico y planeador de horarios. Aplicar una sola vez después de 0001.
-- Decisiones de la revisión ER (15-oct-2026): sede por sesión (RF-48), SNIES y tipo
-- de electiva por plan (RF-28, RF-30), versión de plan (RF-31), total de créditos
-- calculado (RF-40) y horarios eliminados con la cuenta (RF-06).
BEGIN;

CREATE TABLE semesters (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(6) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_semesters_code UNIQUE (code),
  CONSTRAINT ck_semesters_code CHECK (code ~ '^[0-9]{4}-[13]$')
);
-- Un solo semestre activo.
CREATE UNIQUE INDEX uq_semesters_single_active ON semesters (active) WHERE active;

CREATE TABLE campuses (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  faculty VARCHAR(120) NOT NULL,
  address VARCHAR(255),
  CONSTRAINT uq_campuses_name UNIQUE (name)
);

CREATE TABLE study_plans (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(10) NOT NULL,
  name VARCHAR(255) NOT NULL,
  faculty VARCHAR(120) NOT NULL,
  version VARCHAR(10) NOT NULL DEFAULT 'NUEVO',
  CONSTRAINT uq_study_plans_code_version UNIQUE (code, version),
  CONSTRAINT ck_study_plans_version CHECK (version IN ('ANTIGUO', 'NUEVO'))
);

CREATE TABLE subjects (
  id BIGSERIAL PRIMARY KEY,
  internal_code VARCHAR(20) NOT NULL,
  snies_code VARCHAR(30),
  name VARCHAR(255) NOT NULL,
  credits SMALLINT NOT NULL,
  -- Nombre en minúsculas y sin tildes para la búsqueda (RF-39), sin depender de unaccent.
  name_search TEXT GENERATED ALWAYS AS (
    translate(lower(name), 'ÁÉÍÓÚÜÑáéíóúüñ', 'aeiouunaeiouun')
  ) STORED,
  CONSTRAINT uq_subjects_internal_code UNIQUE (internal_code),
  CONSTRAINT ck_subjects_credits CHECK (credits BETWEEN 0 AND 30)
);

CREATE TABLE plan_subjects (
  study_plan_id BIGINT NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
  subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  elective_type VARCHAR(20) NOT NULL DEFAULT 'NINGUNA',
  level SMALLINT,
  PRIMARY KEY (study_plan_id, subject_id),
  CONSTRAINT ck_plan_subjects_elective CHECK (elective_type IN ('INTRINSECA', 'EXTRINSECA', 'NINGUNA')),
  CONSTRAINT ck_plan_subjects_level CHECK (level IS NULL OR level BETWEEN 1 AND 12)
);
CREATE INDEX ix_plan_subjects_subject ON plan_subjects (subject_id);

CREATE TABLE course_groups (
  id BIGSERIAL PRIMARY KEY,
  semester_id BIGINT NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL,
  teacher VARCHAR(255) NOT NULL DEFAULT 'POR ASIGNAR',
  CONSTRAINT uq_course_groups_code UNIQUE (semester_id, subject_id, code),
  -- Permite que schedule_groups garantice que subject_id corresponde al grupo.
  CONSTRAINT uq_course_groups_id_subject UNIQUE (id, subject_id)
);
CREATE INDEX ix_course_groups_subject ON course_groups (subject_id);

CREATE TABLE course_sessions (
  id BIGSERIAL PRIMARY KEY,
  group_id BIGINT NOT NULL REFERENCES course_groups(id) ON DELETE CASCADE,
  day SMALLINT NOT NULL,
  start_hour SMALLINT NOT NULL,
  end_hour SMALLINT NOT NULL,
  campus_id BIGINT REFERENCES campuses(id) ON DELETE SET NULL,
  room VARCHAR(255) NOT NULL DEFAULT '',
  CONSTRAINT ck_course_sessions_day CHECK (day BETWEEN 1 AND 7),
  CONSTRAINT ck_course_sessions_hours CHECK (start_hour >= 0 AND end_hour <= 24 AND start_hour < end_hour)
);
CREATE INDEX ix_course_sessions_group ON course_sessions (group_id);
CREATE INDEX ix_course_sessions_campus ON course_sessions (campus_id);

CREATE TABLE schedules (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester_id BIGINT NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  name VARCHAR(60) NOT NULL,
  notes VARCHAR(2000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_schedules_name CHECK (length(btrim(name)) > 0)
);
CREATE INDEX ix_schedules_user_semester ON schedules (user_id, semester_id);

CREATE TABLE schedule_groups (
  schedule_id BIGINT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  group_id BIGINT NOT NULL,
  subject_id BIGINT NOT NULL,
  color CHAR(7) NOT NULL DEFAULT '#3F51B5',
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (schedule_id, group_id),
  CONSTRAINT fk_schedule_groups_group FOREIGN KEY (group_id, subject_id)
    REFERENCES course_groups (id, subject_id) ON DELETE RESTRICT,
  -- Una asignatura por horario (RF-29 / R019), como barrera ante carreras.
  CONSTRAINT uq_schedule_groups_subject UNIQUE (schedule_id, subject_id),
  CONSTRAINT ck_schedule_groups_color CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE TABLE schedule_blocks (
  id BIGSERIAL PRIMARY KEY,
  schedule_id BIGINT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  label VARCHAR(60) NOT NULL,
  day SMALLINT NOT NULL,
  start_hour SMALLINT NOT NULL,
  end_hour SMALLINT NOT NULL,
  color CHAR(7) NOT NULL DEFAULT '#9E9E9E',
  CONSTRAINT ck_schedule_blocks_day CHECK (day BETWEEN 1 AND 7),
  CONSTRAINT ck_schedule_blocks_hours CHECK (start_hour >= 0 AND end_hour <= 24 AND start_hour < end_hour),
  CONSTRAINT ck_schedule_blocks_color CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT ck_schedule_blocks_label CHECK (length(btrim(label)) > 0)
);
CREATE INDEX ix_schedule_blocks_schedule ON schedule_blocks (schedule_id);

CREATE TABLE user_study_plans (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  study_plan_id BIGINT NOT NULL REFERENCES study_plans(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_approved_subjects (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  PRIMARY KEY (user_id, subject_id)
);

COMMIT;
