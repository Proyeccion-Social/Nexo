import { calendarItems } from '../../../format/items.ts';
import { useOffer, useSession } from '../../../state/context.ts';
import { ButtonLink } from '../../../ui/Button.tsx';
import { useMedia } from '../../../ui/useMedia.ts';
import { Heading } from '../../frame/Heading.tsx';
import { CalendarGrid } from '../../schedule/CalendarGrid.tsx';
import styles from '../home.module.css';
import { SAMPLE } from './sample.ts';

/** Los días de la muestra son fijos: no siguen la regla del calendario. */
const WEEK = { days: [1, 2, 3, 4, 5, 6], fromHour: 7, toHour: 18 };

/** Qué es Nexo, con un horario de ejemplo. No depende de la oferta: si no responde, omite el semestre. */
export function Presentation() {
  const { semester } = useOffer();
  const { user } = useSession();
  const narrow = useMedia('(max-width: 767px)');
  return (
    <section className={styles.hero}>
      <div className={`${styles.wrap} ${styles.presentation}`}>
        <div className={styles.intro}>
          <Heading title="Inicio">Arma tu horario antes de inscribirlo</Heading>
          <p className={styles.lead}>
            Busca en la oferta{semester && ` ${semester.code}`}, combina grupos sin que se crucen y llévate tu horario en
            PDF, PNG o JPG.
          </p>
          <div className={styles.start}>
            <ButtonLink variant="primary" size="large" to="/planificador">Armar mi horario</ButtonLink>
            {!user && <span className={styles.muted}>Sin crear cuenta</span>}
          </div>
        </div>
        <CalendarGrid week={WEEK} days={narrow ? WEEK.days.slice(0, 4) : WEEK.days} items={calendarItems(SAMPLE)} label="" />
      </div>
    </section>
  );
}
