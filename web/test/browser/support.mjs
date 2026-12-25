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
    await page.addInitScript((data) => { if (!localStorage.getItem('nexo.guest')) localStorage.setItem('nexo.guest', data); },
      JSON.stringify(await guestData(request, groups, blocks)));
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
  page: async ({ page, allowed }, use) => {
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
 * Falla si axe encuentra algún incumplimiento de WCAG 2.2, niveles A y AA.
 * Espera a que terminen las animaciones: a medio aparecer, los colores no son los finales.
 */
export async function expectAccessible(page) {
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map(({ finished }) => finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target, failureSummary }) => `${target} ${failureSummary}`).join(' | ')}`)).toEqual([]);
}

/** Busca una materia y abre sus grupos en los resultados. */
export async function openResult(page, subject) {
  const answer = page.waitForResponse((response) => new URL(response.url()).searchParams.get('q') === subject);
  await page.getByRole('searchbox', { name: 'Buscar' }).fill(subject);
  await answer;
  const card = page.getByRole('article').filter({ hasText: subject });
  await card.getByRole('button').first().click();
  return card;
}

/** Agrega un grupo desde la búsqueda y espera a que el servidor lo acepte. */
export async function addSubject(page, subject, code) {
  const card = await openResult(page, subject);
  await card.getByRole('button', { name: `Agregar ${subject}, grupo ${code}` }).click();
  await expect(notice(page, `${subject} agregada.`)).toBeVisible();
}

/** Fila de una materia o de un bloque en la tabla. */
export const row = (page, name) => page.getByRole('table').getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });

const PLAN_HEADER = 'codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos';
/** CSV de un plan ficticio: ni los códigos ni los créditos son de la universidad. */
export const planCsv = (...lines) => ({ name: 'plan-ficticio.csv', mimeType: 'text/csv', buffer: Buffer.from([PLAN_HEADER, ...lines].join('\n')) });

/** Abre la vista de planes y revisa un archivo. */
export async function reviewPlan(page, project, file, version = 'Pensum nuevo') {
  const combobox = page.getByRole('combobox', { name: 'Proyecto curricular' });
  await combobox.click();
  await combobox.fill(project);
  await page.getByRole('listbox', { name: 'Opciones' }).getByRole('option').first().click();
  await page.getByLabel('Versión').selectOption(version);
  await page.getByLabel('Archivo CSV').setInputFiles(file);
  await page.getByRole('button', { name: 'Revisar archivo' }).click();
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

/** Espera a que un lector de pantalla reciba el texto. */
export const expectAnnounced = (page, text) => expect(page.getByRole('status').filter({ hasText: text }).first()).toBeAttached();

/** Bloque o clase en el calendario de la semana. */
export const calendarItem = (page, name) => page.getByRole('group', { name: /^Calendario de/ }).getByRole('button', { name });

/** Aviso visible con ese texto. */
export const notice = (page, text) => page.getByRole('region', { name: /^Avisos/ }).getByRole('listitem').filter({ hasText: text });

export { expect };
