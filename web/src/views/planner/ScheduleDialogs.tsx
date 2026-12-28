import { useState } from 'react';
import { createSchedule, deleteSchedule, duplicateSchedule, renameSchedule } from '../../state/planner.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, FormError, Input, Textarea } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from '../schedule/schedule.module.css';

/** Crea un horario vacío y lo deja abierto. */
export function CreateDialog({ suggestedName, onClose }: { suggestedName: string; onClose: () => void }) {
  const [name, setName] = useState(suggestedName);
  const [notes, setNotes] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    await createSchedule(name.trim(), notes);
    onClose();
    toast('Horario creado.');
  });
  return (
    <Dialog title="Nuevo horario" onClose={onClose}>
      <form className={styles.form} noValidate onSubmit={submit}>
        <Field label="Nombre">
          {(control) => <Input {...control} required maxLength={60} autoComplete="off" data-autofocus value={name}
            onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />}
        </Field>
        <Field label="Notas (opcional)">
          {(control) => <Textarea {...control} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />}
        </Field>
        <FormError message={error} />
        <Button type="submit" variant="primary" aria-disabled={sending}>Crear</Button>
      </form>
    </Dialog>
  );
}

/** Horario sobre el que se actúa. No tiene que ser el que está abierto. */
interface Target {
  id: number;
  name: string;
}

export function RenameDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const [name, setName] = useState(target.name);
  const { submit, sending, error } = useSubmit(async () => {
    await renameSchedule(target.id, name.trim());
    onClose();
    toast('Nombre guardado.');
  });
  return (
    <Dialog title="Renombrar horario" onClose={onClose}>
      <form className={styles.form} noValidate onSubmit={submit}>
        <Field label="Nombre">
          {(control) => <Input {...control} required maxLength={60} autoComplete="off" data-autofocus value={name}
            onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />}
        </Field>
        <FormError message={error} />
        <Button type="submit" variant="primary" aria-disabled={sending}>Guardar</Button>
      </form>
    </Dialog>
  );
}

/** Con un solo horario no hay con qué comparar: lo explica y ofrece duplicarlo (R180). */
export function OnlyOneDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const { submit, sending, error } = useSubmit(async () => {
    await duplicateSchedule(target.id);
    onClose();
    toast('Horario duplicado. Lo que cambies aquí no cambia el original.');
  });
  return (
    <Dialog title="Comparar horarios" onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        <p className={styles.small}>Para comparar hacen falta dos horarios y tienes uno. Duplica «{target.name}», cambia la copia y compáralos.</p>
        <FormError message={error} />
        <div className={styles.buttons}>
          <Button type="submit" variant="primary" aria-disabled={sending}>Duplicar este horario</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Confirma antes de eliminar, porque no se puede deshacer. El foco empieza en «Cancelar». */
export function DeleteDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const { submit, sending, error } = useSubmit(async () => {
    await deleteSchedule(target.id);
    onClose();
    toast('Horario eliminado.');
  });
  return (
    <Dialog title="Eliminar horario" onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        <p className={styles.small}>Se borra «{target.name}» con sus materias, bloques y notas. Esta acción no se puede deshacer.</p>
        <FormError message={error} />
        <div className={styles.buttons}>
          <Button type="submit" variant="danger" aria-disabled={sending}>Eliminar horario</Button>
          <Button onClick={onClose} data-autofocus>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  );
}
