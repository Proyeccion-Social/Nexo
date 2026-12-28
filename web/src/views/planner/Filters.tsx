import { ChevronDown, X } from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { StudyPlan } from '../../api/types.ts';
import { planName } from '../../format/plans.ts';
import { BANDS, cleanGroup, facultiesOf, filterCount, MAX_TEXT, moreCount, TYPES } from '../../format/search.ts';
import { dayLabel, DAYS, joined, plural, shortDay } from '../../format/text.ts';
import { useOffer, useSearch } from '../../state/context.ts';
import { campusChoices, clearFilters, filterBy, filterByPlan, type CampusChoices } from '../../state/search.ts';
import { Button } from '../../ui/Button.tsx';
import { Checkbox, Field, Input } from '../../ui/Field.tsx';
import { MultiSelect, type Choice } from '../../ui/MultiSelect.tsx';
import { Toggles } from '../../ui/Toggles.tsx';
import styles from './search.module.css';

/** Filtro con su lista desplegada; null si todas están recogidas. */
export type OpenList = 'plan' | 'campus' | 'faculty' | null;

const PLAN_WORDS = { any: 'Todos', hint: 'Escribe tu carrera o su código', none: 'Ningún plan coincide.', chosen: 'Elegidos', rest: 'Los demás' };
const CAMPUS_WORDS = { any: 'Todas', hint: 'Escribe el nombre de la sede', none: 'Ninguna sede coincide.', chosen: 'Elegidas', rest: 'Las demás' };
const FACULTY_WORDS = { any: 'Todas', hint: 'Escribe el nombre de la facultad', none: 'Ninguna facultad coincide.', chosen: 'Elegidas', rest: 'Las demás' };
/** Los siete días, para marcarlos en un filtro. */
export const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, text: shortDay(value), spoken: dayLabel(value) }));

/**
 * Los filtros, con una sola lista abierta a la vez (D237). Cada cambio se aplica al hacerlo. Los menos usados van en «Más
 * filtros», que ya está abierto si alguno de ellos está puesto.
 */
