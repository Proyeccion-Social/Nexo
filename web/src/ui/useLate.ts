import { useEffect, useState } from 'react';

/** Espera antes de decir que algo está cargando, en milisegundos. Lo que termina antes no parpadea. */
export const PATIENCE_MS = 300;

/** Si `waiting` lleva más de 300 ms seguidos siendo cierto. */
export function useLate(waiting: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [waiting]);
  return waiting && late;
}
