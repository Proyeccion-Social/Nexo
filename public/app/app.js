// Interfaz navegable del planeador de Nexo (R027, R028). Sin framework ni build.
import { api, handleUnauthorized, session } from './api.js';
import { renderGrid } from './grid.js';
import { exportPng, printSchedule } from './export.js';
import { renderAdmin } from './admin.js';
import {
  BLOCK_COLOR, clear, creditsText, DAYS, electiveBadge, errorMessage, field, h, highlight, hourOptions, hours, openDialog, PALETTE, sessionText, swatch, toast,
} from './ui.js';

const GUEST_KEY = 'nexo.guest';
const CURRENT_KEY = 'nexo.currentSchedule';
const THEME_KEY = 'nexo.theme';
const MAX_SCHEDULES = 5;

const state = {
  user: null,
  semesters: [],
  campuses: [],
  plans: [],
  activeSemester: null,
  myPlan: null,
  progress: null,
  schedules: [],
  model: null,
  search: { q: '', campusId: '', studyPlanId: '', results: [], loading: false },
};

const main = () => document.getElementById('main');

// ───────────────────────── Tema (RF-51) ─────────────────────────
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const button = document.getElementById('theme-toggle');
  button.setAttribute('aria-pressed', String(theme === 'dark'));
  button.textContent = theme === 'dark' ? '☀ Modo claro' : '☾ Modo oscuro';
}
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved ?? 'light');
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  });
}

// ───────────────────────── Sesión ─────────────────────────
async function loadSession() {
  state.user = null;
  state.myPlan = null;
  state.progress = null;
  if (!session.token) return;
  try {
    state.user = await api.me();
    [state.myPlan, state.progress] = await Promise.all([api.myPlan(), api.progress()]);
  } catch {
    session.token = null;
    state.user = null;
  }
}

function renderSessionArea() {
  const area = document.getElementById('session-area');
  document.getElementById('nav-admin').hidden = state.user?.role !== 'ADMINISTRADOR';
  if (state.user) {
    clear(area, h('span', { class: 'user-chip', title: state.user.email }, state.user.nickname),
      h('button', { class: 'button ghost', type: 'button', onclick: logout }, 'Salir'));
  } else {
    clear(area, h('button', { class: 'button primary', type: 'button', onclick: () => openAuth('login') }, 'Ingresar'),
      h('button', { class: 'button cta', type: 'button', onclick: () => openAuth('register') }, 'Crear cuenta'));
  }
}

async function logout() {
  session.token = null;
  await loadSession();
  renderSessionArea();
  toast('Sesión cerrada. Sigues en modo invitado.');
  route();
}

handleUnauthorized(async () => {
  state.user = null;
  renderSessionArea();
  toast('Tu sesión venció. Ingresa de nuevo.', 'error');
});

const TERMS = [
  'Nexo es una herramienta estudiantil gratuita y no es un sistema oficial de la universidad.',
  'La información de la oferta puede contener errores u omisiones: verifica siempre en el SGA oficial antes de inscribirte.',
  'Tus datos (correo institucional, apodo, código y horarios) se usan solo para el funcionamiento de la plataforma; puedes solicitar su eliminación conforme a la Ley 1581 de 2012.',
  'No se permiten espacios de opinión o debate político dentro de la plataforma.',
];

function openAuth(mode = 'login') {
  const body = h('div', { class: 'auth' });
  const dialog = openDialog(mode === 'login' ? 'Ingresar' : 'Crear cuenta', body);
  const status = h('p', { class: 'form-error', role: 'alert' });
  const switcher = (target, text) => h('button', { type: 'button', class: 'link-button',
    onclick: () => { dialog.close(); openAuth(target); } }, text);

  if (mode === 'login') {
    const email = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username', placeholder: 'usuario@udistrital.edu.co' });
    const password = h('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password' });
    const form = h('form', { class: 'form', onsubmit: async (event) => {
      event.preventDefault();
      status.textContent = '';
      try {
        const { accessToken } = await api.login(email.value.trim(), password.value);
        session.token = accessToken;
        await afterLogin(dialog);
      } catch (error) { status.textContent = errorMessage(error); }
    } }, field('Correo institucional', email), field('Contraseña', password), status,
    h('button', { class: 'button primary', type: 'submit' }, 'Ingresar'),
    h('p', {}, '¿No tienes cuenta? ', switcher('register', 'Regístrate')));
    clear(body, form);
    email.focus();
    return;
  }

  const email = h('input', { type: 'email', required: true, autocomplete: 'username', placeholder: 'usuario@udistrital.edu.co' });
  const nickname = h('input', { required: true, minlength: 3, maxlength: 30, pattern: '[A-Za-z][A-Za-z0-9_]{2,29}', autocomplete: 'nickname' });
  const studentCode = h('input', { required: true, inputmode: 'numeric', pattern: '\\d{11}', maxlength: 11 });
  const password = h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' });
  const accept = h('input', { type: 'checkbox', required: true });
  const form = h('form', { class: 'form', onsubmit: async (event) => {
    event.preventDefault();
    status.textContent = '';
    try {
      await api.register({ email: email.value.trim(), nickname: nickname.value.trim(), studentCode: studentCode.value.trim(), password: password.value });
      const { accessToken } = await api.login(email.value.trim(), password.value);
      session.token = accessToken;
      await afterLogin(dialog);
      toast('Cuenta creada. ¡Bienvenido a Nexo!', 'success');
    } catch (error) { status.textContent = errorMessage(error); }
  } },
  field('Correo institucional', email, 'Solo correos @udistrital.edu.co.'),
  field('Apodo', nickname, 'Empieza con una letra; 3 a 30 letras, números o _.'),
  field('Código estudiantil', studentCode, '11 dígitos.'),
  field('Contraseña', password, 'Mínimo 8 caracteres.'),
  h('details', { class: 'terms', open: true }, h('summary', {}, 'Términos y condiciones de uso'), h('ul', {}, TERMS.map((t) => h('li', {}, t)))),
  h('label', { class: 'check' }, accept, ' Acepto los términos y condiciones'),
  status,
  h('button', { class: 'button primary', type: 'submit' }, 'Crear cuenta'),
  h('p', {}, '¿Ya tienes cuenta? ', switcher('login', 'Ingresa')));
  clear(body, form);
  email.focus();
}

