-- Prerrequisitos de los planes y estado de las cargas de oferta (feature 14, R041, R133, R134; D160).
-- Solo añade. La 0005 está reservada para la feature 12: puede aplicarse después de esta.
BEGIN;

-- Dependen del plan: una materia puede tener otros en otro plan. Solo informan (RF-2.5).
CREATE TABLE plan_prerequisites (
  study_plan_id BIGINT NOT NULL,
  subject_id BIGINT NOT NULL,
  prerequisite_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  PRIMARY KEY (study_plan_id, subject_id, prerequisite_id),
  CONSTRAINT fk_plan_prerequisites_subject FOREIGN KEY (study_plan_id, subject_id)
    REFERENCES plan_subjects (study_plan_id, subject_id) ON DELETE CASCADE,
  CONSTRAINT ck_plan_prerequisites_self CHECK (subject_id <> prerequisite_id)
);
CREATE INDEX ix_plan_prerequisites_prerequisite ON plan_prerequisites (prerequisite_id);

CREATE TABLE offer_imports (
  id UUID PRIMARY KEY,
  semester VARCHAR(6) NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'processing',
  report JSONB,
  error VARCHAR(500),
  -- Señal de vida del proceso que la atiende: sin ella, la carga se da por interrumpida (D165).
  heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  CONSTRAINT ck_offer_imports_status CHECK (status IN ('processing', 'done', 'failed'))
);
-- Una sola carga a la vez, también entre procesos.
CREATE UNIQUE INDEX uq_offer_imports_processing ON offer_imports (status) WHERE status = 'processing';
CREATE INDEX ix_offer_imports_created ON offer_imports (created_at);

COMMIT;
