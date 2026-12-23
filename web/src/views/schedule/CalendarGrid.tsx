import { Fragment, useId, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Block, SlotTime } from '../../api/types.ts';
import type { CalendarItem } from '../../format/items.ts';
import { DAYS, hour, shortDay, slotSpoken } from '../../format/text.ts';
import type { Week } from '../../format/week.ts';
import { classes } from '../../ui/classes.ts';
import { paint } from '../../ui/paint.ts';
import styles from './Calendar.module.css';
import type { Preview } from './preview.ts';

/** Lo que se puede hacer en el calendario. En un horario de solo lectura solo está `onOpen`. */
export interface GridActions {
  onOpen: (item: CalendarItem) => void;
  /** Doble clic en una casilla vacía. */
  onCreate?: (slot: SlotTime) => void;
  onDrop?: (block: Block, day: number, startHour: number) => void;
  /** Mover con las flechas. Recibe cuántos días y cuántas horas, no el destino. */
  onNudge?: (block: Block, days: number, hours: number) => void;
}

interface CalendarGridProps {
  week: Week;
  days: number[];
  items: CalendarItem[];
  label: string;
  /** Un solo día, para pantallas angostas. */
  single?: boolean;
  /** Horas que se pueden encoger, para dejar sitio a los grupos de la materia abierta. */
  idle?: number[];
  preview?: Preview | null;
  /** Sin acciones, el calendario es una ilustración. */
  actions?: GridActions;
}

/** Días y horas que mueve cada flecha. */
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Semana, o un solo día, en una cuadrícula CSS donde cada elemento se ubica por su día y sus horas. */
export function CalendarGrid({ week, days, items, label, single = false, idle, preview = null, actions }: CalendarGridProps) {
  const hintId = useId();
  // En la semana, la primera fila es la de los nombres de los días.
  const firstRow = single ? 1 : 2;
  const hours = Array.from({ length: week.toHour - week.fromHour }, (_, index) => week.fromHour + index);
  const rows = idle && {
    gridTemplateRows: `var(--head) ${hours.map((value) => `minmax(var(${idle.includes(value) ? '--idle' : '--row'}), auto)`).join(' ')}`,
  };
  // La primera columna es la de las horas.
  const place = ({ day, startHour, endHour }: SlotTime): CSSProperties => ({
    gridColumn: days.indexOf(day) + 2, gridRow: `${startHour - week.fromHour + firstRow} / ${endHour - week.fromHour + firstRow}`,
  });
  const visible = <T extends SlotTime>(slots: T[]): T[] => slots.filter(({ day }) => days.includes(day))
    .sort((a, b) => a.day - b.day || a.startHour - b.startHour);

  return (
    <div className={classes(styles.grid, single ? styles.single : actions && styles.week, !actions && styles.sample, idle && styles.compact)}
      style={{ '--days': days.length, '--hours': hours.length, ...rows } as CSSProperties}
      {...(actions ? { role: 'group', 'aria-label': label } : { 'aria-hidden': true })}>
      {actions?.onDrop && <span id={hintId} hidden>Usa las flechas para moverlo de día o de hora.</span>}
      {!single && days.map((day, index) => (
        <div key={`d${day}`} className={styles.day} style={{ gridColumn: index + 2, gridRow: 1 }} aria-hidden="true">
          {actions ? DAYS[day] : shortDay(day)}
        </div>
      ))}
      {hours.map((value, row) => (
        <div key={`h${value}`} className={styles.hour} style={{ gridRow: row + firstRow }} aria-hidden="true">{hour(value)}</div>
      ))}
      {hours.flatMap((value) => days.map((day) => {
        const slot = { day, startHour: value, endHour: value + 1 };
        return <div key={`c${day}-${value}`} className={styles.cell} style={place(slot)} data-day={day} data-hour={value}
          onDoubleClick={actions?.onCreate && (() => actions.onCreate!(slot))} />;
      }))}
      {visible(items).map((item) => (
        <Item key={item.key} item={item} style={place(item)} single={single} dimmed={preview !== null && item.entry?.subject.id === preview.subject.id}
          actions={actions} hintId={hintId} />
      ))}
      {preview && visible(preview.group.sessions).map((session) => (
        <div key={`p${session.day}-${session.startHour}`} className={classes(styles.item, styles.ghost, preview.blocked && styles.ghostBlocked)}
          style={{ ...paint(preview.color), ...place(session) }} aria-hidden="true" data-preview={preview.blocked ? 'blocked' : 'available'}>
          <strong><Words text={preview.subject.name} /></strong>
          <span><Words text={preview.blocked ? 'No se puede' : `Grupo ${preview.group.code}`} /></span>
        </div>
      ))}
    </div>
  );
}

