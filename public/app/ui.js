// Utilidades de interfaz. Todo el contenido dinámico se inserta como texto, nunca como HTML.
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const PALETTE = ['#3F51B5', '#1E88E5', '#00897B', '#43A047', '#F4511E', '#8E24AA', '#D81B60', '#6D4C41', '#FFB300', '#546E7A'];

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
  const value = /^#([0-9a-f]{6})$/i.exec(hex ?? '')?.[1] ?? '3f51b5';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff';
}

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
  if (error?.code === 'SCHEDULE_CONFLICT') return `Cruce de horario: ${error.message}`;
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
