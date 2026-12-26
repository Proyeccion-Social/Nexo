import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Entry, Schedule, SlotTime } from '../../api/types.ts';
import { plural } from '../../format/text.ts';
import { scheduleSlots } from '../../format/week.ts';
import { useOffer, useSearch } from '../../state/context.ts';
import { clearFilters, runSearch } from '../../state/search.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { Moving } from '../../ui/Moving.tsx';
import { useLate } from '../../ui/useLate.ts';
import styles from './search.module.css';
import { FilterTags, SearchBar, type OpenList } from './SearchBar.tsx';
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
  const { semester } = useOffer();
  const { campusIds, studyPlanIds, status, results, searched, total } = useSearch();
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (called) input.current!.focus({ preventScroll: true }); }, [called]);
  const [filters, setFilters] = useState(false);
  const [list, setList] = useState<OpenList>(null);
  const searching = useLate(status === 'loading');
  const filtered = campusIds.length + studyPlanIds.length > 0;
  const entries = useMemo(() => new Map<number, Entry>(schedule?.entries.map((entry) => [entry.subject.id, entry])), [schedule]);
  // Lo que ocupa el horario sin cada materia abierta, para señalar qué clases de sus grupos se cruzan.
  const taken = useMemo(() => new Map(open.map((id) => [id, schedule
    ? scheduleSlots({ entries: schedule.entries.filter(({ subject }) => subject.id !== id), blocks: schedule.blocks }) : NOTHING])), [open, schedule]);
  const none = status === 'ready' && results.length === 0;
  const found = `${plural(total, 'materia')} en la oferta ${semester?.code ?? ''}${total > results.length ? `. Se muestran ${results.length}.` : ''}`;
  return (
    <Moving className={styles.search}>
      <SearchBar input={input} open={filters} onOpen={(next) => { setFilters(next); setList(null); }} list={list} onList={setList} />
      <div className={styles.summary} data-motion="box">
        <p role="status" className={classes(none && 'sr-only')}>
          {searching ? 'Buscando…' : none ? 'Ninguna materia coincide.' : results.length > 0 && found}
        </p>
        <FilterTags onRemoved={() => input.current!.focus({ preventScroll: true })} />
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
      {!schedule && <p className={styles.muted} data-motion="box">Crea un horario para poder agregar materias.</p>}
      {results.map((subject) => {
        const opened = open.includes(subject.id);
        return (
          <FoundCard key={subject.id} subject={subject} entry={entries.get(subject.id) ?? null} query={searched} open={opened} idle={!schedule}
            options={(opened && options.get(subject.id)) || WAITING} taken={taken.get(subject.id) ?? NOTHING} />
        );
      })}
      <p className={styles.muted} data-motion="box">Nexo no valida prerrequisitos. Revísalos en tu plan de estudios oficial.</p>
    </Moving>
  );
});
