import { Fragment, memo, useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Block, SlotTime } from '../../api/types.ts';
import { blockOwner, subjectKey, type CalendarItem, type ItemText } from '../../format/items.ts';
import { DAYS, hour, shortDay, slotSpoken } from '../../format/text.ts';
import type { Week } from '../../format/week.ts';
import { classes } from '../../ui/classes.ts';
import { slideFrom } from '../../ui/motion.ts';
import { Moving } from '../../ui/Moving.tsx';
import { paint } from '../../ui/paint.ts';
import styles from './Calendar.module.css';
import type { Ghost } from './preview.ts';
import { WeekFit } from './WeekFit.tsx';
import { Words } from './Words.tsx';

/** Lo que se puede hacer en el calendario. En un horario de solo lectura solo está `onOpen`. */
export interface GridActions {
  /** `element` es el botón que se pulsó. */
  onOpen: (item: CalendarItem, element: HTMLElement) => void;
  /** Doble clic en una casilla vacía. */
  onCreate?: (slot: SlotTime) => void;
  /** Avisa que empieza o termina un arrastre, para mostrar los siete días mientras dura. */
  onDragging?: (dragging: boolean) => void;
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
  /** Semana de un celular: de cada cosa solo cabe su sigla (`CompactWeek`). */
  short?: (item: CalendarItem | Ghost) => string;
  /** Horas sin nada, que pueden ser más bajas para que quepa la semana. */
  free?: number[];
  ghosts?: Ghost[];
  /** Tramos que no se ven, pero cuyo alto se guarda. */
  reserved?: Ghost[];
  compared?: number | null;
  /** Hace caber la semana completa en el alto que haya (`WeekFit`). */
  fill?: boolean;
  /** Las clases del calendario de al lado, para que las horas midan lo mismo en los dos. */
  also?: CalendarItem[];
  /** Lo que hay en `ghosts` se pidió ver: por debajo de 1024 px, la página baja hasta mostrarlo. */
  held?: boolean;
  /** Va en la hoja impresa: sin acciones, pero con los nombres completos y la letra pequeña. */
  sheet?: boolean;
  /** Sin acciones, el calendario es una ilustración. */
  actions?: GridActions;
}

const NO_GHOSTS: Ghost[] = [];
const NO_HOURS: number[] = [];
const NO_ITEMS: CalendarItem[] = [];
/** Días y horas que mueve cada flecha. */
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Semana, o un solo día, en una cuadrícula CSS donde cada elemento se ubica por su día y sus horas. */
export function CalendarGrid({ week, days, items, label, single = false, short, free = NO_HOURS, ghosts = NO_GHOSTS, reserved = NO_GHOSTS, compared = null,
  fill = false, also = NO_ITEMS, held = false, sheet = false, actions }: CalendarGridProps) {
  const hintId = useId();
  const { fromHour, toHour } = week;
  // En la semana, la primera fila es la de los nombres de los días. La primera columna es la de las horas.
  const firstRow = single ? 1 : 2;
  const place = ({ day, startHour, endHour }: SlotTime) =>
    ({ column: days.indexOf(day) + 2, row: startHour - fromHour + firstRow, end: endHour - fromHour + firstRow });
  const visible = <T extends SlotTime>(slots: T[]): T[] => slots.filter(({ day }) => days.includes(day))
    .sort((a, b) => a.day - b.day || a.startHour - b.startHour);

  const grid = (
    <Moving className={classes(styles.grid, single && styles.single, short && styles.compact, sheet ? styles.sheet : !actions && styles.sample, days.length > 6 && styles.seven)}
      style={{ '--days': days.length, '--hours': toHour - fromHour } as CSSProperties}
      {...(actions ? { role: 'group', 'aria-label': label, tabIndex: -1 } : { 'aria-hidden': true })}>
      {actions?.onDrop && <span id={hintId} hidden>Usa las flechas para moverlo de día o de hora.</span>}
      <Board days={days.join()} fromHour={fromHour} toHour={toHour} single={single} short={Boolean(short) || (!actions && !sheet)} onCreate={actions?.onCreate} />
      {visible(items).map((item) => (
        <Item key={item.key} item={item} {...place(item)} single={single} dimmed={compared !== null && item.entry?.subject.id === compared}
          short={short?.(item)} actions={actions} hintId={hintId} />
      ))}
      <div className={styles.kept}>
        {visible(reserved).filter(({ crossed }) => !crossed).map((ghost, index) => <Reserved key={index} ghost={ghost} {...place(ghost)} />)}
      </div>
      {visible(ghosts).map((ghost) => <Shown key={ghost.key} ghost={ghost} short={short?.(ghost)} last={ghost.endHour === toHour} {...place(ghost)} />)}
      {fill && <WeekFit week={week} free={free} items={items} reserved={reserved} ghosts={ghosts} also={also} />}
      {(fill || held) && ghosts.length > 0 && <Reveal ghosts={ghosts} page={held} />}
    </Moving>
  );
  if (sheet) return <div className={styles.sheetFrame}>{grid}</div>;
  return single || short || !actions ? grid : <div className={classes(styles.frame, fill && styles.fill)} data-calendar data-motion="box">{grid}</div>;
}

