-- Planes de estudio por número (feature 16, R011, R014, R041; D169). La 0005 sigue reservada para la feature 12.
-- Una fila sin número es la carrera completa, y es la que ya existía: conserva su id, que guardan las cuentas. Cada plan
-- es otra fila de la misma carrera. Quita `version`: para volver atrás hay que restaurar una copia.
BEGIN;

ALTER TABLE study_plans
  ADD COLUMN number INTEGER,
  ADD COLUMN is_current BOOLEAN NOT NULL DEFAULT FALSE,
  -- Último semestre que trae un plan sin terminar; NULL si está completo.
  ADD COLUMN incomplete_to SMALLINT,
  ADD CONSTRAINT ck_study_plans_number CHECK (number > 0),
  ADD CONSTRAINT ck_study_plans_incomplete CHECK (incomplete_to BETWEEN 1 AND 12),
  ADD CONSTRAINT ck_study_plans_state CHECK (
    (number IS NOT NULL OR (NOT is_current AND incomplete_to IS NULL))
    AND NOT (is_current AND incomplete_to IS NOT NULL));

-- Si una carrera tenía las dos versiones, la antigua pasa a la nueva. Lo que estaba en las dos queda como en la nueva.
CREATE TEMP TABLE merged_plans ON COMMIT DROP AS
  SELECT o.id AS old_id, n.id AS new_id
  FROM study_plans o JOIN study_plans n ON n.code = o.code AND n.version = 'NUEVO'
  WHERE o.version = 'ANTIGUO';
CREATE TEMP TABLE only_in_old ON COMMIT DROP AS
  SELECT m.old_id, m.new_id, ps.subject_id
  FROM merged_plans m JOIN plan_subjects ps ON ps.study_plan_id = m.old_id
  WHERE NOT EXISTS (SELECT 1 FROM plan_subjects x WHERE x.study_plan_id = m.new_id AND x.subject_id = ps.subject_id);
INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level)
  SELECT o.new_id, ps.subject_id, ps.elective_type, ps.level
  FROM only_in_old o JOIN plan_subjects ps ON ps.study_plan_id = o.old_id AND ps.subject_id = o.subject_id;
INSERT INTO plan_prerequisites (study_plan_id, subject_id, prerequisite_id)
  SELECT o.new_id, r.subject_id, r.prerequisite_id
  FROM only_in_old o JOIN plan_prerequisites r ON r.study_plan_id = o.old_id AND r.subject_id = o.subject_id;
UPDATE user_study_plans u SET study_plan_id = m.new_id FROM merged_plans m WHERE u.study_plan_id = m.old_id;
DELETE FROM study_plans p USING merged_plans m WHERE p.id = m.old_id;

-- Se lleva sus dos restricciones. Una carrera que solo tenía la antigua queda como la carrera.
ALTER TABLE study_plans DROP COLUMN version;
ALTER TABLE study_plans ADD CONSTRAINT uq_study_plans_number UNIQUE (code, number);
-- UNIQUE deja repetir los NULL: sin este índice podría haber dos carreras con el mismo código.
CREATE UNIQUE INDEX uq_study_plans_career ON study_plans (code) WHERE number IS NULL;

-- Del componente propedéutico: opcional para el título de tecnólogo y necesaria para seguir a la ingeniería.
ALTER TABLE plan_subjects DROP CONSTRAINT ck_plan_subjects_elective;
ALTER TABLE plan_subjects ADD CONSTRAINT ck_plan_subjects_elective
  CHECK (elective_type IN ('NINGUNA', 'INTRINSECA', 'EXTRINSECA', 'PROPEDEUTICA'));

-- La materia está en la lista de electivos extrínsecos que comparten todas las carreras.
ALTER TABLE subjects ADD COLUMN common_elective BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
