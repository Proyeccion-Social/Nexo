import { Plus, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Block, NewBlock, Schedule, SlotTime } from '../../api/types.ts';
import { crossingText, type Activity } from '../../format/activity.ts';
import { BLOCK_COLOR, usedColors } from '../../format/swatch.ts';
import { dayLabel, DAYS, hour, hourRange, plural, shortDay } from '../../format/text.ts';
import { ALL_DAYS, scheduleSlots } from '../../format/week.ts';
import type { ActivityChange } from '../../guest/operations.ts';
import { checkHours, type Crossing } from '../../state/activity.ts';
import { send } from '../../state/planner.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { ColorPicker } from '../../ui/ColorPicker.tsx';
import { Field, FormError, Input, Select } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './form.module.css';
import { explain } from './run.ts';
import { shown } from './shown.ts';

/** Lo que abre el formulario: una actividad para cambiarla, o las horas que se proponen para una nueva. */
export type FormTarget = { activity: Activity; slots?: never } | { activity: null; slots: SlotTime[] };

export const formTitle = ({ activity }: FormTarget): string => (activity ? 'Editar bloque personal' : 'Nuevo bloque personal');

interface BlockFormProps {
  target: FormTarget;
  schedule: Schedule;
  /** En la columna lleva su propio título y se cierra con Escape. En una hoja, de eso se encarga el diálogo. */
  column: boolean;
  /** Recibe el primer día de lo que se guardó, o null si no se guardó nada. */
  onClose: (day: number | null) => void;
}

/** Hora de un día. `key` la identifica aunque cambien su día y sus horas. */
type Row = SlotTime & { key: number };

/** Guarda la actividad completa. Si falla, lanza el motivo listo para mostrar. */
const save = async (change: ActivityChange): Promise<void> => {
  try {
    await send({ type: 'changeActivity', change });
  } catch (error) {
    throw new Error(explain(error as Error));
  }
};
const inOrder = (rows: Row[]): Row[] => [...rows].sort((a, b) => a.day - b.day || a.key - b.key);
const same = (a: SlotTime, b: SlotTime): boolean => a.day === b.day && a.startHour === b.startHour && a.endHour === b.endHour;
const options = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => <option key={from + index} value={from + index}>{hour(from + index)}</option>);

/**
 * Horas que se proponen para un bloque nuevo: de 14 a 16 en el primer día que las tenga libres, empezando por `from`. Es solo
 * una sugerencia; si todos están ocupados propone ese día, y el formulario dirá con qué se cruza.
 */
export function suggestedSlot(schedule: Schedule, from: number): SlotTime {
  const slot = { startHour: 14, endHour: 16 };
  const taken = scheduleSlots(schedule);
  const free = (day: number): boolean => !taken.some((other) => other.day === day && other.startHour < slot.endHour && slot.startHour < other.endHour);
  const days = [from, ...ALL_DAYS.filter((day) => day !== from)];
  return { day: days.find(free) ?? from, ...slot };
}

/** Lo que hay que guardar para que una actividad quede como en el formulario. Lo que no cambió de hora conserva su bloque. */
function changesFor(activity: Activity | null, label: string, color: string, rows: Row[]): ActivityChange {
  const before = activity?.blocks ?? [];
  const kept = before.filter((block) => rows.some((row) => same(row, block)));
  const renamed = !activity || activity.label !== label || activity.color !== color;
  return {
    remove: before.filter((block) => !kept.includes(block)),
    update: renamed ? kept.map((block) => ({ block, changes: { label, color } })) : [],
    create: rows.filter((row) => !kept.some((block) => same(row, block)))
      .map(({ day, startHour, endHour }): NewBlock => ({ label, color, day, startHour, endHour })),
  };
}

