import { randomInt } from 'node:crypto';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';

const API = '/api/v1';
const PASSWORD = 'Clave-de-prueba-1';

/** Datos de una persona nueva. Cada prueba usa los suyos, para poder correr en paralelo. */
export function newPerson() {
  const suffix = Math.random().toString(36).slice(2, 12);
  const digits = (length, max) => String(randomInt(1, max)).padStart(length, '0');
  return {
    email: `prueba.${suffix}@udistrital.edu.co`, nickname: `P${suffix}`, password: PASSWORD,
    studentCode: `${randomInt(2015, 2028)}${randomInt(2) ? 1 : 3}${digits(3, 1000)}${digits(3, 300)}`,
  };
}

/** Llamadas a la API para preparar datos, sin pasar por la interfaz. */
class Account {
  constructor(request, person) { Object.assign(this, person); this.request = request; }
  async call(method, path, data) {
    const response = await this.request.fetch(`${API}${path}`, { method, data, headers: { authorization: `Bearer ${this.token}` } });
    if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    return response.status() === 204 ? null : response.json();
  }
  /** Envía un reporte; `about` puede traer subjectId, groupId y session. */
  report(description, type = 'SUGERENCIA', about = {}) {
    return this.call('POST', '/reports', { type, description, context: REPORT_CONTEXT, ...about });
  }
  /** Atiende un reporte como administrador. */
  async attend(id, status, note) {
    const { version } = await this.call('GET', `/admin/reports/${id}`);
    return this.call('PATCH', `/admin/reports/${id}`, { status, note, version });
  }
  setup(action) { return this.request.post(`/__test/${action}`, { data: { email: this.email } }); }
  /** Crea un horario con los grupos indicados, como [materia, código de grupo]. */
  async schedule(name, groups = [], blocks = []) {
    let schedule = await this.call('POST', '/schedules', { name });
    for (const [subject, code] of groups) {
      schedule = await this.call('POST', `/schedules/${schedule.id}/groups`, { groupId: await groupId(this.request, subject, code) });
    }
    for (const block of blocks) schedule = await this.call('POST', `/schedules/${schedule.id}/blocks`, { color: '#E8E8E8', ...block });
    return schedule;
  }
}

const catalog = async (request, path) => (await request.get(`${API}/catalog/${path}`)).json();
const subjectNamed = async (request, name) => (await catalog(request, `subjects?${new URLSearchParams({ q: name })}`)).items.find((subject) => subject.name === name);
export async function groupId(request, subject, code) {
  return (await subjectNamed(request, subject)).groups.find((group) => group.code === code).id;
}

/** Contexto que acompaña a un reporte creado por la API. */
const REPORT_CONTEXT = { path: '/planificador', appVersion: '0.1.0', screen: { width: 1366, height: 768 } };

/** El enlace que habría llegado por correo a esa dirección. */
export async function emailedToken(request, email) {
  const { token } = await (await request.post('/__test/link', { data: { email: email.toLowerCase() } })).json();
  return token;
}

/** Cuenta nueva y confirmada. La cookie de su sesión queda en `owner`. */
export async function createAccount(request, owner = request, data = {}) {
  const person = { ...newPerson(), ...data };
  expect((await request.post(`${API}/auth/register`, { data: person })).status()).toBe(201);
  const verified = await owner.post(`${API}/auth/verify`,
    { data: { token: await emailedToken(request, person.email), password: person.password } });
  const { accessToken } = await verified.json();
  return new Account(request, { ...person, token: accessToken });
}

/**
 * Crea una cuenta por la API, confirma su correo y deja la sesión en la página: la cookie queda en el
 * navegador y la marca de sesión se pone una sola vez, para poder probar también el cierre.
 */
async function signIn(page, request) {
  const account = await createAccount(request, page.request);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('prueba')) {
      sessionStorage.setItem('prueba', '1');
      localStorage.setItem('nexo.session', '1');
    }
  });
  return account;
}

