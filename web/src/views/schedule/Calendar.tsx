import { ToggleGroup } from 'radix-ui';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Block, Conflict, Schedule, SlotTime } from '../../api/types.ts';
import { calendarItems, type CalendarItem } from '../../format/items.ts';
import { ALL_DAYS, freeHours, scheduleSlots, visibleWeek, type Week } from '../../format/week.ts';
import { DayPicker } from '../../ui/DayPicker.tsx';
import { piece } from '../../ui/piece.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import { chooseView, chosenView, type CalendarView } from '../../state/calendarView.ts';
import styles from './Calendar.module.css';
import { CalendarGrid, type GridActions } from './CalendarGrid.tsx';
import type { Ghost } from './preview.ts';

// Solo la usa un celular, y si la persona la pide (D245).
const CompactWeek = piece(() => import('./CompactWeek.tsx').then((module) => module.CompactWeek));

interface CalendarProps {
  schedule: Schedule;
  /** Día que se ve en el celular. */
  day: number;
  onDay: (day: number) => void;
  onOpen: GridActions['onOpen'];
  onCreate?: (slot: SlotTime) => void;
  /** Pide el cambio al servidor; termina cuando se sabe si se aceptó. */
  onMove?: (block: Block, slot: SlotTime) => Promise<unknown>;
  /** Lo que se está comparando o armando, encima de lo demás. */
  ghosts?: Ghost[];
  /**
   * Lo que se podría mostrar después. El calendario abarca sus días y sus horas, y le guarda el alto, para no cambiar de
   * tamaño bajo el cursor.
   */
  candidates?: Ghost[];
  /** Id de la materia que se compara: sus clases de ahora se ven más claras. */
  compared?: number | null;
  /** Desde 1024 px ocupa el alto que le deja su contenedor y se desplaza por dentro. */
  fill?: boolean;
  /** Por debajo de 1024 px deja escoger entre un día y la semana, y recuerda lo que se escogió (R043). Sin esto, un celular muestra un día. */
  views?: boolean;
  /** Lo que hay en `ghosts` se quiere ver aunque la pantalla sea angosta: es el grupo de «Ver en mi horario». */
  held?: boolean;
  /** Cruces que se resaltan: se quiso elegir un grupo que no cabe (R058). */
  crossings?: Conflict[];
  /** Días y horas que se dibujan, si los decide quien lo usa: así dos calendarios se pueden comparar. Siempre muestra la semana. */
  week?: Week;
  /** El horario que se ve al lado: las horas miden lo mismo en los dos calendarios (R180). */
  beside?: Schedule;
  /** Texto que lleva cada clase de una materia, con un borde que la distingue. Por id de materia. */
  notes?: ReadonlyMap<number, string>;
}

// Pausa después de la última flecha antes de enviar el cambio (D045).
const KEY_PAUSE_MS = 400;
const NONE: Ghost[] = [];

/** Semana completa desde 768 px, y un día a la vez en pantallas más angostas. Con `views` se puede escoger. */
export function Calendar(props: CalendarProps) {
  const { schedule, day, onDay, ghosts = NONE, candidates = NONE, compared = null, fill = false, views = false, held = false, notes, crossings, beside } = props;
  const phone = useMedia('(max-width: 767px)');
  const choosing = useMedia('(max-width: 1023px)') && views;
  const [chosen, setChosen] = useState(() => chosenView());
  const view = props.week ? 'week' : choosing && chosen ? chosen : phone ? 'day' : 'week';
  const narrow = phone || view === 'day';
  const [dragging, setDragging] = useState(false);
  const { moving, drop, nudge } = useMoves(schedule, props.onMove);
  const label = `Calendario de ${schedule.name}`;

  // Las acciones son siempre las mismas funciones, para que un cambio no obligue a dibujar otra vez cada clase.
  const latest = useRef({ props, drop, nudge });
  useLayoutEffect(() => { latest.current = { props, drop, nudge }; });
  const [creates, moves] = [Boolean(props.onCreate), Boolean(props.onMove)];
  const actions = useMemo((): GridActions => ({
    onOpen: (item, element) => latest.current.props.onOpen(item, element),
    ...(creates && { onCreate: (slot) => latest.current.props.onCreate!(slot) }),
    ...(moves && {
      onDragging: setDragging,
      onDrop: (block, at, startHour) => latest.current.drop(block, at, startHour),
      onNudge: (block, days, hours) => latest.current.props.onDay(latest.current.nudge(block, days, hours)),
    }),
  }), [creates, moves]);

  // En el celular no hay vista previa, salvo la que se pide: solo cuenta el horario. El destino de un bloque que se está moviendo cuenta siempre.
  const slots = useMemo(() => [...scheduleSlots(schedule), ...(narrow ? held ? ghosts : NONE : [...candidates, ...ghosts]), ...(moving ? [moving] : [])],
    [schedule, narrow, held, candidates, ghosts, moving]);
  const given = props.week;
  const week = useMemo(() => {
    if (given) return given;
    const visible = visibleWeek(slots);
    return dragging && !narrow ? { ...visible, days: ALL_DAYS } : visible;
  }, [given, slots, dragging, narrow]);
  const free = useMemo(() => freeHours(week, beside ? [...slots, ...scheduleSlots(beside)] : slots), [week, slots, beside]);
  const also = useMemo(() => beside && calendarItems(beside).map((item) => ({ ...item, note: item.entry && notes?.get(item.entry.subject.id) })), [beside, notes]);
  const items = useMemo(() => calendarItems(schedule).map((item) =>
    moving && item.block?.id === moving.id ? { ...item, day: moving.day, startHour: moving.startHour, endHour: moving.endHour } : item)
    .map((item) => ({ ...item, note: item.entry && notes?.get(item.entry.subject.id), struck: crossings?.some((crossing) => isIn(crossing, item)) })),
  [schedule, moving, notes, crossings]);

  // El día que se veía pudo quedar fuera: se muestra el más cercano.
  const shownDay = Math.min(Math.max(day, week.days[0]), week.days.at(-1)!);
  const swipe = useSwipe(week.days, shownDay, onDay);
  const seen = held ? ghosts : NONE;
  if (!narrow) {
    const grid = (
      <CalendarGrid week={week} days={week.days} items={items} label={label} free={free} ghosts={ghosts} reserved={candidates} compared={compared}
        fill={fill} also={also} held={held} actions={actions} />
    );
    return choosing ? <div className={styles.box}>{switcher()}{grid}</div> : grid;
  }
  return (
    <div className={styles.box} data-motion="box">
      {choosing && switcher()}
      {view === 'week' ? (
        <CompactWeek held={held} week={week} items={items} label={label} ghosts={seen} compared={held ? compared : null} actions={actions} />
      ) : (
        <>
          <DayPicker days={week.days} day={shownDay} onChange={onDay} />
          <div className={styles.swipe} {...swipe}>
            <CalendarGrid single held={held} week={week} days={[shownDay]} items={items} label={label} ghosts={seen} compared={held ? compared : null} actions={actions} />
          </div>
        </>
      )}
    </div>
  );

  function switcher() {
    return (
      <ToggleGroup.Root type="single" className={styles.views} aria-label="Vista del calendario" value={view}
        onValueChange={(next) => { if (next) { chooseView(next as CalendarView); setChosen(next as CalendarView); } }}>
        <ToggleGroup.Item className={styles.view} value="day">Día</ToggleGroup.Item>
        <ToggleGroup.Item className={styles.view} value="week">Semana</ToggleGroup.Item>
      </ToggleGroup.Root>
    );
  }
}

