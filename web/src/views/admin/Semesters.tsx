import { useEffect, useState } from 'react';
import { api } from '../../api/client.ts';
import type { AdminSemester } from '../../api/types.ts';
import { offerImport } from '../../state/import.ts';
import { loadOffer } from '../../state/offer.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { FormError } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './admin.module.css';

/** Semestres con oferta. Solo uno puede estar activo: activar otro deja al anterior en solo lectura. */
export function Semesters() {
  const { status } = useStore(offerImport);
  const [semesters, setSemesters] = useState<AdminSemester[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activating, setActivating] = useState<AdminSemester | null>(null);
  const load = (): Promise<void> => {
    setError(null);
    return api.admin.semesters().then(setSemesters, (problem: Error) => setError(problem.message));
  };
  // Una carga terminada puede haber creado o activado un semestre.
  useEffect(() => { void load(); }, [status]);
  return (
    <section className={styles.section}>
      <h2>Semestres</h2>
      <FormError message={error} />
      {error && !semesters && <div><Button onClick={() => { void load(); }}>Reintentar</Button></div>}
      {semesters?.length === 0 && <p className={styles.muted}>Aún no hay semestres.</p>}
      <div className={styles.cards}>
        {semesters?.map((semester) => (
          <article key={semester.id} className={styles.semester}>
            <div className={styles.start}><h3>{semester.code}</h3>{semester.active && <Chip tone="highlight">Activo</Chip>}</div>
            <p>{semester.subjects} asignaturas · {semester.groups} grupos</p>
            {!semester.active && <Button aria-label={`Activar ${semester.code}`} onClick={() => setActivating(semester)}>Activar</Button>}
          </article>
        ))}
      </div>
      {activating && <ActivateDialog semester={activating} onClose={() => setActivating(null)} onDone={load} />}
    </section>
  );
}

function ActivateDialog({ semester: { id, code }, onClose, onDone }: { semester: AdminSemester; onClose: () => void; onDone: () => Promise<void> }) {
  const { submit, sending, error } = useSubmit(async () => {
    await api.admin.activate(id);
    await Promise.all([loadOffer(), onDone()]);
    onClose();
    toast(`Semestre ${code} activado.`);
  });
  return (
    <Dialog title={`Activar ${code}`} onClose={onClose}>
      <form className={styles.section} onSubmit={submit}>
        <p>Los horarios de otros semestres quedarán en solo lectura.</p>
        <FormError message={error} />
        <div className={styles.start}>
          <Button type="submit" variant="primary" aria-disabled={sending}>Activar semestre</Button>
          <Button onClick={onClose} data-autofocus>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  );
}