async function afterLogin(dialog) {
  await loadSession();
  renderSessionArea();
  dialog.close();
  await refreshSchedules();
  if (state.search.studyPlanId === '' && state.myPlan?.studyPlan) state.search.studyPlanId = String(state.myPlan.studyPlan.id);
  route();
}

// ───────────────────────── Datos ─────────────────────────
async function loadCatalog() {
  [state.semesters, state.campuses, state.plans] = await Promise.all([api.semesters(), api.campuses(), api.studyPlans()]);
  state.activeSemester = state.semesters.find((s) => s.active) ?? null;
}

/** Tras una carga o un cambio de semestre activo. */
async function reloadOffer() {
  await loadCatalog();
  await refreshSchedules();
}

async function refreshSchedules() {
  state.schedules = state.user ? await api.schedules() : [];
}

function activeSchedules() {
  return state.schedules.filter((s) => !s.readOnly);
}

function guestData() {
  try {
    const data = JSON.parse(localStorage.getItem(GUEST_KEY));
    if (data && data.semesterId === state.activeSemester?.id) return data;
  } catch { /* datos corruptos: se reinicia */ }
  return { semesterId: state.activeSemester?.id, notes: '', entries: [], blocks: [], nextId: 1 };
}

function saveGuest(data) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(data));
}

function guestModel(data = guestData()) {
  return {
    id: 'guest', guest: true, name: 'Horario de invitado', notes: data.notes, semester: state.activeSemester,
    readOnly: false, maxCredits: 21, totalCredits: data.entries.reduce((sum, e) => sum + e.subject.credits, 0),
    entries: data.entries, blocks: data.blocks,
  };
}

async function loadCurrentModel() {
  if (!state.user) { state.model = guestModel(); return; }
  const current = activeSchedules();
  if (current.length === 0) { state.model = null; return; }
  const saved = Number(localStorage.getItem(CURRENT_KEY));
  const id = current.some((s) => s.id === saved) ? saved : current[0].id;
  state.model = await api.schedule(id);
  localStorage.setItem(CURRENT_KEY, String(id));
}

function nextColor(model) {
  const used = new Set([...model.entries.map((e) => e.color), ...model.blocks.map((b) => b.color)].map((c) => c.toUpperCase()));
  return PALETTE.find((c) => !used.has(c)) ?? PALETTE[model.entries.length % PALETTE.length];
}

/** Valida un estado de invitado con las reglas del servidor (RF-44) y lanza si es inválido. */
async function validateGuest(data) {
  const result = await api.validate(data.entries.map((e) => e.groupId),
    data.blocks.map(({ label, day, startHour, endHour }) => ({ label, day, startHour, endHour })));
  if (!result.valid) {
    const [first] = result.violations;
    throw Object.assign(new Error(first.message), { code: first.code });
  }
}

