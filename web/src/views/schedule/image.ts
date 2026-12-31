import type { Schedule } from '../../api/types.ts';
import { SGA } from '../../format/sga.ts';
import { calendarItems, type CalendarItem } from '../../format/items.ts';
import { swatch } from '../../format/swatch.ts';
import { DAYS, hour, hourRange } from '../../format/text.ts';
import { scheduleSlots, visibleWeek } from '../../format/week.ts';
import type { Theme } from '../../state/theme.ts';

/** Subtipo MIME de la imagen. */
export type ImageType = 'png' | 'jpeg';

const FAMILY = '"Archivo Variable"';
// La letra angosta es para los nombres con una palabra que no cabe en su columna.
const TITLE = `600 16px ${FAMILY}`;
const NARROW = `600 condensed 16px ${FAMILY}`;
const TEXT = `400 14px ${FAMILY}`;

// Medidas en píxeles: el ancho total, los márgenes alrededor de la cuadrícula y el alto mínimo de una hora.
const WIDTH = 1600;
const LEFT = 70;
const RIGHT = 20;
const TOP = 150;
const ROW = 60;
const BOTTOM = 60;
/** Espacio entre una clase y los bordes de su casilla, y entre el texto y los bordes de la clase. */
const GAP = 3;
const PAD_X = 10;
const PAD_Y = 8;
/** Diámetro del punto que va antes del nombre de una materia, y su espacio. */
const DOT = 10;
const DOT_SPACE = 6;

type Role = 'background' | 'text' | 'text-muted' | 'line';

/** Colores de un modo, leídos de tokens.css: un canvas no entiende sus variables. */
function rolesOf(mode: Theme): Record<Role, string> {
  const probe = document.createElement('span');
  probe.dataset.mode = mode;
  probe.hidden = true;
  document.body.append(probe);
  const read = (role: Role): string => {
    probe.style.color = `var(--${role})`;
    return getComputedStyle(probe).color;
  };
  const roles = { background: read('background'), text: read('text'), 'text-muted': read('text-muted'), line: read('line') };
  probe.remove();
  return roles;
}

/** Línea de texto con su letra y su alto. */
interface Line { text: string; font: string; height: number }

/** Todo lo que dice una clase, partido en las líneas que hagan falta para que quepa a lo ancho. Nunca se corta. */
function linesOf(context: CanvasRenderingContext2D, item: CalendarItem, width: number): Line[] {
  context.font = TITLE;
  const lead = item.block ? 0 : DOT + DOT_SPACE;
  const long = item.title.split(' ').some((word) => context.measureText(word).width > width - lead);
  const part = (text: string, font: string, height: number, first = 0): Line[] =>
    (text ? wrapped(context, text, font, width, first).map((line) => ({ text: line, font, height })) : []);
  return [...part(item.title, long ? NARROW : TITLE, 20, lead), ...part(item.detail, TEXT, 18), ...item.rooms.flatMap((room) => part(room, TEXT, 18)), ...part(hourRange(item), TEXT, 18)];
}

/** Parte un texto en líneas que quepan en `width`, y la primera en `lead` píxeles menos. Una palabra más ancha que la línea se parte donde alcance. */
function wrapped(context: CanvasRenderingContext2D, text: string, font: string, width: number, lead: number): string[] {
  context.font = font;
  const lines: string[] = [];
  const fits = (line: string): boolean => context.measureText(line).width <= width - (lines.length > 1 ? 0 : lead);
  // Solo el espacio normal separa líneas: el que no se parte une «Grupo» con su código.
  for (const word of text.split(' ')) {
    if (lines.length && fits(`${lines.at(-1)} ${word}`)) {
      lines[lines.length - 1] += ` ${word}`;
      continue;
    }
    lines.push('');
    for (const letter of word) {
      if (lines.at(-1) && !fits(lines.at(-1) + letter)) lines.push(letter);
      else lines[lines.length - 1] += letter;
    }
  }
  return lines;
}

const heightOf = (lines: Line[]): number => lines.reduce((sum, { height }) => sum + height, 0);

