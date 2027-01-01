import { useEffect, useRef, useState } from 'react';
import { momentText } from '../../format/text.ts';
import { offerImport, resumeImport, uploadOffer } from '../../state/import.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Checkbox, Field, FormError, Input } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './admin.module.css';

/** Carga de la oferta. El avance está en `offerImport`, así que se puede cambiar de vista mientras termina. */
export function UploadForm() {
  const { status, report, error: failure, finishedAt } = useStore(offerImport);
  const files = useRef<HTMLInputElement>(null);
  const [semester, setSemester] = useState('');
  const [activate, setActivate] = useState(false);
  const [prune, setPrune] = useState(false);
  const processing = status === 'processing';
  const { submit, sending, error } = useSubmit(async () => {
    const form = new FormData();
    form.set('semester', semester.trim());
    form.set('activate', String(activate));
    form.set('prune', String(prune));
    for (const file of files.current!.files ?? []) form.append('files', file);
    await uploadOffer(form);
  });

  useEffect(() => { void resumeImport(); }, []);
  // Avisa solo si termina con esta vista abierta, no al volver a una carga que ya había terminado.
  const before = useRef(status);
  useEffect(() => {
    if (before.current === 'processing' && status === 'done') toast('Oferta cargada.');
    before.current = status;
  }, [status]);

  return (
    <form className={styles.card} noValidate onSubmit={submit}>
      <h2>Cargar oferta desde PDF</h2>
      <div className={styles.fields}>
        <Field label="Semestre" hint="Formato AAAA-1 o AAAA-3.">
          {(control) => <Input {...control} required maxLength={6} placeholder="Ej.: 2027-1" autoComplete="off" value={semester}
            onChange={(event) => setSemester(event.target.value)} />}
        </Field>
        <Field label="PDF de horarios" hint="Hasta 10 archivos de 10 MB.">
          {(control) => <Input {...control} ref={files} type="file" accept="application/pdf,.pdf" multiple required />}
        </Field>
      </div>
      <div>
        <Checkbox checked={activate} onChange={(event) => setActivate(event.target.checked)}>
          Dejar como semestre activo. Los horarios de otros semestres quedan en solo lectura.
        </Checkbox>
        <Checkbox checked={prune} onChange={(event) => setPrune(event.target.checked)}>
          Retirar grupos que ya no aparecen. Solo si subes todos los PDF del semestre.
        </Checkbox>
      </div>
      <FormError message={error} />
      <div><Button type="submit" variant="primary" disabled={processing} aria-disabled={sending || undefined}>Cargar horarios</Button></div>
      <div role="status" className={styles.status}>
        {processing && 'Procesando los PDF. Puede tardar varios minutos y puedes seguir usando la aplicación.'}
        {finishedAt && <p className={styles.muted}>Última carga, {momentText(finishedAt)}:</p>}
        {status === 'done' && report && (
          `Semestre ${report.semester}: ${report.subjects} asignaturas, ${report.groups} grupos y ${report.sessions} sesiones. `
          + `Grupos retirados: ${report.removedGroups}. Asignaturas sin créditos: ${report.subjectsWithoutCredits}.`
        )}
        {status === 'failed' && <span className={styles.failed}>{failure}</span>}
      </div>
    </form>
  );
}