// Operaciones del planeador: servidor si hay sesión, navegador si es invitado.
const ops = {
  async addGroup(subject, group) {
    const model = state.model;
    const color = nextColor(model);
    if (model.guest) {
      const data = guestData();
      const candidate = { ...data, entries: [...data.entries, { groupId: group.id, color, subject, group }] };
      await validateGuest(candidate);
      saveGuest(candidate);
      return guestModel(candidate);
    }
    return api.addGroup(model.id, group.id, color);
  },
  async recolorGroup(groupId, color) {
    if (state.model.guest) {
      const data = guestData();
      data.entries = data.entries.map((e) => (e.groupId === groupId ? { ...e, color } : e));
      saveGuest(data);
      return guestModel(data);
    }
    return api.updateGroup(state.model.id, groupId, color);
  },
  async removeGroup(groupId) {
    if (state.model.guest) {
      const data = guestData();
      data.entries = data.entries.filter((e) => e.groupId !== groupId);
      saveGuest(data);
      return guestModel(data);
    }
    return api.removeGroup(state.model.id, groupId);
  },
  async addBlock(block) {
    if (state.model.guest) {
      const data = guestData();
      const candidate = { ...data, blocks: [...data.blocks, { ...block, id: data.nextId }], nextId: data.nextId + 1 };
      await validateGuest(candidate);
      saveGuest(candidate);
      return guestModel(candidate);
    }
    return api.addBlock(state.model.id, block);
  },
  async updateBlock(blockId, patch) {
    if (state.model.guest) {
      const data = guestData();
      const candidate = { ...data, blocks: data.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)) };
      await validateGuest(candidate);
      saveGuest(candidate);
      return guestModel(candidate);
    }
    return api.updateBlock(state.model.id, blockId, patch);
  },
  async removeBlock(blockId) {
    if (state.model.guest) {
      const data = guestData();
      data.blocks = data.blocks.filter((b) => b.id !== blockId);
      saveGuest(data);
      return guestModel(data);
    }
    return api.removeBlock(state.model.id, blockId);
  },
  async setNotes(notes) {
    if (state.model.guest) {
      const data = guestData();
      data.notes = notes;
      saveGuest(data);
      return guestModel(data);
    }
    return api.updateSchedule(state.model.id, { notes });
  },
};

async function run(operation, success) {
  try {
    state.model = await operation();
    if (!state.model.guest) await refreshSchedules();
    renderPlannerMain();
    renderSearchResults();
    if (success) toast(success, 'success');
    return true;
  } catch (error) {
    toast(errorMessage(error), ['CREDIT_LIMIT_EXCEEDED', 'SCHEDULE_LIMIT_REACHED'].includes(error?.code) ? 'warning' : 'error');
    return false;
  }
}

// ───────────────────────── Vista: Planeador ─────────────────────────
let searchTimer;

function renderPlanner() {
  const view = h('div', { class: 'planner' },
    h('aside', { class: 'search-panel', 'aria-label': 'Buscar asignaturas' }, renderSearchForm(), h('div', { id: 'search-results', class: 'results', 'aria-live': 'polite' })),
    h('section', { id: 'planner-main', class: 'planner-main', 'aria-label': 'Horario' }));
  clear(main(), view);
  renderPlannerMain();
  doSearch();
}

function renderSearchForm() {
  const q = h('input', { type: 'search', value: state.search.q, placeholder: 'Nombre, código o SNIES', 'aria-label': 'Buscar asignaturas por palabras clave' });
  q.addEventListener('input', () => {
    state.search.q = q.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(doSearch, 300);
  });
  const campus = h('select', { 'aria-label': 'Filtrar por sede', onchange: (e) => { state.search.campusId = e.target.value; doSearch(); } },
    h('option', { value: '' }, 'Todas las sedes'),
    state.campuses.map((c) => h('option', { value: c.id, selected: String(c.id) === state.search.campusId }, c.name)));
  const plan = h('select', { 'aria-label': 'Filtrar por plan de estudios', onchange: (e) => { state.search.studyPlanId = e.target.value; doSearch(); } },
    h('option', { value: '' }, 'Todos los planes'), planOptions(state.search.studyPlanId));
  return h('div', { class: 'search-form' },
    h('h2', {}, 'Oferta ', state.activeSemester ? state.activeSemester.code : ''),
    field('Buscar', q), field('Sede', campus), field('Plan de estudios', plan, 'Con un plan se muestran sus electivas intrínsecas y extrínsecas.'),
    h('p', { class: 'notice' }, 'Los prerrequisitos no se validan automáticamente: verifícalos con tu plan de estudios oficial.'));
}

function planOptions(selected) {
  const byFaculty = new Map();
  for (const plan of state.plans) {
    if (!byFaculty.has(plan.faculty)) byFaculty.set(plan.faculty, []);
    byFaculty.get(plan.faculty).push(plan);
  }
  return [...byFaculty].map(([faculty, plans]) => h('optgroup', { label: faculty },
    plans.map((p) => h('option', { value: p.id, selected: String(p.id) === String(selected) },
      `${p.code} · ${p.name}${p.version === 'ANTIGUO' ? ' (pensum antiguo)' : ''}`))));
}

async function doSearch() {
  const container = document.getElementById('search-results');
  if (!container) return;
  if (!state.activeSemester) { clear(container, h('p', { class: 'empty' }, 'No hay un semestre activo con oferta cargada.')); return; }
  clear(container, h('p', { class: 'empty' }, 'Buscando…'));
  try {
    state.search.results = await api.searchSubjects({ q: state.search.q.trim(), campusId: state.search.campusId,
      studyPlanId: state.search.studyPlanId, limit: 30 });
    renderSearchResults();
  } catch (error) {
    clear(container, h('p', { class: 'form-error' }, errorMessage(error)));
  }
}

