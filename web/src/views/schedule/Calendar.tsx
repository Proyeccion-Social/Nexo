import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Block, Schedule, SlotTime } from '../../api/types.ts';
import { calendarItems, type CalendarItem } from '../../format/items.ts';
import { ALL_DAYS, freeHours, scheduleSlots, visibleWeek } from '../../format/week.ts';
import { DayPicker } from '../../ui/DayPicker.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import styles from './Calendar.module.css';
import { CalendarGrid, type GridActions } from './CalendarGrid.tsx';
import type { Ghost } from './preview.ts';

interface CalendarProps {
  schedule: Schedule;
  /** Día que se ve en el celular. */
  day: number;
  onDay: (day: number) => void;
  onOpen: (item: CalendarItem) => void;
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
}

// Pausa después de la última flecha antes de enviar el cambio (D045).
const KEY_PAUSE_MS = 400;
const NONE: Ghost[] = [];

/** Semana completa desde 768 px, y un día a la vez en pantallas más angostas. */
export function Calendar(props: CalendarProps) {
  const { schedule, day, onDay, ghosts = NONE, candidates = NONE, compared = null, fill = false } = props;
  const narrow = useMedia('(max-width: 767px)');
  const [dragging, setDragging] = useState(false);
  const { moving, drop, nudge } = useMoves(schedule, props.onMove);
  const label = `Calendario de ${schedule.name}`;

  // Las acciones son siempre las mismas funciones, para que un cambio no obligue a dibujar otra vez cada clase.
  const latest = useRef({ props, drop, nudge });
  useLayoutEffect(() => { latest.current = { props, drop, nudge }; });
  const [creates, moves] = [Boolean(props.onCreate), Boolean(props.onMove)];
  const actions = useMemo((): GridActions => ({
    onOpen: (item) => latest.current.props.onOpen(item),
    ...(creates && { onCreate: (slot) => latest.current.props.onCreate!(slot) }),
    ...(moves && {
      onDragging: setDragging,
      onDrop: (block, at, startHour) => latest.current.drop(block, at, startHour),
      onNudge: (block, days, hours) => latest.current.props.onDay(latest.current.nudge(block, days, hours)),
    }),
  }), [creates, moves]);

  // En el celular no hay vista previa: solo cuenta el horario. El destino de un bloque que se está moviendo cuenta siempre.
  const slots = useMemo(() => [...scheduleSlots(schedule), ...(narrow ? [] : [...candidates, ...ghosts]), ...(moving ? [moving] : [])],
    [schedule, narrow, candidates, ghosts, moving]);
  const week = useMemo(() => {
    const visible = visibleWeek(slots);
    return dragging && !narrow ? { ...visible, days: ALL_DAYS } : visible;
  }, [slots, dragging, narrow]);
  const free = useMemo(() => freeHours(week, slots), [week, slots]);
  const items = useMemo(() => calendarItems(schedule).map((item) =>
    moving && item.block?.id === moving.id ? { ...item, day: moving.day, startHour: moving.startHour, endHour: moving.endHour } : item),
  [schedule, moving]);

  if (!narrow) {
    return (
      <CalendarGrid week={week} days={week.days} items={items} label={label} free={free} ghosts={ghosts} reserved={candidates} compared={compared}
        fill={fill} actions={actions} />
    );
  }
  // El día que se veía pudo quedar fuera: se muestra el más cercano.
  const shownDay = Math.min(Math.max(day, week.days[0]), week.days.at(-1)!);
  return (
    <div className={styles.box} data-motion="box">
      <DayPicker days={week.days} day={shownDay} onChange={onDay} />
      <CalendarGrid single week={week} days={[shownDay]} items={items} label={label} actions={actions} />
    </div>
  );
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
