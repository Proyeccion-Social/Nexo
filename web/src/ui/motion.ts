/** Lo que aparece o se va, lo que cambia de lugar o se despliega, y las hojas que suben. */
type Pace = 'fade' | 'move' | 'sheet';

/** La persona pidió menos movimiento en su equipo: no se crea ninguna animación. */
export const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

let paused = false;
/** Aplica un cambio sin animar lo que mueve: ya se ve de otra forma, como en `crossfade`. */
export function atOnce(change: () => void): void {
  paused = true;
  try {
    change();
  } finally {
    paused = false;
  }
}

/** `--time-move` de tokens.css, para lo que avanza por pasos y no con una animación. */
export const MOVE_MS = 200;

/** Duración y curva de tokens.css, para que las animaciones de aquí y las de las hojas de estilo sean las mismas. */
function timing(pace: Pace): KeyframeAnimationOptions {
  const tokens = getComputedStyle(document.documentElement);
  const time = tokens.getPropertyValue(`--time-${pace}`).trim();
  // Al compilar, «200ms» puede quedar escrito como «.2s».
  return { duration: parseFloat(time) * (time.endsWith('ms') ? 1 : 1000), easing: tokens.getPropertyValue('--ease').trim() };
}

/**
 * Cómo se mueve cada elemento marcado con `data-motion`:
 * - `box`: solo cambia de lugar.
 * - `card`: además, al llegar aparece y al irse se desvanece.
 * - `class`: como la ficha, y al llegar crece un poco. Es para lo que hay en el calendario.
 * - `fold`: se despliega y se recoge hacia arriba, pegado a lo que tiene debajo.
 */
export type MotionKind = 'box' | 'card' | 'class' | 'fold';

/** Dónde se veía un elemento antes de un cambio. */
interface Spot {
  box: DOMRect;
  /** Quien lo contenía y dónde estaba, para volver a ponerlo ahí si el cambio lo quitó. */
  parent: HTMLElement;
  parentBox: DOMRect;
}
/** Lo que se veía antes de un cambio, y dónde estaba la referencia desde la que se mide. */
export interface Spots {
  origin: DOMPoint;
  of: Map<HTMLElement, Spot>;
}

const kindOf = (element: HTMLElement) => element.dataset.motion as MotionKind;
/** Lo que queda fuera de la ventana no se anima: nadie lo ve y tendría su costo. */
const onScreen = ({ top, bottom, width }: DOMRect): boolean => width > 0 && bottom > 0 && top < innerHeight;

/** Movimientos en curso, para que uno nuevo parta de donde va el anterior. Los despliegues siguen hasta el final. */
const moves = new WeakMap<HTMLElement, Animation>();

/** Elementos que mueve una zona. Los de otra zona que tenga adentro, como el calendario, los mueve la de adentro. */
const own = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>('[data-motion]')].filter((element) => element.parentElement!.closest('[data-moving]') === root);

/**
 * Punto desde el que se mide el movimiento. La página se mide desde la ventana y lo que se desplaza por dentro, desde su
 * borde: así también se anima lo que se corre por el desplazamiento. Las demás zonas se miden desde ellas mismas, para no
 * repetir el movimiento de lo que las contiene.
 */
function originOf(root: HTMLElement): DOMPoint {
  if (root.dataset.moving === 'page') return new DOMPoint(0, 0);
  const { left, top } = (root.closest('[data-scroller]') ?? root).getBoundingClientRect();
  return new DOMPoint(left, top);
}

/** Anota dónde se ve cada elemento marcado, aunque vaya a medio camino. Devuelve null si no hay que animar nada. */
export function watch(root: HTMLElement): Spots | null {
  if (paused || still()) return null;
  const of: Spots['of'] = new Map();
  for (const element of own(root)) {
    const parent = element.parentElement!;
    of.set(element, { box: element.getBoundingClientRect(), parent, parentBox: parent.getBoundingClientRect() });
  }
  return { origin: originOf(root), of };
}

