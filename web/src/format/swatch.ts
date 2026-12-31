import type { Block, Schedule } from '../api/types.ts';
import { scheduleSubjects } from './subjects.ts';

/** Colores que se ofrecen; las materias nuevas toman los seis primeros en orden. */
export const PALETTE = [
  { color: '#CFB9FF', name: 'Morado' }, { color: '#ABEBC6', name: 'Verde' }, { color: '#FAE9B7', name: 'Amarillo' },
  { color: '#D7D1FF', name: 'Violeta' }, { color: '#DAFFAA', name: 'Lima' }, { color: '#FCD5D8', name: 'Rosado' },
  { color: '#E8E8E8', name: 'Gris' },
];
/** Color inicial de un bloque personal. */
export const BLOCK_COLOR = '#E8E8E8';

/** Punto de cada color de la paleta en claro: el mismo tono, más oscuro. */
const DOTS: Record<string, string> = {
  '#CFB9FF': '#6C41CC', '#DAFFAA': '#749944', '#FAE9B7': '#A17E10', '#D7D1FF': '#7A68F0',
  '#ABEBC6': '#1F8E4D', '#FCD5D8': '#D9505B', '#E8E8E8': '#858585',
};
/** Fondo, punto y texto en oscuro. Se eligieron por claridad y viveza: mezclados con gris, todos se parecían. */
const DARK: Record<string, [background: string, dot: string, text: string]> = {
  '#CFB9FF': ['#703899', '#D5A6FE', '#E9E0FF'], '#ABEBC6': ['#116543', '#7ED3A7', '#D9F6E5'], '#FAE9B7': ['#815C0A', '#E3B667', '#FDF5DF'],
  '#D7D1FF': ['#3B3E9C', '#ACB8FE', '#EDEAFF'], '#DAFFAA': ['#5C771B', '#BDE07E', '#EEFFD9'], '#FCD5D8': ['#923141', '#FE9FA7', '#FEECED'],
  '#E8E8E8': ['#484848', '#BEBEBE', '#F5F5F5'],
};

/** Colores de paletas anteriores, para los horarios que ya estaban guardados. */
const EQUIVALENT: Record<string, string> = {
  '#3F51B5': '#CFB9FF', '#1E88E5': '#D7D1FF', '#00897B': '#ABEBC6', '#43A047': '#DAFFAA', '#F4511E': '#FCD5D8',
  '#8E24AA': '#CFB9FF', '#D81B60': '#FCD5D8', '#6D4C41': '#FAE9B7', '#FFB300': '#FAE9B7', '#546E7A': '#E8E8E8',
  '#9E9E9E': '#E8E8E8',
};

type Rgb = [number, number, number];

/** Cómo se pinta un elemento del calendario en un modo, con texto legible sobre su fondo. */
export interface Paint {
  background: string;
  /** Punto que va antes del nombre, y líneas que lleva el color: contrasta 3 a 1 con el fondo. */
  dot: string;
  /** Rayas de un bloque personal, sobre el fondo. */
  stripe: string;
  text: string;
}

const toRgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const toHex = (rgb: Rgb): string => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
/** Mezcla dos colores; `share` es la parte que pone `a`, de 0 a 1. */
const mix = (a: string, b: string, share: number): string => {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex(x.map((value, index) => value * share + y[index] * (1 - share)) as Rgb);
};

/** Cuánta luz da cada canal, de 0 a 1: los valores de un color guardado no son proporcionales a ella. */
const lightOf = (hex: string): number[] =>
  toRgb(hex).map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));

