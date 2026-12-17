// Exportación del horario: PNG dibujado en canvas y PDF/impresión con window.print (RF-42, RF-43).
import { DAYS } from './ui.js';
import { gridItems, hourRange } from './grid.js';
import { swatch } from './ui.js';

const FONT = '"Open Sauce Two", system-ui, sans-serif';
const W = 1600;
const LABEL = 70;
const HEAD = 110;
const DAY_HEAD = 40;
const ROW = 52;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
    else { if (line) lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/.{0,2}$/, '')}…`;
  }
  return lines;
}

/** Dibuja el horario en un canvas independiente del tema de la página. */
export function drawSchedule(model) {
  const { min, max } = hourRange(model);
  const height = HEAD + DAY_HEAD + (max - min) * ROW + 60;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const col = (W - LABEL - 20) / 7;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, height);
  ctx.fillStyle = '#1a1a1a';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(model.name || 'Mi horario', 20, 50);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = '#5f5f5f';
  ctx.fillText(`Semestre ${model.semester?.code ?? ''} · ${model.totalCredits} de ${model.maxCredits} créditos · Generado con Nexo (no oficial)`, 20, 86);

  ctx.font = `700 18px ${FONT}`;
  DAYS.forEach((day, i) => {
    ctx.fillStyle = '#F3EDFF';
    ctx.fillRect(LABEL + i * col, HEAD, col, DAY_HEAD);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillText(day, LABEL + i * col + 10, HEAD + 26);
  });
  ctx.font = `15px ${FONT}`;
  for (let hour = min; hour <= max; hour++) {
    const y = HEAD + DAY_HEAD + (hour - min) * ROW;
    ctx.strokeStyle = '#E8E8E8';
    ctx.beginPath();
    ctx.moveTo(LABEL, y);
    ctx.lineTo(LABEL + 7 * col, y);
    ctx.stroke();
    if (hour < max) { ctx.fillStyle = '#555555'; ctx.fillText(`${hour}:00`, 12, y + 18); }
  }
  for (let i = 0; i <= 7; i++) {
    ctx.beginPath();
    ctx.moveTo(LABEL + i * col, HEAD);
    ctx.lineTo(LABEL + i * col, HEAD + DAY_HEAD + (max - min) * ROW);
    ctx.stroke();
  }
  for (const item of gridItems(model)) {
    const x = LABEL + (item.day - 1) * col + 3;
    const y = HEAD + DAY_HEAD + (item.startHour - min) * ROW + 3;
    const hgt = (item.endHour - item.startHour) * ROW - 6;
    const paint = swatch(item.color);
    ctx.fillStyle = paint.background;
    roundRect(ctx, x, y, col - 6, hgt, 10);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = paint.edge;
    ctx.fillRect(x, y, 4, hgt);
    ctx.restore();
    ctx.fillStyle = paint.text;
    ctx.font = `600 15px ${FONT}`;
    const maxLines = Math.max(1, Math.floor((hgt - 8) / 19) - 1);
    const lines = wrap(ctx, item.title, col - 20, maxLines);
    lines.forEach((line, i) => ctx.fillText(line, x + 8, y + 20 + i * 18));
    ctx.font = `13px ${FONT}`;
    if (hgt > 40) ctx.fillText(`${item.startHour}:00–${item.endHour}:00 ${item.subtitle}`.slice(0, 40), x + 8, y + 22 + lines.length * 18);
  }
  ctx.fillStyle = '#666666';
  ctx.font = `14px ${FONT}`;
  ctx.fillText('Nexo no es un sistema oficial de la universidad. Verifica la información en el SGA.', 20, height - 20);
  return canvas;
}

export async function exportPng(model) {
  // El canvas solo usa la fuente si ya está cargada.
  await Promise.all(['400', '600', '700'].map((weight) => document.fonts.load(`${weight} 16px ${FONT}`))).catch(() => {});
  const canvas = drawSchedule(model);
  return new Promise((resolve) => canvas.toBlob((blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${(model.name || 'horario').replace(/[^\p{L}\p{N}_-]+/gu, '_')}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    resolve(blob);
  }, 'image/png'));
}

/** PDF e impresión usan la hoja de estilos de impresión (carta horizontal). */
export function printSchedule() {
  document.body.classList.add('printing-schedule');
  const done = () => { document.body.classList.remove('printing-schedule'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}
