/** Espacio que se deja alrededor de lo que se descubre, en píxeles. */
const AIR = 12;

/**
 * Alto al que quedará un elemento en la página, sin contar lo desplazado. No sirve `getBoundingClientRect`: si la ficha
 * todavía se mueve porque otra se está cerrando, da por dónde va pasando y se desplazaría sin necesidad.
 */
function settledTop(element: HTMLElement): number {
  let top = 0;
  for (let at: Element | null = element; at instanceof HTMLElement; at = at.offsetParent) top += at.offsetTop;
  return top;
}

/**
 * Desplaza lo justo para que se vea una ficha recién abierta, con sus grupos. Si no cabe entera, muestra su comienzo. Va
 * antes de que el navegador pinte, así que Moving lo anima junto con el resto del cambio.
 */
export function revealCard(card: HTMLElement): void {
  const box = card.closest<HTMLElement>('[data-scroller]');
  const scroller = box ?? document.documentElement;
  // Por debajo de 1024 px se desplaza la página, y la barra de las partes tapa su borde inferior.
  const height = box ? box.clientHeight : innerHeight - (document.querySelector<HTMLElement>('[data-parts]')?.offsetHeight ?? 0);
  const top = settledTop(card) - (box ? settledTop(box) : 0) - scroller.scrollTop;
  // El buscador va sobre los resultados. Si está fijo arriba, la ficha tiene que quedar debajo de él.
  const bar = (box ?? card.closest('section'))?.querySelector<HTMLElement>('[data-bar]');
  const covered = bar?.dataset.bar === 'fixed' ? bar.offsetHeight : 0;
  const above = top - covered - AIR;
  const below = top + card.offsetHeight - height + AIR;
  if (above < 0) scroller.scrollTop += above - ((bar?.offsetHeight ?? 0) - covered);
  else if (below > 0) scroller.scrollTop += Math.min(below, above);
}
