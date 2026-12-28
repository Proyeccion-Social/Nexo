import { useLayoutEffect } from 'react';

/** Pone el fondo de la Aurora mientras se ve una vista (D268). Solo lo usan el inicio y el planificador; cómo se ve está en base.css. */
export function useSky(): void {
  useLayoutEffect(() => {
    document.body.dataset.sky = '';
    return () => { delete document.body.dataset.sky; };
  }, []);
}
