import { TriangleAlert } from 'lucide-react';
import type { Schedule } from '../../api/types.ts';
import { plural } from '../../format/text.ts';
import { classes } from '../../ui/classes.ts';
import styles from './schedule.module.css';

/**
 * Créditos usados del tope. Avisa si alguna materia no los tiene registrados, porque entonces el total queda
 * corto (R072). Con `bar`, desde 1280 px sus partes entran en la fila del nombre del horario (D199).
 */
export function CreditMeter({ schedule: { totalCredits, maxCredits, entries }, bar }: { schedule: Schedule; bar?: boolean }) {
  const unknown = entries.filter(({ subject }) => !subject.credits).length;
  return (
    <div className={classes(styles.meter, bar && styles.bar)}>
      <div className={styles.count}>
        <b>{totalCredits} de {maxCredits} créditos</b>
        <progress max={maxCredits} value={totalCredits} aria-label="Créditos del horario" />
      </div>
      {unknown > 0 && (
        <span className={styles.warning}>
          <TriangleAlert size={16} aria-hidden="true" />
          {plural(unknown, 'materia')} sin créditos registrados: confirma el límite en el SGA.
        </span>
      )}
    </div>
  );
}