const cellStyle = (column: number, row: number, end = row + 1): CSSProperties => ({ gridColumn: column, gridRow: `${row} / ${end}` });

/** Nombres de los días, horas y casillas. Va aparte porque es lo más numeroso y casi nunca cambia. */
const Board = memo(function Board({ days: list, fromHour, toHour, single, short, onCreate }: {
  /** Días separados por comas: un texto igual evita dibujar todo otra vez. */
  days: string; fromHour: number; toHour: number; single: boolean; short: boolean; onCreate?: (slot: SlotTime) => void;
}) {
  const days = list.split(',').map(Number);
  const hours = Array.from({ length: toHour - fromHour }, (_, index) => fromHour + index);
  const firstRow = single ? 1 : 2;
  return (
    <>
      {!single && <div className={classes(styles.day, styles.corner)} style={cellStyle(1, 1)} aria-hidden="true" />}
      {!single && days.map((day, index) => (
        <div key={`d${day}`} className={styles.day} style={cellStyle(index + 2, 1)} aria-hidden="true" data-column={day}>
          {short ? shortDay(day) : DAYS[day]}
        </div>
      ))}
      {hours.map((value, row) => (
        <div key={`h${value}`} className={styles.hour} style={{ gridRow: row + firstRow }} aria-hidden="true" data-line={value}>{hour(value)}</div>
      ))}
      {hours.flatMap((value, row) => days.map((day, index) => (
        <div key={`c${day}-${value}`} className={styles.cell} style={cellStyle(index + 2, row + firstRow)}
          onDoubleClick={onCreate && (() => onCreate({ day, startHour: value, endHour: value + 1 }))} />
      )))}
    </>
  );
});

/**
 * Desplaza lo justo para que se vea lo que se está comparando: el calendario, si la semana no cupo ni con la letra más pequeña, o
 * con `page` la página, sin contar lo que tapa la barra de las partes.
 */
function Reveal({ ghosts, page }: { ghosts: Ghost[]; page: boolean }) {
  const mark = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const grid = mark.current!.parentElement!;
    const frame = page ? document.documentElement : grid.parentElement!;
    if (!page && (getComputedStyle(frame).overflowY !== 'auto' || frame.scrollHeight <= frame.clientHeight)) return;
    const boxes = [...grid.querySelectorAll('[data-preview]')].map((element) => element.getBoundingClientRect());
    if (!boxes.length) return;
    const view = page ? { top: 0, bottom: innerHeight - (document.querySelector<HTMLElement>('[data-parts]')?.offsetHeight ?? 0) } : frame.getBoundingClientRect();
    // Un solo día no tiene la fila de los nombres.
    const head = grid.querySelector('[data-column]')?.getBoundingClientRect().height ?? 0;
    const above = Math.min(...boxes.map(({ top }) => top)) - view.top - head - AIR;
    const below = Math.max(...boxes.map(({ bottom }) => bottom)) - view.bottom + AIR;
    if (above < 0) frame.scrollTop += above;
    else if (below > 0) frame.scrollTop += Math.min(below, above);
  }, [ghosts, page]);
  return <span ref={mark} hidden />;
}
/** Espacio que se deja alrededor de lo que se descubre, en píxeles. */
const AIR = 8;