export function FilterPanel({ id, list, onList, onClose }: { id: string; list: OpenList; onList: (list: OpenList) => void; onClose: () => void }) {
  const { campuses, plans, semester } = useOffer();
  const search = useSearch();
  const { campusIds, studyPlanIds, fits, days, bands, types, teacher, group, faculties, dropped, status, total } = search;
  const inside = moreCount(search);
  const [more, setMore] = useState(inside > 0);
  const moreId = useId();
  const box = useRef<HTMLDivElement>(null);
  const names = useMemo(() => facultiesOf(plans), [plans]);
  // Los planes, agrupados por facultad en el orden en que llegan.
  const planOptions = useMemo(() => names.flatMap((faculty) => plans.filter((plan) => plan.faculty === faculty).map(planChoice)), [plans, names]);
  const offered = useMemo(() => campusChoices(campuses, plans, studyPlanIds), [campuses, plans, studyPlanIds]);
  const campusOptions = useMemo(() => offered.campuses.map(({ id: value, name }) => ({ value, text: name }))
    .sort((a, b) => a.text.localeCompare(b.text, 'es')), [offered]);
  // Las facultades no tienen id: la lista usa su posición.
  const facultyOptions = useMemo(() => names.map((text, value) => ({ value, text })).sort((a, b) => a.text.localeCompare(b.text, 'es')), [names]);
  // Si no caben todos, la lista que se abre queda a la vista. Solo se desplaza esta caja, no los resultados.
  useLayoutEffect(() => {
    const opened = box.current!.querySelector<HTMLElement>('[role="combobox"]')?.closest<HTMLElement>('[data-motion="box"]');
    if (!list || !opened) return;
    const below = opened.offsetTop + opened.offsetHeight - box.current!.clientHeight;
    box.current!.scrollTop = Math.min(opened.offsetTop, Math.max(box.current!.scrollTop, below));
  }, [list]);
  const choice = (own: OpenList) => ({ open: list === own, onOpenChange: (next: boolean) => onList(next ? own : null) });
  return (
    <div id={id} className={styles.filters} role="group" aria-label="Filtros" data-motion="fold">
      <div ref={box} className={styles.options}>
        {/* Primero el plan: de él dependen las sedes que se ofrecen. */}
        <MultiSelect label="Plan de estudios" options={planOptions} value={studyPlanIds} onChange={filterByPlan} words={PLAN_WORDS} {...choice('plan')} />
        <MultiSelect label="Sede" options={campusOptions} value={campusIds} onChange={(next) => filterBy({ campusIds: next })} words={CAMPUS_WORDS}
          notice={dropped.length ? droppedNote(dropped.map(({ name }) => name), offered.chosen) : undefined} about={campusNote(offered, semester?.code ?? '')}
          {...choice('campus')} />
        <div className={styles.check} data-motion="box">
          <Checkbox round checked={fits} onChange={(event) => filterBy({ fits: event.target.checked })}>Que quepan en mi horario</Checkbox>
        </div>
        <button type="button" className={styles.more} aria-expanded={more} aria-controls={more ? moreId : undefined} data-motion="box"
          onClick={() => { setMore(!more); if (list === 'faculty') onList(null); }}>
          Más filtros{inside > 0 && <b> ({inside})</b>}<ChevronDown size={18} aria-hidden="true" />
        </button>
        {more && (
          <div id={moreId} className={styles.extra}>
            <Toggles label="Días" options={DAY_OPTIONS} value={days} onChange={(next) => filterBy({ days: next })}
              note="Todas las clases del grupo deben ser en esos días." />
            <Toggles label="Franja" options={BANDS.map(({ value, text, hours }) => ({ value, text, hint: hours }))} value={bands}
              onChange={(next) => filterBy({ bands: next })} note="Todas las clases del grupo deben ser en esas horas." />
            <Toggles label="Tipo de materia" options={TYPES} value={types} onChange={(next) => filterBy({ types: next })} disabled={!studyPlanIds.length}
              note={studyPlanIds.length ? undefined : 'Primero elige un plan de estudios: el tipo depende de él.'} />
            <Field label="Docente">
              {(control) => (
                <Input {...control} value={teacher} maxLength={MAX_TEXT} autoComplete="off" placeholder="Parte de su nombre"
                  onChange={(event) => filterBy({ teacher: event.target.value })} />
              )}
            </Field>
            <Field label="Grupo">
              {(control) => (
                <Input {...control} value={group} autoComplete="off" placeholder="81 o 020-81" onChange={(event) => filterBy({ group: cleanGroup(event.target.value) })} />
              )}
            </Field>
            <div className={styles.faculty}>
              <MultiSelect label="Facultad que lo ofrece" options={facultyOptions} value={names.flatMap((name, index) => (faculties.includes(name) ? [index] : []))}
                onChange={(next) => filterBy({ faculties: names.filter((_, index) => next.includes(index)) })} words={FACULTY_WORDS} {...choice('faculty')} />
            </div>
          </div>
        )}
      </div>
      <div className={styles.close} data-motion="box">
        {filterCount(search) > 0 && <Button variant="quiet" onClick={() => { clearFilters(); first()?.focus({ preventScroll: true }); }}>Limpiar</Button>}
        <Button variant="primary" className={styles.see} onClick={onClose}>
          {status === 'ready' && total > 0 ? `Cerrar y ver ${plural(total, 'materia')}` : 'Cerrar filtros'}
        </Button>
      </div>
    </div>
  );
  /** Al limpiar, el botón que se pulsó desaparece: el foco pasa al que queda. */
  function first(): HTMLElement | null | undefined {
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

const namesOf = (plans: StudyPlan[]): string => joined([...new Set(plans.map((plan) => plan.name))]);

/** De qué carreras son las sedes que se ofrecen, y de cuáles aún no se conocen. */
function campusNote({ chosen, unknown }: CampusChoices, semester: string): ReactNode {
  if (!chosen.length) return undefined;
  if (unknown.length === chosen.length) return `Aún no se sabe en qué sedes tiene clases ${namesOf(unknown)} en ${semester}. Salen todas.`;
  const known = chosen.filter((plan) => !unknown.includes(plan));
  return `Solo las sedes donde ${namesOf(known)} ${new Set(known.map(({ code }) => code)).size > 1 ? 'tienen' : 'tiene'} clases en ${semester}.`
    + (unknown.length ? ` De ${namesOf(unknown)} aún no se sabe.` : '');
}

/** Por qué se desmarcó sola una sede. */
function droppedNote(campuses: string[], chosen: StudyPlan[]): string {
  const several = new Set(chosen.map(({ code }) => code)).size > 1;
  return `Se ${campuses.length > 1 ? 'quitaron' : 'quitó'} ${joined(campuses)}: ${namesOf(chosen)} no ${several ? 'tienen' : 'tiene'} clases ahí.`;
}

/** Filtros puestos. Con tres o más opciones del mismo hay una sola etiqueta, para no llenar la pantalla. */
export function FilterTags({ onRemoved }: { onRemoved: () => void }) {
  const { campuses, plans } = useOffer();
  const { campusIds, studyPlanIds, fits, days, bands, types, teacher, group, faculties } = useSearch();
  const tag = (key: string, text: string, remove: () => void) => (
    <button key={key} type="button" className={styles.tag} aria-label={`Quitar el filtro ${text}`} onClick={() => { remove(); onRemoved(); }}>
      <span>{text}</span><X size={14} aria-hidden="true" />
    </button>
  );
  function tags<T extends string | number>(key: string, options: { value: T; text: string }[], change: (values: T[]) => void, many: string): ReactNode {
    return options.length > 2 ? tag(key, `${options.length} ${many}`, () => change([]))
      : options.map(({ value, text }) => tag(`${key}${value}`, text, () => change(options.filter((other) => other.value !== value).map((other) => other.value))));
  }
  return (
    <>
      {tags('p', plans.filter(({ id }) => studyPlanIds.includes(id)).map((plan) => ({ value: plan.id, text: planName(plan) })), filterByPlan, 'planes')}
      {tags('c', campuses.filter(({ id }) => campusIds.includes(id)).map(({ id, name }) => ({ value: id, text: name })), (next) => filterBy({ campusIds: next }), 'sedes')}
      {fits && tag('fits', 'Que quepan en mi horario', () => filterBy({ fits: false }))}
      {tags('d', days.map((day) => ({ value: day, text: DAYS[day] })), (next) => filterBy({ days: next }), 'días')}
      {tags('b', BANDS.filter(({ value }) => bands.includes(value)), (next) => filterBy({ bands: next }), 'franjas')}
      {tags('t', TYPES.filter(({ value }) => types.includes(value)), (next) => filterBy({ types: next }), 'tipos')}
      {teacher.trim() && tag('teacher', `Docente: ${teacher.trim()}`, () => filterBy({ teacher: '' }))}
      {group && tag('group', `Grupo: ${group}`, () => filterBy({ group: '' }))}
      {tags('f', faculties.map((name) => ({ value: name, text: name })), (next) => filterBy({ faculties: next }), 'facultades')}
    </>
  );
}
