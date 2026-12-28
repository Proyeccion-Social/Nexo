import { Columns2, Plus } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import type { Block, Group, Schedule, SlotTime, Subject } from '../../api/types.ts';
import { activities } from '../../format/activity.ts';
import type { CalendarItem } from '../../format/items.ts';
import { scheduleSubjects } from '../../format/subjects.ts';
import { suggestedColor, usedColors } from '../../format/swatch.ts';
import { slotSpoken } from '../../format/text.ts';
import { scheduleSlots, stretches } from '../../format/week.ts';
import { MAX_SCHEDULES } from '../../guest/limits.ts';
import { usePlanner } from '../../state/context.ts';
import { editable } from '../../state/planner.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { useMedia } from '../../ui/useMedia.ts';
import { useAccount } from '../account/AccountDialogs.tsx';
import { Heading } from '../frame/Heading.tsx';
import { Calendar } from '../schedule/Calendar.tsx';
import { ClassDetails, type ClassActions } from '../schedule/ClassDetails.tsx';
import { CreditMeter } from '../schedule/CreditMeter.tsx';
import { ExportMenu } from '../schedule/ExportMenu.tsx';
import { groupGhosts, type Ghost } from '../schedule/preview.ts';
import { HistoryButtons } from './HistoryButtons.tsx';
import styles from './planner.module.css';
import { usePlanning } from './planning.ts';
import { run } from './run.ts';
import { dialogPiece } from '../../ui/piece.tsx';
import { ScheduleMenu, ScheduleTabs } from './ScheduleTabs.tsx';
import { shown, subjectKey } from './shown.ts';

const CreateDialog = dialogPiece(() => import('./ScheduleDialogs.tsx').then((module) => module.CreateDialog));
const OnlyOneDialog = dialogPiece(() => import('./ScheduleDialogs.tsx').then((module) => module.OnlyOneDialog));

/** Materia con sus grupos a la vista, que el calendario podría mostrar. */
export interface Offered {
  subject: Subject;
  /** `blocked` dice si una regla impide elegirlo, cuando ya se sabe. */
  groups: { group: Group; blocked: boolean }[];
}

interface CalendarPaneProps {
  /** Por debajo de 1024 px se ve una parte a la vez. Si no es el horario, de aquí solo queda su nombre. */
  visible: boolean;
  /** Se está viendo un grupo con «Ver en mi horario». */
  held: boolean;
  schedule: Schedule | null;
  guest: boolean;
  /** Día que se ve en el celular. */
  day: number;
  onDay: (day: number) => void;
  offered: Offered[];
  /** Abre una materia en «Mis materias», con sus grupos. */
  onSubject: (subjectId: number) => void;
  onBlock: (block: Block) => void;
  onSlot: (slot: SlotTime) => void;
  /** Si el formulario de bloque personal está abierto. */
  building: boolean;
  onBuild: () => void;
  /** Abre otro horario de la cuenta. */
  onSchedule: (id: number) => void;
}

/** Horario abierto: su nombre, sus herramientas y el calendario. Si la cuenta aún no tiene horarios, ofrece crear el primero. */
export const CalendarPane = memo(function CalendarPane(props: CalendarPaneProps) {
  const { visible, schedule, guest, building, onBuild, onSchedule } = props;
  const tabbed = useMedia('(min-width: 1024px)') && !guest;
  const planner = usePlanner();
  const account = useAccount();
  const [creating, setCreating] = useState(false);
  const saved = editable(planner);
  const [alone, setAlone] = useState(false);
  const navigate = useNavigate();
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
  /** Con el que sigue en la lista; ahí se puede elegir otro. */
  function compare(): void {
    const at = saved.findIndex(({ id }) => id === schedule!.id);
    const other = saved[at + 1] ?? saved[at - 1];
    if (other) void navigate(`/planificador/comparar/${schedule!.id}/${other.id}`);
    else setAlone(true);
  }
  const others = { schedule, onOpen: onSchedule, onCreate: () => setCreating(true), onCompare: compare };
  return (
    <Work tabs={tabbed ? String(schedule.id) : null} onTab={(id) => onSchedule(Number(id))} stage={<div className={styles.stage} hidden={!visible}><Stage {...props} schedule={schedule} /></div>} head={<>
      {/* En el mismo lugar que arriba: es el mismo diálogo, aunque al crear el primero cambie lo que hay detrás. */}
      {dialog}
      {alone && <OnlyOneDialog target={{ id: schedule.id as number, name: schedule.name }} onClose={() => setAlone(false)} />}
      <div className={styles.head}>
        <div className={classes(styles.title, guest && styles.guest)}>
          <Heading title="Planificador" hidden={tabbed}>{schedule.name}</Heading>
          {guest && <span className={styles.where}>Guardado solo en este navegador</span>}
          {tabbed ? <ScheduleTabs {...others} /> : !guest && <ScheduleMenu {...others} />}
        </div>
        {visible && <CreditMeter bar schedule={schedule} />}
        <div className={styles.tools} hidden={!visible}>
          <HistoryButtons schedule={schedule} />
          <Button className={styles.build} aria-expanded={building} onClick={onBuild}><Plus size={16} aria-hidden="true" />Bloque personal</Button>
          {tabbed && <Button className={styles.compare} aria-label="Comparar" title="Comparar con otro horario" onClick={compare}><Columns2 size={18} aria-hidden="true" /><span>Comparar</span></Button>}
          <ExportMenu className={styles.export} schedule={schedule} />
          {guest && <Button variant={schedule.entries.length ? 'primary' : 'default'} onClick={account.login}>Guardar horario</Button>}
        </div>
      </div>
    </>} />
  );
});

