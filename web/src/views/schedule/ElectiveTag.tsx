import { Tag } from 'lucide-react';
import type { ElectiveType } from '../../api/types.ts';
import { electiveNote, electiveText } from '../../format/text.ts';
import { Chip } from '../../ui/Chip.tsx';
import styles from './schedule.module.css';

/** Tipo de asignatura con icono y texto, para no depender del color. Las obligatorias no llevan nada. */
export function ElectiveTag({ type }: { type: ElectiveType | null }) {
  const text = electiveText(type);
  const note = electiveNote(type);
  if (!text) return null;
  return (
    <span className={styles.elective}>
      <Chip tone="plain"><Tag size={16} aria-hidden="true" />{text}</Chip>
      {note && <span className={styles.electiveNote}>{note}</span>}
    </span>
  );
}