/** Lo que guarda el navegador de un invitado con esos grupos y bloques. */
export async function guestData(request, groups = [], blocks = []) {
  const semester = (await catalog(request, 'semesters')).find(({ active }) => active);
  const entries = await Promise.all(groups.map(async ([name, code]) => {
    const { groups: offered, ...subject } = await subjectNamed(request, name);
    const group = offered.find((option) => option.code === code);
    return { groupId: group.id, color: '#CFB9FF', subject, group };
  }));
  return { semesterId: semester.id, notes: '', entries, nextId: blocks.length + 1,
    blocks: blocks.map((block, index) => ({ color: '#E8E8E8', ...block, id: index + 1 })) };
}

/** Modos en que se usa el planificador. Lo que hace uno, lo hace el otro. */
export const MODES = ['invitado', 'cuenta'];

/** Abre el planificador con un horario ya armado. Con cuenta, devuelve también la cuenta. */
export async function openPlanner(page, request, mode, groups = [], blocks = []) {
  let account = null;
  if (mode === 'cuenta') {
    account = await signIn(page, request);
    await account.schedule('Principal', groups, blocks);
  } else {
    // Una sola vez por pestaña: al guardarlo en una cuenta deja de estar, y no debe volver al recargar.
    await page.addInitScript((data) => {
      if (sessionStorage.getItem('armado')) return;
      sessionStorage.setItem('armado', '1');
      localStorage.setItem('nexo.guest', data);
    }, JSON.stringify(await guestData(request, groups, blocks)));
  }
  await page.goto('/planificador');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(mode === 'cuenta' ? 'Principal' : 'Horario de invitado');
  return account;
}

/**
 * `page` falla la prueba si hay errores en la consola, y ahí caen también los bloqueos de la CSP.
 * `allowed` lista los que una prueba provoca a propósito.
 */
export const test = base.extend({
  allowed: async ({}, use) => { await use([]); },
  /** Con `true`, el navegador nunca ha abierto Nexo y se le pregunta «¿Qué estudias?». Las demás pruebas son de alguien que ya respondió. */
  firstVisit: [false, { option: true }],
  page: async ({ page, allowed, firstVisit }, use) => {
    if (!firstVisit) await page.addInitScript(() => { if (!localStorage.getItem('nexo.career')) localStorage.setItem('nexo.career', '{"plans":[],"asked":true}'); });
    const problems = [];
    page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
    page.on('pageerror', (error) => problems.push(String(error)));
    await use(page);
    expect(problems.filter((text) => !allowed.some((pattern) => pattern.test(text)))).toEqual([]);
  },
  /** Cuenta nueva con la sesión ya iniciada en la página. */
  account: async ({ page, request }, use) => { await use(await signIn(page, request)); },
});

/** Respuestas de error que la API da a propósito; el navegador las anota en la consola. */
export const REJECTED = /status of (400|401|403|404|409)/;

/**
 * Espera a que no se mueva nada. Mira en cada cuadro y no espera `finished`: si un pseudoelemento desaparece a mitad de su
 * transición, Chromium no lo cumple nunca.
 */
export const settled = (page) => page.evaluate(async () => {
  while (document.getAnimations().some(({ playState }) => playState === 'running')) await new Promise((resolve) => { requestAnimationFrame(resolve); });
});

/**
 * Falla si axe encuentra algún incumplimiento de WCAG 2.2, niveles A y AA.
 * Espera a que terminen las animaciones: a medio aparecer, los colores no son los finales.
 */
