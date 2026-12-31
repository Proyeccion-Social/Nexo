import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { filterCount, MAX_TEXT } from '../../format/search.ts';
import { plural } from '../../format/text.ts';
import { useSearch } from '../../state/context.ts';
import { filterBy, runSearch } from '../../state/search.ts';
import { classes } from '../../ui/classes.ts';
import { FilterPanel, type OpenList } from './Filters.tsx';
import styles from './search.module.css';
import { useFollow } from './useFollow.ts';

interface SearchBarProps {
  input: RefObject<HTMLInputElement | null>;
  /** Si se ven los filtros. */
  open: boolean;
  onOpen: (open: boolean) => void;
  list: OpenList;
  onList: (list: OpenList) => void;
}

/** Campo de búsqueda y sus filtros, en una sola pieza que acompaña la lista (D182 de la feature 16). */
export function SearchBar({ input, open, onOpen, list, onList }: SearchBarProps) {
  const id = useId();
  const search = useSearch();
  const { q, round } = search;
  const bar = useRef<HTMLFormElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [typing, setTyping] = useState(false);
  useFollow(bar, { fixed: open, round, onScroll: () => { if (open && list) onList(null); } });
  const count = filterCount(search);
  const label = open ? 'Cerrar los filtros' : 'Filtrar por sede, plan, días y más';

  function close(): void {
    onOpen(false);
    button.current!.focus({ preventScroll: true });
  }
  function submit(event: FormEvent): void {
    event.preventDefault();
    void runSearch();
    // En el celular, el teclado tapa los resultados.
    if (matchMedia('(pointer: coarse)').matches) input.current!.blur();
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }
  return (
    <div className={styles.rail}>
      <i aria-hidden="true" />
      <form ref={bar} className={classes(styles.bar, open && styles.fixed)} role="search" data-bar={open ? 'fixed' : ''} onSubmit={submit} onKeyDown={onKeyDown}>
        <div className={styles.piece} data-typing={typing || undefined}>
          <div className={styles.field}>
            <Search size={18} aria-hidden="true" />
            <input ref={input} type="search" aria-label="Buscar materias" placeholder="Nombre, código o SNIES" enterKeyHint="search" maxLength={MAX_TEXT} value={q}
              onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
              onChange={(event) => filterBy({ q: event.target.value })} />
            {q && (
              <button type="button" className={styles.inner} aria-label="Borrar la búsqueda" title="Borrar la búsqueda"
                onClick={() => { filterBy({ q: '' }); input.current!.focus(); }}><X size={16} aria-hidden="true" /></button>
            )}
            <button ref={button} type="button" className={classes(styles.inner, styles.toggle, count > 0 && styles.set)} aria-expanded={open}
              aria-controls={open ? id : undefined} title={label} aria-label={count ? `${label}, ${plural(count, 'puesto')}` : label} onClick={() => onOpen(!open)}>
              <SlidersHorizontal size={18} aria-hidden="true" />{count > 0 && <b>{count}</b>}
            </button>
          </div>
          {open && <FilterPanel id={id} list={list} onList={onList} onClose={close} />}
        </div>
      </form>
    </div>
  );
}