/** Nombre de la materia. Con una palabra muy larga usa la letra más angosta, salvo donde `WeekFit` mide cada palabra. */
const Title = ({ text }: { text: string }) => <strong className={classes(/\S{15}/.test(text) && styles.long)}><Words text={text} /></strong>;

function Lines({ title, detail, rooms, note }: ItemText & { note?: string }) {
  return (
    <span className={styles.text}>
      <Title text={title} />{' '}
      <span><Words text={detail} /></span>
      {rooms.map((room, index) => <Fragment key={index}>{' '}<span className={classes(rooms.length > 1 && styles.change)}><Words text={room} /></span></Fragment>)}
      {note && <>{' '}<b><Words text={note} /></b></>}
    </span>
  );
}

/** Columna y filas que ocupa un elemento. `end` no se incluye. */
interface Place { column: number; row: number; end: number }

/** Guarda el alto que necesitará un grupo si se compara, sin dibujar nada. Donde `WeekFit` calcula el alto, no hace falta y no ocupa. */
const Reserved = memo(function Reserved({ ghost, column, row, end }: { ghost: Ghost } & Place) {
  return <div className={classes(styles.item, styles.ghost, styles.reserved)} style={cellStyle(column, row, end)} aria-hidden="true"><Lines {...ghost} /></div>;
});

function Shown({ ghost, short, last, column, row, end }: { ghost: Ghost; short?: string; /** Llega hasta la última hora que se ve. */ last: boolean } & Place) {
  return (
    <div className={classes(styles.item, ghost.personal && styles.block, styles.ghost, ghost.crossed && styles.crossed)} style={{ ...paint(ghost.color), ...cellStyle(column, row, end) }}
      aria-hidden="true" data-preview={ghost.crossed ? 'crossed' : ghost.note ? 'blocked' : 'available'}>
      {ghost.crossed ? <b data-inside={last || undefined}>{short ? 'Cruce' : 'Se cruza'}</b> : short ? <strong>{short}</strong> : <Lines {...ghost} />}
    </div>
  );
}

const Item = memo(function Item({ item, column, row, end, single, short, dimmed, actions, hintId }: {
  item: CalendarItem; single: boolean; short?: string; dimmed: boolean; actions?: GridActions; hintId: string;
} & Place) {
  const { title, detail, rooms, block, note, struck } = item;
  const movable = block && actions?.onDrop ? block : undefined;
  const drag = useDrag(item, actions);
  const look = {
    className: classes(styles.item, block && styles.block, movable && styles.movable, dimmed && styles.dimmed, note && styles.marked, struck && styles.struck),
    style: { ...paint(item.color), ...cellStyle(column, row, end) },
  };
  // En el celular sobra ancho: el salón sigue al grupo en la misma línea, salvo que cambie de una hora a otra.
  const content = short ? <><strong>{short}</strong>{note && <>{' '}<b>{note}</b></>}</> : single && rooms.length === 1
    ? <Lines title={title} detail={`${detail} · ${rooms[0]}`} rooms={[]} note={note} />
    : <Lines title={title} detail={detail} rooms={rooms} note={note} />;
  if (!actions) return <div {...look}>{content}</div>;

  function onKeyDown(event: KeyboardEvent): void {
    const step = ARROWS[event.key];
    if (!step || !movable) return;
    event.preventDefault();
    actions!.onNudge!(movable, ...step);
  }
  return (
    <button type="button" {...look} {...(movable && drag.handlers)} onKeyDown={onKeyDown} data-motion="class" data-movable={movable && ''} data-subject={block ? blockOwner(block) : subjectKey(item.entry!.subject.id)}
      onClick={({ currentTarget }) => { if (!drag.justDragged()) actions.onOpen(item, currentTarget); }}
      // Lo que se lee en pantalla va seguido: así también se puede pedir por voz.
      aria-label={[title, detail, ...rooms, ...(short ? [slotSpoken(item), short, note] : [note, slotSpoken(item)])].filter(Boolean).join(', ')} aria-describedby={movable && hintId}>
      {content}
    </button>
  );
});