function renderSearchResults() {
  const container = document.getElementById('search-results');
  if (!container) return;
  const { results } = state.search;
  if (results.length === 0) { clear(container, h('p', { class: 'empty' }, 'Sin resultados para esta búsqueda.')); return; }
  const model = state.model;
  const inSchedule = new Map((model?.entries ?? []).map((e) => [e.subject.id, e.group.code]));
  // Conserva las tarjetas abiertas entre re-renderizados.
  const open = new Set([...container.querySelectorAll('details[open]')].map((d) => d.dataset.subject));
  clear(container, results.map((subject) => h('details', { class: `subject-card type-${(subject.electiveType ?? 'obligatoria').toLowerCase()}`, open: open.has(String(subject.id)),
    dataset: { subject: subject.id } },
    h('summary', {},
      h('span', { class: 'subject-name' }, highlight(subject.name, state.search.q)),
      h('span', { class: 'subject-meta' }, `Cód. ${subject.internalCode}${subject.sniesCode ? ` · SNIES ${subject.sniesCode}` : ''} · ${creditsText(subject.credits)}`),
      electiveBadge(subject.electiveType),
      inSchedule.has(subject.id) ? h('span', { class: 'badge badge-in' }, `En el horario (${inSchedule.get(subject.id)})`) : null),
    h('ul', { class: 'groups' }, subject.groups.map((group) => h('li', { class: 'group' },
      h('div', {}, h('strong', {}, `Grupo ${group.code}`), ' · ', highlight(group.teacher, state.search.q),
        h('ul', { class: 'sessions' }, group.sessions.map((s) => h('li', {}, sessionText(s))))),
      h('button', { class: 'button small', type: 'button', disabled: !model || model.readOnly || inSchedule.has(subject.id),
        'aria-label': `Agregar ${subject.name} grupo ${group.code}`,
        onclick: () => run(() => ops.addGroup(subject, group), `${subject.name} agregada.`) },
      inSchedule.get(subject.id) === group.code ? 'Agregado' : 'Agregar')))))));
}

function renderPlannerMain() {
  const container = document.getElementById('planner-main');
  if (!container) return;
  const model = state.model;
  if (state.user && !model) {
    clear(container, h('div', { class: 'empty-state' },
      h('h2', {}, 'Aún no tienes horarios en este semestre'),
      h('p', { class: 'hand' }, '¡Arma el primero!'),
      h('p', {}, `Puedes guardar hasta ${MAX_SCHEDULES} horarios por semestre.`),
      h('button', { class: 'button primary', type: 'button', onclick: createScheduleDialog }, 'Crear mi primer horario')));
    return;
  }
  clear(container, h('h1', { class: 'page-title' }, model.name), renderToolbar(model), renderCreditMeter(model),
    h('div', { id: 'printable', class: 'printable' },
      h('div', { class: 'print-title' }, h('h2', {}, model.name), h('p', {}, `Semestre ${model.semester?.code ?? ''} · ${model.totalCredits} créditos`)),
      h('div', { class: 'grid-scroll' }, renderGrid(model, {
        onBlockMove: (block, day, startHour, endHour) => run(() => ops.updateBlock(block.id, { day, startHour, endHour }), 'Bloque movido.'),
        onBlockOpen: (block) => blockDialog(block),
        onEntryOpen: (entry) => entryDialog(entry),
        onCellClick: (day, hour) => blockDialog(null, { day, startHour: hour, endHour: hour + 1 }),
      })),
      renderEntriesTable(model)),
    renderNotes(model));
}

function renderToolbar(model) {
  const bar = h('div', { class: 'toolbar' });
  if (model.guest) {
    bar.append(h('div', { class: 'guest-banner', role: 'note' },
      h('span', {}, h('strong', {}, 'Modo invitado. '), 'Tu horario se guarda solo en este navegador y se valida con las mismas reglas.'),
      h('button', { class: 'button cta small', type: 'button', onclick: () => openAuth('login') }, 'Guardar horario')));
  } else {
    const select = h('select', { 'aria-label': 'Horario actual', onchange: async (e) => {
      localStorage.setItem(CURRENT_KEY, e.target.value);
      state.model = await api.schedule(Number(e.target.value));
      renderPlannerMain();
      renderSearchResults();
    } }, activeSchedules().map((s) => h('option', { value: s.id, selected: s.id === model.id }, `${s.name} (${s.totalCredits} cr.)`)));
    bar.append(h('div', { class: 'toolbar-group' }, select,
      h('button', { class: 'button small', type: 'button', disabled: activeSchedules().length >= MAX_SCHEDULES,
        title: activeSchedules().length >= MAX_SCHEDULES ? `Máximo ${MAX_SCHEDULES} horarios por semestre` : undefined,
        onclick: createScheduleDialog }, '+ Nuevo'),
      h('button', { class: 'button small ghost', type: 'button', onclick: renameScheduleDialog }, 'Renombrar'),
      h('button', { class: 'button small danger', type: 'button', onclick: deleteSchedule }, 'Eliminar'),
      h('span', { class: 'muted' }, `${activeSchedules().length}/${MAX_SCHEDULES} horarios`)));
  }
  bar.append(h('div', { class: 'toolbar-group' },
    h('button', { class: 'button small', type: 'button', onclick: () => blockDialog(null) }, '+ Bloque personal'),
    h('button', { class: 'button small ghost', type: 'button', onclick: () => exportPng(model).then(() => toast('Imagen PNG descargada.', 'success')) }, 'Exportar imagen'),
    h('button', { class: 'button small ghost', type: 'button', onclick: () => { toast('En el diálogo de impresión elige «Guardar como PDF».'); printSchedule(); } }, 'Exportar PDF'),
    h('button', { class: 'button small ghost', type: 'button', onclick: printSchedule }, 'Imprimir')));
  return bar;
}

