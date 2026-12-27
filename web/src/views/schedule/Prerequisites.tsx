import { useLayoutEffect, useState } from 'react';
import type { PlanPrerequisites } from '../../api/types.ts';
import { planName } from '../../format/plans.ts';
import { useSearch } from '../../state/context.ts';
import { prerequisitesOf } from '../../state/prerequisites.ts';
import styles from './Prerequisites.module.css';

/** Prerrequisitos en los planes elegidos (R179). Sin planes o sin datos no dice nada, para no afirmar que no los tiene. */
export function Prerequisites({ subjectId }: { subjectId: number }) {
  const { studyPlanIds } = useSearch();
  const [plans, setPlans] = useState<PlanPrerequisites[] | 'failed'>([]);
  const ids = studyPlanIds.join();
  // Antes de pintar: si ya se habían pedido, aparecen con lo demás y no después.
  useLayoutEffect(() => {
    let current = true;
    prerequisitesOf(subjectId, studyPlanIds).then((answer) => { if (current) setPlans(answer); }, () => { if (current) setPlans('failed'); });
    return () => { current = false; };
  }, [subjectId, ids]);
  if (plans === 'failed') return <p className={styles.muted}>No se pudieron consultar los prerrequisitos.</p>;
  if (!plans.length) return null;
  return (
    <section className={styles.data}>
      <h3>Prerrequisitos</h3>
      {plans.map(({ studyPlan, prerequisites }) => (
        <div key={studyPlan.id}>
          {/* Con varios planes elegidos hay que decir de cuál es, aunque solo uno los tenga. */}
          {studyPlanIds.length > 1 && <p className={styles.muted}>{planName(studyPlan)}</p>}
          <ul>{prerequisites.map(({ id, internalCode, name }) => <li key={id}>{internalCode} · {name}</li>)}</ul>
        </div>
      ))}
      <p className={styles.muted}>Nexo no comprueba si ya los aprobaste.</p>
    </section>
  );
}