/** Dónde empezó un arrastre. Todo se mide desde la cuadrícula, que puede desplazarse mientras tanto. */
interface Grab {
  /** Altura del cursor dentro de la cuadrícula. */
  y: number;
  /** Punto del bloque que se agarró, de 0 a 1 de su ancho: las columnas cambian de ancho al aparecer los siete días. */
  across: number;
  x: number;
  clientY: number;
}

/** Arrastre con el puntero: el bloque lo sigue y, al soltarlo, queda en la casilla más cercana. */
function useDrag({ block, startHour }: CalendarItem, actions?: GridActions) {
  const grab = useRef<Grab | null>(null);
  const dragged = useRef(false);

  function follow(element: HTMLElement, clientX: number, clientY: number): void {
    const grid = element.parentElement!.getBoundingClientRect();
    // `offsetLeft` no cuenta el desplazamiento que se le puso al bloque: es su lugar en la cuadrícula de ahora.
    // Con un solo día a la vista no hay a dónde llevarlo de lado.
    const x = element.parentElement!.querySelector('[data-column]') ? clientX - grid.left - grab.current!.across * element.offsetWidth - element.offsetLeft : 0;
    element.style.transform = `translate(${x}px, ${clientY - grid.top - grab.current!.y}px)`;
  }
  function release(element: HTMLElement): void {
    grab.current = null;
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
        const box = currentTarget.getBoundingClientRect();
        const { top } = currentTarget.parentElement!.getBoundingClientRect();
        grab.current = { x: clientX, clientY, y: clientY - top, across: (clientX - box.left) / box.width };
        currentTarget.setPointerCapture(pointerId);
      },
      onPointerMove({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) {
        if (!grab.current) return;
        if (!dragged.current) {
          // Unos píxeles de margen distinguen un clic de un arrastre.
          if (Math.hypot(clientX - grab.current.x, clientY - grab.current.clientY) < 6) return;
          dragged.current = true;
          currentTarget.dataset.dragging = '';
          // Los siete días tienen que estar dibujados antes de ubicar el bloque entre ellos.
          flushSync(() => actions!.onDragging!(true));
        }
        follow(currentTarget, clientX, clientY);
      },
      onPointerUp({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) {
        if (!grab.current) return;
        if (!dragged.current) {
          release(currentTarget);
          return;
        }
        const grid = currentTarget.parentElement!;
        const target = nearestCell(grid, clientX, clientY - grid.getBoundingClientRect().top - grab.current.y, startHour);
        const from = currentTarget.getBoundingClientRect();
        release(currentTarget);
        flushSync(() => {
          actions!.onDrop!(block!, target.day ?? block!.day, target.hour);
          actions!.onDragging!(false);
        });
        slideFrom(currentTarget, from);
      },
      onPointerCancel({ currentTarget }: PointerEvent<HTMLElement>) {
        dragged.current = false;
        release(currentTarget);
        actions!.onDragging!(false);
      },
    },
  };
}

/**
 * Casilla donde queda un bloque al soltarlo. El día es el de la columna que está bajo el cursor; null si se ve un solo día.
 * La hora sale de cuánto se movió hacia arriba o hacia abajo desde `startHour`, así que un movimiento de lado la conserva.
 */
function nearestCell(grid: HTMLElement, x: number, moved: number, startHour: number): { day: number | null; hour: number } {
  const nearest = <T,>(options: T[], distance: (option: T) => number): T | undefined =>
    options.reduce<T | undefined>((best, option) => (best === undefined || distance(option) < distance(best) ? option : best), undefined);
  const column = nearest([...grid.querySelectorAll<HTMLElement>('[data-column]')], (element) => {
    const { left, right } = element.getBoundingClientRect();
    return Math.abs((left + right) / 2 - x);
  });
  const lines = [...grid.querySelectorAll<HTMLElement>('[data-line]')];
  const top = lines.find(({ dataset }) => Number(dataset.line) === startHour)!.offsetTop + moved;
  return { day: column ? Number(column.dataset.column) : null, hour: Number(nearest(lines, ({ offsetTop }) => Math.abs(offsetTop - top))!.dataset.line) };
}