function renderCreditMeter(model) {
  const percent = Math.min(100, Math.round((model.totalCredits / model.maxCredits) * 100));
  const meter = h('div', { class: 'meters' },
    h('div', { class: 'meter' },
      h('span', { class: 'meter-label' }, `Créditos del horario: ${model.totalCredits} de ${model.maxCredits}`),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': model.maxCredits, 'aria-valuenow': model.totalCredits,
        'aria-label': 'Créditos inscritos en el horario' },
      h('div', { class: `bar-fill${model.totalCredits >= model.maxCredits ? ' full' : ''}`, style: { width: `${percent}%` } }))));
  const unknown = model.entries.filter((e) => !e.subject.credits).length;
  if (unknown) meter.firstChild.append(h('span', { class: 'muted' }, `⚠ ${unknown} asignatura(s) sin créditos registrados: verifica el límite en el SGA.`));
  const progress = state.progress;
  if (progress?.studyPlan && progress.totalCredits > 0) {
    const projected = Math.min(100, ((progress.approvedCredits + model.totalCredits) / progress.totalCredits) * 100);
    meter.append(h('div', { class: 'meter' },
      h('span', { class: 'meter-label' }, `Avance en ${progress.studyPlan.name}: ${progress.approvedCredits} de ${progress.totalCredits} créditos (${progress.percent}%)`),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': progress.totalCredits,
        'aria-valuenow': progress.approvedCredits, 'aria-label': 'Créditos aprobados del plan' },
      h('div', { class: 'bar-fill projected', style: { width: `${projected}%` }, title: 'Con este horario' }),
      h('div', { class: 'bar-fill approved', style: { width: `${progress.percent}%` } }))));
  } else if (state.user) {
    meter.append(h('a', { class: 'muted', href: '#/progress' }, 'Elige tu plan para ver tu avance en créditos.'));
  }
  return meter;
}

