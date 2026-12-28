import { Redo2, Undo2 } from 'lucide-react';
import type { Schedule } from '../../api/types.ts';
import { history, stepsOf } from '../../state/history.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import styles from './planner.module.css';
import { goBack, goForward } from './run.ts';

/**
 * Deshacer y rehacer (R038). Sin nada que deshacer se ven inactivos, pero se pueden enfocar: si dejaran de poderse al usar el
 * último paso, el foco se perdería.
 */
export function HistoryButtons({ schedule }: { schedule: Schedule }) {
  const { undo, redo } = stepsOf(useStore(history), schedule);
  return (
    <>
      <Button className={styles.step} aria-label="Deshacer" title="Deshacer (Ctrl+Z)" aria-disabled={!undo.length} onClick={() => { void goBack(); }}>
        <Undo2 size={18} aria-hidden="true" /><span>Deshacer</span>
      </Button>
      <Button className={styles.step} aria-label="Rehacer" title="Rehacer (Ctrl+Shift+Z)" aria-disabled={!redo.length} onClick={() => { void goForward(); }}>
        <Redo2 size={18} aria-hidden="true" /><span>Rehacer</span>
      </Button>
    </>
  );
}
