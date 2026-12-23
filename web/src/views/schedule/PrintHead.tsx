import type { Schedule } from '../../api/types.ts';
import { plural } from '../../format/text.ts';
import styles from './schedule.module.css';

/** Semestre, créditos y aviso legal. Solo se ve en la impresión. */
export function PrintHead({ schedule }: { schedule: Schedule }) {
  return (
    <p className={styles.printHead}>
      Semestre {schedule.semester.code} · {plural(schedule.totalCredits, 'crédito')} · Nexo no es un sistema oficial. Confirma en el SGA.
    </p>
  );
}
