import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PlanChoices } from '../../api/client.ts';
import type { PlanCase, PlanDetail, PlanPreview, PlansPreview, PlanSubjectChange, PlanWarning } from '../../api/types.ts';
import { changesPlan, PLAN_CASES, PLAN_FIELDS, planName, plansSummary, planSummary, planValue } from '../../format/plans.ts';
import { plural } from '../../format/text.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { FormError, Radio } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './admin.module.css';

/** Con más filas, una lista empieza cerrada para que los botones queden a la vista. */
const OPEN_ROWS = 10;

const WARNINGS: [PlanWarning['kind'], string][] = [
  ['NEW_SUBJECT', 'Asignaturas que se crearán'],
  ['NAME', 'Nombres escritos de otra forma'],
  ['UNKNOWN_PREREQUISITE', 'Prerrequisitos que no existen'],
  ['NOT_OFFERED', 'Asignaturas que no están en la oferta'],
];

interface PlanPreviewPanelProps {
  /** La revisión con todas las sugerencias. */
  first: PlansPreview;
  /** Revisa otra vez los mismos archivos; `detail` es el archivo del que se quieren las filas. */
  review: (choices: PlanChoices, detail?: number) => Promise<PlansPreview>;
  onApply: (choices: PlanChoices, shown: string) => Promise<void>;
  onDiscard: () => void;
}

/** Lo que harían los archivos, antes de guardarlos (R130). Cambiar una opción vuelve a pedir la revisión. */
export function PlanPreviewPanel({ first, review, onApply, onDiscard }: PlanPreviewPanelProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [preview, setPreview] = useState(first);
  const [choices, setChoices] = useState<PlanChoices>({});
  // Lo elegido que aún no está en `preview`. Mientras haya algo no se puede aplicar.
  const [updating, setUpdating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(0);
  useEffect(() => heading.current?.focus(), []);
  const { submit, sending, error } = useSubmit(async () => {
    if (!updating) await onApply(choices, preview.token);
  });

  async function choose(id: string, value: string): Promise<void> {
    const next = { ...choices, [id]: value };
    // Con el teclado se pasa por varias opciones seguidas: solo cuenta la última respuesta.
    const turn = ++latest.current;
    setChoices(next);
    setUpdating(true);
    setProblem(null);
    try {
      const answer = await review(next);
      if (turn === latest.current) setPreview(answer);
    } catch (failure) {
      if (turn !== latest.current) return;
      setChoices(choices);
      setProblem((failure as Error).message);
    }
    if (turn === latest.current) setUpdating(false);
  }

  const { plans, ready, token } = preview;
  const only = plans.length === 1 ? plans[0] : null;
  const failed = plans.filter(({ errors }) => errors.length > 0).length;
  const loadDetail = async (file: number) => (await review(choices, file)).plans.find((plan) => plan.file === file)!.detail;
  const sections = plans.map((plan) => <PlanSection key={plan.file} preview={plan} choices={choices} onChoose={choose}
    token={token} loadDetail={only ? null : () => loadDetail(plan.file)} />);

  return (
    <form className={styles.card} noValidate onSubmit={submit} aria-label="Vista previa">
      <h2 ref={heading} tabIndex={-1}>Vista previa{only?.plan && `: ${planName(only.plan)}`}</h2>
      {!only && <p>{plansSummary(preview)}</p>}
      {sections}
      {failed > 0 && <p>Corrige {failed === 1 ? 'el archivo' : 'los archivos'} con errores, {failed === 1 ? 'elígelo' : 'elígelos'} otra vez y
        vuelve a revisar.{failed < plans.length && ' Los demás se pueden aplicar ya.'}</p>}
      {ready === 0 && failed === 0 && <p>{only ? 'El plan ya tiene' : 'Los planes ya tienen'} estos datos: no hay nada que aplicar.</p>}
      <FormError message={problem ?? error} />
      <div className={styles.start}>
        {ready > 0 && <Button type="submit" variant="primary" aria-disabled={sending || updating}>
          {only ? 'Aplicar al plan' : `Aplicar a ${plural(ready, 'plan', 'planes')}`}</Button>}
        <Button onClick={onDiscard}>Descartar</Button>
      </div>
      <p role="status" className="sr-only">{updating ? 'Actualizando la vista previa.' : ''}</p>
    </form>
  );
}

interface PlanSectionProps {
  preview: PlanPreview;
  choices: PlanChoices;
  onChoose: (id: string, value: string) => void;
  /** Cambia con cada revisión: las filas que se pidieron antes ya no valen. */
  token: string;
  /** null con un solo archivo: sus filas ya vienen, y no hace falta poder cerrarlo. */
  loadDetail: (() => Promise<PlanDetail | null>) | null;
}

/** Un archivo: errores, casos y, al pedirlas, sus filas. */
function PlanSection({ preview, choices, onChoose, token, loadDetail }: PlanSectionProps) {
  const { plan, cases, errors, totals } = preview;
  const [pending] = useState(errors.length + cases.length > 0);
  // Los que empiezan abiertos no piden sus filas: con muchos archivos serían muchas solicitudes a la vez.
  const [wanted, setWanted] = useState(false);
  const [detail, setDetail] = useState(preview.detail);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!loadDetail) setDetail(preview.detail);
    if (!loadDetail || !wanted) return;
    let current = true;
    loadDetail().then((rows) => { if (current) { setDetail(rows); setProblem(null); } },
      (failure: Error) => { if (current) setProblem(failure.message); });
    return () => { current = false; };
  }, [token, wanted]);

  const body = (
    <>
      {plan?.isNew && errors.length === 0 && <p>Este plan no existe en Nexo: se creará al aplicar.</p>}
      {errors.length > 0 && (
        <section className={styles.section}>
          <h3>{plural(errors.length, 'error', 'errores')} en el archivo</h3>
          <ul className={styles.lines}>{errors.map(({ line, message }) => (
            <li key={`${line} ${message}`}>{line !== null && <b>Línea {line}. </b>}{message}</li>))}</ul>
        </section>
      )}
      {PLAN_CASES.map(([kind, title]) => {
        const found = cases.filter((item) => item.kind === kind);
        return <Rows key={kind} title={title} count={found.length} flat>
          {found.map((item) => <Case key={item.id} item={item} value={choices[item.id] ?? item.chosen} onChoose={(value) => onChoose(item.id, value)} />)}
        </Rows>;
      })}
      <FormError message={problem} />
      {detail && <Detail detail={detail} />}
    </>
  );
  if (!loadDetail) return <>{errors.length === 0 && <p>{planSummary(totals)}</p>}{body}</>;
  return (
    <details className={styles.review} open={pending} onToggle={(event) => { if (event.currentTarget.open && !pending) setWanted(true); }}>
      <summary>
        <span><b>{plan ? planName(plan) : 'Archivo sin plan'}</b> <span className={styles.muted}>
          {errors.length > 0 ? `${plural(errors.length, 'error', 'errores')}: no se cargará.` : changesPlan(preview) ? planSummary(totals) : 'Sin cambios.'}
          {cases.length > 0 && ` ${plural(cases.length, 'caso')} con sugerencia.`}</span></span>
      </summary>
      <div className={styles.section}>
        {body}
        {pending && !wanted && errors.length === 0 && <div><TextButton onClick={() => setWanted(true)}>Ver las asignaturas del plan {plan?.number}</TextButton></div>}
      </div>
    </details>
  );
}

