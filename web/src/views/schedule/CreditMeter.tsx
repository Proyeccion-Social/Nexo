import { Check, CircleDashed, TriangleAlert } from 'lucide-react';
import type { CreditStatus, Schedule } from '../../api/types.ts';
import { SGA } from '../../format/sga.ts';
import { plural } from '../../format/text.ts';
import { classes } from '../../ui/classes.ts';
import { useCount } from '../../ui/useCount.ts';
import { useMedia } from '../../ui/useMedia.ts';
import styles from './schedule.module.css';

const STATUS: Record<CreditStatus, string> = {
  NORMAL: 'Dentro del límite', NEAR: 'Cerca del límite', FULL: 'Llegaste al máximo', EXCEEDED: 'Te pasaste del máximo',
};

/**
 * Créditos del horario y en qué estado están, que lo dice el servidor (R040). Sin conexión, un invitado ve los números sin
 * estado. Aparte dice cuántas materias están sin grupo y cuántas no tienen los créditos registrados, porque entonces el total
 * queda corto (R072). Con `bar`, desde 1280 px sus partes entran en la fila de las pestañas (D199).
 */
export function CreditMeter({ schedule: { totalCredits, maxCredits, credits, entries, ungrouped }, bar }: { schedule: Schedule; bar?: boolean }) {
  const { status, ungroupedSubjects, ungroupedCredits } = credits;
  const shown = useCount(totalCredits);
  // En pantallas angostas lo anuncia `CreditLine`, que siempre está: dos veces sobraría.
  const wide = useMedia('(min-width: 1024px)');
  const unknown = [...entries, ...ungrouped].filter(({ subject }) => !subject.credits).length;
  return (
    <div className={classes(styles.meter, bar && styles.bar)} data-status={status ?? undefined}>
      <div className={styles.count}>
        {/* Lo que se ve cambia por pasos. A un lector de pantalla se le dice una vez, ya con el valor final (R058). */}
        <span className="sr-only" role={wide || !bar ? 'status' : undefined}>Créditos: {totalCredits} de {maxCredits}.{status && ` ${STATUS[status]}.`}</span>
        <b aria-hidden="true">{shown} de {maxCredits} créditos</b>
        <progress max={maxCredits} value={shown} aria-hidden="true" />
        {status && (
          <span className={styles.status} aria-hidden="true">
            {status === 'FULL' && <Check size={14} />}
            {(status === 'NEAR' || status === 'EXCEEDED') && <TriangleAlert size={14} />}
            {STATUS[status]}
          </span>
        )}
      </div>
      {ungroupedSubjects + unknown > 0 && (
        <div className={styles.notes}>
          {ungroupedSubjects > 0 && (
            <span className={styles.warning}>
              <CircleDashed size={16} aria-hidden="true" />
              {plural(ungroupedSubjects, 'materia')} sin grupo{ungroupedCredits > 0 && ` que ${ungroupedSubjects > 1 ? 'sumarían' : 'sumaría'} ${ungroupedCredits}`}
            </span>
          )}
          {unknown > 0 && (
            <span className={styles.warning}>
              <TriangleAlert size={16} aria-hidden="true" />
              {plural(unknown, 'materia')} sin créditos registrados: confirma el límite en el {SGA}.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Lo mismo en una línea, para la barra que se queda abajo en pantallas de menos de 1024 px, y que está en las tres partes. */
export function CreditLine({ schedule: { totalCredits, maxCredits, credits: { status } } }: { schedule: Schedule }) {
  const shown = useCount(totalCredits);
  return (
    <p className={styles.line} data-status={status ?? undefined}>
      <span className="sr-only" role="status">Créditos: {totalCredits} de {maxCredits}.{status && ` ${STATUS[status]}.`}</span>
      <b aria-hidden="true">{shown}/{maxCredits} créditos</b>{status && <span aria-hidden="true">{STATUS[status]}</span>}
    </p>
  );
}