/** Cada palabra pasa entera a la línea siguiente; solo se separa por sílabas la que no cabe sola en la columna. */
function Words({ text }: { text: string }) {
  return text.split(' ').map((word, index) => <Fragment key={index}>{index > 0 && ' '}<span className={styles.word}>{word}</span></Fragment>);
}

function Item({ item, style, single, dimmed, actions, hintId }: {
  item: CalendarItem; style: CSSProperties; single: boolean; dimmed: boolean; actions?: GridActions; hintId: string;
}) {
  const { title, detail, place, block } = item;
  const movable = block && actions?.onDrop ? block : undefined;
  const drag = useDrag((day, startHour) => actions!.onDrop!(block!, day, startHour));
  const look = {
    className: classes(styles.item, block && styles.block, movable && styles.movable, dimmed && styles.dimmed),
    style: { ...paint(item.color), ...style },
  };
  const content = (
    <>
      <strong><Words text={title} /></strong>{' '}
      <span><Words text={single && place ? `${detail}, ${place}` : detail} /></span>{' '}
      {!single && place && <span><Words text={place} /></span>}
    </>
  );
  if (!actions) return <div {...look}>{content}</div>;

  function onKeyDown(event: KeyboardEvent): void {
    const step = ARROWS[event.key];
    if (!step || !movable) return;
    event.preventDefault();
    actions!.onNudge!(movable, ...step);
  }
  return (
    <button type="button" {...look} {...(movable && drag.handlers)} onKeyDown={onKeyDown}
      onClick={() => { if (!drag.justDragged()) actions.onOpen(item); }}
      aria-label={[title, detail, place, slotSpoken(item)].filter(Boolean).join(', ')} aria-describedby={movable && hintId}>
      {content}
    </button>
  );
}

/** Arrastre con el puntero: el bloque lo sigue y, al soltarlo, queda en la casilla más cercana. */
function useDrag(onDrop: (day: number, startHour: number) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  function release(element: HTMLElement): void {
    start.current = null;
    delete element.dataset.dragging;
    element.style.transform = '';
  }
  return {
    // Al soltar un bloque, el navegador también envía un clic. Esto permite distinguirlo de uno de verdad.
    justDragged(): boolean {
      const result = dragged.current;
      dragged.current = false;
      return result;
    },
    handlers: {
      onPointerDown({ button, clientX, clientY, currentTarget, pointerId }: PointerEvent<HTMLElement>) {
        dragged.current = false;
        if (button !== 0) return;
        start.current = { x: clientX, y: clientY };
        currentTarget.setPointerCapture(pointerId);
      },
      onPointerMove({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) {
        if (!start.current) return;
        const x = clientX - start.current.x;
        const y = clientY - start.current.y;
        // Unos píxeles de margen distinguen un clic de un arrastre.
        if (!dragged.current && Math.hypot(x, y) < 6) return;
        dragged.current = true;
        currentTarget.dataset.dragging = '';
        currentTarget.style.transform = `translate(${x}px, ${y}px)`;
      },
      onPointerUp({ clientX, currentTarget }: PointerEvent<HTMLElement>) {
        if (!start.current) return;
        const { top } = currentTarget.getBoundingClientRect();
        const target = dragged.current ? nearestCell(currentTarget.parentElement!, clientX, top) : null;
        release(currentTarget);
        if (target) onDrop(target.day, target.hour);
      },
      onPointerCancel({ currentTarget }: PointerEvent<HTMLElement>) {
        dragged.current = false;
        release(currentTarget);
      },
    },
  };
}

/**
 * Casilla donde queda un bloque al soltarlo: la columna, por el cursor; la hora, por el borde superior del
 * bloque.
 */
function nearestCell(grid: HTMLElement, x: number, top: number): { day: number; hour: number } {
  let best = { distance: Infinity, day: 1, hour: 0 };
  for (const cell of grid.querySelectorAll<HTMLElement>('[data-hour]')) {
    const box = cell.getBoundingClientRect();
    const aside = Math.max(box.left - x, x - box.right, 0);
    // El peso hace que primero se decida el día y, dentro de él, la hora.
    const distance = aside * 1000 + Math.abs(box.top - top);
    if (distance < best.distance) best = { distance, day: Number(cell.dataset.day), hour: Number(cell.dataset.hour) };
  }
  return best;
}