function renderEntriesTable(model) {
  if (model.entries.length === 0 && model.blocks.length === 0) {
    return h('p', { class: 'empty' }, 'Busca una asignatura y agrega un grupo, o crea un bloque personal (doble clic en la grilla).');
  }
  return h('table', { class: 'entries' },
    h('caption', {}, 'Asignaturas y bloques del horario'),
    h('thead', {}, h('tr', {}, ['Color', 'Asignatura', 'Códigos', 'Grupo', 'Horario', 'Créditos', ''].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {},
      model.entries.map((entry) => h('tr', {},
        h('td', {}, colorInput(entry.color, `Color de ${entry.subject.name}`, model.readOnly,
          (color) => run(() => ops.recolorGroup(entry.groupId, color)))),
        h('td', {}, entry.subject.name, ' ', electiveBadge(entry.subject.electiveType)),
        h('td', {}, `${entry.subject.internalCode} / SNIES ${entry.subject.sniesCode ?? '—'}`),
        h('td', {}, `${entry.group.code} · ${entry.group.teacher}`),
        h('td', {}, entry.group.sessions.map((s) => h('div', {}, sessionText(s)))),
        h('td', { class: 'num' }, entry.subject.credits || 'Sin registrar'),
        h('td', { class: 'no-print' }, model.readOnly ? null : h('button', { class: 'button small danger', type: 'button',
          'aria-label': `Quitar ${entry.subject.name}`, onclick: () => run(() => ops.removeGroup(entry.groupId), 'Asignatura quitada.') }, 'Quitar')))),
      model.blocks.map((block) => h('tr', {},
        h('td', {}, colorInput(block.color, `Color de ${block.label}`, model.readOnly,
          (color) => run(() => ops.updateBlock(block.id, { color })))),
        h('td', {}, block.label, h('span', { class: 'badge' }, 'Personal')),
        h('td', {}, '—'), h('td', {}, '—'),
        h('td', {}, `${DAYS[block.day - 1].slice(0, 3)} ${hours(block.startHour, block.endHour)}`),
        h('td', { class: 'num' }, '—'),
        h('td', { class: 'no-print' }, model.readOnly ? null : h('button', { class: 'button small ghost', type: 'button',
          onclick: () => blockDialog(block) }, 'Editar'))))),
    h('tfoot', {}, h('tr', {}, h('th', { colspan: 5, scope: 'row' }, 'Total'), h('td', { class: 'num' }, model.totalCredits), h('td', {}))));
}

function colorInput(value, label, disabled, onChange) {
  return h('input', { type: 'color', value: swatch(value).background.toLowerCase(), 'aria-label': label, disabled, onchange: (e) => onChange(e.target.value.toUpperCase()) });
}

function renderNotes(model) {
  const area = h('textarea', { rows: 3, maxlength: 2000, disabled: model.readOnly, 'aria-label': 'Notas generales del horario',
    placeholder: 'Notas generales: recordatorios, alternativas, pendientes…' });
  area.value = model.notes ?? '';
  const save = h('button', { class: 'button small', type: 'button', disabled: model.readOnly,
    onclick: () => run(() => ops.setNotes(area.value), 'Notas guardadas.') }, 'Guardar notas');
  return h('section', { class: 'notes' }, h('h3', {}, 'Notas'), area, save);
}

function createScheduleDialog() {
  const name = h('input', { required: true, maxlength: 60, value: `Horario ${activeSchedules().length + 1}` });
  const notes = h('textarea', { rows: 3, maxlength: 2000 });
  const status = h('p', { class: 'form-error', role: 'alert' });
  const dialog = openDialog('Nuevo horario', h('form', { class: 'form', onsubmit: async (event) => {
    event.preventDefault();
    try {
      state.model = await api.createSchedule(name.value.trim(), notes.value);
      localStorage.setItem(CURRENT_KEY, String(state.model.id));
      await refreshSchedules();
      dialog.close();
      renderPlannerMain();
      renderSearchResults();
      toast('Horario creado.', 'success');
    } catch (error) { status.textContent = errorMessage(error); }
  } }, field('Nombre', name), field('Notas (opcional)', notes), status, h('button', { class: 'button primary', type: 'submit' }, 'Crear')));
  name.select();
}

function renameScheduleDialog() {
  const name = h('input', { required: true, maxlength: 60, value: state.model.name });
  const status = h('p', { class: 'form-error', role: 'alert' });
  const dialog = openDialog('Renombrar horario', h('form', { class: 'form', onsubmit: async (event) => {
    event.preventDefault();
    try {
      state.model = await api.updateSchedule(state.model.id, { name: name.value.trim() });
      await refreshSchedules();
      dialog.close();
      renderPlannerMain();
    } catch (error) { status.textContent = errorMessage(error); }
  } }, field('Nombre', name), status, h('button', { class: 'button primary', type: 'submit' }, 'Guardar')));
}

async function deleteSchedule() {
  if (!confirm(`¿Eliminar el horario «${state.model.name}»? Esta acción no se puede deshacer.`)) return;
  try {
    await api.deleteSchedule(state.model.id);
    await refreshSchedules();
    await loadCurrentModel();
    renderPlannerMain();
    renderSearchResults();
    toast('Horario eliminado.', 'success');
  } catch (error) { toast(errorMessage(error), 'error'); }
}

/** Crear o editar un bloque personal; alternativa accesible al arrastre. */
function blockDialog(block, defaults = { day: 1, startHour: 7, endHour: 9 }) {
  const source = block ?? defaults;
  const label = h('input', { required: true, maxlength: 60, value: block?.label ?? '', placeholder: 'Trabajo, estudio, transporte…' });
  const day = h('select', {}, DAYS.map((d, i) => h('option', { value: i + 1, selected: i + 1 === source.day }, d)));
  const start = h('select', {}, hourOptions(0, 23, source.startHour));
  const end = h('select', {}, hourOptions(1, 24, source.endHour));
  const color = h('input', { type: 'color', value: swatch(block?.color ?? BLOCK_COLOR).background.toLowerCase() });
  const status = h('p', { class: 'form-error', role: 'alert' });
  const values = () => ({ label: label.value.trim(), day: Number(day.value), startHour: Number(start.value), endHour: Number(end.value), color: color.value.toUpperCase() });
  const dialog = openDialog(block ? 'Editar bloque personal' : 'Nuevo bloque personal', h('form', { class: 'form', onsubmit: async (event) => {
    event.preventDefault();
    const input = values();
    if (input.startHour >= input.endHour) { status.textContent = 'La hora de inicio debe ser menor que la de fin.'; return; }
    try {
      state.model = block ? await ops.updateBlock(block.id, input) : await ops.addBlock(input);
      if (!state.model.guest) await refreshSchedules();
      dialog.close();
      renderPlannerMain();
      toast(block ? 'Bloque actualizado.' : 'Bloque agregado.', 'success');
    } catch (error) { status.textContent = errorMessage(error); }
  } },
  field('Etiqueta', label), field('Día', day), h('div', { class: 'row' }, field('Inicio', start), field('Fin', end)), field('Color', color),
  status,
  h('div', { class: 'row' }, h('button', { class: 'button primary', type: 'submit' }, block ? 'Guardar' : 'Agregar'),
    block ? h('button', { class: 'button danger', type: 'button', onclick: async () => {
      dialog.close();
      await run(() => ops.removeBlock(block.id), 'Bloque eliminado.');
    } }, 'Eliminar') : null)));
  label.focus();
}

function entryDialog(entry) {
  const body = h('div', { class: 'entry-detail' },
    h('p', {}, h('strong', {}, entry.subject.name), ' ', electiveBadge(entry.subject.electiveType)),
    h('p', {}, `Código interno ${entry.subject.internalCode} · SNIES ${entry.subject.sniesCode ?? '—'} · ${creditsText(entry.subject.credits)}`),
    h('p', {}, `Grupo ${entry.group.code} · ${entry.group.teacher}`),
    h('ul', {}, entry.group.sessions.map((s) => h('li', {}, sessionText(s)))),
    h('p', { class: 'muted' }, 'El horario de un grupo es oficial y no se puede mover; solo los bloques personales se arrastran.'));
  const dialog = openDialog('Detalle de la asignatura', body);
  if (!state.model.readOnly) {
    body.append(h('div', { class: 'row' },
      field('Color', colorInput(entry.color, 'Color de la asignatura', false, async (color) => { await run(() => ops.recolorGroup(entry.groupId, color)); dialog.close(); })),
      h('button', { class: 'button danger', type: 'button', onclick: async () => { dialog.close(); await run(() => ops.removeGroup(entry.groupId), 'Asignatura quitada.'); } }, 'Quitar del horario')));
  }
}

// ───────────────────────── Vista: Mis horarios / histórico (RF-37) ─────────────────────────
async function renderSchedules() {
  if (!requireLogin('Inicia sesión para ver tus horarios guardados y el histórico de semestres anteriores.')) return;
  await refreshSchedules();
  const bySemester = new Map();
  for (const schedule of state.schedules) {
    const key = schedule.semester.code;
    if (!bySemester.has(key)) bySemester.set(key, []);
    bySemester.get(key).push(schedule);
  }
  clear(main(), h('section', { class: 'page' }, h('h1', {}, 'Mis horarios'),
    bySemester.size === 0 ? h('p', { class: 'empty' }, 'Aún no has guardado horarios. ', h('a', { href: '#/planner' }, 'Ir al planeador')) : null,
    [...bySemester].map(([code, schedules]) => h('section', { class: 'semester-group' },
      h('h2', {}, `Semestre ${code}`, schedules[0].readOnly ? h('span', { class: 'badge' }, 'Histórico · solo lectura') : h('span', { class: 'badge badge-in' }, 'Activo')),
      h('div', { class: 'cards' }, schedules.map((s) => h('article', { class: 'card' },
        h('h3', {}, s.name),
        h('p', {}, `${s.totalCredits} créditos · ${s.groupCount} asignaturas · ${s.blockCount} bloques`),
        h('p', { class: 'muted' }, `Actualizado ${new Date(s.updatedAt).toLocaleString('es-CO')}`),
        s.readOnly
          ? h('a', { class: 'button small', href: `#/schedules/${s.id}` }, 'Ver')
          : h('button', { class: 'button small primary', type: 'button', onclick: () => { localStorage.setItem(CURRENT_KEY, String(s.id)); location.hash = '#/planner'; } }, 'Abrir en el planeador'))))))));
}

async function renderScheduleDetail(id) {
  if (!requireLogin('Inicia sesión para ver tus horarios.')) return;
  try {
    const model = await api.schedule(id);
    clear(main(), h('section', { class: 'page' },
      h('p', {}, h('a', { href: '#/schedules' }, '← Mis horarios')),
      h('div', { class: 'toolbar' }, h('div', { class: 'toolbar-group' },
        model.readOnly ? h('span', { class: 'badge' }, 'Histórico · solo lectura') : null,
        h('button', { class: 'button small ghost', type: 'button', onclick: () => exportPng(model) }, 'Exportar imagen'),
        h('button', { class: 'button small ghost', type: 'button', onclick: printSchedule }, 'Exportar PDF / Imprimir'))),
      h('div', { id: 'printable', class: 'printable' },
        h('div', { class: 'print-title' }, h('h2', {}, model.name), h('p', {}, `Semestre ${model.semester.code} · ${model.totalCredits} créditos`)),
        h('div', { class: 'grid-scroll' }, renderGrid(model, {})), renderEntriesTable(model)),
      model.notes ? h('section', { class: 'notes' }, h('h3', {}, 'Notas'), h('p', { class: 'pre' }, model.notes)) : null));
  } catch (error) {
    clear(main(), h('section', { class: 'page' }, h('p', { class: 'form-error' }, errorMessage(error))));
  }
}

// ───────────────────────── Vista: Progreso (RF-40) ─────────────────────────
async function renderProgress() {
  if (!requireLogin('Inicia sesión para registrar tu plan de estudios y ver tu avance en créditos.')) return;
  state.myPlan = await api.myPlan();
  state.progress = await api.progress();
  const plan = state.myPlan.studyPlan;
  const select = h('select', { 'aria-label': 'Plan de estudios' }, h('option', { value: '' }, 'Elige tu plan…'), planOptions(plan?.id ?? ''));
  const choose = h('button', { class: 'button primary', type: 'button', onclick: async () => {
    if (!select.value) return;
    try {
      await api.selectPlan(Number(select.value));
      state.search.studyPlanId = select.value;
      toast('Plan de estudios actualizado.', 'success');
      renderProgress();
    } catch (error) { toast(errorMessage(error), 'error'); }
  } }, 'Usar este plan');
  const page = h('section', { class: 'page' }, h('h1', {}, 'Mi progreso'),
    h('div', { class: 'row wrap' }, field('Plan de estudios', select), choose));
  if (plan) {
    const p = state.progress;
    page.append(h('div', { class: 'meter big' },
      h('span', { class: 'meter-label' }, `${p.approvedCredits} de ${p.totalCredits} créditos aprobados (${p.percent}%) · ${p.approvedSubjects} de ${p.totalSubjects} asignaturas`),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': p.totalCredits, 'aria-valuenow': p.approvedCredits },
        h('div', { class: 'bar-fill approved', style: { width: `${p.percent}%` } }))));
    const subjects = await api.planSubjects(plan.id);
    const approved = new Set(state.myPlan.approvedSubjectIds);
    const byLevel = new Map();
    for (const s of subjects) {
      const key = s.level ? `Semestre ${s.level}` : 'Electivas sin nivel';
      if (!byLevel.has(key)) byLevel.set(key, []);
      byLevel.get(key).push(s);
    }
    const form = h('form', { class: 'pensum', onsubmit: async (event) => {
      event.preventDefault();
      const ids = [...form.querySelectorAll('input[type=checkbox]:checked')].map((c) => Number(c.value));
      try {
        await api.setApproved(ids);
        toast('Asignaturas aprobadas guardadas.', 'success');
        renderProgress();
      } catch (error) { toast(errorMessage(error), 'error'); }
    } },
    [...byLevel].map(([level, list]) => h('fieldset', {}, h('legend', {}, level), list.map((s) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', value: s.id, checked: approved.has(s.id) }),
      ` ${s.name} `, h('span', { class: 'muted' }, `(${s.internalCode} · ${s.credits || '?'} cr.)`), ' ', electiveBadge(s.electiveType))))),
    h('button', { class: 'button primary', type: 'submit' }, 'Guardar aprobadas'));
    page.append(h('p', { class: 'muted' }, 'El total del plan se calcula sumando los créditos de su pensum.'), form);
  }
  clear(main(), page);
}

