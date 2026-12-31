import { useId, useMemo } from 'react';
import { useOffer, useSearch } from '../../state/context.ts';
import { answerCareer, skipCareer } from '../../state/search.ts';
import { TextButton } from '../../ui/Button.tsx';
import { Combobox } from '../../ui/Combobox.tsx';
import { toast } from '../../ui/Toast.tsx';
import styles from './search.module.css';

/**
 * «¿Qué estudias?», encima de la búsqueda en la primera visita (R182). No impide nada: se puede buscar sin responder.
 *
 * @param onDone se respondió u omitió, y la pregunta va a desaparecer.
 */
export function CareerQuestion({ onDone }: { onDone: () => void }) {
  const { plans } = useOffer();
  const { asking } = useSearch();
  const id = useId();
  // Solo las carreras completas: cuál de sus planes es se puede precisar después, en los filtros.
  const options = useMemo(() => plans.filter(({ number }) => number === null).map((plan) => ({ value: plan.id as number | null, text: `${plan.name} (${plan.code})`, group: plan.faculty }))
    .sort((a, b) => a.group.localeCompare(b.group, 'es') || a.text.localeCompare(b.text, 'es')), [plans]);
  if (!asking || !options.length) return null;

  async function answer(studyPlanId: number | null): Promise<void> {
    if (studyPlanId === null) return;
    const saved = answerCareer(studyPlanId);
    onDone();
    try {
      if (await saved) toast('Tu carrera quedó guardada en tu cuenta.');
    } catch (error) {
      toast(`No se pudo guardar tu carrera en la cuenta: ${(error as Error).message}`, { problem: true });
    }
  }
  return (
    <section className={styles.question} aria-labelledby={`${id}-label`} data-motion="card">
      <div>
        <label id={`${id}-label`} htmlFor={id}>¿Qué estudias?</label>
        <TextButton onClick={() => { skipCareer(); onDone(); }}>Ahora no</TextButton>
      </div>
      <Combobox id={id} className={styles.career} options={options} value={null} placeholder="Escribe tu carrera" onChange={(next) => { void answer(next); }} />
      <p>Verás solo las materias de tu carrera. Puedes cambiarlo en los filtros.</p>
    </section>
  );
}
