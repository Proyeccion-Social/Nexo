-- El semestre de ingreso sale del código estudiantil y se escribe como los de la oferta: 2024-3, no 2024-2 (R140; D180 de la feature 15).
-- La regla queda en la base para que valga también para la versión anterior de la API, que aún escribe 2024-2.
BEGIN;

UPDATE users SET entry_semester = left(student_code, 4) || '-' || substr(student_code, 5, 1)
  WHERE entry_semester <> left(student_code, 4) || '-' || substr(student_code, 5, 1);

CREATE FUNCTION set_entry_semester() RETURNS trigger LANGUAGE plpgsql AS
  $$ BEGIN NEW.entry_semester := left(NEW.student_code, 4) || '-' || substr(NEW.student_code, 5, 1); RETURN NEW; END $$;
CREATE TRIGGER tr_users_entry_semester BEFORE INSERT OR UPDATE OF student_code, entry_semester ON users FOR EACH ROW
  EXECUTE FUNCTION set_entry_semester();

COMMIT;
