import { Check, ChevronDown, Pencil, Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import type { Block, Group, Schedule, SlotTime, Subject } from '../../api/types.ts';
import { activities } from '../../format/activity.ts';
import { suggestedColor } from '../../format/swatch.ts';
import { creditsText, slotSpoken } from '../../format/text.ts';
import { scheduleSlots, stretches } from '../../format/week.ts';
import { MAX_SCHEDULES } from '../../guest/limits.ts';
import { usePlanner } from '../../state/context.ts';
import { editable, openSchedule } from '../../state/planner.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { Menu } from '../../ui/Menu.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useAccount } from '../account/AccountDialogs.tsx';
import { Heading } from '../frame/Heading.tsx';
import { Calendar } from '../schedule/Calendar.tsx';
import { CreditMeter } from '../schedule/CreditMeter.tsx';
import { ExportMenu } from '../schedule/ExportMenu.tsx';
import { groupGhosts, type Ghost } from '../schedule/preview.ts';
import styles from './planner.module.css';
import { run } from './run.ts';
import { CreateDialog, DeleteDialog, RenameDialog } from './ScheduleDialogs.tsx';
import { shown, subjectKey } from './shown.ts';

/** Materia con sus grupos a la vista, que el calendario podría mostrar. */
export interface Offered {
  subject: Subject;
  /** `blocked` dice si una regla impide elegirlo, cuando ya se sabe. */
  groups: { group: Group; blocked: boolean }[];
}

interface CalendarPaneProps {
  schedule: Schedule | null;
  guest: boolean;
  /** Día que se ve en el celular. */
  day: number;
  onDay: (day: number) => void;
  offered: Offered[];
  onSubject: (subjectId: number) => void;
  onBlock: (block: Block) => void;
  onSlot: (slot: SlotTime) => void;
  /** Si el formulario de bloque personal está abierto. */
  building: boolean;
  onBuild: () => void;
  onSearch: () => void;
}

/** Horario abierto: su nombre, sus herramientas y el calendario. Si la cuenta aún no tiene horarios, ofrece crear el primero. */
export const CalendarPane = memo(function CalendarPane(props: CalendarPaneProps) {
  const { schedule, guest, building, onBuild, onSearch } = props;
  const planner = usePlanner();
  const account = useAccount();
  const [creating, setCreating] = useState(false);
  const saved = editable(planner);
  const dialog = creating && <CreateDialog suggestedName={`Horario ${saved.length + 1}`} onClose={() => setCreating(false)} />;
  if (!schedule) {
    return (
      <div className={styles.work}>
        {dialog}
        <Heading title="Planificador">Aún no tienes horarios en este semestre</Heading>
        <div className={styles.empty}>
          <p>Puedes guardar hasta {MAX_SCHEDULES} por semestre.</p>
          <Button variant="primary" onClick={() => setCreating(true)}>Crear mi primer horario</Button>
        </div>
      </div>
    );
  }
  return (
    <div className={styles.work}>
      {/* En el mismo lugar que arriba: es el mismo diálogo, aunque al crear el primero cambie lo que hay detrás. */}
      {dialog}
      <div className={styles.head}>
        <div className={classes(styles.title, guest && styles.guest)}>
          <Heading title="Planificador">{schedule.name}</Heading>
          {guest
            ? <span className={styles.where}>Guardado solo en este navegador</span>
            : <Switcher schedule={schedule} onCreate={() => setCreating(true)} />}
        </div>
        <CreditMeter bar schedule={schedule} />
        <div className={styles.tools}>
          <Button className={styles.findTop} onClick={onSearch}><Search size={18} aria-hidden="true" />Buscar materias</Button>
          <Button className={styles.build} aria-expanded={building} onClick={onBuild}><Plus size={16} aria-hidden="true" />Bloque personal</Button>
          <ExportMenu schedule={schedule} />
          {guest && <Button variant={schedule.entries.length ? 'primary' : 'default'} onClick={account.login}>Guardar horario</Button>}
        </div>
      </div>
      <Stage {...props} schedule={schedule} />
      <div className={styles.findBar}>
        <Button variant="primary" size="wide" onClick={onSearch}><Search size={18} aria-hidden="true" />Buscar materias</Button>
      </div>
    </div>
  );
});

