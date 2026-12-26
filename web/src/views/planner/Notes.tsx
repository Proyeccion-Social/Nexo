import { Check } from 'lucide-react';
import { useEffect } from 'react';
import type { Schedule } from '../../api/types.ts';
import { forgetSavedNote, notes as written, saveNote, saveNotesOnLeave, writeNote } from '../../state/notes.ts';
import { useStore } from '../../state/store.ts';
import { TextButton } from '../../ui/Button.tsx';
import { Field, FormError, Textarea } from '../../ui/Field.tsx';
import { useLate } from '../../ui/useLate.ts';
import styles from './planner.module.css';

/**
 * Notas del horario. Se guardan solas al dejar de escribir, al salir del campo, al cambiar de vista y al cerrar la página
 * (D189 de la feature 16). Si no se pudieron guardar, el texto se queda y se puede reintentar.
 */
export function Notes({ schedule: { id, notes } }: { schedule: Schedule }) {
  const draft = useStore(written).drafts[id];
  const saving = useLate(draft?.status === 'saving');
  useEffect(() => {
    const leave = (): void => { if (document.visibilityState === 'hidden') saveNotesOnLeave(); };
    document.addEventListener('visibilitychange', leave);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      void saveNote(id).then(() => forgetSavedNote(id));
    };
  }, [id]);
  return (
    <div className={styles.notes} data-motion="box">
      <Field label="Notas">
        {(control) => <Textarea {...control} maxLength={2000} placeholder="Recordatorios, alternativas, pendientes" value={draft?.text ?? notes}
          onChange={(event) => writeNote(id, event.target.value)} onBlur={() => { void saveNote(id); }} />}
      </Field>
      <p className={styles.saved} role="status">
        {saving && 'Guardando…'}
        {draft?.status === 'saved' && <><Check size={14} aria-hidden="true" />Guardado</>}
      </p>
      {draft?.status === 'failed' && (
        <>
          <FormError message={`No se guardó: ${draft.error} Lo que escribiste sigue aquí.`} />
          <TextButton onClick={() => { void saveNote(id); }}>Reintentar</TextButton>
        </>
      )}
    </div>
  );
}
