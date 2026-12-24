import { useRef, useState } from 'react';
import { api, ApiError, type PlanUpload } from '../../api/client.ts';
import type { CreditDecision, PlanPreview, StudyPlan } from '../../api/types.ts';
import { MAX_PLAN_BYTES } from '../../format/plans.ts';
import { plural } from '../../format/text.ts';
import { useSession } from '../../state/context.ts';
import { loadOffer, offer } from '../../state/offer.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Combobox } from '../../ui/Combobox.tsx';
import { Field, FormError, Input, Select } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import MissingPage from '../missing/MissingPage.tsx';
import { AdminNav } from './AdminNav.tsx';
import styles from './admin.module.css';
import { PlanPreviewPanel } from './PlanPreviewPanel.tsx';

/** Carga de planes de estudio (R041). La API comprueba el rol en cada solicitud. */
export default function PlansPage() {
  const { ready, user } = useSession();
  if (!ready) return null;
  return user?.role === 'ADMINISTRADOR' ? <Plans /> : <MissingPage />;
}

/** Archivo revisado y lo que cambiaría. Se confirma con los mismos bytes, aunque el archivo cambie en el equipo. */
interface Reviewed { upload: PlanUpload; preview: PlanPreview }

function Plans() {
  const { status, plans } = useStore(offer);
  const input = useRef<HTMLInputElement>(null);
  const [planCode, setPlanCode] = useState('');
  const [version, setVersion] = useState<StudyPlan['version']>('NUEVO');
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);
  // Un proyecto puede estar en dos versiones: aquí se elige una sola vez y la versión va aparte.
  const projects = plans.filter((plan, index) => plans.findIndex(({ code }) => code === plan.code) === index)
    .map(({ code, name, faculty }) => ({ value: code, text: `${code} · ${name}`, group: faculty }));

  const { submit, sending, error } = useSubmit(async () => {
    setReviewed(null);
    const file = input.current!.files?.[0];
    if (!planCode) throw new Error('Elige el proyecto curricular.');
    if (!file) throw new Error('Elige el archivo CSV del plan.');
    if (file.size > MAX_PLAN_BYTES) throw new Error('El archivo pesa más de 1 MB.');
    const content = await file.arrayBuffer().catch(() => {
      // El navegador no deja leer un archivo que se editó después de elegirlo.
      input.current!.value = '';
      throw new Error('El archivo cambió en tu equipo después de elegirlo. Elígelo otra vez.');
    });
    const upload = { planCode, version, file: new Blob([content]) };
    setReviewed({ upload, preview: await api.admin.previewPlan(upload) });
  });

  function discard(): void {
    setReviewed(null);
    input.current?.focus();
  }

  async function apply({ upload, preview }: Reviewed, decisions: Record<string, CreditDecision>): Promise<void> {
    try {
      const { plan, added, changed } = await api.admin.importPlan(upload, preview.token, decisions);
      setReviewed(null);
      input.current!.value = '';
      input.current!.focus();
      toast(`Plan ${plan.code} actualizado: ${plural(added, 'asignatura agregada', 'asignaturas agregadas')} y ${changed} con cambios.`);
      // La versión nueva debe aparecer en las listas de planes.
      if (preview.plan.isNew) await loadOffer();
    } catch (failure) {
      if (!(failure instanceof ApiError) || failure.code !== 'PLAN_PREVIEW_CHANGED') throw failure;
      setReviewed({ upload, preview: await api.admin.previewPlan(upload) });
      toast('Los datos de Nexo cambiaron mientras revisabas. Esta es la vista previa nueva.', { problem: true });
    }
  }

  return (
    <div className={frame.page}>
      <Heading title="Planes de estudio" />
      <AdminNav />
      <form className={styles.card} noValidate onSubmit={submit}>
        <h2>Cargar un plan desde CSV</h2>
        <p className={styles.muted}>Un archivo por plan. Una celda vacía conserva el dato que ya tenga Nexo.</p>
        <FormError message={status === 'failed' ? 'No se pudieron cargar los proyectos curriculares. Recarga la página.' : null} />
        <div className={styles.plan}>
          <Field label="Proyecto curricular">
            {({ id }) => <Combobox id={id} options={projects} value={planCode}
              onChange={(code) => { setPlanCode(code); setReviewed(null); }} />}
          </Field>
          <Field label="Versión">
            {(control) => (
              <Select {...control} value={version} onChange={(event) => { setVersion(event.target.value as StudyPlan['version']); setReviewed(null); }}>
                <option value="NUEVO">Pensum nuevo</option>
                <option value="ANTIGUO">Pensum antiguo</option>
              </Select>
            )}
          </Field>
          <Field label="Archivo CSV" hint="En UTF-8, separado por coma o punto y coma. Hasta 1 MB.">
            {(control) => <Input {...control} ref={input} type="file" accept=".csv,text/csv" required onChange={() => setReviewed(null)} />}
          </Field>
        </div>
        <details className={styles.details}>
          <summary>Columnas del archivo</summary>
          <ul>
            <li><b>codigo</b>: el de la asignatura, con sus ceros a la izquierda.</li>
            <li><b>nombre</b>: solo se usa para crear asignaturas que no estén en Nexo.</li>
            <li><b>snies</b>, <b>creditos</b> (1 a 30) y <b>semestre</b> (1 a 12).</li>
            <li><b>tipo</b>: NINGUNA si es obligatoria, INTRINSECA o EXTRINSECA.</li>
            <li><b>prerrequisitos</b>: códigos separados por punto y coma, entre comillas si son varios. Solo informan al estudiante.</li>
          </ul>
        </details>
        <FormError message={error} />
        <div><Button type="submit" variant={reviewed ? 'default' : 'primary'} aria-disabled={sending}>Revisar archivo</Button></div>
      </form>
      {reviewed && <PlanPreviewPanel key={reviewed.preview.token} preview={reviewed.preview} onDiscard={discard}
        onApply={(decisions) => apply(reviewed, decisions)} />}
    </div>
  );
}
