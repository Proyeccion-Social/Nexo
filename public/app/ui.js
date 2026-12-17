// Utilidades de interfaz. Todo el contenido dinámico se inserta como texto, nunca como HTML.
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
/** Pasteles de Atlas para el calendario; cada uno con su borde en tono fuerte. */
export const PALETTE = ['#CFB9FF', '#DAFFAA', '#FAE9B7', '#D7D1FF', '#ABEBC6', '#FCD5D8'];
export const BLOCK_COLOR = '#E8E8E8';
const EDGES = { '#CFB9FF': '#8751FF', '#DAFFAA': '#749944', '#FAE9B7': '#F2C94C', '#D7D1FF': '#9B8CFF', '#ABEBC6': '#25A35A', '#FCD5D8': '#F02D3A', '#E8E8E8': '#5F5F5F' };
// Colores de la paleta anterior, para horarios ya guardados.
const LEGACY = { '#3F51B5': '#CFB9FF', '#1E88E5': '#D7D1FF', '#00897B': '#ABEBC6', '#43A047': '#DAFFAA', '#F4511E': '#FCD5D8',
  '#8E24AA': '#CFB9FF', '#D81B60': '#FCD5D8', '#6D4C41': '#FAE9B7', '#FFB300': '#FAE9B7', '#546E7A': '#E8E8E8', '#9E9E9E': '#E8E8E8' };

/** Fondo, borde y texto con los que se pinta un color guardado. */
export function swatch(hex) {
  const key = String(hex ?? '').toUpperCase();
  const background = LEGACY[key] ?? (/^#[0-9A-F]{6}$/.test(key) ? key : PALETTE[0]);
  const darker = () => `#${[1, 3, 5].map((i) => Math.round(parseInt(background.slice(i, i + 2), 16) * 0.6).toString(16).padStart(2, '0')).join('')}`;
  return { background, edge: EDGES[background] ?? darker(), text: textColorFor(background) };
}

/** Texto con las coincidencias de la búsqueda resaltadas, sin distinguir tildes ni mayúsculas. */
export function highlight(text, query) {
  const value = String(text).normalize('NFC');
  const fold = (s) => Array.from(s, (c) => c.normalize('NFD')[0].toLowerCase()[0]);
  const folded = fold(value);
  const hit = new Array(folded.length).fill(false);
  for (const term of String(query).trim().split(/\s+/).filter((t) => t.length > 2).slice(0, 6)) {
    const needle = fold(term.normalize('NFC'));
    for (let at = 0; at + needle.length <= folded.length; at++) {
      if (needle.every((c, i) => folded[at + i] === c)) hit.fill(true, at, at + needle.length);
    }
  }
  const chars = Array.from(value);
  const nodes = [];
  for (let i = 0; i < chars.length;) {
    let j = i;
    while (j < chars.length && hit[j] === hit[i]) j++;
    const part = chars.slice(i, j).join('');
    nodes.push(hit[i] ? h('mark', {}, part) : part);
    i = j;
  }
  return nodes;
}

/** Crea un elemento: h('button', { class: 'x', onclick }, 'texto', otroNodo). */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

/** Texto negro o blanco según la luminancia del color de fondo. */
export function textColorFor(hex) {
  const value = /^#([0-9a-f]{6})$/i.exec(hex ?? '')?.[1] ?? 'cfb9ff';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#1a1a1a' : '#ffffff';
}

export function creditsText(credits) { return credits > 0 ? `${credits} créditos` : 'créditos sin registrar'; }

export function hours(start, end) { return `${start}:00–${end}:00`; }

export function sessionText(session) {
  const place = [session.campus?.name, session.room].filter(Boolean).join(', ');
  return `${DAYS_SHORT[session.day - 1]} ${hours(session.startHour, session.endHour)}${place ? ` · ${place}` : ''}`;
}

export function electiveBadge(type) {
  if (type === 'INTRINSECA') return h('span', { class: 'badge badge-intrinsic', title: 'Electiva intrínseca' }, 'Electiva intrínseca');
  if (type === 'EXTRINSECA') return h('span', { class: 'badge badge-extrinsic', title: 'Electiva extrínseca' }, 'Electiva extrínseca');
  return null;
}

let toastTimer;
/** Mensaje accesible (aria-live) para resultados y errores. */
export function toast(message, kind = 'info') {
  const region = document.getElementById('toast');
  clearTimeout(toastTimer);
  clear(region, h('div', { class: `toast toast-${kind}`, role: kind === 'error' ? 'alert' : 'status' }, message));
  toastTimer = setTimeout(() => clear(region), kind === 'error' ? 9000 : 4000);
}

export function errorMessage(error) {
  if (error?.code === 'SCHEDULE_CONFLICT') return `⚠ Cruce de horario: ${error.message}`;
  if (error?.code === 'CREDIT_LIMIT_EXCEEDED') return `Límite de créditos: ${error.message}`;
  if (error?.code === 'SCHEDULE_LIMIT_REACHED') return error.message;
  if (error?.status === 503) return 'El servidor no tiene base de datos configurada.';
  return error?.message ?? 'Ocurrió un error inesperado.';
}

/** Diálogo modal nativo con foco gestionado por el navegador. */
export function openDialog(title, body, { onClose } = {}) {
  const dialog = h('dialog', { class: 'dialog', 'aria-label': title },
    h('div', { class: 'dialog-head' }, h('h2', {}, title),
      h('button', { class: 'icon-button', type: 'button', 'aria-label': 'Cerrar', onclick: () => dialog.close() }, '✕')),
    body);
  dialog.addEventListener('close', () => { dialog.remove(); onClose?.(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

export function hourOptions(from, to, selected) {
  const options = [];
  for (let hour = from; hour <= to; hour++) options.push(h('option', { value: hour, selected: hour === selected }, `${hour}:00`));
  return options;
}