// ───────────────────────── Vista: Guía SGA (RF-41) ─────────────────────────
function renderGuide() {
  const steps = [
    ['Antes de inscribir', 'Revisa en el SGA tu plan de estudios, tus asignaturas aprobadas y los prerrequisitos de cada asignatura. Nexo no valida prerrequisitos.'],
    ['Arma alternativas en Nexo', `Crea hasta ${MAX_SCHEDULES} horarios por semestre con grupos distintos, para tener opciones si un grupo se llena.`],
    ['Respeta el límite de créditos', 'Nexo bloquea horarios de más de 21 créditos y cualquier cruce de horas entre asignaturas o bloques personales.'],
    ['Exporta o imprime', 'Descarga tu horario como imagen o PDF para tenerlo a mano durante la inscripción.'],
    ['Inscribe en el SGA oficial', 'Ingresa al Sistema de Gestión Académica en tu franja asignada e inscribe los grupos elegidos. La inscripción solo es válida en el SGA.'],
    ['Verifica el resultado', 'Confirma en el SGA tu horario definitivo; la oferta mostrada en Nexo puede diferir de la oficial.'],
  ];
  clear(main(), h('section', { class: 'page guide' }, h('h1', {}, 'Guía de inscripción en el SGA'),
    h('p', { class: 'notice' }, 'Guía informativa. Nexo no es un sistema oficial y no inscribe asignaturas.'),
    h('ol', { class: 'steps' }, steps.map(([title, text]) => h('li', {}, h('h2', {}, title), h('p', {}, text))))));
}