/**
 * Anima el paso de lo que se veía a lo que quedó en la página, que ya está en su lugar final. Se llama después del
 * cambio y antes de que el navegador pinte. Lo que lleva `data-dragging` no se toca: sigue al cursor.
 */
export function settle(root: HTMLElement, { origin, of: spots }: Spots): void {
  const elements = own(root).filter(({ dataset }) => dataset.dragging === undefined);
  for (const element of elements) moves.get(element)?.cancel();
  // Primero se mide todo y después se anima: alternar obligaría a recalcular la página en cada elemento.
  const now = new Map(elements.map((element) => [element, element.getBoundingClientRect()]));
  const shifts = new Map<HTMLElement, { x: number; y: number }>();
  const { x, y } = originOf(root);
  for (const [element, box] of now) {
    const from = spots.get(element)?.box;
    if (from && from.width > 0 && box.width > 0) {
      shifts.set(element, { x: from.left - origin.x - (box.left - x), y: from.top - origin.y - (box.top - y) });
    }
  }
  const move = timing('move');
  for (const [element, box] of now) {
    const from = spots.get(element)?.box;
    if (!onScreen(box) && !(from && onScreen(from))) continue;
    const shift = shifts.get(element);
    if (shift) {
      // Lo de adentro ya se mueve con lo que lo contiene: le toca solo la diferencia.
      const carried = shifts.get(element.parentElement!.closest<HTMLElement>('[data-motion]')!) ?? { x: 0, y: 0 };
      slide(element, shift.x - carried.x, shift.y - carried.y, move);
    } else if (!from) arrive(element, move);
  }
  for (const [element, spot] of spots) if (!element.isConnected) sendOff(element, spot);
}

function slide(element: HTMLElement, x: number, y: number, how: KeyframeAnimationOptions): void {
  if (Math.hypot(x, y) < 1) return;
  moves.set(element, element.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], how));
}

/** Lleva un elemento desde donde se veía hasta donde está. Sirve para un bloque que se acaba de soltar. */
export function slideFrom(element: HTMLElement, from: DOMRect): void {
  if (still()) return;
  moves.get(element)?.cancel();
  const to = element.getBoundingClientRect();
  slide(element, from.left - to.left, from.top - to.top, timing('move'));
}

/** Sacude un elemento 3 px a cada lado: lo que se pidió no se puede (D244). */
export function shake(element: HTMLElement): void {
  if (still()) return;
  element.animate([0, -3, 3, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: MOVE_MS });
}

const CLOSED = { opacity: 0, clipPath: 'inset(0 0 100% 0)' };
const OPEN = { opacity: 1, clipPath: 'inset(0 0 0 0)' };

function arrive(element: HTMLElement, how: KeyframeAnimationOptions): void {
  const kind = kindOf(element);
  if (kind === 'fold') element.animate([CLOSED, OPEN], how);
  else if (kind === 'card') element.animate([{ opacity: 0 }, { opacity: 1 }], how);
  else if (kind === 'class') element.animate([{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], how);
}

/** Aparta un elemento que ya no está: no recibe el foco ni clics, y un lector de pantalla no lo encuentra. */
function retire(element: HTMLElement): void {
  element.inert = true;
  element.setAttribute('aria-hidden', 'true');
  delete element.dataset.motion;
}

/** Vuelve a poner en su lugar algo que React quitó, solo mientras se desvanece. */
function sendOff(element: HTMLElement, { box, parent, parentBox }: Spot): void {
  const kind = kindOf(element);
  if (kind === 'box' || !parent.isConnected || !onScreen(box)) return;
  retire(element);
  Object.assign(element.style, {
    position: 'absolute', left: '0', top: '0', width: `${box.width}px`, height: `${box.height}px`, margin: '0', transform: '', pointerEvents: 'none',
  });
  parent.append(element);
  // Se mide dónde quedó para corregirlo: así no importa cuál ancestro sirve de referencia.
  const at = element.getBoundingClientRect();
  const base = parent.getBoundingClientRect();
  element.style.left = `${box.left - parentBox.left - (at.left - base.left)}px`;
  element.style.top = `${box.top - parentBox.top - (at.top - base.top)}px`;
  const leaving = kind === 'fold'
    ? element.animate([OPEN, CLOSED], { ...timing('move'), fill: 'forwards' })
    : element.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing('fade'), fill: 'forwards' });
  leaving.onfinish = () => element.remove();
}

