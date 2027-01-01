import type { ItemText } from '../../format/items.ts';

/** Anchos de letra del calendario, en porcentaje, con su nombre: un canvas no entiende los porcentajes. */
const STRETCHES = { 87.5: 'semi-condensed', 75: 'condensed', 62.5: 'extra-condensed' };
export type Stretch = keyof typeof STRETCHES;
/** La más angosta. Es para las palabras que no caben solas en su columna. */
export const NARROWEST: Stretch = 62.5;

/** Letra y márgenes de lo que se dibuja en el calendario, en píxeles. */
export interface Look {
  /** Letra del texto. El nombre va medio píxel más grande. */
  size: number;
  /** Alto de un renglón. */
  line: number;
  stretch: Stretch;
  /** El nombre, el grupo y el salón van seguidos en un párrafo, y no cada uno en su línea. */
  flow: boolean;
  /** Espacio alrededor, arriba y abajo, y a los lados. */
  margin: [vertical: number, side: number];
  padding: [top: number, right: number, bottom: number, left: number];
}

/**
 * Las letras que se prueban, de la más grande a la más pequeña (D196). Las tres primeras ponen cada cosa en su línea; las
 * demás, todo seguido y con letra angosta.
 *
 * @param column ancho de la columna de un día, en píxeles.
 * @param smallest letra mínima que la persona fijó en su navegador, que no deja usar otra más pequeña.
 */
export function looksFor(column: number, smallest: number): Look[] {
  const stretch: Stretch = column >= 140 ? 87.5 : column >= 95 ? 75 : 62.5;
  // A la derecha, menos: ahí solo llega un renglón lleno, y con el punto un nombre cabría peor que antes y la letra bajaría.
  const [side, left, right] = column >= 120 ? [2, 5, 3] : [1, 4, 4];
  // Lo que se baja de un renglón a otro. Si la letra no puede ser tan pequeña como se pide, los renglones se acercan sin montarse.
  const lineOf = (asked: number): number => Math.max(Math.round(asked * 2.34), Math.ceil(Math.max(asked, smallest) * 2.2)) / 2;
  const small = (asked: number, flow: boolean): Look => ({
    size: Math.max(asked, smallest), flow, line: lineOf(asked), stretch: flow && stretch > 75 ? 75 : stretch, margin: [1, side], padding: [2, right, 2, left],
  });
  return [
    { size: Math.max(13, smallest), flow: false, line: Math.max(16, lineOf(13)), stretch, margin: [2, side], padding: [3, right, 4, left] },
    small(12.5, false), small(12, false),
    ...[12, 11.5, 11, 10.5, 10, 9.5, 9].map((size) => small(size, true)),
  ];
}
/** Lugar en esa lista de la primera letra con todo seguido. */
export const FIRST_FLOW = 3;
/** Lugar de la de 10,5 px: con ella se calcula el lugar que se le guarda a una vista previa (D197). */
export const RESERVED = 6;

/** Lo que ocupa el punto que va antes del nombre, con su espacio, por cada píxel de la letra del nombre. */
const DOT = 0.95;
/** Cuánto más grande va el nombre. */
export const TITLE_MORE = 0.5;
/** El de `.item strong` en la hoja de estilo. */
const BOLD = 650;
/** Tamaño al que se mide cada palabra. Los demás salen de este por regla de tres. Con 100 da lo mismo y tarda el doble. */
const MEASURED = 20;

const widths = new Map<string, number>();
let canvas: CanvasRenderingContext2D | null = null;

