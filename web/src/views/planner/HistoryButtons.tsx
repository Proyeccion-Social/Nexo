import { Redo2, Undo2 } from 'lucide-react';
import type { Schedule } from '../../api/types.ts';
import { history, stepsOf } from '../../state/history.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import styles from './planner.module.css';
import { goBack, goForward } from './run.ts';

/**
 * Deshacer y rehacer (R038). Sin nada que deshacer se ven inactivos, pero se pueden enfocar: si dejaran de poderse al usar el
 * último paso, el foco se perdería. Su nombre sale con el cursor o el foco sin correr lo de al lado, y en el celular está siempre.
 */
export function HistoryButtons({ schedule }: { schedule: Schedule }) {
  const { undo, redo } = stepsOf(useStore(history), schedule);
  return (
    <>
      <Button className={styles.step} aria-label="Deshacer" aria-disabled={!undo.length} onClick={() => { void goBack(); }}>
        <Undo2 size={18} aria-hidden="true" /><span className={styles.tip} data-keys="Ctrl+Z">Deshacer</span>
      </Button>
      <Button className={styles.step} aria-label="Rehacer" aria-disabled={!redo.length} onClick={() => { void goForward(); }}>
        <Redo2 size={18} aria-hidden="true" /><span className={styles.tip} data-keys="Ctrl+Shift+Z">Rehacer</span>
      </Button>
    </>
  );
}
