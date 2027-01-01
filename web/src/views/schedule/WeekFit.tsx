import { useLayoutEffect, useRef } from 'react';
import type { SlotTime } from '../../api/types.ts';
import { shareHeight, type Rows } from '../../format/fit.ts';
import type { CalendarItem } from '../../format/items.ts';
import type { Week } from '../../format/week.ts';
import styles from './Calendar.module.css';
import { FIRST_FLOW, dotWidth, heightFor, innerWidth, looksFor, RESERVED, squeezeFor, TITLE_MORE, wordFits, type Look } from './measure.ts';
import type { Ghost } from './preview.ts';

interface WeekFitProps {
  week: Week;
  /** Horas sin nada, que pueden ser más bajas. */
  free: number[];
  items: CalendarItem[];
  /** Lo que se podría mostrar después: se le guarda su lugar. */
  reserved: Ghost[];
  /** Lo que se está mostrando encima. */
  ghosts: Ghost[];
  /** Las clases del calendario de al lado: cuentan para el alto de cada hora, sin dibujarse. */
  also: CalendarItem[];
}

/** Lo que ocupan los dos bordes de una vista previa, como en la hoja de estilo. Una clase no tiene, y el de un bloque va en su cara. */
const GHOST_BORDERS = 4;
/** Los de la cuadrícula, y medio píxel para que un redondeo no la desplace. */
const GRID_BORDERS = 2.5;

/** Alto de los nombres de los días, y el mínimo de una hora ocupada y de una libre: con la letra normal y con las demás. */
const NORMAL = { head: 36, busy: 28, free: 24 };
const SMALL = { head: 28, busy: 16, free: 14 };

/** La letra mínima del navegador: lo que mide de verdad una que se pide de un píxel. */
function smallestFont(probe: HTMLElement): number {
  probe.style.fontSize = '1px';
  return parseFloat(getComputedStyle(probe).fontSize);
}

/** Letra que quedó en la semana, por su lugar en `looks`. */
interface Fitted { looks: Look[]; step: number }

/**
 * Hace caber la semana completa: le da a cada hora el alto que necesita y busca la letra más grande con la que cabe todo. Desde
 * 1024 px; en pantallas más angostas las filas crecen con el texto y se desplaza la página. También ajusta la letra de la
 * vista previa para que quepa en sus horas, y busca dónde poner «Se cruza» sin tapar un texto.
 */