/** Ancho de una palabra con letra de un píxel. Se mide una sola vez. */
function widthOf(word: string, bold: boolean, stretch: Stretch): number {
  const key = `${bold ? 'b' : 'n'}${stretch} ${word}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  if (!canvas) {
    canvas = document.createElement('canvas').getContext('2d')!;
    // Lo medido antes de que cargue la letra es de otra.
    document.fonts.addEventListener('loadingdone', () => widths.clear());
  }
  canvas.font = `${bold ? BOLD : 400} ${STRETCHES[stretch]} ${MEASURED}px "Archivo Variable"`;
  const width = canvas.measureText(word).width / MEASURED;
  widths.set(key, width);
  return width;
}

/** Texto seguido, con su letra. `lead` es lo que ocupa el punto antes de la primera palabra. */
interface Run { text: string; bold: boolean; size: number; lead?: number }

/** Si la palabra cabe sola con el ancho de letra del cuadro. Si no, usa la más angosta (D198). */
export const wordFits = (word: string, bold: boolean, size: number, stretch: Stretch, width: number): boolean =>
  widthOf(word, bold, stretch) * size <= width;

/** Lo más que se juntan las letras de una palabra, por cada píxel de su letra. */
const SQUEEZE = 0.06;

/**
 * Cuánto juntar cada letra, en píxeles, para que una palabra que por muy poco no cabe ni con la letra más angosta no se parta
 * por cualquier parte, como «INFORMATICA 503». Cero si ya cabe o si le falta demasiado.
 */
export function squeezeFor(word: string, bold: boolean, size: number, width: number): number {
  // Medio píxel cubre el redondeo del navegador.
  const over = widthOf(word, bold, NARROWEST) * size - width + 0.5;
  const each = over / word.length;
  return each > 0 && each <= SQUEEZE * size ? each : 0;
}

/** Renglones que ocupa un texto, contados como lo hace el navegador: por palabras, y por letras las que no caben solas. */
function linesOf(runs: Run[], width: number, stretch: Stretch): number {
  let lines = 1;
  let used = 0;
  for (const { text, bold, size, lead = 0 } of runs) {
    const space = widthOf(' ', bold, stretch) * size;
    used += lead;
    for (const [index, word] of text.split(' ').entries()) {
      const first = index === 0 ? lead : 0;
      let long = widthOf(word, bold, stretch) * size;
      if (first + long > width) long = widthOf(word, bold, NARROWEST) * size;
      // Media décima cubre el redondeo del navegador. La primera ya se comparó así al elegir su letra.
      if (used > 0 && (first ? first + long > width : used + space + long > width - 0.05)) {
        lines++;
        used = 0;
      }
      if (long > width) {
        lines += Math.ceil(long / width) - 1;
        used = width;
      } else {
        used += (used > 0 && !first ? space : 0) + long;
      }
    }
  }
  return lines;
}

/** Lo que ocupa el punto de una materia antes de su nombre. Un bloque personal no lleva. */
export const dotWidth = (look: Look, block: boolean): number => (block ? 0 : DOT * (look.size + TITLE_MORE));
/** Ancho que le queda al texto dentro de una columna. `borders` son los dos de los lados. */
export const innerWidth = (column: number, { margin, padding }: Look, borders: number): number => column - 2 * margin[1] - padding[1] - padding[3] - borders;

/**
 * Alto que necesita una clase para leerse completa en una columna de ese ancho, con sus márgenes.
 *
 * @param borders lo que ocupan sus dos bordes, a lo alto o a lo ancho. Solo los tiene una vista previa.
 * @param block si es un bloque personal, que no lleva punto.
 */
export function heightFor({ title, detail, rooms, note }: ItemText & { note?: string }, column: number, look: Look, borders: number, block: boolean): number {
  const { size, line, stretch, flow, margin, padding } = look;
  const width = innerWidth(column, look, borders);
  const runs: Run[] = [
    { text: title, bold: true, size: size + TITLE_MORE, lead: dotWidth(look, block) },
    ...[detail, ...rooms.map((room) => (flow && rooms.length > 1 ? `· ${room}` : room))].filter(Boolean).map((text) => ({ text, bold: false, size })),
    ...(note ? [{ text: note, bold: true, size }] : []),
  ];
  const lines = flow ? linesOf(runs, width, stretch) : runs.reduce((sum, run) => sum + linesOf([run], width, stretch), 0);
  return lines * line + padding[0] + padding[2] + 2 * margin[0] + borders;
}