/** Si una clase o un bloque del horario es parte de ese cruce. */
const isIn = ({ day, first, second }: Conflict, item: CalendarItem): boolean => day === item.day && [first, second].some(({ kind, id, startHour, endHour }) =>
  id === (kind === 'group' ? item.entry?.group.id : item.block?.id) && startHour < item.endHour && item.startHour < endHour);

/** Cuánto hay que deslizar de lado para pasar de día, y el borde que se le deja al gesto de volver del teléfono, en píxeles. */
const SWIPE = 50;
const EDGE = 24;

/** Deslizar el dedo de lado pasa al día siguiente o al anterior (D243). Sobre un bloque personal no: ahí se mueve el bloque. */
function useSwipe(days: number[], day: number, onDay: (day: number) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown({ pointerType, isPrimary, clientX, clientY, target }: PointerEvent) {
      const free = pointerType === 'touch' && isPrimary && clientX >= EDGE && innerWidth - clientX >= EDGE && !(target as Element).closest('[data-movable]');
      from.current = free ? { x: clientX, y: clientY } : null;
    },
    onPointerUp({ clientX, clientY }: PointerEvent) {
      if (!from.current) return;
      const [x, y] = [clientX - from.current.x, clientY - from.current.y];
      from.current = null;
      if (Math.abs(x) < SWIPE || Math.abs(x) <= Math.abs(y)) return;
      const next = days[days.indexOf(day) + (x < 0 ? 1 : -1)];
      if (next) onDay(next);
    },
    // El navegador lo tomó para desplazar la página.
    onPointerCancel() { from.current = null; },
  };
}

/** Posición provisional de un bloque mientras se mueve. Si el cambio se rechaza, vuelve a su lugar. */
function useMoves({ blocks }: Schedule, onMove: CalendarProps['onMove']) {
  const [moving, setMoving] = useState<Block | null>(null);
  const timer = useRef(0);
  const latest = useRef(blocks);
  useEffect(() => { latest.current = blocks; }, [blocks]);

  async function send(target: Block): Promise<void> {
    const now = latest.current.find(({ id }) => id === target.id);
    if (now && (now.day !== target.day || now.startHour !== target.startHour)) {
      await onMove!(now, { day: target.day, startHour: target.startHour, endHour: target.endHour });
    }
    // Si mientras tanto empezó otro movimiento, su posición provisional se conserva.
    setMoving((current) => (current === target ? null : current));
  }
  /** Ubica el bloque en pantalla, con la misma duración y sin salirse de la semana ni del día. */
  function placed(block: Block, day: number, startHour: number): Block {
    const length = block.endHour - block.startHour;
    const start = Math.min(Math.max(startHour, 0), 24 - length);
    const target = { ...block, day: Math.min(Math.max(day, 1), 7), startHour: start, endHour: start + length };
    setMoving(target);
    clearTimeout(timer.current);
    return target;
  }
  return {
    moving,
    drop: (block: Block, day: number, startHour: number) => { void send(placed(block, day, startHour)); },
    /**
     * Las pulsaciones seguidas se juntan: solo se envía el destino final. Pasa por los siete días, aunque alguno no se
     * esté viendo. Devuelve el día donde queda.
     */
    nudge(block: Block, dayStep: number, hourStep: number): number {
      const from = moving?.id === block.id ? moving : block;
      const target = placed(from, from.day + dayStep, from.startHour + hourStep);
      timer.current = window.setTimeout(() => { void send(target); }, KEY_PAUSE_MS);
      return target.day;
    },
  };
}