/**
 * Espacio de trabajo: la fila de arriba y el calendario. Con `tabs`, el calendario es el contenido de la pestaña abierta; null si
 * los horarios no van en pestañas.
 */
function Work({ tabs, onTab, head, stage }: { tabs: string | null; onTab: (tab: string) => void; head: ReactNode; stage: ReactNode }) {
  if (tabs === null) return <div className={styles.work}>{head}{stage}</div>;
  return (
    <Tabs.Root className={styles.work} value={tabs} onValueChange={onTab} activationMode="manual">
      {head}
      {/* Lo de adentro ya se puede enfocar: el panel no necesita su propia parada con Tab. */}
      <Tabs.Content className={styles.stage} value={tabs} tabIndex={undefined}>{stage}</Tabs.Content>
    </Tabs.Root>
  );
}

/** Calendario con lo que se está comparando, el color en prueba y el bloque que se arma. Es lo único que se dibuja con ellos. */
function Stage({ schedule, held: holding, day, onDay, offered, onSubject, onBlock, onSlot }: CalendarPaneProps & { schedule: Schedule }) {
  const { held, preview: pointed, crossings, trial, draft } = useStore(shown);
  const preview = held ?? pointed;
  const { details, open } = useDetails(schedule, onSubject);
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

  const current = preview && scheduleSubjects(schedule).find(({ subject }) => subject.id === preview.subject.id);
  const compared = preview && current?.group?.id !== preview.group.id ? preview : null;
  const tint = compared && (current?.color ?? suggestedColor(schedule));
  const ghosts = useMemo((): Ghost[] => {
    if (draft) return draftGhosts(draft, draft.saving ? [] : scheduleSlots(visible));
    if (!compared) return NO_GHOSTS;
    return groupGhosts({ ...compared, color: tint! }, without(schedule, compared.subject.id));
  }, [draft, compared, tint, schedule, visible]);

  return (
    <>
      <Calendar fill views held={holding} crossings={crossings ?? undefined} schedule={visible} day={day} onDay={onDay} ghosts={ghosts} candidates={draft ? ghosts : candidates}
        compared={compared && current ? compared.subject.id : null}
        onOpen={(item, element) => { if (item.entry) open(item, element); else onBlock(item.block!); }} onCreate={onSlot}
        onMove={(block, slot) => run({ type: 'updateBlock', blockId: block.id, changes: slot }, `${block.label}: ${slotSpoken(slot)}.`)} />
      {details}
    </>
  );
}

/** Ventana de la clase que se pulsó (R037), con lo que se puede hacer desde ella. */
function useDetails(schedule: Schedule, onSubject: (subjectId: number) => void): { details: ReactNode; open: (item: CalendarItem, element: HTMLElement) => void } {
  const { releaseGroup, removeSubject, recolorSubject } = usePlanning();
  const { report } = useAccount();
  const [opened, setOpened] = useState<{ item: CalendarItem; element: HTMLElement } | null>(null);
  const latest = useRef<HTMLElement | null>(null);
  const used = useMemo(() => usedColors(schedule), [schedule]);
  // Se busca en el horario de ahora: con la ventana abierta se puede deshacer, y la materia pudo salir o cambiar de grupo.
  const id = opened?.item.entry!.subject.id;
  const entry = schedule.entries.find(({ subject }) => subject.id === id);
  const onTry = useMemo(() => (color: string | null): void => shown.set({ trial: color ? { key: subjectKey(id!), color } : null }), [id]);
  const close = (): void => setOpened(null);

  function open(item: CalendarItem, element: HTMLElement): void {
    latest.current = element;
    // Pulsar otra vez la misma clase la cierra.
    setOpened((now) => (now?.item.key === item.key ? null : { item, element }));
  }
  if (!opened || !entry) return { details: null, open };

  const { subject, group } = entry;
  const { item, element } = opened;
  /** Cierra y deja el foco en el calendario, porque la clase se va. */
  const leave = (action: () => void) => (): void => {
    const calendar = element.closest<HTMLElement>('[role=group]');
    flushSync(close);
    calendar?.focus({ preventScroll: true });
    action();
  };
  const actions: ClassActions = {
    used, onTry,
    onRecolor: (color) => recolorSubject(subject, color),
    onChangeGroup: () => { close(); onSubject(subject.id); },
    onRelease: leave(() => releaseGroup(subject)),
    onRemove: leave(() => removeSubject(subject)),
    onReport: () => {
      close();
      // La clase puede juntar varias seguidas de la oferta: se reporta la primera.
      report({ subject, group, session: group.sessions.find(({ day, startHour }) => day === item.day && startHour === item.startHour) });
    },
  };
  return { open, details: <ClassDetails key={item.key} entry={entry} anchor={element} onClose={close} actions={actions} /> };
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