export async function expectAccessible(page) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target, failureSummary }) => `${target} ${failureSummary}`).join(' | ')}`)).toEqual([]);
}

/** Pestaña de la columna, desde 1024 px. */
export const openTab = (page, name) => page.getByRole('tab', { name }).click();

/** Botón de una parte del planificador, por debajo de 1024 px: «Buscar», «Horario» o «Mis materias». */
export const partButton = (page, name) => page.getByRole('navigation', { name: 'Partes del planificador' }).getByRole('button', { name: new RegExp(`^${name}`) });
export const openPart = (page, name) => partButton(page, name).click();

/** Botón que crea un bloque personal, al inicio de «Mis materias» (R162). */
export const blockButton = (page) => page.getByRole('button', { name: 'Agregar bloque personal', exact: true });
/** Muestra «Mis materias», que según el ancho es una pestaña o una parte de la página, y pide un bloque nuevo. */
export async function newBlock(page) {
  if (!(await blockButton(page).isVisible())) await page.getByRole('tab', { name: /^Mis materias/ }).or(partButton(page, 'Mis materias')).click();
  await blockButton(page).click();
}

/** Muestra la búsqueda, que según el ancho es una pestaña o una parte de la página, y devuelve su campo. */
export async function openSearch(page) {
  const box = page.getByRole('searchbox', { name: 'Buscar materias' });
  if (!(await box.isVisible())) {
    await page.getByRole('tab', { name: 'Buscar materias' }).or(partButton(page, 'Buscar')).click();
    await expect(box).toBeVisible();
    await settled(page);
  }
  return box;
}

/** Busca un texto y espera su respuesta: mientras llega, se siguen viendo los resultados anteriores. */
export async function search(page, text) {
  const box = await openSearch(page);
  const answer = page.waitForResponse((response) => new URL(response.url()).searchParams.get('q') === text);
  await box.fill(text);
  await answer;
}

/** Busca una materia y abre sus grupos en los resultados. Devuelve su ficha. */
export async function openResult(page, subject) {
  await search(page, subject);
  const name = page.getByRole('button', { name: subject, exact: true });
  await name.click();
  return page.getByRole('article').filter({ has: name });
}

/** Agrega un grupo desde la búsqueda y espera a que el servidor lo acepte. */
export async function addSubject(page, subject, code) {
  await group(await openResult(page, subject), code).click();
  await expect(notice(page, `${subject} agregada.`)).toBeVisible();
}

/** Ficha de una materia o de un bloque en «Mis materias». */
export const card = (page, name) => page.getByRole('article').filter({ has: page.getByRole('button', { name: `Cambiar color de ${name}`, exact: true }) });

/** Botón de un día en el formulario de bloque personal: «Lun, lunes». */
export const dayButton = (place, name) => place.getByRole('button', { name: `${name.slice(0, 3)}, ${name.toLowerCase()}`, exact: true });

/** Tarjeta de un grupo dentro de una ficha abierta. */
export const group = (place, code) => place.getByRole('button', { name: new RegExp(`^Grupo ${code}`) });

const PLAN_HEADER = 'codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos';
/** CSV de un plan ficticio: ni los códigos ni los créditos son de la universidad. El nombre dice a qué plan va, o no lo dice. */
export const planCsv = (name, ...lines) => ({ name, mimeType: 'text/csv', buffer: Buffer.from([PLAN_HEADER, ...lines].join('\n')) });

/** En la vista de planes, elige los archivos y los revisa. */
export async function reviewPlans(page, ...files) {
  await page.getByLabel('Archivos CSV').setInputFiles(files);
  await page.getByRole('button', { name: 'Revisar' }).click();
}

/** Solicitudes a la API desde este momento, como «MÉTODO ruta». */
export function watchRequests(page) {
  const seen = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(API)) seen.push(`${request.method()} ${pathname.slice(API.length)}`);
  });
  return seen;
}

/**
 * Espera a que un lector de pantalla reciba el texto. Se mira dentro de la página, en cada cambio: el anuncio se retira más o
 * menos al segundo, y Playwright solo pregunta cada medio segundo o más, así que en un equipo ocupado se podía perder.
 * @param within Dónde tiene que estar: con un diálogo abierto, lo de afuera no se anuncia.
 */
export async function expectAnnounced(page, text, within = page.locator('body')) {
  const { found, heard } = await within.evaluate((root, wanted) => new Promise((resolve) => {
    const heard = new Set();
    const observer = new MutationObserver(look);
    const limit = setTimeout(finish, 5000, false);
    function finish(found) {
      observer.disconnect();
      clearTimeout(limit);
      resolve({ found, heard: [...heard] });
    }
    function look() {
      for (const element of root.querySelectorAll('[role=status], output')) {
        const said = element.textContent.replace(/\s+/g, ' ').trim();
        // Lo que está oculto no se anuncia.
        if (!said || element.closest('[aria-hidden=true]') || !element.checkVisibility({ visibilityProperty: true })) continue;
        heard.add(said);
        if (typeof wanted === 'string' ? said.includes(wanted) : wanted.test(said)) return finish(true);
      }
    }
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
    look();
  }), text);
  expect(found, `Se esperaba el anuncio ${text}. Los que hubo: ${heard.join(' | ') || 'ninguno'}`).toBe(true);
}

/** Bloque o clase en el calendario de la semana. */
export const calendarItem = (page, name) => page.getByRole('group', { name: /^Calendario de/ }).getByRole('button', { name });

/** Calendario de un horario. */
export const board = (page, name) => page.getByRole('group', { name: `Calendario de ${name}`, exact: true });

/** Pulsa la primera clase de una materia en el calendario y devuelve su ventana (R037). */
export async function openDetails(page, subject) {
  await calendarItem(page, new RegExp(`^${subject}`)).first().click();
  const details = page.getByRole('dialog', { name: subject, exact: true });
  await expect(details).toBeVisible();
  return details;
}

/** Pestaña de un horario de la cuenta, desde 1024 px. */
export const scheduleTab = (page, name) => page.getByRole('tablist', { name: 'Horarios' }).getByRole('tab', { name, exact: true });

/** Elige una acción del horario abierto: renombrar, duplicar o eliminar. */
export async function scheduleAction(page, action) {
  await page.getByRole('button', { name: /^Opciones de/ }).click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}

/** Aviso visible con ese texto. */
export const notice = (page, text) => page.getByRole('region', { name: /^Avisos/ }).getByRole('listitem').filter({ hasText: text });

/** En la página: lo que se sale de su contenedor o queda partido. Un contenido recortado no produce desplazamiento, por eso se mide. */
export function findProblems() {
  const problems = new Set();
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth) problems.add(`desplazamiento horizontal de ${page.scrollWidth - page.clientWidth} px`);
  const top = document.querySelector('dialog[open]') ?? document.body;
  const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest('.sr-only, option, script, [aria-hidden="true"] svg') || !parent.checkVisibility({ visibilityProperty: true })) continue;
    range.selectNodeContents(node);
    const text = range.getBoundingClientRect();
    if (text.width < 2) continue;
    const name = `«${node.data.trim().slice(0, 40)}»`;
    const control = parent.closest('button, a, label');
    const box = control?.getBoundingClientRect();
    if (box && getComputedStyle(control).display !== 'inline'
      && (text.left < box.left - 1 || text.right > box.right + 1 || text.top < box.top - 2 || text.bottom > box.bottom + 2)) problems.add(`${name} se sale de su control`);
    let scrolls = false;
    for (let holder = parent; holder && holder !== page; holder = holder.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(holder);
      const frame = holder.getBoundingClientRect();
      if (overflowY === 'auto' || overflowY === 'scroll') scrolls = true;
      if (overflowX !== 'visible' && (text.right > frame.right + 1 || text.left < frame.left - 1)) problems.add(`${name} queda cortado a lo ancho`);
      if (!scrolls && ['hidden', 'clip'].includes(overflowY) && text.bottom > frame.bottom + 2) problems.add(`${name} queda cortado a lo alto`);
    }
    // Con sílabas en un texto de varias palabras se parten también las que caben. Sin el diccionario de español no se vería. Lo
    // que va unido con un espacio que no se parte, como «AULA 804», cuenta como una sola palabra.
    if (getComputedStyle(parent).hyphens === 'auto' && /\S \S/.test(node.data)) problems.add(`${name} separa por sílabas todo el texto`);
    for (const { 0: word, index } of node.data.matchAll(/[\p{L}\p{N}]+/gu)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const lines = [...range.getClientRects()].filter((rect) => rect.width > 0);
      if (new Set(lines.map((rect) => Math.round(rect.top))).size < 2) continue;
      // Una palabra más ancha que su columna se puede separar por sílabas, con guion.
      const style = getComputedStyle(parent);
      const room = (style.display === 'inline-block' ? parent.parentElement : parent).getBoundingClientRect().width;
      const width = lines.reduce((sum, rect) => sum + rect.width, 0);
      if (style.hyphens !== 'auto' || width < room) problems.add(`«${word}» se parte en dos líneas`);
    }
  }
  for (const field of top.querySelectorAll('input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file]), select')) {
    const context = document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(field);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const shown = field.tagName === 'SELECT' ? field.selectedOptions[0]?.text : field.value || field.placeholder;
    const room = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (field.checkVisibility() && context.measureText(shown ?? '').width > room + 1) problems.add(`«${shown}» no cabe en su campo`);
  }
  return [...problems];
}

const C40 = 'Sede Ingeniería (Calle 40)';
const C34 = 'Edificio Calle 34';
/**
 * Seis materias de lunes a sábado, entre las 7 y las 18 horas, armadas con la oferta de Ingeniería de 2025-1. Cada una trae su
 * nombre, su grupo y sus clases, como [día, desde, hasta, sede, salón].
 */
export const REAL_WEEK = [
  ['TRANSMISION DISTRIBUCION DE ENERGIA', '007-741', [[4, 8, 10, C40, 'SABIO CALDAS SALA DE INFORMATICA 601'], [5, 8, 10, C40, 'SABIO CALDAS SALA DE INFORMATICA 601'],
    [5, 10, 12, C40, 'SABIO CALDAS LABORATORIO MAQUINAS ELECTRICAS B']]],
  ['GENERACION CONVENCIONAL', '007-741', [[2, 14, 16, C34, 'AULA 201'], [5, 14, 16, C34, 'AULA 301']]],
  ['CIRCUITOS II', '007-742', [[1, 14, 15, null, 'POR ASIGNAR'], [1, 15, 16, C40, 'SABIO CALDAS AULA 303'], [3, 14, 15, null, 'POR ASIGNAR'],
    [3, 15, 16, C40, 'SABIO CALDAS AULA 802'], [4, 14, 16, C40, 'SABIO CALDAS LABORATORIO DE MAQUINAS ELECTRICAS A']]],
  ['ELECTRONICA ANALOGICA', '007-745', [[1, 10, 12, C40, 'SABIO CALDAS SALA DE INFORMATICA 506'], [2, 7, 9, C40, 'SABIO CALDAS AULA 304'],
    [3, 8, 10, C40, 'SABIO CALDAS LABORATORIO DE ELECTRONICA B']]],
  ['FISICA NEWTONIANA', '007-749', [[2, 16, 18, null, 'POR ASIGNAR'], [4, 16, 17, C34, 'AULA 202'], [4, 17, 18, null, 'POR ASIGNAR'],
    [5, 16, 17, C40, 'SABIO CALDAS AULA 303'], [5, 17, 18, null, 'POR ASIGNAR']]],
  ['ELECTROMAGNETISMO', '020-86', [[1, 12, 14, C40, 'SABIO CALDAS LABORATORIO DE FISICA 02'], [3, 12, 14, C34, 'AULA 403'], [6, 10, 12, C40, 'SABIO CALDAS AULA 802']]],
];
/** Siete materias entre las 6 y las 22 horas, como en `REAL_WEEK`. */
export const HEAVY_WEEK = [
  ['ALGEBRA LINEAL', '005-1', [[1, 6, 8, C40, 'SABIO CALDAS AULA 404'], [3, 8, 10, C40, 'SABIO CALDAS AULA 403'], [5, 6, 8, 'Edificio Crisanto Luque', 'AULA DE CLASE 906']]],
  ['ANALISIS DE CIRCUITOS I Y LABORATORIO', '005-6', [[1, 8, 9, null, 'POR ASIGNAR'], [1, 9, 10, C40, 'SABIO CALDAS AULA 404'], [2, 8, 10, C40, 'SABIO CALDAS LABORATORIO ELECTRONICA A'],
    [4, 8, 9, null, 'POR ASIGNAR'], [4, 9, 10, C34, 'AULA 301']]],
  ['DISEÑO DIGITAL CON MICROCONTROLADORES', '005-4', [[2, 14, 16, C40, 'SABIO CALDAS LABORATORIO ELECTRONICA A'], [4, 14, 15, null, 'POR ASIGNAR'],
    [4, 15, 16, C40, 'SABIO CALDAS AULA 801'], [5, 14, 15, null, 'POR ASIGNAR'], [5, 15, 16, 'Edificio Crisanto Luque', 'AULA DE CLASE 905']]],
  ['TRANSFORMADORES', '005-1', [[1, 14, 15, C40, 'SABIO CALDAS AULA 405'], [1, 15, 16, null, 'POR ASIGNAR'], [3, 12, 13, C40, 'SABIO CALDAS AULA 404'], [3, 13, 14, null, 'POR ASIGNAR'],
    [4, 10, 12, C40, 'SABIO CALDAS LABORATORIO DE MAQUINAS ELECTRICAS A']]],
  ['ANALISIS DE CIRCUITOS II Y LABORATORIO', '005-5', [[2, 10, 12, C40, 'SABIO CALDAS LABORATORIO DE CIRCUITOS ELECTRICOS'], [3, 6, 7, C40, 'SABIO CALDAS AULA 800'],
    [3, 7, 8, null, 'POR ASIGNAR'], [4, 6, 7, C40, 'SABIO CALDAS AULA 405'], [4, 7, 8, null, 'POR ASIGNAR']]],
  ['ELECTRONICA II', '005-3', [[1, 10, 12, C40, 'SABIO CALDAS LABORATORIO ELECTRONICA A'], [3, 20, 21, C40, 'SABIO CALDAS AULA 804'], [3, 21, 22, null, 'POR ASIGNAR'],
    [4, 16, 17, C34, 'AULA 402'], [4, 17, 18, null, 'POR ASIGNAR']]],
  ['FISICA III: ONDAS Y FISICA MODERNA', '015-24', [[2, 16, 18, C40, 'SABIO CALDAS LABORATORIO DE FISICA 03'], [5, 16, 17, null, 'POR ASIGNAR'],
    [5, 17, 18, C40, 'SABIO CALDAS AULA 405'], [6, 10, 11, null, 'POR ASIGNAR'], [6, 11, 12, C40, 'SABIO CALDAS AULA 405']]],
];
const toSession = ([day, startHour, endHour, campus, room]) => ({ day, startHour, endHour, campus: campus && { id: 1, name: campus }, room });

/**
 * Abre el planificador de un invitado con una semana como las de arriba. Las materias son de la oferta de prueba, con otro
 * nombre y otras clases: así también se pueden abrir y ver sus grupos. `credits` cambia los de todas.
 */
export async function openWeek(page, request, week, { credits } = {}) {
  const { items } = await catalog(request, 'subjects');
  const colors = ['#CFB9FF', '#ABEBC6', '#FAE9B7', '#D7D1FF', '#DAFFAA', '#FAD0D2', '#E8E8E8'];
  const entries = week.map(([name, code, sessions], index) => {
    const { groups: [group], ...subject } = items[index];
    return { groupId: group.id, color: colors[index], subject: { ...subject, name, ...(credits !== undefined && { credits }) }, group: { ...group, code, sessions: sessions.map(toSession) } };
  });
  await page.addInitScript((data) => localStorage.setItem('nexo.guest', data), JSON.stringify({ ...await guestData(request), entries }));
  await page.goto('/planificador');
  await expect(calendarItem(page, /./).first()).toBeVisible();
}

/** Cuántos píxeles le faltan al calendario para verse entero, sin desplazarlo ni desplazar la página. */
export const hiddenHeight = (page) => page.locator('[data-calendar]').evaluate((frame) =>
  Math.max(frame.scrollHeight - frame.clientHeight, Math.ceil(frame.getBoundingClientRect().bottom - innerHeight), scrollY));

/** Clases y vistas previas a las que no se les lee todo dentro de sus horas. */
export const cutTexts = (page) => page.locator('[data-calendar]').evaluate((frame) =>
  [...frame.querySelectorAll('button, [data-preview]:not([data-preview=crossed])')]
    .filter((item) => item.scrollHeight > item.clientHeight || item.scrollWidth > item.clientWidth).map((item) => item.innerText));

/** Tamaño de la letra de las clases, en píxeles. */
export const letter = (page) => calendarItem(page, /./).first().evaluate((item) => parseFloat(getComputedStyle(item).fontSize));

export { expect };
