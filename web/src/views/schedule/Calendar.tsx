import { useEffect, useRef, useState } from 'react';
import type { Block, Group, Schedule, SlotTime } from '../../api/types.ts';
import { calendarItems, type CalendarItem } from '../../format/items.ts';
import { freeHours, scheduleSlots, visibleWeek } from '../../format/week.ts';
import { DayPicker } from '../../ui/DayPicker.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import styles from './Calendar.module.css';
import { CalendarGrid } from './CalendarGrid.tsx';
import type { Preview } from './preview.ts';

interface CalendarProps {
  schedule: Schedule;
  day: number;
  onDay: (day: number) => void;
  onOpen: (item: CalendarItem) => void;
  onCreate?: (slot: SlotTime) => void;
  /** Pide el cambio al servidor; termina cuando se sabe si se aceptó. */
  onMove?: (block: Block, slot: SlotTime) => Promise<unknown>;
  preview?: Preview | null;
  /** Grupos que se podrían mostrar: el calendario abarca sus horas para no cambiar de tamaño bajo el cursor. */
  candidates?: Group[];
  /** Hay una materia abierta debajo: las horas libres se encogen para que quepan también sus grupos. */
  compact?: boolean;
}

// Pausa después de la última flecha antes de enviar el cambio (D045).
const KEY_PAUSE_MS = 400;

/** Semana completa desde 768 px, y un día a la vez en pantallas más angostas. Al imprimir, siempre la semana. */
export function Calendar({ schedule, day, onDay, onOpen, onCreate, onMove, preview = null, candidates = [], compact = false }: CalendarProps) {
  const narrow = useMedia('(max-width: 767px)');
  const { moving, drop, nudge } = useMoves(schedule, onMove);
  const slots = scheduleSlots(schedule, candidates);
  const week = visibleWeek(moving ? [...slots, moving] : slots);
  const items = calendarItems(schedule).map((item) =>
    moving && item.block?.id === moving.id ? { ...item, day: moving.day, startHour: moving.startHour, endHour: moving.endHour } : item);
  const shownDay = week.days.includes(day) ? day : week.days[0];
  const idle = compact && !narrow ? freeHours(week, slots) : undefined;
  const label = `Calendario de ${schedule.name}`;

  const actions = {
    onOpen, onCreate,
    ...(onMove && {
      onDrop: drop,
      onNudge: (block: Block, days: number, hours: number) => onDay(nudge(block, week.days, days, hours)),
    }),
  };
  return (
    <div className={styles.box} data-calendar>
      {narrow && <div className={styles.picker}><DayPicker days={week.days} day={shownDay} onChange={onDay} /></div>}
      {narrow && <CalendarGrid single week={week} days={[shownDay]} items={items} label={label} preview={preview} actions={actions} />}
      <CalendarGrid idle={idle} week={week} days={week.days} items={items} label={label} preview={preview} actions={actions} />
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
  /** Ubica el bloque en pantalla, con la misma duración y sin salirse del día. */
  function placed(block: Block, day: number, startHour: number): Block {
    const length = block.endHour - block.startHour;
    const start = Math.min(Math.max(startHour, 0), 24 - length);
    const target = { ...block, day, startHour: start, endHour: start + length };
    setMoving(target);
    clearTimeout(timer.current);
    return target;
  }
  return {
    moving,
    drop: (block: Block, day: number, startHour: number) => { void send(placed(block, day, startHour)); },
    /** Las pulsaciones seguidas se juntan: solo se envía el destino final. Devuelve el día donde queda. */
    nudge(block: Block, days: number[], dayStep: number, hourStep: number): number {
      const from = moving?.id === block.id ? moving : block;
      const target = placed(from, days[days.indexOf(from.day) + dayStep] ?? from.day, from.startHour + hourStep);
      timer.current = window.setTimeout(() => { void send(target); }, KEY_PAUSE_MS);
      return target.day;
    },
  };
}
