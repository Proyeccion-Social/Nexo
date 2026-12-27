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

/** Borde de cada color de la paleta: el mismo tono, más oscuro. */
const EDGES: Record<string, string> = {
  '#CFB9FF': '#6C41CC', '#DAFFAA': '#749944', '#FAE9B7': '#B08A12', '#D7D1FF': '#7A68F0',
  '#ABEBC6': '#25A35A', '#FCD5D8': '#D9505B', '#E8E8E8': '#8F8F8F',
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
  edge: string;
  text: string;
}

const toRgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const toHex = (rgb: Rgb): string => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
/** Mezcla dos colores; `share` es la parte que pone `a`, de 0 a 1. */
const mix = (a: string, b: string, share: number): string => {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex(x.map((value, index) => value * share + y[index] * (1 - share)) as Rgb);
};

/** Luminancia relativa según WCAG, de 0 a 1. */
function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste de WCAG entre dos colores, de 1 a 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Primer candidato que llega a 4,5:1, el contraste mínimo de WCAG AA para texto; si ninguno llega, el último.
 */
const readable = (background: string, candidates: string[]): string =>
  candidates.find((text) => contrast(text, background) >= 4.5) ?? candidates.at(-1)!;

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
  const background = currentColor(saved);
  const edge = EDGES[background] ?? mix(background, '#000000', 0.6);
  const darkBackground = mix(edge, '#1a1a1a', 0.3);
  return {
    light: { background, edge, text: readable(background, ['#1a1a1a', '#ffffff', '#000000']) },
    dark: { background: darkBackground, edge: EDGES[background] ?? mix(background, '#ffffff', 0.7),
      text: readable(darkBackground, [mix(background, '#ffffff', 0.45), '#ffffff']) },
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
