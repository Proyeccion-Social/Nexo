import { useEffect, type RefObject } from 'react';

/** De quién es lo que hay en un punto de la página: su `data-subject`, que llevan las fichas y las clases. */
const ownerOf = (target: EventTarget | null): string | undefined => (target instanceof Element ? target.closest<HTMLElement>('[data-subject]')?.dataset.subject : undefined);

/**
 * Marca con `data-lit` la ficha y las clases de la materia que está bajo el cursor o con el foco del teclado (D267). Va por fuera
 * de React: pasar el cursor no dibuja nada otra vez. Con el dedo no responde, porque lo tocado se quedaría marcado.
 */
export function useLit(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const zone = root.current!;
    const done = new AbortController();
    let pointed: string | undefined;
    let lit: string | undefined;
    const update = (): void => {
      const focused = document.activeElement;
      const next = pointed ?? (focused?.matches(':focus-visible') ? ownerOf(focused) : undefined);
      if (next === lit) return;
      lit = next;
      for (const element of zone.querySelectorAll<HTMLElement>('[data-subject]')) element.toggleAttribute('data-lit', element.dataset.subject === next);
    };
    const point = ({ target, pointerType }: PointerEvent): void => {
      pointed = pointerType === 'touch' ? undefined : ownerOf(target);
      update();
    };
    zone.addEventListener('pointerover', point, { signal: done.signal });
    zone.addEventListener('pointerleave', () => { pointed = undefined; update(); }, { signal: done.signal });
    zone.addEventListener('focusin', update, { signal: done.signal });
    // Cuando sale, el foco todavía no ha llegado a donde va.
    zone.addEventListener('focusout', () => queueMicrotask(update), { signal: done.signal });
    return () => done.abort();
  }, [root]);
}
