import type { Schedule } from '../../api/types.ts';
import { calendarItems } from '../../format/items.ts';
import { swatch } from '../../format/swatch.ts';
import { DAYS, hour, hourRange } from '../../format/text.ts';
import { scheduleSlots, visibleWeek } from '../../format/week.ts';

/** Subtipo MIME de la imagen. */
export type ImageType = 'png' | 'jpeg';

const FONT = '"Geist Variable"';
// Medidas en píxeles: el ancho total, los márgenes alrededor de la cuadrícula y el alto de una hora.
const WIDTH = 1600;
const LEFT = 70;
const RIGHT = 20;
const TOP = 150;
const ROW = 60;
const BOTTOM = 60;

/** Dibuja el horario siempre en claro, con los mismos días y horas que el calendario. */
export function drawSchedule(schedule: Schedule): HTMLCanvasElement {
  const { days, fromHour, toHour } = visibleWeek(scheduleSlots(schedule));
  const column = (WIDTH - LEFT - RIGHT) / days.length;
  const end = TOP + (toHour - fromHour) * ROW;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = end + BOTTOM;
  const context = canvas.getContext('2d')!;
  const write = (text: string, x: number, y: number, size: number, weight = 400, color = '#1a1a1a', maxWidth?: number): void => {
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.fillText(text, x, y, maxWidth);
  };
  const line = (x1: number, y1: number, x2: number, y2: number): void => {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  };

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  write(schedule.name, 20, 52, 34, 700, '#1a1a1a', WIDTH - 40);
  write(`Semestre ${schedule.semester.code} · ${schedule.totalCredits} de ${schedule.maxCredits} créditos`, 20, 84, 18, 400, '#5f5f5f');

  context.strokeStyle = '#e8e8e8';
  days.forEach((day, index) => write(DAYS[day], LEFT + index * column + 10, TOP - 14, 18, 600));
  for (let value = fromHour; value <= toHour; value++) {
    const y = TOP + (value - fromHour) * ROW;
    line(LEFT, y, WIDTH - RIGHT, y);
    if (value < toHour) write(hour(value), 14, y + 18, 14, 400, '#5f5f5f');
  }
  for (let index = 0; index <= days.length; index++) line(LEFT + index * column, TOP, LEFT + index * column, end);

  for (const item of calendarItems(schedule)) {
    const { background, edge, text } = swatch(item.color).light;
    const x = LEFT + days.indexOf(item.day) * column + 3;
    const y = TOP + (item.startHour - fromHour) * ROW + 3;
    const width = column - 6;
    const height = (item.endHour - item.startHour) * ROW - 6;
    context.save();
    context.beginPath();
    context.roundRect(x, y, width, height, 8);
    context.clip();
    context.fillStyle = background;
    context.fillRect(x, y, width, height);
    context.fillStyle = edge;
    context.fillRect(x, y, 5, height);
    // El nombre primero; después el grupo, el lugar y las horas mientras quede espacio.
    context.font = `600 16px ${FONT}`;
    const room = Math.floor((height - 8) / 20);
    const title = wrapped(context, item.title, width - 24, Math.max(1, room - 1));
    title.forEach((words, index) => write(words, x + 14, y + 22 + index * 20, 16, 600, text));
    context.font = `400 14px ${FONT}`;
    const place = item.place ? wrapped(context, item.place, width - 24, Math.max(1, room - title.length - 2)) : [];
    [item.detail, ...place, hourRange(item)].slice(0, room - title.length)
      .forEach((words, index) => write(words, x + 14, y + 22 + (title.length + index) * 20, 14, 400, text));
    context.restore();
  }
  write('Nexo no es un sistema oficial. Confirma la información en el SGA.', 20, end + 38, 14, 400, '#5f5f5f');
  return canvas;
}

/** Parte un texto en líneas que quepan en `width`. Si pasan de `maxLines`, corta la última con «…». */
function wrapped(context: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const candidate = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && context.measureText(candidate).width <= width) lines[lines.length - 1] = candidate;
    else lines.push(word);
  }
  const shown = lines.slice(0, maxLines);
  const cut = lines.length > maxLines;
  let last = shown[shown.length - 1];
  if (cut || context.measureText(last).width > width) {
    while (last && context.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    shown[shown.length - 1] = `${last.trimEnd()}…`;
  }
  return shown;
}

/** Descarga el horario como imagen. */
export async function downloadImage(schedule: Schedule, type: ImageType): Promise<void> {
  // El canvas solo usa la fuente si ya está cargada.
  await Promise.all([400, 600, 700].map((weight) => document.fonts.load(`${weight} 16px ${FONT}`)));
  // 0,92 es la calidad del JPG; el PNG no la usa.
  const blob = await new Promise<Blob | null>((resolve) => drawSchedule(schedule).toBlob(resolve, `image/${type}`, 0.92));
  if (!blob) throw new Error('No se pudo crear la imagen.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${schedule.name.replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'horario'}.${type === 'png' ? 'png' : 'jpg'}`;
  link.click();
  // Se libera más tarde, para no interrumpir la descarga.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
