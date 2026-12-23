import type { StudyPlan } from '../../api/types.ts';
import { plural } from '../../format/text.ts';
import { useOffer, useSearch } from '../../state/context.ts';
import { runSearch, search } from '../../state/search.ts';
import { TextButton } from '../../ui/Button.tsx';
import { Combobox } from '../../ui/Combobox.tsx';
import { Field, Input } from '../../ui/Field.tsx';
import styles from './search.module.css';
import { SubjectCard } from './SubjectCard.tsx';

const planText = ({ code, name, version }: StudyPlan) => `${code} · ${name}${version === 'ANTIGUO' ? ' (pensum antiguo)' : ''}`;

/**
 * Búsqueda en la oferta. Los filtros están en `state/search.ts`, así que se conservan al cerrarla o cambiar de
 * vista.
 */
export function SearchPanel({ open, onToggle }: { open: Set<number>; onToggle: (subjectId: number) => void }) {
  const { campuses, plans } = useOffer();
  const { q, campusId, studyPlanId, status, results } = useSearch();
  // Agrupados por facultad, en el orden en que llegan.
  const faculties = [...new Set(plans.map(({ faculty }) => faculty))];
  const ordered = faculties.flatMap((faculty) => plans.filter((plan) => plan.faculty === faculty));
  return (
    <div className={styles.search}>
      <Field label="Buscar">
        {(control) => <Input {...control} type="search" placeholder="Nombre, código o SNIES" value={q}
          onChange={(event) => search.set({ q: event.target.value })} />}
      </Field>
      <div className={styles.filters}>
        <Field label="Sede">
          {({ id }) => <Combobox<number | null> id={id} value={campusId} onChange={(value) => search.set({ campusId: value })}
            options={[{ value: null, text: 'Todas' }, ...campuses.map(({ id: value, name }) => ({ value, text: name }))]} />}
        </Field>
        <Field label="Plan de estudios">
          {({ id }) => <Combobox<number | null> id={id} value={studyPlanId} onChange={(value) => search.set({ studyPlanId: value })}
            options={[{ value: null, text: 'Todos' }, ...ordered.map((plan) => ({ value: plan.id, text: planText(plan), group: plan.faculty }))]} />}
        </Field>
      </div>
      <p className="sr-only" role="status">{status === 'ready' ? plural(results.length, 'asignatura') : ''}</p>
      {status === 'loading' && <p className={styles.muted}>Buscando…</p>}
      {status === 'failed' && (
        <p className={styles.empty} role="alert">No se pudo buscar. <TextButton onClick={() => { void runSearch(); }}>Reintentar</TextButton></p>
      )}
      {status === 'ready' && results.length === 0 && (
        <p className={styles.empty}>Sin resultados. Prueba con otro nombre o código, o quita los filtros.</p>
      )}
      <div className={styles.results}>
        {results.map((subject) => (
          <SubjectCard key={subject.id} subject={subject} query={q} open={open.has(subject.id)} onToggle={() => onToggle(subject.id)} />
        ))}
      </div>
      <p className={styles.muted}>Nexo no valida prerrequisitos. Revísalos en tu plan de estudios oficial.</p>
    </div>
  );
}
