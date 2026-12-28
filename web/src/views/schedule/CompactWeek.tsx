import { useMemo } from 'react';
import type { CalendarItem } from '../../format/items.ts';
import { initials } from '../../format/initials.ts';
import type { Week } from '../../format/week.ts';
import { classes } from '../../ui/classes.ts';
import { paint } from '../../ui/paint.ts';
import { CalendarGrid, type GridActions } from './CalendarGrid.tsx';
import styles from './CompactWeek.module.css';
import type { Ghost } from './preview.ts';

interface CompactWeekProps {
  week: Week;
  items: CalendarItem[];
  label: string;
  ghosts?: Ghost[];
  compared?: number | null;
  held?: boolean;
  actions: GridActions;
}

/** De quién es lo que se dibuja. Todos los bloques con el mismo nombre comparten la sigla. */
const ownerOf = ({ entry, title }: CalendarItem): string => (entry ? `s${entry.subject.id}` : `b${title}`);

/**
 * Semana de un celular: columnas de unos 50 px donde solo caben el color y la sigla de cada clase, y debajo una lista dice a
 * qué corresponde cada una (R043, D242). El nombre completo de cada clase se anuncia igual que en las demás vistas.
 */
export function CompactWeek({ week, items, label, ghosts, compared, held, actions }: CompactWeekProps) {
  const legend = useMemo(() => {
    const owners = new Map(items.map((item) => [ownerOf(item), { title: item.title, color: item.color }]));
    // Un grupo que se está mirando puede ser de una materia que todavía no está en el horario.
    const [ghost] = ghosts ?? [];
    if (ghost && ![...owners.values()].some(({ title }) => title === ghost.title)) owners.set('ghost', { title: ghost.title, color: ghost.color });
    const list = [...owners];
    const short = initials(list.map(([, { title }]) => title));
    return list.map(([key, own], index) => ({ key, ...own, short: short[index] }));
  }, [items, ghosts]);
  return (
    <>
      <CalendarGrid week={week} days={week.days} items={items} label={label} ghosts={ghosts} compared={compared} held={held} actions={actions}
        short={(item) => legend.find(({ key, title }) => ('entry' in item || 'block' in item ? key === ownerOf(item) : title === item.title))!.short} />
      {legend.length > 0 && (
        <ul className={styles.legend} aria-label="Siglas del calendario">
          {legend.map(({ key, short, title, color }) => <li key={key}><b className={classes(key.startsWith('b') && styles.block)} style={paint(color)}>{short}</b><span>{title}</span></li>)}
        </ul>
      )}
    </>
  );
}