/** Calendario con lo que se está comparando, el color en prueba y el bloque que se arma. Es lo único que se dibuja con ellos. */
function Stage({ schedule, day, onDay, offered, onSubject, onBlock, onSlot }: CalendarPaneProps & { schedule: Schedule }) {
  const { preview, trial, draft } = useStore(shown);
  const visible = useMemo(() => {
    const color = <T extends { color: string }>(item: T, keep: boolean): T => (keep && trial ? { ...item, color: trial.color } : item);
    const tried = trial && activities(schedule.blocks).find(({ key }) => key === trial.key);
    return {
      ...schedule,
      entries: schedule.entries.map((entry) => color(entry, trial?.key === subjectKey(entry.subject.id))),
      blocks: schedule.blocks.filter(({ id }) => !draft?.blockIds.includes(id))
        .map((block) => color(block, tried?.blocks.some(({ id }) => id === block.id) ?? false)),
    };
  }, [schedule, trial, draft?.blockIds]);

  const candidates = useMemo(() => offered.flatMap(({ subject, groups }) => {
    const taken = without(schedule, subject.id);
    // Los tramos que se cruzan salen del horario, sin esperar a saber si el grupo se puede elegir: así el calendario no se
    // acomoda dos veces. La aclaración de por qué no se puede sí depende de esa respuesta.
    return groups.flatMap(({ group, blocked }) => groupGhosts({ subject, group, color: '', blocked: true }, taken)
      .map((ghost) => (blocked ? ghost : { ...ghost, note: undefined })));
  }), [offered, schedule]);

  const current = preview && schedule.entries.find(({ subject }) => subject.id === preview.subject.id);
  const compared = preview && current?.groupId !== preview.group.id ? preview : null;
  const tint = compared && (current?.color ?? suggestedColor(schedule));
  const ghosts = useMemo((): Ghost[] => {
    if (draft) return draftGhosts(draft, draft.saving ? [] : scheduleSlots(visible));
    if (!compared) return NO_GHOSTS;
    return groupGhosts({ ...compared, color: tint! }, without(schedule, compared.subject.id));
  }, [draft, compared, tint, schedule, visible]);

  return (
    <Calendar fill schedule={visible} day={day} onDay={onDay} ghosts={ghosts} candidates={draft ? ghosts : candidates}
      compared={compared && current ? compared.subject.id : null}
      onOpen={(item) => { if (item.entry) onSubject(item.entry.subject.id); else onBlock(item.block!); }} onCreate={onSlot}
      onMove={(block, slot) => run({ type: 'updateBlock', blockId: block.id, changes: slot }, `${block.label}: ${slotSpoken(slot)}.`)} />
  );
}

/** Siempre la misma lista: con una nueva, el calendario volvería a medirse aunque no tenga nada que mostrar. */
const NO_GHOSTS: Ghost[] = [];

/** Lo que ocupa el horario sin una materia. */
const without = ({ entries, blocks }: Schedule, subjectId: number): SlotTime[] =>
  scheduleSlots({ entries: entries.filter(({ subject }) => subject.id !== subjectId), blocks });

/** Horas del bloque que se arma. Dos del mismo formulario también se pueden cruzar entre ellas. */
function draftGhosts({ label, color, slots }: { label: string; color: string; slots: SlotTime[] }, taken: SlotTime[]): Ghost[] {
  return slots.flatMap((slot, index) => stretches(slot, [...taken, ...slots.slice(0, index)]).map(({ day, startHour, endHour, crossed }) => ({
    key: `n${index}-${startHour}`, day, startHour, endHour, crossed, color, title: label.trim() || 'Bloque nuevo', detail: 'Bloque personal', rooms: [],
  })));
}

/** Abrir otro horario de la cuenta, crear uno y renombrar o eliminar el que se ve. */
function Switcher({ schedule, onCreate }: { schedule: Schedule; onCreate: () => void }) {
  const saved = editable(usePlanner());
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const full = saved.length >= MAX_SCHEDULES;
  const target = { id: schedule.id as number, name: schedule.name };
  const close = () => setDialog(null);
  const create = () => {
    if (full) toast(`Ya tienes ${MAX_SCHEDULES} horarios en este semestre. Elimina uno para crear otro.`, { problem: true });
    else onCreate();
  };
  return (
    <>
      <Menu align="start" trigger={<Button>Horarios<ChevronDown size={16} aria-hidden="true" /></Button>}
        options={[
          ...saved.map(({ id, name, totalCredits }) => ({
            label: name, note: creditsText(totalCredits), icon: id === schedule.id ? <Check size={18} /> : undefined,
            onSelect: () => { openSchedule(id).catch((error: Error) => toast(error.message, { problem: true })); },
          })),
          {
            label: 'Nuevo horario', note: full ? `Ya tienes ${MAX_SCHEDULES}, que es el máximo` : `Tienes ${saved.length} de ${MAX_SCHEDULES}`,
            icon: full ? <TriangleAlert size={18} /> : <Plus size={18} />, separated: true, onSelect: create,
          },
          { label: `Renombrar «${schedule.name}»`, icon: <Pencil size={18} />, onSelect: () => setDialog('rename') },
          { label: `Eliminar «${schedule.name}»`, icon: <Trash2 size={18} />, onSelect: () => setDialog('delete') },
        ]} />
      {dialog === 'rename' && <RenameDialog target={target} onClose={close} />}
      {dialog === 'delete' && <DeleteDialog target={target} onClose={close} />}
    </>
  );
}
