/** Lo que una zona sigue marcada después de dejar de desplazarla. */
export const SCROLL_MS = 900;

/**
 * Marca la barra de lo que se está desplazando, de cualquier zona de la página, y la atenúa poco después (R185). Un solo oyente,
 * por fuera de React: desplazar no dibuja nada otra vez. Los colores están en base.css.
 */
export function startScrollbars(): void {
  const timers = new WeakMap<Element, number>();
  document.addEventListener('scroll', ({ target }) => {
    // Con el dedo la barra es la del sistema: marcarla solo costaría.
    if (!matchMedia('(pointer: fine)').matches) return;
    const zone = target instanceof Element ? target : document.documentElement;
    clearTimeout(timers.get(zone));
    if (!timers.has(zone)) zone.setAttribute('data-scrolling', '');
    timers.set(zone, window.setTimeout(() => {
      timers.delete(zone);
      zone.removeAttribute('data-scrolling');
    }, SCROLL_MS));
  }, { capture: true, passive: true });
}
