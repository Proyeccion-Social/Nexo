import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Theme } from '../../state/theme.ts';

// Modo de la próxima impresión. Con el teclado (Ctrl + P) nadie lo elige y sale en claro, que gasta menos tinta.
let next: Theme = 'light';

/** Abre el diálogo de impresión del navegador, donde también se guarda como PDF. */
export function print(mode: Theme): void {
  next = mode;
  window.print();
}

/** Modo de la impresión en curso, o null si no se está imprimiendo. */
export function usePrinting(): Theme | null {
  const [mode, setMode] = useState<Theme | null>(null);
  useEffect(() => {
    // La hoja tiene que estar en la página antes de que el navegador la fotografíe.
    const start = (): void => { flushSync(() => setMode(next)); };
    const finish = (): void => {
      next = 'light';
      setMode(null);
    };
    addEventListener('beforeprint', start);
    addEventListener('afterprint', finish);
    return () => {
      removeEventListener('beforeprint', start);
      removeEventListener('afterprint', finish);
    };
  }, []);
  return mode;
}
