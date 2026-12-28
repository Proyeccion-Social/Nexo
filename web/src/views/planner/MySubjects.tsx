import { Plus, Search } from 'lucide-react';
import { memo, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type { Schedule, SlotTime } from '../../api/types.ts';
import { activities } from '../../format/activity.ts';
import { fitText } from '../../format/search.ts';
import { homonyms } from '../../format/homonyms.ts';
import { scheduleSubjects, type ScheduleSubject } from '../../format/subjects.ts';
import { usedColors } from '../../format/swatch.ts';
import { scheduleSlots } from '../../format/week.ts';
import { MAX_SCHEDULES } from '../../guest/limits.ts';
import { ownCount, ownCounts } from '../../state/search.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Moving } from '../../ui/Moving.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import { Notes } from './Notes.tsx';
import styles from './planner.module.css';
import { ActivityCard, MineCard } from './SubjectCard.tsx';
import { WAITING, type Options } from './useGroupOptions.ts';

const NOTHING: SlotTime[] = [];

interface MySubjectsProps {
  schedule: Schedule | null;
  /** Materias con sus grupos a la vista. */
  open: number[];
  /** Grupos de cada materia abierta. Su identidad cambia cuando llega algo. */
  options: ReadonlyMap<number, Options>;
  /** Materia que pide el foco, como la de una clase pulsada en el calendario. Un objeto nuevo la vuelve a llamar. */
  called: { subjectId: number } | null;
  /** Desde 1024 px va en la columna. En pantallas más angostas es una sección de la página. */
  column: boolean;
  onSearch: () => void;
  /** Abre el formulario de un bloque personal nuevo. */
  onBuild: () => void;
}

/** Materias y actividades del horario, con sus notas. */
export const MySubjects = memo(function MySubjects({ schedule, open, options, called, column, onSearch, onBuild }: MySubjectsProps) {
  const tablet = useMedia('(min-width: 768px)') && !column;
  const used = useMemo(() => (schedule ? usedColors(schedule) : new Map()), [schedule]);
  const own = useMemo(() => (schedule ? activities(schedule.blocks) : []), [schedule]);
  // Lo que ocupa el horario sin cada materia abierta, para señalar qué clases de sus otros grupos se cruzan.
  const taken = useMemo(() => new Map(open.map((id) => [id, schedule
    ? scheduleSlots({ entries: schedule.entries.filter(({ subject }) => subject.id !== id), blocks: schedule.blocks }) : NOTHING])), [open, schedule]);
  const list = useRef<HTMLDivElement>(null);
  // Los mismos objetos mientras no cambie el horario, para que las fichas no se dibujen otra vez.
  const subjects = useMemo((): ScheduleSubject[] => (schedule ? scheduleSubjects(schedule) : []), [schedule]);
  const told = useMemo(() => homonyms(subjects.map(({ subject, group }) => ({ ...subject, projects: [group?.project] }))), [subjects]);
  useStore(ownCounts);
  const count = subjects.length + own.length;
  useKeptFocus(list, count);

  if (!schedule) return <p className={styles.empty}>Primero crea un horario.</p>;
  // En una tableta, la abierta va de primera: así sus grupos quedan junto al calendario.
  const ordered = tablet ? [...subjects].sort((a, b) => Number(open.includes(b.subject.id)) - Number(open.includes(a.subject.id))) : subjects;
  const content = (
    <div className={styles.cards} ref={list} tabIndex={-1}>
      <div className={styles.personal} data-motion="box">
        <h2>Bloques personales</h2><b>{own.length}</b>
        <Button aria-label="Agregar bloque personal" title="Agregar bloque personal" onClick={onBuild}><Plus size={18} aria-hidden="true" /></Button>
      </div>
      {own.map((activity) => <ActivityCard key={activity.key} activity={activity} used={used} />)}
      {!column && <h2 data-motion="box">Mis materias ({subjects.length})</h2>}
      {subjects.length === 0 && (
        <div className={styles.empty} data-motion="card">
          <p>Aún no tienes materias. Busca una y agrégala; el grupo lo puedes elegir después.</p>
          <Button variant="primary" onClick={onSearch}><Search size={18} aria-hidden="true" />Buscar materias</Button>
        </div>
      )}
      {ordered.map((item) => {
        const { id } = item.subject;
        const opened = open.includes(id);
        const counts = ownCount(id);
        return (
          <MineCard key={id} item={item} groups={counts?.total} fit={counts && fitText(counts)} told={told.get(id)} open={opened} options={(opened && options.get(id)) || WAITING} taken={taken.get(id) ?? NOTHING} used={used}
            called={called?.subjectId === id ? called : null} />
        );
      })}
      <Notes key={schedule.id} schedule={schedule} />
      {schedule.id === 'guest' && <p className={styles.muted}>Con una cuenta puedes tener hasta {MAX_SCHEDULES} horarios y pasar de uno a otro.</p>}
    </div>
  );
  return column ? <Moving className={styles.zone}>{content}</Moving> : content;
});

/** Al quitar una ficha, el botón que tenía el foco desaparece: el foco pasa a la lista y no al comienzo de la página. */
function useKeptFocus(list: RefObject<HTMLElement | null>, count: number): void {
  const before = useRef(count);
  useLayoutEffect(() => {
    if (count < before.current && document.activeElement === document.body) list.current?.focus({ preventScroll: true });
    before.current = count;
  }, [list, count]);
}
