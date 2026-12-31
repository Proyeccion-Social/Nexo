import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Hace que el buscador acompañe la lista: al bajar sale de la vista con ella y al subir vuelve al mismo paso, sin esperar a
 * llegar arriba. El navegador es quien lo mueve, con `position: sticky` dentro de un riel tan alto como la lista. Aquí solo
 * se decide, cuando cambia la dirección, a qué altura del riel queda, que es la altura a la que se ve en ese momento.
 *
 * `bar` es la pieza del buscador; su padre es el riel y el hermano anterior, el espacio que la baja. Con `fixed` se queda
 * arriba. Por debajo de 1024 px no hay columna y lo que se desplaza es la página (D241). `onScroll` avisa que la persona recorrió la lista. Cuando cambia
 * `round` es otra búsqueda, y la lista vuelve a su comienzo.
 */
export function useFollow(bar: RefObject<HTMLElement | null>, { fixed, round, onScroll }: { fixed: boolean; round: number; onScroll: () => void }): void {
  const follow = useRef<ReturnType<typeof createFollow> | null>(null);
  const scrolled = useRef(onScroll);
  useLayoutEffect(() => { scrolled.current = onScroll; });

  useLayoutEffect(() => {
    const element = bar.current!;
    const { target, ...own } = follow.current = createFollow(element, () => scrolled.current());
    // El alto cambia también sin que esta vista se dibuje, por ejemplo al escribir en una lista de opciones.
    const observer = new ResizeObserver(own.measure);
    observer.observe(element);
    target.addEventListener('scroll', own.moved, { passive: true });
    element.addEventListener('focusin', own.show);
    element.addEventListener('input', own.show);
    return () => {
      observer.disconnect();
      target.removeEventListener('scroll', own.moved);
      element.removeEventListener('focusin', own.show);
      element.removeEventListener('input', own.show);
    };
  }, [bar]);

  // Antes de que Moving mida la página: lo que hay debajo ya tiene que estar en su lugar.
  useLayoutEffect(() => { follow.current!.measure(); });
  useLayoutEffect(() => { follow.current!.fix(fixed); }, [fixed]);
  const first = useRef(true);
  useEffect(() => { first.current = false; }, []);
  useLayoutEffect(() => { if (!first.current) follow.current!.restart(); }, [round]);
}

function createFollow(bar: HTMLElement, onScroll: () => void) {
  const spacer = bar.previousElementSibling as HTMLElement;
  const content = bar.parentElement!.parentElement!;
  const box = bar.closest<HTMLElement>('[data-scroller]');
  const scroller = box ?? document.documentElement;
  let base = 0;
  let last = scroller.scrollTop;
  let direction = 0;
  let fixed = false;

  /** Dónde empieza la lista dentro de lo que se desplaza: en la página va debajo de la cabecera. */
  const start = (): number => content.getBoundingClientRect().top - (box?.getBoundingClientRect().top ?? 0) + scroller.scrollTop;
  /** Con otra parte a la vista, lo que se desplaza no es la lista. */
  const away = (): boolean => bar.offsetHeight === 0;
  /** Cuánto del buscador queda escondido arriba: de menos su alto, si no se ve, a 0. */
  const hidden = (y: number): number => Math.min(0, Math.max(-bar.offsetHeight, base + start() - y));
  function place(y: number): void {
    base = Math.max(0, y - start());
    spacer.style.height = `${base}px`;
    mark();
  }
  /** Anota si pasan fichas por debajo: solo entonces lleva fondo. */
  function mark(): void {
    bar.toggleAttribute('data-over', scroller.scrollTop > start() + 1);
  }
  return {
    target: box ?? window,
    measure: (): void => { if (!away()) content.style.setProperty('--bar', `${bar.offsetHeight}px`); },
    show({ target }: Event): void {
      if (away()) return;
      // Si el campo estaba escondido, el navegador ya corrió la lista para mostrarlo: se deja donde iba. Con un clic no la corre, y
      // moverla entonces haría que se soltara sobre otra cosa.
      if ((target as Element).matches(':focus-visible')) scroller.scrollTop = last;
      if (!fixed && hidden(last) < 0) place(last);
    },
    fix(next: boolean): void {
      fixed = next;
      // Fijo arriba, el riel no lo puede bajar; al soltarlo, sale desde donde se ve.
      place(fixed ? 0 : scroller.scrollTop);
      // Lo que haya encima, como «¿Qué estudias?», empujaría los botones de los filtros fuera de la vista.
      if (fixed && scroller.scrollTop < start()) last = scroller.scrollTop = start();
      mark();
    },
    restart(): void {
      if (away()) return;
      scroller.scrollTop = Math.min(scroller.scrollTop, Math.max(0, start()));
      last = scroller.scrollTop;
      if (!fixed) place(last);
      mark();
    },
    moved(): void {
      if (away()) return;
      const y = scroller.scrollTop;
      const next = Math.sign(y - last);
      if (!next) return;
      if (next !== direction && !fixed) place(last + hidden(last));
      direction = next;
      last = y;
      mark();
      // Si la lista se acortó y el navegador la subió hasta su nuevo final, nadie la recorrió.
      const pushed = next < 0 && y >= scroller.scrollHeight - scroller.clientHeight - 1;
      if (!pushed) onScroll();
    },
  };
}
