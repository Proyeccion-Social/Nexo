-- Materias sin grupo, orden de la lista y versión del horario (R170, R038; D220). Solo toca estas dos tablas, así que
-- da igual que se aplique antes o después de la 0006 a la 0008.
BEGIN;

-- Sube con cada cambio de materias o de bloques. Permite notar que otra ventana cambió el horario antes de reemplazarlo.
ALTER TABLE schedules ADD COLUMN version INTEGER NOT NULL DEFAULT 0;

-- Puesto en la lista de materias, desde 1. Las que ya existen conservan el orden que tenían.
ALTER TABLE schedule_groups ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
UPDATE schedule_groups sg SET position = o.position
  FROM (SELECT schedule_id, subject_id,
      row_number() OVER (PARTITION BY schedule_id ORDER BY added_at, group_id) AS position
    FROM schedule_groups) o
  WHERE o.schedule_id = sg.schedule_id AND o.subject_id = sg.subject_id;

-- La llave pasa a ser la materia. Con eso, la regla de una sola vez por horario (R019) ya no necesita otra restricción.
ALTER TABLE schedule_groups DROP CONSTRAINT schedule_groups_pkey;
ALTER TABLE schedule_groups DROP CONSTRAINT uq_schedule_groups_subject;
ALTER TABLE schedule_groups ADD CONSTRAINT pk_schedule_groups PRIMARY KEY (schedule_id, subject_id);

-- NULL es una materia sin grupo. La relación con course_groups solo se comprueba cuando hay uno.
ALTER TABLE schedule_groups ALTER COLUMN group_id DROP NOT NULL;
ALTER TABLE schedule_groups ADD CONSTRAINT fk_schedule_groups_subject
  FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT;

-- Lo usa la carga de la oferta, que no quita los grupos que están en un horario.
CREATE INDEX ix_schedule_groups_group ON schedule_groups (group_id);

COMMIT;
