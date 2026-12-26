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
  const scroller = card.closest<HTMLElement>('[data-scroller]');
  if (scroller) {
    const top = settledTop(card) - settledTop(scroller) - scroller.scrollTop;
    // El buscador va sobre los resultados. Si está fijo arriba, la ficha tiene que quedar debajo de él.
    const bar = scroller.querySelector<HTMLElement>('[data-bar]');
    const covered = bar?.dataset.bar === 'fixed' ? bar.offsetHeight : 0;
    const above = top - covered - AIR;
    const below = top + card.offsetHeight - scroller.clientHeight + AIR;
    if (above < 0) scroller.scrollTop += above - ((bar?.offsetHeight ?? 0) - covered);
    else if (below > 0) scroller.scrollTop += Math.min(below, above);
    return;
  }
  // Sin columna propia se desplaza la página. En una tableta se busca que quepan el calendario y los grupos a la vez.
  const calendar = document.querySelector<HTMLElement>('[data-calendar]');
  const above = settledTop(calendar ?? card) - scrollY - 8;
  const below = settledTop(card) + card.offsetHeight - scrollY - innerHeight + (calendar ? 16 : BOTTOM_BAR);
  if (above < 0 && (calendar || below <= 0)) scrollBy(0, above);
  else if (below > 0) scrollBy(0, Math.min(below, above));
}
/** Alto de la barra «Buscar materias» del celular, que va encima de la página, y su espacio. */
const BOTTOM_BAR = 84;
