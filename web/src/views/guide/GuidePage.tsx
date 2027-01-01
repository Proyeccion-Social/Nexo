import { SGA } from '../../format/sga.ts';
import { ButtonLink } from '../../ui/Button.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import styles from './guide.module.css';

const STEPS = [
  ['Antes de inscribir', 'Revisa en el SGA tu plan de estudios, tus asignaturas aprobadas y los prerrequisitos de cada asignatura. Nexo no valida prerrequisitos.'],
  ['Arma alternativas en Nexo', 'Crea hasta 5 horarios por semestre con grupos distintos, para tener opciones si un grupo se llena.'],
  ['Respeta el límite de créditos', 'Nexo bloquea horarios de más de 21 créditos y cualquier cruce de horas entre asignaturas o bloques personales.'],
  ['Exporta o imprime', 'Descarga tu horario como imagen o PDF para tenerlo a mano durante la inscripción.'],
  ['Inscribe en el SGA oficial', 'Ingresa al SGA en tu franja asignada e inscribe los grupos elegidos. La inscripción solo es válida en el SGA.'],
  ['Verifica el resultado', 'Confirma en el SGA tu horario definitivo; la oferta mostrada en Nexo puede diferir de la oficial.'],
];

/**
 * Guía de inscripción en el SGA. Su texto menciona los topes de horarios y de créditos: si cambian, se
 * corrigen aquí también.
 */
export default function GuidePage() {
  return (
    <div className={`${frame.page} ${frame.text}`}>
      <Heading title="Guía de inscripción" />
      <p>
        El {SGA} es la página oficial de la Universidad Distrital donde se inscriben las asignaturas. Nexo es aparte: te ayuda a planear, no es
        un sistema oficial y no inscribe nada por ti.
      </p>
      <ol className={styles.steps}>
        {STEPS.map(([title, text]) => <li key={title}><h2>{title}</h2><p>{text}</p></li>)}
      </ol>
      <div><ButtonLink variant="primary" to="/planificador">Armar mi horario</ButtonLink></div>
    </div>
  );
}
