import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Group } from '../../api/types.ts';
import { shortCampus } from '../../format/items.ts';
import { MAX_TEXT } from '../../format/search.ts';
import { plural } from '../../format/text.ts';
import { matchingGroups, type GroupFilter } from '../../state/search.ts';
import { TextButton } from '../../ui/Button.tsx';
import { Field, Input } from '../../ui/Field.tsx';
import { Toggles } from '../../ui/Toggles.tsx';
import styles from './cards.module.css';
import { DAY_OPTIONS } from './Filters.tsx';

/** Hasta esta cantidad se recorren con la vista, y no se ofrece el filtro. */
export const FEW_GROUPS = 8;
const NONE: GroupFilter = { days: [], campusIds: [], teacher: '' };

/**
 * Filtro rápido de los grupos de una materia (R181). No toca la búsqueda ni las demás materias, y se pierde al cerrarla.
 *
 * @param onChange los ids que lo cumplen; null si no hay nada puesto.
 */
export function QuickFilter({ subjectId, groups, onChange }: { subjectId: number; groups: Group[]; onChange: (ids: number[] | null) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(NONE);
  // null mientras no hay nada puesto; `count` es cuántos quedan.
  const [answer, setAnswer] = useState<{ count: number } | 'failed' | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const campuses = useMemo(() => {
    const found = new Map(groups.flatMap(({ sessions }) => sessions.flatMap(({ campus }) => (campus ? [[campus.id, campus.name] as const] : []))));
    return [...found].map(([value, name]) => ({ value, text: shortCampus(name) })).sort((a, b) => a.text.localeCompare(b.text, 'es'));
  }, [groups]);
  const set = filter.days.length + filter.campusIds.length > 0 || filter.teacher.trim() !== '';
  const typed = useRef(filter.teacher);
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });
  useEffect(() => {
    const pause = typed.current !== filter.teacher ? 300 : 0;
    typed.current = filter.teacher;
    if (!set) {
      setAnswer(null);
      latest.current(null);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      matchingGroups(subjectId, filter).then((ids) => {
        if (!current) return;
        setAnswer({ count: ids.length });
        latest.current(ids);
      }, () => {
        if (!current) return;
        // Sin respuesta se ven todos: dejar los de antes sería decir que cumplen.
        setAnswer('failed');
        latest.current(null);
      });
    }, pause);
    return () => { current = false; clearTimeout(timer); };
  }, [subjectId, filter, set]);

  function clear(): void {
    setFilter(NONE);
    // El botón que se pulsó desaparece.
    button.current!.focus({ preventScroll: true });
  }
  const none = answer !== null && answer !== 'failed' && answer.count === 0;
  return (
    <div className={styles.quick}>
      <button ref={button} type="button" className={styles.quickToggle} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={16} aria-hidden="true" />Filtrar estos {groups.length} grupos
      </button>
      {open && (
        <div id={id} className={styles.quickPanel}>
          <Toggles label="Días de todas sus clases" options={DAY_OPTIONS} value={filter.days} onChange={(days) => setFilter({ ...filter, days })} />
          {campuses.length > 1 && <Toggles label="Sede" options={campuses} value={filter.campusIds} onChange={(campusIds) => setFilter({ ...filter, campusIds })} />}
          <Field label="Docente">
            {(control) => <Input {...control} value={filter.teacher} maxLength={MAX_TEXT} autoComplete="off" placeholder="Parte de su nombre" onChange={(event) => setFilter({ ...filter, teacher: event.target.value })} />}
          </Field>
        </div>
      )}
      <p className={styles.left}>
        <span role="status">
          {answer === 'failed' ? 'No se pudo filtrar. Se ven todos.' : none ? 'Ningún grupo cumple este filtro.' : answer && `${answer.count === 1 ? 'Queda' : 'Quedan'} ${answer.count} de ${plural(groups.length, 'grupo')}.`}
        </span>
        {set && <> <TextButton onClick={clear}>Quitar el filtro</TextButton></>}
      </p>
    </div>
  );
}
