import { Fragment, memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PAGE_SIZE } from '../../api/client.ts';
import type { Schedule, SlotTime } from '../../api/types.ts';
import { homonyms } from '../../format/homonyms.ts';
import { filterCount, plansToChoose, PREVIOUS_PLANS, sectionTitle } from '../../format/search.ts';
import { scheduleSubjects, type ScheduleSubject } from '../../format/subjects.ts';
import { plural } from '../../format/text.ts';
import { scheduleSlots } from '../../format/week.ts';
import { useOffer, useSearch } from '../../state/context.ts';
import { clearFilters, filterByPlan, filtersGroups, runSearch } from '../../state/search.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { Moving } from '../../ui/Moving.tsx';
import { useLate } from '../../ui/useLate.ts';
import { CareerQuestion } from './CareerQuestion.tsx';
import { FilterTags, type OpenList } from './Filters.tsx';
import { MoreResults } from './MoreResults.tsx';
import styles from './search.module.css';
import { SearchBar } from './SearchBar.tsx';
import { FoundCard } from './SubjectCard.tsx';
import { WAITING, type Options } from './useGroupOptions.ts';

const NOTHING: SlotTime[] = [];

interface SearchPaneProps {
  /** null si la cuenta aún no tiene horarios: se puede buscar, pero no agregar. */
  schedule: Schedule | null;
  open: number[];
  /** Grupos de cada materia abierta. Su identidad cambia cuando llega algo. */
  options: ReadonlyMap<number, Options>;
  /** Un objeto nuevo lleva el foco al campo de búsqueda. */
  called?: object | null;
}

/**
 * Búsqueda en la oferta. Lo que se escribe y los filtros están en `state/search.ts`, así que se conservan al cerrarla o cambiar
 * de vista. Quien la usa le pone alrededor lo que se desplaza, con `data-scroller`.
 */
export const SearchPane = memo(function SearchPane({ schedule, open, options, called }: SearchPaneProps) {
  const { semester, plans } = useOffer();
  const search = useSearch();
  const { status, results, round, searched, total, groups, droppedTypes, studyPlanIds } = search;
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (called) input.current!.focus({ preventScroll: true }); }, [called]);
  const [filters, setFilters] = useState(false);
  const [list, setList] = useState<OpenList>(null);
  const searching = useLate(status === 'loading');
  const filtered = filterCount(search) > 0;
  const folding = filtersGroups(search);
  const empty = !schedule || schedule.entries.length + schedule.ungrouped.length + schedule.blocks.length === 0;
  const mine = useMemo(() => new Map<number, ScheduleSubject>(schedule && scheduleSubjects(schedule).map((item) => [item.subject.id, item])), [schedule]);
  // Lo que ocupa el horario sin cada materia abierta, para señalar qué clases de sus grupos se cruzan.
  const taken = useMemo(() => new Map(open.map((id) => [id, schedule
    ? scheduleSlots({ entries: schedule.entries.filter(({ subject }) => subject.id !== id), blocks: schedule.blocks }) : NOTHING])), [open, schedule]);
  // Se calcula con todo lo cargado: la que se llama igual puede llegar en otra página.
  const told = useMemo(() => homonyms(results.map((subject) => ({ ...subject, projects: subject.groups.map(({ project }) => project) }))), [results]);
  const several = useMemo(() => plansToChoose(plans, studyPlanIds), [plans, studyPlanIds]);
  const none = status === 'ready' && results.length === 0;
  // Al cargar más, lo que cambia aquí es lo que anuncia un lector de pantalla.
  const seen = total > results.length ? ` Se muestran ${results.length}.` : total > PAGE_SIZE ? ' Se muestran todas.' : '';
  const found = `${plural(total, 'materia')} en la oferta ${semester?.code ?? ''}, con ${plural(groups, 'grupo')}.${seen}`;
  return (
    <>
    <CareerQuestion onDone={() => input.current!.focus({ preventScroll: true })} />
    <Moving className={styles.search}>
      <SearchBar input={input} open={filters} onOpen={(next) => { setFilters(next); setList(null); }} list={list} onList={setList} />
      <div className={styles.summary} data-motion="box">
        <p role="status" className={classes(none && 'sr-only')}>
          {searching ? 'Buscando…' : none ? 'Ninguna materia coincide.' : results.length > 0 && found}
        </p>
        <FilterTags onRemoved={() => input.current!.focus({ preventScroll: true })} />
        <p role="status" className={styles.dropped}>{droppedTypes && 'También se quitó el tipo de materia: depende del plan de estudios.'}</p>
      </div>
      {status === 'failed' && (
        <p className={styles.empty} role="alert" data-motion="card">No se pudo buscar. <TextButton onClick={() => { void runSearch(); }}>Reintentar</TextButton></p>
      )}
      {none && (
        <div className={styles.empty} data-motion="card">
          <p>
            Ninguna materia coincide{searched && ` con «${searched}»`}. Prueba con otro nombre o código{filtered && ', o quita los filtros'}.
          </p>
          {filtered && <Button onClick={() => { clearFilters(); input.current!.focus({ preventScroll: true }); }}>Quitar los filtros</Button>}
        </div>
      )}
      {several.length > 0 && (
        <div className={styles.several} role="group" aria-label="Planes vigentes" data-motion="card">
          <p>Esta carrera tiene {several.length} planes vigentes. Elige el tuyo para ver las materias por semestre.</p>
          {several.map(({ id, number }) => (
            <Button key={id} onClick={() => { filterByPlan([id]); input.current!.focus({ preventScroll: true }); }}>Plan {number}</Button>
          ))}
        </div>
      )}
      {!schedule && <p className={styles.muted} data-motion="box">Crea un horario para poder agregar materias.</p>}
      {results.map((subject, index) => {
        const opened = open.includes(subject.id);
        const title = sectionTitle(subject);
        const starts = title !== null && (index === 0 || title !== sectionTitle(results[index - 1]));
        return (
          <Fragment key={subject.id}>
            {starts && <h3 className={styles.section} data-motion="box">{title}{title === PREVIOUS_PLANS && <small>No están en el plan vigente</small>}</h3>}
            <FoundCard subject={subject} told={told.get(subject.id)} mine={mine.get(subject.id) ?? null} query={searched} open={opened} idle={!schedule} empty={empty}
              round={round} folding={folding} options={(opened && options.get(subject.id)) || WAITING} taken={taken.get(subject.id) ?? NOTHING} />
          </Fragment>
        );
      })}
      <MoreResults />
      <p className={styles.muted} data-motion="box">Nexo no valida prerrequisitos. Revísalos en tu plan de estudios oficial.</p>
    </Moving>
    </>
  );
});
