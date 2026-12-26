import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Part } from './PartsBar.tsx';

/** Hasta dónde se había bajado en cada parte. Lo anota quien cambia de parte, antes de que la página cambie. */
export type Places = Partial<Record<Part, number>>;

/**
 * Al volver a una parte deja la página donde estaba (D241). En una que no se ha visto, muestra su comienzo. No dibuja nada: es un
 * componente para poder ir antes que las partes, y así, si una además lleva a una materia, eso es lo que queda.
 */
export function KeepPlace({ part, places, root }: { part: Part; places: RefObject<Places>; root: RefObject<HTMLElement | null> }) {
  const before = useRef(part);
  useLayoutEffect(() => {
    if (before.current === part) return;
    before.current = part;
    scrollTo(0, places.current[part] ?? Math.min(scrollY, root.current!.getBoundingClientRect().top + scrollY));
  }, [part, places, root]);
  return null;
}