/** Lo que está desplazado dentro de un elemento, por su posición entre los descendientes. Al sacarlo de la página se pierde. */
const scrolledIn = (element: HTMLElement): [index: number, top: number][] =>
  [...element.querySelectorAll('*')].flatMap(({ scrollTop }, index) => (scrollTop > 0 ? [[index, scrollTop]] : []));

/**
 * Deja en el lugar de un panel que se cierra una copia que se desvanece. El de verdad se va de una vez: mientras siga en la
 * página, Radix lo cuenta como abierto y se queda con el Escape que era para lo que hay debajo.
 */
export function leaveCopy(panel: HTMLElement): void {
  if (still()) return;
  // Radix ubica el panel con un elemento que lo envuelve.
  const place = panel.parentElement!;
  const copy = place.cloneNode(true) as HTMLElement;
  retire(copy);
  copy.style.pointerEvents = 'none';
  for (const element of copy.querySelectorAll('[id]')) element.removeAttribute('id');
  (copy.firstElementChild as HTMLElement).style.animation = 'none';
  place.parentElement!.append(copy);
  for (const [index, top] of scrolledIn(place)) copy.querySelectorAll('*')[index].scrollTop = top;
  copy.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing('fade'), fill: 'forwards' }).onfinish = () => copy.remove();
}

/**
 * Prepara la salida de un diálogo. Se llama cuando React está por quitarlo: vuelve a ponerlo en la página, sin ser
 * modal, mientras se desvanece o, si es una hoja, mientras sale por donde entró. Quien lo cierra devuelve el foco sin esperar.
 */
export function dismiss(dialog: HTMLDialogElement, sheet: boolean): void {
  if (still()) return;
  const box = dialog.getBoundingClientRect();
  const { display } = getComputedStyle(dialog);
  const scrolled = scrolledIn(dialog);
  queueMicrotask(() => {
    // En desarrollo, React monta dos veces cada componente: aquí el diálogo sigue en la página y no hay nada que despedir.
    if (dialog.isConnected) return;
    const veil = document.createElement('div');
    retire(veil);
    Object.assign(veil.style, { position: 'fixed', inset: '0', zIndex: '45', overflow: 'clip', pointerEvents: 'none' });
    const backdrop = document.createElement('div');
    Object.assign(backdrop.style, { position: 'absolute', inset: '0', background: 'var(--backdrop)' });
    Object.assign(dialog.style, {
      position: 'absolute', inset: 'auto', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
      // Sin el atributo `open`: con él, Chrome lo cuenta como abierto y se queda con el Escape que era para otro diálogo.
      display, maxWidth: 'none', maxHeight: 'none', margin: '0', animation: 'none',
    });
    veil.append(backdrop, dialog);
    document.body.append(veil);
    for (const [index, top] of scrolled) dialog.querySelectorAll('*')[index].scrollTop = top;
    const how = { ...timing(sheet ? 'sheet' : 'fade'), fill: 'forwards' as const };
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], how);
    // La hoja lateral toca el borde derecho y la del celular, el de abajo.
    const aside = box.left > 0 ? 'translateX(100%)' : 'translateY(100%)';
    const leaving = sheet
      ? dialog.animate([{ transform: 'none' }, { transform: aside }], how)
      : dialog.animate([{ opacity: 1 }, { opacity: 0 }], how);
    leaving.onfinish = () => veil.remove();
  });
}
