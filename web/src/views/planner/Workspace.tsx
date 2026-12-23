import { Check, ChevronDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Block, Entry, Group, Schedule, SlotTime } from '../../api/types.ts';
import { creditsText, slotSpoken } from '../../format/text.ts';
import { MAX_SCHEDULES } from '../../guest/limits.ts';
import { usePlanner, useSession } from '../../state/context.ts';
import { editable, openSchedule } from '../../state/planner.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { Field, Textarea } from '../../ui/Field.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import { useAccount } from '../account/AccountDialogs.tsx';
import { Heading } from '../frame/Heading.tsx';
import { Calendar } from '../schedule/Calendar.tsx';
import { CreditMeter } from '../schedule/CreditMeter.tsx';
import { EntryDialog } from '../schedule/EntryDialog.tsx';
import { ExportMenu } from '../schedule/ExportMenu.tsx';
import type { Preview } from '../schedule/preview.ts';
import { PrintHead } from '../schedule/PrintHead.tsx';
import { ScheduleTable } from '../schedule/ScheduleTable.tsx';
import { GroupPicker } from './GroupPicker.tsx';
import styles from './planner.module.css';
import { usePlanning } from './planning.ts';
import { run } from './run.ts';
import { CreateDialog, DeleteDialog, RenameDialog } from './ScheduleDialogs.tsx';

interface WorkspaceProps {
  /** Materia de la tabla con sus grupos a la vista. */
  openRow: number | null;
  onRow: (subjectId: number | null) => void;
  day: number;
  onDay: (day: number) => void;
  /** Recibe el bloque que se edita, o la franja donde se crea uno. */
  onBlock: (block: Block | SlotTime) => void;
  onSearch: () => void;
  preview: Preview | null;
  /** Grupos que la vista previa podría mostrar; ver Calendar. */
  candidates: Group[];
}

/** Horas que propone el botón «Bloque personal». */
const NEW_BLOCK = { startHour: 14, endHour: 16 };

/** Horario abierto: calendario, tabla y notas. Si la cuenta aún no tiene horarios, ofrece crear el primero. */
export function Workspace({ openRow, onRow, day, onDay, onBlock, onSearch, preview, candidates }: WorkspaceProps) {
  const planner = usePlanner();
  const { user } = useSession();
  const { schedule } = planner;
  const wide = useMedia('(min-width: 768px)');
  const [entry, setEntry] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);
  const work = useRef<HTMLDivElement>(null);
  useReveal(work, openRow, wide);

  const saved = editable(planner);
  const dialog = creating && <CreateDialog suggestedName={`Horario ${saved.length + 1}`} onClose={() => setCreating(false)} />;
  if (!schedule) {
    return (
      <div className={styles.work}>
        <Heading title="Planificador">Aún no tienes horarios en este semestre</Heading>
        <div className={styles.empty}>
          <p>Puedes guardar hasta {MAX_SCHEDULES} horarios por semestre.</p>
          <Button variant="primary" onClick={() => setCreating(true)}>Crear mi primer horario</Button>
        </div>
        {dialog}
      </div>
    );
  }

  const { entries, blocks } = schedule;
  // La materia abierta va de primera, pegada al calendario, para ver sus grupos y la vista previa a la vez.
  const ordered = wide ? [...entries].sort((a, b) => Number(b.subject.id === openRow) - Number(a.subject.id === openRow)) : entries;
  const remove = (target: Entry) => { void run({ type: 'removeGroup', groupId: target.groupId }, 'Materia quitada.'); };
  const recolor = (target: Entry | Block, color: string) => {
    void run('groupId' in target ? { type: 'recolorGroup', groupId: target.groupId, color }
      : { type: 'updateBlock', blockId: target.id, changes: { color } }, 'Color cambiado.');
  };

  return (
    <div className={styles.work} ref={work}>
      <div className={styles.head}>
        <div className={styles.title}>
          <Heading title="Planificador">{schedule.name}</Heading>
          {user
            ? <Switcher schedule={schedule} full={saved.length >= MAX_SCHEDULES} onCreate={() => setCreating(true)} />
            : <span className={`${styles.muted} no-print`}>Guardado solo en este navegador</span>}
        </div>
        <Tools schedule={schedule} guest={!user} onSearch={onSearch} onBlock={() => onBlock({ day, ...NEW_BLOCK })} />
      </div>
      <PrintHead schedule={schedule} />
      <CreditMeter schedule={schedule} />
      <Calendar schedule={schedule} day={day} onDay={onDay} preview={preview} candidates={candidates} compact={openRow !== null}
        onOpen={(item) => { if (item.entry) setEntry(item.entry); else onBlock(item.block!); }} onCreate={onBlock}
        onMove={(block, slot) => run({ type: 'updateBlock', blockId: block.id, changes: slot }, `${block.label}: ${slotSpoken(slot)}.`)} />
      {entries.length + blocks.length === 0
        ? (
          <p className={styles.empty}>
            Tu horario está vacío. Busca una materia y agrega un grupo, o crea un bloque personal. También puedes hacer
            doble clic en una hora del calendario.
          </p>
        )
        : <ScheduleTable schedule={{ entries: ordered, blocks }} actions={{
          openId: openRow, onToggle: (id) => onRow(id === openRow ? null : id), onColor: recolor, onRemove: remove, onEdit: onBlock,
          groups: (target) => <GroupPicker entry={target} />,
        }} />}
      <Notes key={schedule.id} notes={schedule.notes} />
      <div className={styles.findBar}>
        <Button variant="primary" size="wide" onClick={onSearch}><Search size={18} aria-hidden="true" />Buscar materias</Button>
      </div>
      {entry && (
        <EntryDialog entry={entry} onClose={() => setEntry(null)} actions={{
          onChangeGroup: () => { setEntry(null); onRow(entry.subject.id); },
          onColor: (color) => { setEntry(null); recolor(entry, color); },
          onRemove: () => { setEntry(null); remove(entry); },
        }} />
      )}
      {dialog}
    </div>
  );
}

