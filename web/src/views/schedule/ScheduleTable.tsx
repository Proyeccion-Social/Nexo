import type { Schedule } from '../../api/types.ts';
import { activities } from '../../format/activity.ts';
import { classLines, hoursSummary, teachersOf } from '../../format/groupCard.ts';
import { classes } from '../../ui/classes.ts';
import { ColorDot } from '../../ui/ColorPicker.tsx';
import { ElectiveTag } from './ElectiveTag.tsx';
import styles from './schedule.module.css';

const Lines = ({ lines }: { lines: string[] }) => lines.map((line) => <div key={line}>{line}</div>);

/** Materias y actividades de un horario, de solo lectura. Con `compact`, para la hoja impresa, que es la única con los códigos. */
export function ScheduleTable({ schedule: { entries, blocks }, compact = false }: { schedule: Pick<Schedule, 'entries' | 'blocks'>; compact?: boolean }) {
  const label = (text: string) => <span className={styles.dataLabel}>{text} </span>;
  return (
    <div className={classes(styles.tableBox, compact && styles.compact)}>
      <table className={styles.table}>
        <caption className="sr-only">Materias y bloques del horario</caption>
        <thead>
          <tr>{['Color', 'Asignatura', ...(compact ? ['Códigos'] : []), 'Grupo', 'Horario', 'Créditos'].map((title) => <th key={title} scope="col">{title}</th>)}</tr>
        </thead>
        <tbody>
          {entries.map(({ subject, group, color }) => (
            <tr key={`g${subject.id}`}>
              <td className={styles.color}><ColorDot color={color} /></td>
              <th className={styles.name} scope="row">{subject.name}<ElectiveTag type={subject.electiveType} /></th>
              {compact && <td>{label('Códigos')}{[subject.internalCode, subject.sniesCode].filter(Boolean).join(' / ')}</td>}
              <td>{label('Grupo')}{group.code} · {teachersOf(group)}</td>
              <td><Lines lines={classLines(group.sessions)} /></td>
              <td>{label('Créditos')}{subject.credits || 'Sin registrar'}</td>
            </tr>
          ))}
          {activities(blocks).map(({ key, label: name, color, blocks: own }) => (
            <tr key={key}>
              <td className={styles.color}><ColorDot color={color} /></td>
              <th className={styles.name} scope="row">{name}</th>
              <td>Bloque personal</td>
              {compact && <td className={styles.blank} />}
              <td><Lines lines={hoursSummary(own)} /></td>
              <td className={styles.blank} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