export function WeekFit({ week, free, items, reserved, ghosts, also }: WeekFitProps) {
  const mark = useRef<HTMLSpanElement>(null);
  const fitted = useRef<Fitted | null>(null);
  useLayoutEffect(() => {
    const grid = mark.current!.parentElement!;
    const frame = grid.parentElement!;
    const smallest = smallestFont(mark.current!);
    const apply = (): void => { fitted.current = fitWeek(grid, smallest, { week, free, items, reserved, also }); };
    const again = (): void => {
      apply();
      fitPreview(grid, fitted.current);
    };
    apply();
    const size = (): string => `${frame.offsetWidth} ${frame.offsetHeight}`;
    let last = size();
    const observer = new ResizeObserver(() => {
      if (size() === last) return;
      last = size();
      again();
    });
    observer.observe(frame);
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, [week, free, items, reserved, also]);
  useLayoutEffect(() => {
    const grid = mark.current!.parentElement!;
    fitPreview(grid, fitted.current);
  }, [week, free, items, reserved, ghosts, also]);
  return <span ref={mark} hidden />;
}

/** Ancho de la columna de un día. Se calcula sin contar la barra de desplazamiento, que puede estar por la letra anterior. */
function columnOf(grid: HTMLElement): number {
  const hours = grid.querySelector<HTMLElement>('[data-line]')!.offsetWidth;
  return (grid.parentElement!.offsetWidth - 2 - hours) / grid.querySelectorAll('[data-column]').length;
}

/** Busca la letra de la semana y le da su alto a cada hora. Devuelve null en las pantallas donde se desplaza la página. */
function fitWeek(grid: HTMLElement, smallest: number, { week, free, items, reserved, also }: Omit<WeekFitProps, 'ghosts'>): Fitted | null {
  const frame = grid.parentElement!;
  if (getComputedStyle(frame).overflowY !== 'auto') {
    grid.style.gridTemplateRows = '';
    wear(grid, null);
    markWords(grid, null, 0);
    return null;
  }
  const column = columnOf(grid);
  const looks = looksFor(column, smallest);
  const texts = reserved.filter(({ crossed }) => !crossed);
  const rowsOf = ({ startHour, endHour }: SlotTime) => ({ from: startHour - week.fromHour, to: endHour - week.fromHour });
  const share = (step: number): Rows & { head: number } => {
    const { head, busy, free: idle } = step === 0 ? NORMAL : SMALL;
    const least = Array.from({ length: week.toHour - week.fromHour }, (_, row) => (free.includes(week.fromHour + row) ? idle : busy));
    const room = frame.clientHeight - GRID_BORDERS - head;
    const classes = [...items, ...also].map((item) => ({ ...rowsOf(item), need: heightFor(item, column, looks[step], 0, Boolean(item.block)) }));
    const previews = texts.map((ghost) => ({ ...rowsOf(ghost), need: heightFor(ghost, column, looks[Math.max(step, RESERVED)], GHOST_BORDERS, Boolean(ghost.personal)) }));
    const rows = shareHeight(least, [...classes, ...previews], room);
    if (!rows.fits) return { head, ...rows };
    // Lo que le conviene a cada vista previa se mide solo si esta letra sirve: medir palabras nuevas es lo que más tarda.
    const wished = previews.map((span, index) => ({ ...span, wish: heightFor(texts[index], column, looks[step], GHOST_BORDERS, Boolean(texts[index].personal)) }));
    return { head, ...shareHeight(least, [...classes, ...wished], room) };
  };
  for (let step = 0; ; step++) {
    const last = step === looks.length - 1;
    const { head, heights, fits } = share(step);
    if (!fits && !last) continue;
    wear(grid, looks[step], step);
    markWords(grid, looks[step], column);
    // Con «auto», una hora crece si el navegador necesita más de lo calculado. Entonces la semana ya no cabe, y se prueba la
    // letra siguiente.
    grid.style.gridTemplateRows = `${head}px ${heights.map((height) => `minmax(${height.toFixed(2)}px, auto)`).join(' ')}`;
    if (last || frame.scrollHeight <= frame.clientHeight) return { looks, step };
  }
}

/** Acomoda lo que se muestra encima. Depende de la letra y del alto de las horas, así que va después de cada `fitWeek`. */
function fitPreview(grid: HTMLElement, fitted: Fitted | null): void {
  fitGhosts(grid, fitted);
  for (const label of grid.querySelectorAll<HTMLElement>('[data-preview=crossed] > b')) placeLabel(grid, label);
}

/** Le da a cada vista previa la letra más grande con la que cabe completa en sus horas, sin tocar la de las demás clases (D197). */
function fitGhosts(grid: HTMLElement, fitted: Fitted | null): void {
  const ghosts = grid.querySelectorAll<HTMLElement>('[data-preview]:not([data-preview=crossed])');
  if (!ghosts.length) return;
  const column = columnOf(grid);
  const looks = fitted?.looks ?? looksFor(column, 0);
  for (const ghost of ghosts) {
    wear(ghost, null);
    markWords(ghost, fitted && looks[fitted.step], column);
    for (let step = fitted ? fitted.step + 1 : FIRST_FLOW; step < looks.length && ghost.scrollHeight > ghost.clientHeight; step++) {
      wear(ghost, looks[step], step);
      markWords(ghost, looks[step], column);
    }
  }
}

/** Píxeles que separan un lugar del siguiente, a lo ancho, al buscar dónde poner la etiqueta. */
const LABEL_STEP = 6;
/** Qué parte de la etiqueta queda por encima del borde sobre el que va: primero la mitad, y después más o menos. */
const LABEL_SHIFTS = [0.5, 0.35, 0.65, 0.2, 0.8, 0, 1];
/** Lo que mide de más el renglón que la letra, arriba y abajo: ahí la etiqueta no tapa nada. */
const LINE_AIR = 2;

/**
 * Pone «Se cruza» donde no tape la letra de ninguna clase: sobre el borde de abajo o sobre el de arriba, de derecha a
 * izquierda. Si no hay un lugar libre, se queda donde la deja la hoja de estilo.
 */
function placeLabel(grid: HTMLElement, label: HTMLElement): void {
  Object.assign(label.style, { left: '', top: '', right: '', bottom: '' });
  const usual = label.getBoundingClientRect();
  const box = label.parentElement!.getBoundingClientRect();
  const view = grid.parentElement!.getBoundingClientRect();
  const texts = [...grid.querySelectorAll<HTMLElement>(`button .${styles.word}, [data-preview] .${styles.word}`)].map((word) => word.getBoundingClientRect())
    .filter(({ left, right, top, bottom }) => left < box.right && right > box.left && top < box.bottom + usual.height && bottom > box.top - usual.height);
  const clear = (x: number, y: number): boolean => y >= view.top && y + usual.height <= view.bottom && !texts.some(({ left, right, top, bottom }) =>
    x < right && x + usual.width > left && y < bottom - LINE_AIR && y + usual.height > top + LINE_AIR);
  if (clear(usual.left, usual.top)) return;
  const { height, width } = usual;
  for (const y of [box.bottom, box.top].flatMap((edge) => LABEL_SHIFTS.map((shift) => edge - height * shift))) {
    for (let x = box.right - width - 4; x >= box.left + 4; x -= LABEL_STEP) {
      if (!clear(x, y)) continue;
      // Se ubica desde la orilla interior del borde, que es de donde cuenta un elemento con posición absoluta.
      const { clientLeft, clientTop } = label.parentElement!;
      Object.assign(label.style, { left: `${x - box.left - clientLeft}px`, top: `${y - box.top - clientTop}px`, right: 'auto', bottom: 'auto' });
      return;
    }
  }
}

/** Lo que `wear` le pasa a la hoja de estilo. El prefijo evita pisar los colores: `--line` y `--text` ya son de tokens.css. */
const LOOK_VALUES = ['--fit-size', '--fit-title', '--fit-line', '--fit-title-line', '--fit-stretch', '--fit-margin', '--fit-padding', '--fit-text', '--fit-dot', '--fit-hour-top', '--fit-hour-line'];

/** Pasa una letra a la hoja de estilo, que la usa en lo que haya dentro de `element`. Con null se la quita. */
function wear(element: HTMLElement, look: Look | null, step?: number): void {
  const px = (values: number[]): string => values.map((value) => `${value}px`).join(' ');
  const values: Record<string, string> = look ? {
    '--fit-size': px([look.size]), '--fit-title': px([look.size + TITLE_MORE]), '--fit-line': px([look.line]), '--fit-stretch': `${look.stretch}%`,
    '--fit-margin': px(look.margin), '--fit-padding': px(look.padding),
    '--fit-text': look.flow ? 'block' : 'flex', '--fit-title-line': look.flow ? '0' : `${look.line}px`, '--fit-dot': look.flow ? '"· "' : 'none',
    // En una hora libre muy baja, la hora va pegada a su línea y ocupa todo el alto.
    '--fit-hour-top': step === 0 ? '4px' : '0', '--fit-hour-line': step === 0 ? '16px' : `${SMALL.free}px`,
  } : {};
  for (const name of LOOK_VALUES) {
    if (look) element.style.setProperty(name, values[name]);
    else element.style.removeProperty(name);
  }
  if (step === undefined) delete element.dataset.fit;
  else element.dataset.fit = String(step);
}

/** Marca las palabras que no caben solas en su columna, para que usen la letra más angosta. */
function markWords(element: HTMLElement, look: Look | null, column: number): void {
  for (const word of element.querySelectorAll<HTMLElement>(`.${styles.word}`)) {
    const bold = word.closest('strong, b') !== null;
    const item = word.closest(`.${styles.item}`)!.classList;
    // La primera del nombre comparte su renglón con el punto.
    const width = look && innerWidth(column, look, item.contains(styles.ghost) ? GHOST_BORDERS : 0)
      - (word.matches('strong > :first-child') ? dotWidth(look, item.contains(styles.block)) : 0);
    const size = look ? look.size + (bold ? TITLE_MORE : 0) : 0;
    const narrow = look !== null && !wordFits(word.textContent!, bold, size, look.stretch, width!);
    const squeeze = narrow ? squeezeFor(word.textContent!, bold, size, width!) : 0;
    word.style.letterSpacing = squeeze ? `${-squeeze}px` : '';
    if (narrow) word.dataset.narrow = '';
    else delete word.dataset.narrow;
  }
}
