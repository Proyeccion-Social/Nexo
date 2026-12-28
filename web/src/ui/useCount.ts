import { useEffect, useRef, useState } from 'react';
import { MOVE_MS, still } from './motion.ts';

/**
 * Número que llega poco a poco a su nuevo valor. Con movimiento reducido llega de una vez. Es solo para verlo: a un lector de
 * pantalla hay que darle `value`, porque si no leería cada paso.
 */
export function useCount(value: number): number {
  const [shown, setShown] = useState(value);
  const latest = useRef(shown);
  useEffect(() => {
    const from = latest.current;
    const show = (next: number): void => {
      latest.current = next;
      setShown(next);
    };
    if (from === value) return;
    if (still()) {
      show(value);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function advance(now: number): void {
      const done = Math.min(1, Math.max(0, now - start) / MOVE_MS);
      show(Math.round(from + (value - from) * done));
      if (done < 1) frame = requestAnimationFrame(advance);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}
