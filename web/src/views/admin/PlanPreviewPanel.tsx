import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CreditConflict, CreditDecision, PlanPreview, PlanSubjectChange, PlanWarning } from '../../api/types.ts';
import { PLAN_FIELDS, planName, planSummary, planValue } from '../../format/plans.ts';
import { creditsText, plural } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { FormError, Radio } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './admin.module.css';

/** Con más filas, una lista empieza cerrada para que los botones queden a la vista. */
const OPEN_ROWS = 10;

const WARNINGS: [PlanWarning['kind'], string][] = [
  ['NEW_SUBJECT', 'Asignaturas que se crearán'],
  ['NAME', 'Nombres que no coinciden'],
  ['UNKNOWN_PREREQUISITE', 'Prerrequisitos que no existen'],
  ['NOT_OFFERED', 'Asignaturas que no están en la oferta'],
];

interface PlanPreviewPanelProps {
  preview: PlanPreview;
  onApply: (decisions: Record<string, CreditDecision>) => Promise<void>;
  onDiscard: () => void;
}

/** Lo que haría el archivo, antes de guardarlo (R130). Con errores no se puede aplicar. */
export function PlanPreviewPanel({ preview, onApply, onDiscard }: PlanPreviewPanelProps) {
  const { plan, added, changed, creditConflicts, warnings, errors } = preview;
  const heading = useRef<HTMLHeadingElement>(null);
  const [decisions, setDecisions] = useState<Record<string, CreditDecision>>({});
  useEffect(() => heading.current?.focus(), []);
  const { submit, sending, error } = useSubmit(async () => {
    const pending = creditConflicts.filter(({ code }) => !decisions[code]).map(({ code }) => code);
    if (pending.length) throw new Error(`Elige qué créditos valen en: ${pending.join(', ')}.`);
    await onApply(decisions);
  });
  const nothing = !plan.isNew && added.length + changed.length + creditConflicts.length === 0;

  return (
    <form className={styles.card} noValidate onSubmit={submit} aria-label="Vista previa">
      <h2 ref={heading} tabIndex={-1}>Vista previa: {planName(plan)}</h2>
      {/* Con errores, el resumen contaría como ausentes las asignaturas de esas líneas. */}
      {errors.length === 0 && <p>{planSummary(preview)}</p>}
      {plan.isNew && <p>Esta versión del plan no existe en Nexo: se creará al aplicar.</p>}
      {errors.length > 0 && (
        <section className={styles.section}>
          <h3>{plural(errors.length, 'error', 'errores')} en el archivo</h3>
          <ul className={styles.lines}>{errors.map(({ line, message }) => <li key={line + message}><b>Línea {line}.</b> {message}</li>)}</ul>
          <p>Corrige el archivo, elígelo otra vez y vuelve a revisarlo. Hasta entonces no se guarda nada.</p>
        </section>
      )}
      {creditConflicts.length > 0 && (
        <section className={styles.section}>
          <h3>Créditos que no coinciden</h3>
          <p className={styles.muted}>Los créditos son de la asignatura: lo que elijas vale para todos los planes que la incluyen.</p>
          {creditConflicts.map((conflict) => (
            <Conflict key={conflict.code} conflict={conflict} value={decisions[conflict.code]}
              onChange={(decision) => setDecisions((old) => ({ ...old, [conflict.code]: decision }))} />
          ))}
        </section>
      )}
      <Rows title="Entran al plan" count={added.length}>{added.map((row) => <Change key={row.code} row={row} />)}</Rows>
      <Rows title="Cambian" count={changed.length}>{changed.map((row) => <Change key={row.code} row={row} />)}</Rows>
      {WARNINGS.map(([kind, title]) => {
        const rows = warnings.filter((warning) => warning.kind === kind);
        return <Rows key={kind} title={title} count={rows.length}>
          {rows.map(({ line, message }) => <li key={line + message}><b>Línea {line}.</b> {message}</li>)}
        </Rows>;
      })}
      {nothing && errors.length === 0 && <p>El plan ya tiene estos datos: no hay nada que aplicar.</p>}
      <FormError message={error} />
      <div className={styles.start}>
        {errors.length === 0 && !nothing && <Button type="submit" variant="primary" aria-disabled={sending}>Aplicar al plan</Button>}
        <Button onClick={onDiscard}>Descartar</Button>
      </div>
    </form>
  );
}

function Rows({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <details className={styles.details} open={count <= OPEN_ROWS}>
      <summary>{title} ({count})</summary>
      <ul className={styles.lines}>{children}</ul>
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

interface ConflictProps { conflict: CreditConflict; value: CreditDecision | undefined; onChange: (decision: CreditDecision) => void }

function Conflict({ conflict: { code, name, current, proposed, plans }, value, onChange }: ConflictProps) {
  const option = (decision: CreditDecision, text: string) => (
    <Radio name={`creditos-${code}`} checked={value === decision} onChange={() => onChange(decision)}>{text}</Radio>
  );
  return (
    <fieldset className={styles.conflict}>
      <legend>{name} <span className={styles.muted}>Cód. {code}</span></legend>
      {plans.length > 0 && <p className={styles.muted}>También está en {plans.map(planName).join('; ')}.</p>}
      {option('NEXO', `Conservar ${creditsText(current)}, como está en Nexo`)}
      {option('ARCHIVO', `Cambiar a ${creditsText(proposed)}, como dice el archivo`)}
    </fieldset>
  );
}