/** Dibuja el horario con los mismos días y horas que el calendario. Las horas crecen hasta que cabe todo el texto. */
export function drawSchedule(schedule: Schedule, mode: Theme): HTMLCanvasElement {
  const roles = rolesOf(mode);
  const { days, fromHour, toHour } = visibleWeek(scheduleSlots(schedule));
  const column = (WIDTH - LEFT - RIGHT) / days.length;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const items = calendarItems(schedule).map((item) => ({ item, lines: linesOf(context, item, column - 2 * GAP - 2 * PAD_X) }));
  const row = Math.max(ROW, ...items.map(({ item, lines }) => Math.ceil((heightOf(lines) + 2 * (GAP + PAD_Y)) / (item.endHour - item.startHour))));
  const end = TOP + (toHour - fromHour) * row;
  // Cambiar el tamaño borra el canvas y su letra: va antes de dibujar.
  canvas.width = WIDTH;
  canvas.height = end + BOTTOM;

  const write = (text: string, x: number, y: number, font: string, color: string, maxWidth?: number): void => {
    context.font = font;
    context.fillStyle = color;
    context.fillText(text, x, y, maxWidth);
  };
  const line = (x1: number, y1: number, x2: number, y2: number): void => {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  };

  context.fillStyle = roles.background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  write(schedule.name, 20, 52, `700 34px ${FAMILY}`, roles.text, WIDTH - 40);
  write(`Semestre ${schedule.semester.code} · ${schedule.totalCredits} de ${schedule.maxCredits} créditos`, 20, 84, `400 18px ${FAMILY}`, roles['text-muted']);

  context.strokeStyle = roles.line;
  days.forEach((day, index) => write(DAYS[day], LEFT + index * column + 10, TOP - 14, `600 18px ${FAMILY}`, roles.text));
  for (let value = fromHour; value <= toHour; value++) {
    const y = TOP + (value - fromHour) * row;
    line(LEFT, y, WIDTH - RIGHT, y);
    if (value < toHour) write(hour(value), 14, y + 18, TEXT, roles['text-muted']);
  }
  for (let index = 0; index <= days.length; index++) line(LEFT + index * column, TOP, LEFT + index * column, end);

  for (const { item, lines } of items) {
    const { background, dot, stripe, text } = swatch(item.color)[mode];
    const x = LEFT + days.indexOf(item.day) * column + GAP;
    let y = TOP + (item.startHour - fromHour) * row + GAP;
    const height = (item.endHour - item.startHour) * row - 2 * GAP;
    context.save();
    const wide = column - 2 * GAP;
    const face = new Path2D();
    face.roundRect(x, y, wide, height, 12);
    context.fillStyle = background;
    context.fill(face);
    context.clip(face);
    if (item.block) {
      // Las mismas rayas y el mismo borde punteado del calendario.
      context.strokeStyle = stripe;
      context.lineWidth = 6;
      for (let from = x - height; from < x + wide; from += 15) line(from, y + height, from + height, y);
      context.strokeStyle = dot;
      context.lineWidth = 3;
      context.setLineDash([5, 4]);
      context.stroke(face);
    } else {
      context.fillStyle = dot;
      context.beginPath();
      context.arc(x + PAD_X + DOT / 2, y + PAD_Y + DOT, DOT / 2, 0, 2 * Math.PI);
      context.fill();
    }
    y += PAD_Y;
    for (const [index, { text: words, font, height: tall }] of lines.entries()) {
      // El texto se escribe sobre su línea base, a tres cuartos de su alto. El del nombre empieza después del punto.
      write(words, x + PAD_X + (index || item.block ? 0 : DOT + DOT_SPACE), y + tall * 0.75, font, text);
      y += tall;
    }
    context.restore();
  }
  write(`Nexo no es un sistema oficial. Confirma la información en el ${SGA}.`, 20, end + 38, TEXT, roles['text-muted']);
  return canvas;
}

/** Descarga el horario como imagen, en el modo que se pida. */
export async function downloadImage(schedule: Schedule, type: ImageType, mode: Theme): Promise<void> {
  // El canvas solo usa la fuente si ya está cargada.
  await Promise.all([400, 600, 700].map((weight) => document.fonts.load(`${weight} 16px ${FAMILY}`)));
  // 0,92 es la calidad del JPG; el PNG no la usa.
  const blob = await new Promise<Blob | null>((resolve) => { drawSchedule(schedule, mode).toBlob(resolve, `image/${type}`, 0.92); });
  if (!blob) throw new Error('No se pudo crear la imagen.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${schedule.name.replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'horario'}.${type === 'png' ? 'png' : 'jpg'}`;
  link.click();
  // Se libera más tarde, para no interrumpir la descarga.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
