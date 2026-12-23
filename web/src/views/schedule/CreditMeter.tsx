import { TriangleAlert } from 'lucide-react';
import type { Schedule } from '../../api/types.ts';
import { plural } from '../../format/text.ts';
import styles from './schedule.module.css';

/**
 * Créditos usados del tope. Avisa si alguna materia no los tiene registrados, porque entonces el total queda
 * corto (R072).
 */
export function CreditMeter({ schedule: { totalCredits, maxCredits, entries } }: { schedule: Schedule }) {
  const unknown = entries.filter(({ subject }) => !subject.credits).length;
  return (
    <div className={styles.meter}>
      <b>{totalCredits} de {maxCredits} créditos</b>
      <progress max={maxCredits} value={totalCredits} aria-label="Créditos del horario" />
      {unknown > 0 && (
        <span className={styles.warning}>
          <TriangleAlert size={16} aria-hidden="true" />
          {plural(unknown, 'materia')} sin créditos registrados: confirma el límite en el SGA.
        </span>
      )}
    </div>
  );
}
