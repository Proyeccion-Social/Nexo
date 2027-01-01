import { Check, ChevronDown, Columns2, Copy, EllipsisVertical, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Schedule } from '../../api/types.ts';
import { creditsText } from '../../format/text.ts';
import { MAX_SCHEDULES } from '../../guest/limits.ts';
import { usePlanner } from '../../state/context.ts';
import { duplicateSchedule, editable } from '../../state/planner.ts';
import { Button } from '../../ui/Button.tsx';
import { Menu, type MenuOption } from '../../ui/Menu.tsx';
import { dialogPiece } from '../../ui/piece.tsx';
import { toast } from '../../ui/Toast.tsx';
import styles from './planner.module.css';

const RenameDialog = dialogPiece(() => import('./ScheduleDialogs.tsx').then((module) => module.RenameDialog));
const DeleteDialog = dialogPiece(() => import('./ScheduleDialogs.tsx').then((module) => module.DeleteDialog));

interface ScheduleTabsProps {
  /** El que está abierto. */
  schedule: Schedule;
  onOpen: (id: number) => void;
  /** Pide el diálogo para crear uno. No se llama si ya no caben más. */
  onCreate: () => void;
  /** Compara el abierto con otro. */
  onCompare: () => void;
}

/** Acciones de los horarios de la cuenta, iguales en las pestañas y en el menú, y los diálogos que abren. */
function useActions({ schedule, onCreate }: ScheduleTabsProps) {
  const saved = editable(usePlanner());
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const full = saved.length >= MAX_SCHEDULES;
  const target = { id: schedule.id as number, name: schedule.name };
  const close = (): void => setDialog(null);
  const withRoom = (action: () => void) => (): void => {
    if (full) toast(`Ya tienes ${MAX_SCHEDULES} horarios en este semestre, que es el máximo. Elimina uno para crear otro.`, { problem: true });
    else action();
  };
  const duplicate = (): void => {
    duplicateSchedule(target.id).then(() => toast('Horario duplicado. Lo que cambies aquí no cambia el original.'),
      (error: Error) => toast(error.message, { problem: true }));
  };
  const options: MenuOption[] = [
    { label: 'Renombrar', icon: <Pencil size={18} />, onSelect: () => setDialog('rename') },
    { label: 'Duplicar', icon: <Copy size={18} />, onSelect: withRoom(duplicate) },
    { label: 'Eliminar', icon: <Trash2 size={18} />, onSelect: () => setDialog('delete') },
  ];
  const dialogs: ReactNode = (
    <>
      {dialog === 'rename' && <RenameDialog target={target} onClose={close} />}
      {dialog === 'delete' && <DeleteDialog target={target} onClose={close} />}
    </>
  );
  return { saved, full, options, create: withRoom(onCreate), dialogs };
}

/** Lo que hay desde el comienzo de las opciones hasta el final de la pestaña, en píxeles. */
const OPTIONS = 36;

/**
 * Horarios de la cuenta como pestañas, desde 1024 px (R039). Las flechas llevan de una a otra y Enter la abre, para no cargar un
 * horario por cada flecha. Va dentro de un `Tabs.Root` que también contiene el calendario. Las opciones se ven dentro de la
 * pestaña abierta, pero son un botón aparte que va después de la lista: dentro de ella solo puede haber pestañas (D262).
 */
export function ScheduleTabs(props: ScheduleTabsProps) {
  const { id, name } = props.schedule;
  const { saved, options, create, dialogs } = useActions(props);
  const strip = useRef<HTMLDivElement>(null);
  const reveal = useRef(() => {});
  useLayoutEffect(() => {
    const box = strip.current!;
    /** Pone las opciones al final de la pestaña abierta, o las esconde si la tira se desplazó y ahí ya no se ve. */
    const place = (): void => {
      const tab = box.querySelector<HTMLElement>('[aria-selected=true]');
      if (!tab) return;
      const end = tab.offsetLeft + tab.offsetWidth - box.scrollLeft;
      const around = box.parentElement!;
      around.style.setProperty('--at', `${box.offsetLeft + end - OPTIONS}px`);
      around.toggleAttribute('data-away', end > box.clientWidth + 1 || end < OPTIONS);
    };
    // La abierta siempre queda a la vista, también al cambiar el ancho de la ventana.
    const show = (): void => {
      const tab = box.querySelector<HTMLElement>('[aria-selected=true]');
      if (!tab) return;
      if (tab.offsetLeft < box.scrollLeft) box.scrollLeft = tab.offsetLeft;
      else box.scrollLeft = Math.max(box.scrollLeft, tab.offsetLeft + tab.offsetWidth - box.clientWidth);
      place();
    };
    reveal.current = show;
    show();
    const observer = new ResizeObserver(show);
    observer.observe(box);
    box.addEventListener('scroll', place, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener('scroll', place);
    };
  }, [id, name, saved.length]);
  return (
    <div className={styles.schedules}>
      <Tabs.List ref={strip} className={styles.strip} aria-label="Horarios">
        {saved.map((one) => (
          <Tabs.Trigger key={one.id} className={styles.schedule} value={String(one.id)} title={one.name}><span>{one.name}</span></Tabs.Trigger>
        ))}
      </Tabs.List>
      <Menu align="start" options={options} trigger={(
        <Button className={styles.options} aria-label={`Opciones de «${name}»`} onFocus={() => reveal.current()}>
          <EllipsisVertical size={18} aria-hidden="true" /><span className={styles.tip}>Opciones de «{name}»</span>
        </Button>
      )} />
      <Button className={styles.create} aria-label="Nuevo horario" onClick={create}><Plus size={18} aria-hidden="true" /><span className={styles.tip}>Nuevo horario</span></Button>
      {dialogs}
    </div>
  );
}

/** Lo mismo en un solo menú, para pantallas de menos de 1024 px. */
export function ScheduleMenu(props: ScheduleTabsProps) {
  const { schedule, onOpen, onCompare } = props;
  const { saved, full, options, create, dialogs } = useActions(props);
  return (
    <>
      <Menu align="start" trigger={<Button>Horarios<ChevronDown size={16} aria-hidden="true" /></Button>}
        options={[
          ...saved.map(({ id, name, totalCredits, groupCount }) => ({
            // Sin materias, cero es cero y no un dato que falte.
            label: name, note: groupCount === 0 ? '0 créditos' : creditsText(totalCredits), icon: id === schedule.id ? <Check size={18} /> : undefined, onSelect: () => onOpen(id),
          })),
          {
            label: 'Nuevo horario', note: full ? `Ya tienes ${MAX_SCHEDULES}, que es el máximo` : `Tienes ${saved.length} de ${MAX_SCHEDULES}`,
            icon: full ? <TriangleAlert size={18} /> : <Plus size={18} />, separated: true, onSelect: create,
          },
          { label: 'Comparar horarios', icon: <Columns2 size={18} />, onSelect: onCompare },
          ...options.map((option) => ({ ...option, label: `${option.label} «${schedule.name}»` })),
        ]} />
      {dialogs}
    </>
  );
}
