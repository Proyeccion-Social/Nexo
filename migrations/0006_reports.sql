-- Reportes de los usuarios y el historial de su atención (feature 10, R049–R054, R110, R111; D120).
-- Solo añade. La 0005 está reservada para la feature 12: puede aplicarse después de esta.
BEGIN;

CREATE TABLE reports (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL,
  description VARCHAR(2000) NOT NULL,
  -- Para filtrar y marcar grupos. Lo que se reportó se lee de `target`, que no cambia con la oferta (D121).
  subject_id BIGINT REFERENCES subjects(id) ON DELETE SET NULL,
  group_id BIGINT REFERENCES course_groups(id) ON DELETE SET NULL,
  target JSONB,
  context JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
  -- Sube con cada cambio de estado: detecta que otro administrador se adelantó (D125).
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_reports_type CHECK (type IN
    ('ERROR_HORARIO', 'CAMBIO_SALON', 'INFORMACION_INCORRECTA', 'FALLO_APP', 'SUGERENCIA')),
  CONSTRAINT ck_reports_description CHECK (length(description) >= 10),
  CONSTRAINT ck_reports_status CHECK (status IN ('PENDIENTE', 'EN_REVISION', 'RESUELTO', 'DESCARTADO'))
);
CREATE INDEX ix_reports_user ON reports (user_id, created_at);
CREATE INDEX ix_reports_group ON reports (group_id) WHERE group_id IS NOT NULL;

CREATE TABLE report_events (
  id BIGSERIAL PRIMARY KEY,
  report_id BIGINT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  -- NULL: el administrador borró su cuenta.
  actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  from_status VARCHAR(20) NOT NULL,
  to_status VARCHAR(20) NOT NULL,
  note VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_report_events_report ON report_events (report_id, id);

-- El historial no se edita. Solo se permite quitar la identidad, que es lo que hace ON DELETE SET NULL (D126).
CREATE FUNCTION reject_report_event_update() RETURNS trigger LANGUAGE plpgsql AS
  $$ BEGIN RAISE EXCEPTION 'El historial de reportes no se edita'; END $$;
CREATE TRIGGER tr_report_events_immutable BEFORE UPDATE ON report_events FOR EACH ROW
  WHEN (NEW.actor_id IS NOT NULL
    OR (OLD.id, OLD.report_id, OLD.from_status, OLD.to_status, OLD.note, OLD.created_at)
      IS DISTINCT FROM (NEW.id, NEW.report_id, NEW.from_status, NEW.to_status, NEW.note, NEW.created_at))
  EXECUTE FUNCTION reject_report_event_update();

COMMIT;
