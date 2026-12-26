import { useRef, useState } from 'react';
import { api, ApiError, type PlanChoices, type PlanUpload } from '../../api/client.ts';
import type { PlansPreview } from '../../api/types.ts';
import { importSummary, MAX_PLAN_BYTES, MAX_PLAN_FILES, MAX_PLANS_BYTES, planInFileName } from '../../format/plans.ts';
import { useSession } from '../../state/context.ts';
import { loadOffer, offer } from '../../state/offer.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, FormError, Input } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import MissingPage from '../missing/MissingPage.tsx';
import { AdminNav } from './AdminNav.tsx';
import styles from './admin.module.css';
import { PlanFiles, type PlanFile } from './PlanFiles.tsx';
import { PlanPreviewPanel } from './PlanPreviewPanel.tsx';

/** Carga de planes de estudio (R041). La API comprueba el rol en cada solicitud. */
export default function PlansPage() {
  const { ready, user } = useSession();
  if (!ready) return null;
  return user?.role === 'ADMINISTRADOR' ? <Plans /> : <MissingPage />;
}

/** Archivos revisados y lo que cambiarían. Se confirman los mismos bytes, aunque un archivo cambie en el equipo. */
interface Reviewed {
  /** Distinta en cada revisión, para que la nueva empiece desde cero y reciba el foco. */
  id: number;
  uploads: PlanUpload[];
  preview: PlansPreview;
}

function Plans() {
  const { status } = useStore(offer);
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<PlanFile[]>([]);
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);
  const count = useRef(0);
  const show = (uploads: PlanUpload[], preview: PlansPreview) => setReviewed({ id: ++count.current, uploads, preview });

  /** Cualquier cambio en los archivos descarta la revisión: ya no sería la de estos. */
  function change(next: (old: PlanFile[]) => PlanFile[]): void {
    setFiles(next);
    setReviewed(null);
  }
  function add(chosen: FileList | null): void {
    // Copia: al vaciar el campo se vacía también su lista. Sin vaciarlo, elegir otra vez el mismo archivo no avisa.
    const added = [...chosen ?? []];
    input.current!.value = '';
    // Uno con el mismo nombre es el mismo archivo corregido: conserva la carrera y el número escritos.
    change((old) => [...old.filter(({ file }) => !added.some(({ name }) => name === file.name)),
      ...added.map((file) => ({ planCode: '', number: '', ...old.find((item) => item.file.name === file.name), file }))]);
  }
  function remove(name: string): void {
    change((old) => old.filter(({ file }) => file.name !== name));
    input.current?.focus();
  }

  const { submit, sending, error } = useSubmit(async () => {
    setReviewed(null);
    if (files.length === 0) throw new Error('Elige al menos un archivo CSV.');
    if (files.length > MAX_PLAN_FILES) throw new Error(`Se pueden cargar hasta ${MAX_PLAN_FILES} archivos a la vez.`);
    const heavy = files.find(({ file }) => file.size > MAX_PLAN_BYTES);
    if (heavy) throw new Error(`${heavy.file.name} pesa más de 1 MB.`);
    if (files.reduce((sum, { file }) => sum + file.size, 0) > MAX_PLANS_BYTES) throw new Error('Los archivos suman más de 4 MB. Cárgalos por partes.');
    const uploads = await Promise.all(files.map(toUpload));
    show(uploads, await api.admin.previewPlans(uploads, {}));
  });

  async function apply({ uploads, preview }: Reviewed, choices: PlanChoices, shown: string): Promise<void> {
    try {
      const done = await api.admin.importPlans(uploads, choices, shown);
      // Los que tienen errores siguen en la lista, para corregirlos.
      const failed = new Set(preview.plans.filter(({ errors }) => errors.length > 0).map((plan) => uploads[plan.file].name));
      change((old) => old.filter(({ file }) => failed.has(file.name)));
      input.current!.focus();
      toast(importSummary(done));
      // Un plan nuevo debe aparecer en las listas de planes.
      if (preview.plans.some(({ plan }) => plan?.isNew)) await loadOffer();
    } catch (failure) {
      if (!(failure instanceof ApiError) || failure.code !== 'PLAN_PREVIEW_CHANGED') throw failure;
      show(uploads, await api.admin.previewPlans(uploads, {}));
      toast('Los datos de Nexo cambiaron mientras revisabas. Esta es la vista previa nueva.', { problem: true });
    }
  }

  return (
    <div className={frame.page}>
      <Heading title="Planes de estudio" />
      <AdminNav />
      <form className={styles.card} noValidate onSubmit={submit}>
        <h2>Cargar planes desde CSV</h2>
        <p className={styles.muted}>Un archivo por plan, uno o varios a la vez. Una celda vacía conserva el dato que ya tenga Nexo.</p>
        <FormError message={status === 'failed' ? 'No se pudieron cargar las carreras. Recarga la página.' : null} />
        <Field label="Archivos CSV" hint="En UTF-8, separados por coma o punto y coma. Con el nombre plan-020-335.csv, Nexo ya sabe la carrera y el número.">
          {(control) => <Input {...control} ref={input} className={styles.picker} type="file" accept=".csv,text/csv" multiple
            onChange={(event) => add(event.target.files)} />}
        </Field>
        {files.length > 0 && <PlanFiles files={files} onRemove={remove} onChange={(name, changes) =>
          change((old) => old.map((item) => item.file.name === name ? { ...item, ...changes } : item))} />}
        <details className={styles.details}>
          <summary>Columnas del archivo</summary>
          <ul>
            <li><b>codigo</b>: el de la asignatura, con sus ceros a la izquierda.</li>
            <li><b>nombre</b>: crea las asignaturas que no estén en Nexo y sirve para descubrir un código equivocado.</li>
            <li><b>snies</b>, <b>creditos</b> (1 a 30) y <b>semestre</b> (1 a 12).</li>
            <li><b>tipo</b>: NINGUNA si es obligatoria, INTRINSECA, EXTRINSECA o PROPEDEUTICA.</li>
            <li><b>prerrequisitos</b>: códigos separados por punto y coma, entre comillas si son varios. Solo informan al estudiante.</li>
          </ul>
        </details>
        <FormError message={error} />
        <div><Button type="submit" variant={reviewed ? 'default' : 'primary'} aria-disabled={sending}>Revisar</Button></div>
      </form>
      {reviewed && <PlanPreviewPanel key={reviewed.id} first={reviewed.preview}
        review={(choices, detail) => api.admin.previewPlans(reviewed.uploads, choices, detail)}
        onApply={(choices, shown) => apply(reviewed, choices, shown)}
        onDiscard={() => { setReviewed(null); input.current?.focus(); }} />}
    </div>
  );
}

/** Lee el archivo una sola vez. Lanza un mensaje para mostrar si le falta el plan o ya no se puede leer. */
async function toUpload({ file, planCode, number }: PlanFile): Promise<PlanUpload> {
  const named = planInFileName(file.name);
  if (!named && !planCode) throw new Error(`Elige la carrera de ${file.name}.`);
  if (!named && !/^[1-9]\d*$/.test(number)) throw new Error(`Escribe el número del plan de ${file.name}.`);
  const content = await file.arrayBuffer().catch(() => {
    // El navegador no deja leer un archivo que se editó después de elegirlo.
    throw new Error(`${file.name} cambió en tu equipo después de elegirlo. Elígelo otra vez.`);
  });
  return { name: file.name, file: new Blob([content]), target: named ? null : { planCode, number: Number(number) } };
}
