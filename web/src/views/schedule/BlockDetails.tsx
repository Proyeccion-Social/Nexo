import type { Block } from '../../api/types.ts';
import { slotSpoken } from '../../format/text.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import styles from './schedule.module.css';

/** Bloque personal en un horario de solo lectura. */
export function BlockDetails({ block, onClose }: { block: Block; onClose: () => void }) {
  return <Dialog title={block.label} onClose={onClose}><p className={styles.small}>Bloque personal · {slotSpoken(block)}</p></Dialog>;
}
