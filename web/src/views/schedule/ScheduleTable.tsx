import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Block, Entry, Schedule } from '../../api/types.ts';
import { slotText } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { ColorButton, ColorDot } from '../../ui/ColorPicker.tsx';
import { ElectiveTag } from './ElectiveTag.tsx';
import styles from './schedule.module.css';

/** Lo que se puede hacer desde la tabla. */
export interface TableActions {
  /** Materia con sus grupos a la vista. */
  openId: number | null;
  onToggle: (subjectId: number) => void;
  onColor: (target: Entry | Block, color: string) => void;
  onRemove: (entry: Entry) => void;
  onEdit: (block: Block) => void;
  /** Contenido que se despliega bajo la materia abierta. */
  groups: (entry: Entry) => ReactNode;
}

/** Materias y bloques del horario. Sin acciones, es de solo lectura. */
export function ScheduleTable({ schedule: { entries, blocks }, actions }: { schedule: Pick<Schedule, 'entries' | 'blocks'>; actions?: TableActions }) {
  const titles = ['Color', 'Asignatura', 'Códigos', 'Grupo', 'Horario', 'Créditos'];
  return (
    <div className={styles.tableBox}>
      <table className={styles.table}>
        <caption className="sr-only">Materias y bloques del horario</caption>
        <thead>
          <tr>
            {titles.map((title) => <th key={title} scope="col">{title}</th>)}
            {actions && <th className={styles.actions} scope="col">Acción</th>}
          </tr>
        </thead>
        {entries.map((entry) => <EntryRows key={`g${entry.subject.id}`} entry={entry} actions={actions} />)}
        {blocks.map((block) => (
          <tbody key={`b${block.id}`}>
            <tr className={styles.row}>
              <td className={styles.color}>
                {actions ? <ColorButton name={block.label} color={block.color} onPick={(color) => actions.onColor(block, color)} /> : <ColorDot color={block.color} />}
              </td>
              <th className={styles.name} scope="row">{block.label}</th>
              <td className={styles.codes}>Bloque personal</td>
              <td className={styles.blank} />
              <td className={styles.when}>{slotText(block)}</td>
              <td className={styles.blank} />
              {actions && (
                <td className={styles.actions}><Button aria-label={`Editar ${block.label}`} onClick={() => actions.onEdit(block)}>Editar</Button></td>
              )}
            </tr>
          </tbody>
        ))}
      </table>
    </div>
  );
}

function EntryRows({ entry, actions }: { entry: Entry; actions?: TableActions }) {
  const { subject, group } = entry;
  const open = actions?.openId === subject.id;
  const toggle = () => actions?.onToggle(subject.id);
  const label = (text: string) => <span className={styles.dataLabel}>{text} </span>;
  // Toda la fila abre la materia, menos sus botones y lo que sale de ellos: React también entrega aquí los
  // clics de un popover, aunque se dibuje en otra parte del documento.
  return (
    <tbody className={classes(open && styles.open)} data-subject={subject.id}>
      <tr className={classes(styles.row, actions && styles.canOpen)}
        onClick={(event) => { if (!(event.target as Element).closest('button, [role="dialog"]')) toggle(); }}>
        <td className={styles.color}>
          {actions ? <ColorButton name={subject.name} color={entry.color} onPick={(color) => actions.onColor(entry, color)} /> : <ColorDot color={entry.color} />}
        </td>
        <th className={styles.name} scope="row">
          {actions
            ? <button type="button" className={styles.toggle} aria-expanded={open} data-toggle onClick={toggle}>{subject.name}<ChevronDown size={16} aria-hidden="true" /></button>
            : subject.name}
          <ElectiveTag type={subject.electiveType} />
        </th>
        <td className={styles.codes}>{label('Códigos')}{[subject.internalCode, subject.sniesCode].filter(Boolean).join(' / ')}</td>
        <td className={styles.group}>{label('Grupo')}{open ? group.code : `${group.code} · ${group.teacher}`}</td>
        <td className={styles.when}>{group.sessions.map((session) => <div key={`${session.day}-${session.startHour}`}>{slotText(session)}</div>)}</td>
        <td className={styles.credits}>{label('Créditos')}{subject.credits || 'Sin registrar'}</td>
        {actions && (
          <td className={styles.actions}>
            <Button aria-label={`${open ? 'Cerrar grupos de' : 'Cambiar grupo de'} ${subject.name}`} onClick={toggle}>{open ? 'Cerrar' : 'Cambiar grupo'}</Button>
            <Button variant="quiet" aria-label={`Quitar ${subject.name}`} onClick={() => actions.onRemove(entry)}>Quitar</Button>
          </td>
        )}
      </tr>
      {open && <tr className={styles.groupsRow}><td className={styles.groups} colSpan={7}>{actions.groups(entry)}</td></tr>}
    </tbody>
  );
}