/** Las filas de un archivo. Las que salen del plan ya están entre los casos. */
function Detail({ detail: { added, changed, warnings } }: { detail: PlanDetail }) {
  return (
    <>
      <Rows title="Entran al plan" count={added.length}>{added.map((row) => <Change key={row.code} row={row} />)}</Rows>
      <Rows title="Cambian" count={changed.length}>{changed.map((row) => <Change key={row.code} row={row} />)}</Rows>
      {WARNINGS.map(([kind, title]) => {
        const rows = warnings.filter((warning) => warning.kind === kind);
        return <Rows key={kind} title={title} count={rows.length}>
          {rows.map(({ line, message }) => <li key={`${line} ${message}`}><b>Línea {line}.</b> {message}</li>)}
        </Rows>;
      })}
    </>
  );
}

/** Lista que se puede cerrar. `flat`: sus elementos no son `li`. */
function Rows({ title, count, flat, children }: { title: string; count: number; flat?: boolean; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <details className={styles.details} open={count <= OPEN_ROWS}>
      <summary>{title} ({count})</summary>
      {flat ? <div className={styles.cases}>{children}</div> : <ul className={styles.lines}>{children}</ul>}
    </details>
  );
}

function Change({ row: { code, name, changes } }: { row: PlanSubjectChange }) {
  return (
    <li>
      <b>{name}</b> <span className={styles.muted}>Cód. {code}</span>
      {changes.map(({ field, before, after }) => (
        <p key={field}>{PLAN_FIELDS[field]}: {before !== null && `de ${planValue(field, before)} a `}{planValue(field, after)}</p>
      ))}
    </li>
  );
}

/** Un caso con sus opciones. Los textos vienen de la API; aquí solo se marca cuál se sugiere. */
function Case({ item: { id, line, code, name, message, options, suggested }, value, onChoose }:
  { item: PlanCase; value: string; onChoose: (value: string) => void }) {
  return (
    <fieldset className={styles.conflict}>
      <legend>{name || 'Prerrequisito'} <span className={styles.muted}>Cód. {code}</span></legend>
      <p className={styles.muted}>{line !== null && `Línea ${line}. `}{message}</p>
      <div className={styles.options}>
        {options.map((option) => (
          <Radio key={option.value} name={id} checked={value === option.value} onChange={() => onChoose(option.value)}>
            {option.text} {option.value === suggested && <Chip small>Sugerido</Chip>}
          </Radio>
        ))}
      </div>
    </fieldset>
  );
}