/** Crea o edita una actividad personal, con sus días y las horas de cada uno. Mientras se arma, se ve en el calendario. */
export function BlockForm({ target, schedule, column, onClose }: BlockFormProps) {
  const { activity } = target;
  const [label, setLabel] = useState(activity?.label ?? '');
  const [color, setColor] = useState(activity?.color ?? BLOCK_COLOR);
  const [tried, setTried] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>(() => (activity?.blocks ?? target.slots!).map(({ day, startHour, endHour }: Block | SlotTime, key) => ({ key, day, startHour, endHour })));
  const [crossings, setCrossings] = useState<(Crossing | null)[]>([]);
  const [saving, setSaving] = useState(false);
  // Las últimas horas que se pusieron: las toma el próximo día que se marque.
  const last = useRef({ startHour: rows[0]?.startHour ?? 14, endHour: rows[0]?.endHour ?? 16 });
  const nextKey = useRef(rows.length);
  const form = useRef<HTMLFormElement>(null);
  const replaced = useMemo(() => activity?.blocks.map(({ id }) => id) ?? [], [activity]);
  const used = useMemo(() => usedColors(schedule.entries, schedule.blocks), [schedule]);

  useEffect(() => { shown.set({ preview: null, draft: { label, color: tried ?? color, slots: rows, blockIds: replaced, saving } }); });
  useEffect(() => () => shown.set({ draft: null }), []);
  useLayoutEffect(() => { if (column) form.current!.querySelector('input')!.focus({ preventScroll: true }); }, [column]);

  useEffect(() => {
    let current = true;
    // Si no se pudo preguntar, se vuelve a intentar al guardar, y ahí sí se dice por qué.
    checkHours(schedule, replaced, rows).then((answer) => { if (current) setCrossings(answer); }, () => {});
    return () => { current = false; };
  }, [schedule, replaced, rows]);

  const { submit, sending, error, clear } = useSubmit(async () => {
    const name = label.trim();
    const focus = (selector: string) => form.current!.querySelector<HTMLElement>(selector)?.focus();
    if (!name) {
      focus('input');
      throw new Error('Escribe un nombre.');
    }
    if (!rows.length) {
      focus('[aria-pressed]');
      throw new Error('Elige al menos un día.');
    }
    const answer = await checkHours(schedule, replaced, rows);
    setCrossings(answer);
    const bad = answer.findIndex((crossing) => crossing !== null);
    if (bad >= 0) {
      focus(`[data-row="${rows[bad].key}"] select`);
      throw new Error(`No se ${activity ? 'guardó' : 'agregó'} nada: cambia la hora del ${DAYS[rows[bad].day].toLowerCase()}.`);
    }
    setSaving(true);
    try {
      await save(changesFor(activity, name, color, rows));
    } catch (problem) {
      setSaving(false);
      throw problem;
    }
    onClose(rows[0].day);
    toast(activity ? `${name}: cambios guardados.` : `${name} agregado${rows.length > 1 ? ` ${rows.length} veces en la semana` : ''}.`);
  });

  const removal = useSubmit(async () => {
    await save({ remove: activity!.blocks, update: [], create: [] });
    onClose(null);
    toast(`${activity!.label} eliminado.`);
  });

  function change(next: Row[]): void {
    clear();
    setCrossings([]);
    setRows(inOrder(next));
  }
  function toggleDay(day: number): void {
    change(rows.some((row) => row.day === day) ? rows.filter((row) => row.day !== day) : [...rows, { key: nextKey.current++, day, ...last.current }]);
  }
  function setHours(target: Row, startHour: number, endHour: number): void {
    last.current = { startHour, endHour };
    change(rows.map((row) => (row === target ? { ...row, startHour, endHour } : row)));
  }
  /** Otra hora del mismo día: dos horas después de la que ya tiene o, si no cabe, dos horas antes. */
  function addHour({ day, startHour, endHour }: Row): void {
    const length = Math.min(endHour - startHour, 2);
    const start = endHour + 2 + length <= 24 ? endHour + 2 : Math.max(0, startHour - 2 - length);
    change([...rows, { key: nextKey.current++, day, startHour: start, endHour: start + length }]);
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !column) return;
    event.preventDefault();
    onClose(null);
  }

  const days = new Set(rows.map(({ day }) => day));
  const hours = rows.reduce((sum, { startHour, endHour }) => sum + endHour - startHour, 0);
  const uneven = days.size > 1 && rows.length === days.size && rows.some((row) => row.startHour !== rows[0].startHour || row.endHour !== rows[0].endHour);
  return (
    <form ref={form} className={classes(styles.form, column && styles.column)} noValidate onSubmit={submit} onKeyDown={onKeyDown} aria-label={formTitle(target)}>
      {column && (
        <div className={styles.head}>
          <h2>{formTitle(target)}</h2>
          <IconButton label="Cerrar" onClick={() => onClose(null)}><X size={18} /></IconButton>
        </div>
      )}
      <Field label="Nombre">
        {(control) => <Input {...control} maxLength={60} autoComplete="off" data-autofocus placeholder="Gimnasio, trabajo, transporte" value={label}
          onChange={(event) => { clear(); setLabel(event.target.value); }} />}
      </Field>
      <fieldset className={styles.group}>
        <legend>Días</legend>
        <div className={styles.week}>
          {ALL_DAYS.map((day) => (
            <button key={day} type="button" aria-label={dayLabel(day)} aria-pressed={days.has(day)} onClick={() => toggleDay(day)}>{shortDay(day)}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Horas</legend>
        {rows.length === 0 && <p className={styles.muted}>Elige arriba los días y aquí ajustas la hora de cada uno.</p>}
        {rows.map((row, index) => {
          const first = rows[index - 1]?.day !== row.day;
          const name = DAYS[row.day].toLowerCase();
          const crossing = crossings[index];
          const crossingId = `cruce-${row.key}`;
          const field = { 'aria-invalid': Boolean(crossing), 'aria-describedby': crossing ? crossingId : undefined };
          return (
            <div key={row.key} className={classes(styles.row, crossing && styles.crossed)} data-row={row.key}>
              <b>{first && shortDay(row.day)}</b>
              <Select {...field} aria-label={`Inicio del ${name}${first ? '' : ', otra hora'}`} value={row.startHour}
                onChange={({ target: { value } }) => setHours(row, Number(value), Math.min(24, Number(value) + row.endHour - row.startHour))}>
                {options(0, 23)}
              </Select>
              <span>a</span>
              <Select {...field} aria-label={`Fin del ${name}${first ? '' : ', otra hora'}`} value={row.endHour}
                onChange={({ target: { value } }) => setHours(row, row.startHour, Number(value))}>
                {options(row.startHour + 1, 24)}
              </Select>
              {first
                ? <IconButton label={`Otra hora el ${name}`} onClick={() => addHour(row)}><Plus size={18} /></IconButton>
                : <IconButton label={`Quitar la otra hora del ${name}`} onClick={() => change(rows.filter((other) => other !== row))}><X size={18} /></IconButton>}
              {crossing && <p id={crossingId}>{crossingText(crossing)}</p>}
            </div>
          );
        })}
        {uneven && (
          <Button variant="quiet" className={styles.even} onClick={() => change(rows.map((row) => ({ ...row, startHour: rows[0].startHour, endHour: rows[0].endHour })))}>
            Usar {hourRange(rows[0])} en los {days.size} días
          </Button>
        )}
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Color</legend>
        <ColorPicker color={color} name={activity?.label} used={used} onTry={setTried} onPick={(next) => { setColor(next); setTried(null); }} />
      </fieldset>
      <div className={styles.foot}>
        <FormError message={error ?? removal.error} />
        {rows.length > 0 && <p className={styles.muted}>{plural(rows.length, 'vez', 'veces')} por semana, {plural(hours, 'hora')} en total.</p>}
        <div className={styles.buttons}>
          {activity && <Button variant="danger" aria-disabled={removal.sending} onClick={removal.submit}>Eliminar</Button>}
          <Button type="submit" variant="primary" aria-disabled={sending}>{activity ? 'Guardar' : 'Agregar'}</Button>
        </div>
      </div>
    </form>
  );
}
