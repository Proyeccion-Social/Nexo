// Grilla semanal de 7 días (RF-50). Solo los bloques manuales son arrastrables (RF-36).
import { DAYS, DAYS_SHORT, h, hours, swatch } from './ui.js';

export const ROW_HEIGHT = 44;
const LABEL_WIDTH = 56;
const HEADER_HEIGHT = 36;

/** Rango de horas visible: 6–22 ampliado si alguna sesión lo excede. */
export function hourRange(model) {
  let min = 6;
  let max = 22;
  for (const entry of model.entries) for (const s of entry.group.sessions) { min = Math.min(min, s.startHour); max = Math.max(max, s.endHour); }
  for (const b of model.blocks) { min = Math.min(min, b.startHour); max = Math.max(max, b.endHour); }
  return { min, max };
}

/** Elementos posicionables de la grilla a partir del modelo del horario. */
export function gridItems(model) {
  const items = [];
  for (const entry of model.entries) {
    for (const session of entry.group.sessions) {
      items.push({ kind: 'group', entry, day: session.day, startHour: session.startHour, endHour: session.endHour,
        color: entry.color, title: entry.subject.name, subtitle: `Grupo ${entry.group.code}`,
        detail: [session.campus?.name, session.room].filter(Boolean).join(' · ') });
    }
  }
  for (const block of model.blocks) {
    items.push({ kind: 'block', block, day: block.day, startHour: block.startHour, endHour: block.endHour,
      color: block.color, title: block.label, subtitle: 'Bloque personal', detail: '' });
  }
  return items;
}

export function renderGrid(model, handlers = {}) {
  const { min, max } = hourRange(model);
  const rows = max - min;
  const grid = h('div', {
    class: 'week-grid', role: 'grid', 'aria-label': `Horario semanal ${model.name ?? ''}`,
    style: { gridTemplateRows: `${HEADER_HEIGHT}px repeat(${rows}, ${ROW_HEIGHT}px)`,
      gridTemplateColumns: `${LABEL_WIDTH}px repeat(7, minmax(84px, 1fr))` },
  });
  grid.style.setProperty('--print-rows', String(rows));
  grid.append(h('div', { class: 'grid-corner', 'aria-hidden': 'true' }));
  DAYS.forEach((day, index) => grid.append(h('div', { class: 'grid-day', role: 'columnheader',
    style: { gridColumn: index + 2, gridRow: 1 } }, h('span', { class: 'long' }, day), h('span', { class: 'short' }, DAYS_SHORT[index]))));
  for (let hour = min; hour < max; hour++) {
    const row = hour - min + 2;
    grid.append(h('div', { class: 'grid-hour', style: { gridColumn: 1, gridRow: row } }, `${hour}:00`));
    for (let day = 1; day <= 7; day++) {
      const cell = h('div', { class: 'grid-cell', style: { gridColumn: day + 1, gridRow: row }, dataset: { day, hour } });
      if (!model.readOnly && handlers.onCellClick) {
        cell.classList.add('clickable');
        cell.title = `Agregar bloque personal el ${DAYS[day - 1].toLowerCase()} a las ${hour}:00`;
        cell.addEventListener('dblclick', () => handlers.onCellClick(day, hour));
      }
      grid.append(cell);
    }
  }
  for (const item of gridItems(model)) grid.append(renderItem(item, model, grid, { min, max }, handlers));
  return grid;
}

function renderItem(item, model, grid, range, handlers) {
  const movable = item.kind === 'block' && !model.readOnly && Boolean(handlers.onBlockMove);
  const paint = swatch(item.color);
  const el = h('button', {
    type: 'button',
    class: `grid-item grid-item-${item.kind}${movable ? ' movable' : ''}`,
    style: { gridColumn: item.day + 1, gridRow: `${item.startHour - range.min + 2} / span ${item.endHour - item.startHour}`,
      background: paint.background, color: paint.text, borderLeftColor: paint.edge },
    'aria-label': `${item.title}, ${item.subtitle}, ${DAYS[item.day - 1]} ${hours(item.startHour, item.endHour)}${item.detail ? `, ${item.detail}` : ''}`,
  },
  h('strong', {}, item.title),
  h('span', {}, `${hours(item.startHour, item.endHour)} · ${item.subtitle}`),
  item.detail ? h('span', { class: 'grid-item-detail' }, item.detail) : null);
  el.addEventListener('click', () => {
    if (el.dataset.dragged === '1') { el.dataset.dragged = ''; return; }
    if (item.kind === 'group') handlers.onEntryOpen?.(item.entry);
    else handlers.onBlockOpen?.(item.block);
  });
  if (movable) enableDrag(el, item, grid, range, handlers.onBlockMove);
  return el;
}

/** Arrastre con Pointer Events; la API valida el destino y la interfaz se re-renderiza. */
function enableDrag(el, item, grid, range, onMove) {
  let start = null;
  el.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY, moved: false };
    el.setPointerCapture(event.pointerId);
  });
  el.addEventListener('pointermove', (event) => {
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 6) return;
    start.moved = true;
    el.classList.add('dragging');
    el.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const finish = (event) => {
    if (!start) return;
    const { moved } = start;
    start = null;
    // Posición final medida antes de quitar la traslación visual.
    const top = el.getBoundingClientRect().top;
    el.classList.remove('dragging');
    el.style.transform = '';
    if (!moved) return;
    el.dataset.dragged = '1';
    const rect = grid.getBoundingClientRect();
    const columnWidth = (rect.width - LABEL_WIDTH) / 7;
    const length = item.endHour - item.startHour;
    const day = Math.min(7, Math.max(1, Math.floor((event.clientX - rect.left - LABEL_WIDTH) / columnWidth) + 1));
    const offset = Math.round((top - rect.top - HEADER_HEIGHT) / ROW_HEIGHT);
    const startHour = Math.min(range.max - length, Math.max(range.min, range.min + offset));
    if (day !== item.day || startHour !== item.startHour) onMove(item.block, day, startHour, startHour + length);
  };
  el.addEventListener('pointerup', finish);
  el.addEventListener('pointercancel', () => { start = null; el.classList.remove('dragging'); el.style.transform = ''; });
}
