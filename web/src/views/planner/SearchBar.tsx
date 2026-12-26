import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useId, useMemo, useRef, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import type { StudyPlan } from '../../api/types.ts';
import { planName } from '../../format/plans.ts';
import { joined, plural } from '../../format/text.ts';
import { useOffer, useSearch } from '../../state/context.ts';
import { campusChoices, clearFilters, filterByCampus, filterByPlan, runSearch, search, type CampusChoices } from '../../state/search.ts';
import { Button } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { MultiSelect, type Choice } from '../../ui/MultiSelect.tsx';
import styles from './search.module.css';
import { useFollow } from './useFollow.ts';

/** Filtro con su lista desplegada; null si las dos están recogidas. */
export type OpenList = 'plan' | 'campus' | null;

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
  const { q, campusIds, studyPlanIds, results } = useSearch();
  const bar = useRef<HTMLFormElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useFollow(bar, { fixed: open, results, onScroll: () => { if (open && list) onList(null); } });
  const count = campusIds.length + studyPlanIds.length;
  const label = open ? 'Cerrar los filtros' : 'Filtrar por sede o plan de estudios';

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
        <div className={styles.piece}>
          <div className={styles.field}>
            <Search size={18} aria-hidden="true" />
            <input ref={input} type="search" aria-label="Buscar materias" placeholder="Nombre, código o SNIES" enterKeyHint="search" value={q}
              onChange={(event) => search.set({ q: event.target.value })} />
            {q && (
              <button type="button" className={styles.inner} aria-label="Borrar la búsqueda" title="Borrar la búsqueda"
                onClick={() => { search.set({ q: '' }); input.current!.focus(); }}><X size={16} aria-hidden="true" /></button>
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

const PLAN_WORDS = { any: 'Todos', hint: 'Escribe tu carrera o su código', none: 'Ningún plan coincide.', chosen: 'Elegidos', rest: 'Los demás' };
const CAMPUS_WORDS = { any: 'Todas', hint: 'Escribe el nombre de la sede', none: 'Ninguna sede coincide.', chosen: 'Elegidas', rest: 'Las demás' };

/** Los filtros, uno por renglón y con una sola lista abierta a la vez. Cada cambio se aplica al hacerlo. */
function FilterPanel({ id, list, onList, onClose }: { id: string; list: OpenList; onList: (list: OpenList) => void; onClose: () => void }) {
  const { campuses, plans, semester } = useOffer();
  const { campusIds, studyPlanIds, dropped, status, total } = useSearch();
  const planOptions = useMemo(() => {
    // Agrupados por facultad, en el orden en que llegan.
    const faculties = [...new Set(plans.map(({ faculty }) => faculty))];
    return faculties.flatMap((faculty) => plans.filter((plan) => plan.faculty === faculty).map(planChoice));
  }, [plans]);
  const offered = useMemo(() => campusChoices(campuses, plans, studyPlanIds), [campuses, plans, studyPlanIds]);
  const campusOptions = useMemo(() => offered.campuses.map(({ id: value, name }) => ({ value, text: name }))
    .sort((a, b) => a.text.localeCompare(b.text, 'es')), [offered]);
  const only = campusIds.length + studyPlanIds.length > 0;
  return (
    <div id={id} className={styles.filters} role="group" aria-label="Filtros" data-motion="fold">
      {/* Primero el plan: de él dependen las sedes que se ofrecen. */}
      <MultiSelect label="Plan de estudios" options={planOptions} value={studyPlanIds} onChange={filterByPlan} words={PLAN_WORDS}
        open={list === 'plan'} onOpenChange={(next) => onList(next ? 'plan' : null)} />
      <MultiSelect label="Sede" options={campusOptions} value={campusIds} onChange={filterByCampus} words={CAMPUS_WORDS}
        notice={dropped.length ? droppedNote(dropped.map(({ name }) => name), offered.chosen) : undefined} about={campusNote(offered, semester?.code ?? '')}
        open={list === 'campus'} onOpenChange={(next) => onList(next ? 'campus' : null)} />
      <div className={styles.close} data-motion="box">
        {only && <Button variant="quiet" onClick={() => { clearFilters(); button()?.focus({ preventScroll: true }); }}>Limpiar</Button>}
        <Button variant="primary" className={styles.see} onClick={onClose}>
          {status === 'ready' && total > 0 ? `Cerrar y ver ${plural(total, 'materia')}` : 'Cerrar filtros'}
        </Button>
      </div>
    </div>
  );
  /** Al limpiar, el botón que se pulsó desaparece: el foco pasa al que queda. */
  function button(): HTMLElement | null | undefined {
    return document.getElementById(id)?.querySelector<HTMLElement>('button');
  }
}

/** La carrera completa y cada uno de sus planes son opciones distintas (R166). */
function planChoice(plan: StudyPlan): Choice {
  const { id, code, name, number, current, incompleteTo, faculty } = plan;
  const notes = [current && 'Plan vigente', incompleteTo !== null && `Incompleto: solo hasta el semestre ${incompleteTo}`].filter(Boolean);
  return {
    value: id, code, group: faculty, text: number === null ? name : `${name}, plan ${number}`,
    note: number === null ? 'Todos sus planes' : notes.join('. ') || undefined,
  };
}

const names = (plans: StudyPlan[]): string => joined([...new Set(plans.map((plan) => plan.name))]);

/** De qué carreras son las sedes que se ofrecen, y de cuáles aún no se conocen. */
function campusNote({ chosen, unknown }: CampusChoices, semester: string): ReactNode {
  if (!chosen.length) return undefined;
  if (unknown.length === chosen.length) return `Aún no se sabe en qué sedes tiene clases ${names(unknown)} en ${semester}. Salen todas.`;
  const known = chosen.filter((plan) => !unknown.includes(plan));
  return `Solo las sedes donde ${names(known)} ${new Set(known.map(({ code }) => code)).size > 1 ? 'tienen' : 'tiene'} clases en ${semester}.`
    + (unknown.length ? ` De ${names(unknown)} aún no se sabe.` : '');
}

/** Por qué se desmarcó sola una sede. */
function droppedNote(campuses: string[], chosen: StudyPlan[]): string {
  const several = new Set(chosen.map(({ code }) => code)).size > 1;
  return `Se ${campuses.length > 1 ? 'quitaron' : 'quitó'} ${joined(campuses)}: ${names(chosen)} no ${several ? 'tienen' : 'tiene'} clases ahí.`;
}

/** Filtros puestos. Con tres o más del mismo tipo hay una sola etiqueta, para no llenar la pantalla. */
export function FilterTags({ onRemoved }: { onRemoved: () => void }) {
  const { campuses, plans } = useOffer();
  const { campusIds, studyPlanIds } = useSearch();
  const tag = (key: string, text: string, remove: () => void) => (
    <button key={key} type="button" className={styles.tag} aria-label={`Quitar el filtro ${text}`} onClick={() => { remove(); onRemoved(); }}>
      <span>{text}</span><X size={14} aria-hidden="true" />
    </button>
  );
  const tags = (key: string, options: { id: number; text: string }[], change: (ids: number[]) => void, many: string) => (options.length > 2
    ? [tag(key, `${options.length} ${many}`, () => change([]))]
    : options.map(({ id, text }) => tag(`${key}${id}`, text, () => change(options.filter((other) => other.id !== id).map((other) => other.id)))));
  return (
    <>
      {tags('p', plans.filter(({ id }) => studyPlanIds.includes(id)).map((plan) => ({ id: plan.id, text: planName(plan) })), filterByPlan, 'planes')}
      {tags('c', campuses.filter(({ id }) => campusIds.includes(id)).map(({ id, name }) => ({ id, text: name })), filterByCampus, 'sedes')}
    </>
  );
}
