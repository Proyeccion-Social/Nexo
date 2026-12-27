import { Link } from 'react-router';
import { SGA } from '../../../format/sga.ts';
import { useOffer } from '../../../state/context.ts';
import styles from '../home.module.css';

const STEPS = [
  ['Busca tus materias', 'Por nombre, código o SNIES. Filtra por sede y por plan de estudios.'],
  ['Elige los grupos', 'Nexo te avisa si dos clases se cruzan o si pasas el tope de créditos. También puedes apartar tus horas de trabajo.'],
  [`Inscribe en el ${SGA}`, 'Exporta el horario y tenlo a mano. La inscripción solo vale en el sistema oficial.'],
];

/** Los pasos para usar Nexo y el semestre de la oferta. Si la oferta no responde, omite el semestre. */
export function HowItWorks() {
  const { semester } = useOffer();
  return (
    <section className={`${styles.wrap} ${styles.how}`}>
      <h2>Cómo funciona</h2>
      <ol className={styles.steps}>
        {STEPS.map(([title, text], index) => <li key={title}><span>Paso {index + 1}</span><h3>{title}</h3><p>{text}</p></li>)}
      </ol>
      <p>{semester && `Oferta vigente: ${semester.code}. `}<Link to="/guia">Ver la guía de inscripción</Link></p>
    </section>
  );
}
