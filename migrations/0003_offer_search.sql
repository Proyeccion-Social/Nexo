-- Búsqueda de la oferta (feature 8, D062). Aplicar una sola vez después de 0002.
-- El tipo sin dato pasa a «sin registrar» (R014): los PDF no lo traen y la carga dejaba NINGUNA
-- por defecto. Una fila con semestre vino de un plan, así que su NINGUNA es un dato y se conserva.
BEGIN;

ALTER TABLE plan_subjects
  ALTER COLUMN elective_type DROP DEFAULT,
  ALTER COLUMN elective_type DROP NOT NULL;

UPDATE plan_subjects SET elective_type = NULL
  WHERE elective_type = 'NINGUNA' AND level IS NULL;

ALTER TABLE course_groups
  -- El código empieza por el proyecto curricular que ofrece el grupo (R033).
  ADD COLUMN project_code TEXT GENERATED ALWAYS AS (split_part(code, '-', 1)) STORED,
  -- Docente en minúsculas y sin tildes, como subjects.name_search (R030).
  ADD COLUMN teacher_search TEXT GENERATED ALWAYS AS (
    translate(lower(teacher), 'ÁÉÍÓÚÜÑáéíóúüñ', 'aeiouunaeiouun')
  ) STORED;

COMMIT;