function requireLogin(message) {
  if (state.user) return true;
  clear(main(), h('section', { class: 'page empty-state' }, h('h1', {}, 'Necesitas iniciar sesión'), h('p', {}, message),
    h('button', { class: 'button primary', type: 'button', onclick: () => openAuth('login') }, 'Ingresar'),
    h('p', {}, h('a', { href: '#/planner' }, 'Seguir en modo invitado'))));
  return false;
}

// ───────────────────────── Router ─────────────────────────
async function route() {
  const hash = location.hash || '#/planner';
  for (const link of document.querySelectorAll('nav a')) {
    link.setAttribute('aria-current', hash.startsWith(link.getAttribute('href')) ? 'page' : 'false');
  }
  try {
    if (hash.startsWith('#/schedules/')) await renderScheduleDetail(Number(hash.split('/')[2]));
    else if (hash.startsWith('#/schedules')) await renderSchedules();
    else if (hash.startsWith('#/progress')) await renderProgress();
    else if (hash.startsWith('#/guide')) renderGuide();
    else if (hash.startsWith('#/admin') && state.user?.role === 'ADMINISTRADOR') await renderAdmin(main(), { onOfferChange: reloadOffer });
    else { await loadCurrentModel(); renderPlanner(); }
  } catch (error) {
    clear(main(), h('section', { class: 'page' }, h('p', { class: 'form-error' }, errorMessage(error))));
  }
  main().focus({ preventScroll: true });
}

async function start() {
  initTheme();
  try {
    await loadCatalog();
  } catch (error) {
    clear(main(), h('section', { class: 'page' }, h('h1', {}, 'No se pudo cargar el catálogo'), h('p', {}, errorMessage(error))));
    return;
  }
  await loadSession();
  if (state.myPlan?.studyPlan) state.search.studyPlanId = String(state.myPlan.studyPlan.id);
  await refreshSchedules().catch(() => {});
  renderSessionArea();
  window.addEventListener('hashchange', route);
  await route();
}

start();