/** Luminancia relativa según WCAG, de 0 a 1. */
function luminance(hex: string): number {
  const [r, g, b] = lightOf(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste de WCAG entre dos colores, de 1 a 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Primer candidato que llega a ese contraste con el fondo; si ninguno llega, el último. WCAG AA pide 4,5 para texto y 3 para marcas. */
const readable = (background: string, minimum: number, candidates: string[]): string =>
  candidates.find((color) => contrast(color, background) >= minimum) ?? candidates.at(-1)!;

/** El mismo tono de `hex` con otra claridad y sin pasar de esa viveza, medidas en OKLCH. Un gris sigue siendo gris. */
function toned(hex: string, lightness: number, limit: number): string {
  const [r, g, b] = lightOf(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const [x, y] = [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  const chroma = Math.hypot(x, y);
  // Una pantalla no muestra todos los tonos con la misma viveza: se baja hasta que lo pueda mostrar.
  for (let vivid = Math.min(chroma, limit); ; vivid -= 0.005) {
    const share = chroma ? Math.max(0, vivid) / chroma : 0;
    const [long, medium, short] = [
      lightness + share * (0.3963377774 * x + 0.2158037573 * y), lightness - share * (0.1055613458 * x + 0.0638541728 * y),
      lightness - share * (0.0894841775 * x + 1.291485548 * y),
    ].map((value) => value ** 3);
    const linear = [
      4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short, -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
      -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
    ];
    if (vivid > 0 && linear.some((value) => value < 0 || value > 1)) continue;
    return toHex(linear.map((value) => Math.min(1, Math.max(0, value))).map((value) => 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055)) as Rgb);
  }
}

/**
 * Color con el que se pinta uno guardado. Los de paletas anteriores pasan a su equivalente y los elegidos con «Otro color»
 * quedan iguales. Si no es un color, el primero de la paleta.
 */
export function currentColor(saved: string): string {
  const color = saved.toUpperCase();
  return EQUIVALENT[color] ?? (/^#[0-9A-F]{6}$/.test(color) ? color : PALETTE[0].color);
}

/** Cómo se pinta un color guardado en cada modo. El color guardado no cambia. */
export function swatch(saved: string): { light: Paint; dark: Paint } {
  const color = currentColor(saved);
  const background = mix(color, '#ffffff', 0.72);
  const dot = DOTS[color] ?? readable(background, 3, [mix(color, '#000000', 0.6), mix(color, '#000000', 0.4), mix(color, '#ffffff', 0.3)]);
  const [dark, bright, text] = DARK[color] ?? [toned(color, 0.46, 0.14), toned(color, 0.82, 0.11), toned(color, 0.95, 0.03)];
  const ink = readable(background, 4.5, ['#1a1a1a', '#ffffff', '#000000']);
  // Las rayas no le quitan contraste al texto: si las del color del punto lo hacen, van hacia el otro lado.
  const stripe = readable(ink, 4.5, [mix(dot, background, 0.12), mix(ink === '#ffffff' ? '#000000' : '#ffffff', background, 0.3)]);
  return {
    light: { background, dot, stripe, text: ink },
    dark: { background: dark, dot: bright, stripe: mix('#000000', dark, 0.16), text },
  };
}

/** Tono en grados, con decimales y sin llegar a 360, y saturación y brillo de 0 a 1. Es como se elige un color con el cursor. */
export interface Hsv { hue: number; saturation: number; brightness: number }

/** Recibe «#RRGGBB». Es la inversa de `fromHsv`: ir y volver da el mismo color. */
export function toHsv(hex: string): Hsv {
  const [r, g, b] = toRgb(hex).map((value) => value / 255);
  const brightness = Math.max(r, g, b);
  const spread = brightness - Math.min(r, g, b);
  // Un gris no tiene tono: se propone el morado de Nexo, para que mover la saturación dé un color reconocible.
  if (!spread) return { hue: 258, saturation: 0, brightness };
  const sector = brightness === r ? ((g - b) / spread + 6) % 6 : brightness === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  // Sin redondear: así un color que se abre y se confirma sin tocarlo queda idéntico.
  return { hue: sector * 60, saturation: spread / brightness, brightness };
}

/** Devuelve «#RRGGBB» en mayúsculas, como lo pide la API. */
export function fromHsv({ hue, saturation, brightness }: Hsv): string {
  const channel = (offset: number): number => {
    const at = (offset + hue / 60) % 6;
    return 255 * brightness * (1 - saturation * Math.max(0, Math.min(at, 4 - at, 1)));
  };
  return toHex([channel(5), channel(3), channel(1)]).toUpperCase();
}

/** Quiénes usan ya cada color, para no repetirlo sin querer. La clave es el color en mayúsculas. */
export type UsedColors = ReadonlyMap<string, readonly string[]>;

/** Una actividad con varios días cuenta una sola vez. */
export function usedColors(schedule: Pick<Schedule, 'entries' | 'ungrouped' | 'blocks'>): UsedColors {
  const used = new Map<string, string[]>();
  const users = [...scheduleSubjects(schedule).map(({ color, subject }) => [color, subject.name]), ...schedule.blocks.map(({ color, label }) => [color, label])];
  for (const [color, user] of users) {
    const known = used.get(color.toUpperCase()) ?? [];
    if (!known.includes(user)) used.set(color.toUpperCase(), [...known, user]);
  }
  return used;
}

/** Primer color de la paleta que el horario no usa. Cuando ya están los seis, los va repitiendo. */
export function suggestedColor({ entries, ungrouped, blocks }: Pick<Schedule, 'entries' | 'ungrouped' | 'blocks'>): string {
  const subjects: Pick<Block, 'color'>[] = [...entries, ...ungrouped];
  const used = new Set([...subjects, ...blocks].map(({ color }) => color.toUpperCase()));
  const colors = PALETTE.slice(0, 6).map(({ color }) => color);
  return colors.find((color) => !used.has(color)) ?? colors[subjects.length % colors.length];
}