/** Al abrir una materia, deja a la vista el calendario y sus grupos, y el foco en su fila. */
function useReveal(work: RefObject<HTMLDivElement | null>, openRow: number | null, wide: boolean): void {
  const { optionsOf } = usePlanning();
  const ready = openRow !== null && optionsOf(openRow).status !== 'loading';
  useEffect(() => {
    const rows = openRow === null ? null : work.current?.querySelector<HTMLElement>(`[data-subject="${openRow}"]`);
    if (!rows || !ready) return;
    if (!rows.contains(document.activeElement)) rows.querySelector<HTMLElement>('[data-toggle]')?.focus({ preventScroll: true });
    // En el celular no hay vista previa: basta con que se vea la fila.
    const start = wide ? work.current!.querySelector('[data-calendar]')! : rows;
    const top = start.getBoundingClientRect().top - 8;
    const bottom = rows.getBoundingClientRect().bottom + 16 - window.innerHeight;
    if (top < 0) window.scrollBy(0, top);
    else if (bottom > 0) window.scrollBy(0, Math.min(bottom, top));
  }, [work, openRow, ready, wide]);
}

function Tools({ schedule, guest, onSearch, onBlock }: { schedule: Schedule; guest: boolean; onSearch: () => void; onBlock: () => void }) {
  const account = useAccount();
  const panel = useMedia('(min-width: 1024px)');
  return (
    <div className={styles.tools}>
      {!panel && <Button className={styles.findTop} onClick={onSearch}><Search size={18} aria-hidden="true" />Buscar materias</Button>}
      <Button onClick={onBlock}><Plus size={16} aria-hidden="true" />Bloque personal</Button>
      <ExportMenu schedule={schedule} primary={!guest} />
      {guest && <Button variant="primary" onClick={account.login}>Guardar horario</Button>}
    </div>
  );
}

/** Acciones entre los horarios de una cuenta. No aparece para un invitado, que solo tiene uno. */
function Switcher({ schedule, full, onCreate }: { schedule: Schedule; full: boolean; onCreate: () => void }) {
  const saved = editable(usePlanner());
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const target = { id: schedule.id as number, name: schedule.name };
  const close = () => setDialog(null);
  return (
    <div className={`${styles.tools} ${styles.switcher}`}>
      <Menu align="start" trigger={<Button>Cambiar<ChevronDown size={16} aria-hidden="true" /></Button>}
        options={saved.map(({ id, name, totalCredits }) => ({
          label: name, note: creditsText(totalCredits), icon: id === schedule.id ? <Check size={18} /> : undefined,
          onSelect: () => { openSchedule(id).catch((error: Error) => toast(error.message, { problem: true })); },
        }))} />
      <Button variant="quiet" disabled={full} title={full ? `Máximo ${MAX_SCHEDULES} horarios por semestre` : undefined} onClick={onCreate}>
        <Plus size={16} aria-hidden="true" />Nuevo
      </Button>
      <IconButton label="Renombrar horario" onClick={() => setDialog('rename')}><Pencil size={18} /></IconButton>
      <IconButton label="Eliminar horario" danger onClick={() => setDialog('delete')}><Trash2 size={18} /></IconButton>
      <span className={styles.muted}>{saved.length} de {MAX_SCHEDULES} horarios</span>
      {dialog === 'rename' && <RenameDialog target={target} onClose={close} />}
      {dialog === 'delete' && <DeleteDialog target={target} onClose={close} />}
    </div>
  );
}

/**
 * Notas del horario. Se guardan con el botón, no al escribir. Quien lo usa le pone el id del horario como
 * `key`, para que el texto no pase de uno a otro.
 */
function Notes({ notes }: { notes: string }) {
  const [text, setText] = useState(notes);
  return (
    <section className={styles.notes}>
      <Field label="Notas">
        {(control) => <Textarea {...control} maxLength={2000} placeholder="Recordatorios, alternativas, pendientes" value={text}
          onChange={(event) => setText(event.target.value)} />}
      </Field>
      <Button onClick={() => { void run({ type: 'setNotes', notes: text }, 'Notas guardadas.'); }}>Guardar notas</Button>
    </section>
  );
}
