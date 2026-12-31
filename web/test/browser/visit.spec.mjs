// R186 y D250: cuando termina una sesión no queda nada de lo que buscó esa persona, y una pestaña vieja no toca una sesión nueva.
import { createAccount, expect, notice, openSearch, REJECTED, search, settled, test } from './support.mjs';

test.use({ allowed: [REJECTED], firstVisit: true });

const banner = (page) => page.getByRole('banner');
const dialog = (page) => page.getByRole('dialog');
const signedIn = (page, { nickname }) => expect(banner(page).getByRole('button', { name: nickname })).toBeVisible();
const signedOut = (page) => expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
const box = (page) => page.getByRole('searchbox', { name: 'Buscar materias' });
const tags = (page) => page.getByRole('button', { name: /^Quitar el filtro/ });
const query = (page) => new URL(page.url()).search;

/** Una persona que ingresó, eligió su carrera, filtró, buscó y dejó una materia abierta. */
async function busy(page, account) {
  const { id } = await account.schedule('Principal', [['Cálculo Diferencial', '020-81']]);
  await page.goto(`/planificador/${id}`);
  await openSearch(page);
  await page.getByRole('combobox', { name: '¿Qué estudias?' }).fill('sistemas');
  await page.getByRole('option', { name: 'Ingeniería de Sistemas (020)' }).click();
  await expect(notice(page, 'Tu carrera quedó guardada')).toBeVisible();
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  await page.getByRole('button', { name: 'Más filtros' }).click();
  const filters = page.getByRole('group', { name: 'Filtros' });
  await filters.getByRole('button', { name: /^Mañana/ }).click();
  await filters.getByRole('button', { name: /^Cerrar/ }).click();
  await search(page, 'calculo');
  await page.getByRole('button', { name: 'Cálculo Diferencial', exact: true }).first().click();
  await expect.poll(() => query(page)).toContain('q=calculo');
  await expect(tags(page)).toHaveCount(2);
  return id;
}

/** Nada de esa persona en la pantalla, en el navegador ni en la dirección. */
async function expectNoTrace(page, { schedule = null } = {}) {
  await signedOut(page);
  await expect.poll(() => query(page)).toBe('');
  const kept = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(kept.local['nexo.career'] ?? null).toBeNull();
  expect(kept.local['nexo.currentSchedule'] ?? null).toBe(schedule);
  expect(JSON.stringify(kept)).not.toMatch(/calculo|"020"|Principal/i);
  if (!/\/planificador/.test(page.url())) return;
  await openSearch(page);
  await expect(box(page)).toHaveValue('');
  await expect(tags(page)).toHaveCount(0);
  await expect(page.getByRole('article').getByRole('button', { expanded: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: '¿Qué estudias?' })).toBeVisible();
}

async function signOut(page, account) {
  await banner(page).getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await signedOut(page);
}
async function signIn(page, person, open = () => banner(page).getByRole('button', { name: 'Ingresar' }).click()) {
  await open();
  await dialog(page).getByLabel('Correo institucional').fill(person.email);
  await dialog(page).getByLabel('Contraseña').fill(person.password);
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
  await signedIn(page, person);
}
/** La sesión deja de valer en el servidor, y la próxima solicitud lo descubre. */
async function expire(page) {
  await page.context().clearCookies({ name: 'nexo_refresh' });
  await page.route('**/api/v1/**', (route) => (route.request().headers().authorization && !route.request().url().includes('/auth/')
    ? route.fulfill({ status: 401, json: { message: 'Token vencido' } }) : route.fallback()), { times: 1 });
}
/** Hace algo que habla con el servidor. */
const touch = (page) => page.getByRole('button', { name: 'Quitar Cálculo Diferencial', exact: true }).click();
const mine = (page) => page.getByRole('tab', { name: /^Mis materias/ }).click();

test('salir no deja la búsqueda, los filtros ni la carrera, y Atrás, Adelante y recargar no los traen', async ({ page, account }) => {
  const id = await busy(page, account);
  // Un paso más en el historial, con la búsqueda en su dirección.
  await page.getByRole('link', { name: /^Guía/ }).first().click();
  await expect(page).toHaveURL(/\/guia$/);
  await page.goBack();
  await expect.poll(() => query(page)).toContain('q=calculo');
  await signOut(page, account);
  await expectNoTrace(page);
  await page.goForward();
  await expect(page).toHaveURL(/\/guia$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/planificador/);
  await expectNoTrace(page);
  await page.reload();
  await expectNoTrace(page);
  expect(id).toBeTruthy();
});

test('salir desde otra vista tampoco deja que Atrás la traiga', async ({ page, account }) => {
  await busy(page, account);
  await page.getByRole('link', { name: /^Guía/ }).first().click();
  await signOut(page, account);
  await page.goBack();
  await expect(page).toHaveURL(/\/planificador/);
  await expectNoTrace(page);
});

test('una sesión vencida se limpia igual; la misma persona vuelve a su horario', async ({ page, account }) => {
  await account.schedule('Otro');
  const id = await busy(page, account);
  await mine(page);
  await expire(page);
  await touch(page);
  await expect(dialog(page)).toContainText('Tu sesión venció');
  const kept = await page.evaluate(() => [localStorage.getItem('nexo.career'), localStorage.getItem('nexo.currentSchedule')]);
  expect(kept).toEqual([null, String(id)]);
  await expect.poll(() => query(page)).toBe('');
  await signIn(page, account, async () => {});
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Principal');
  await openSearch(page);
  await expect(box(page)).toHaveValue('');
});

test('eliminar la cuenta tampoco deja nada', async ({ page, account }) => {
  await busy(page, account);
  await banner(page).getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: 'Mi cuenta' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Eliminar cuenta' }).click();
  await dialog(page).getByLabel('Escribe tu contraseña').fill(account.password);
  await dialog(page).getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(notice(page, 'Tu cuenta se eliminó.')).toBeVisible();
  await expectNoTrace(page);
  await page.goto('/planificador');
  await expectNoTrace(page);
});

test('otra persona ingresa y no ve nada de la anterior; un enlace compartido sí se aplica', async ({ page, account, request }) => {
  const next = await createAccount(request);
  await next.schedule('De la segunda');
  await busy(page, account);
  await signOut(page, account);
  await signIn(page, next);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('De la segunda');
  await openSearch(page);
  await expect(box(page)).toHaveValue('');
  await expect(tags(page)).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: '¿Qué estudias?' })).toBeVisible();
  await page.goto('/planificador?q=bases&dias=2');
  await openSearch(page);
  await expect(box(page)).toHaveValue('bases');
  await expect(page.getByRole('button', { name: 'Quitar el filtro Martes' })).toBeVisible();
});

test('al salir en una pestaña, las demás quedan sin sesión, sin búsqueda y sin carrera; el horario de invitado sigue', async ({ page, context, account }) => {
  await busy(page, account);
  await page.evaluate(() => localStorage.setItem('nexo.prueba', '1'));
  const other = await context.newPage();
  await other.goto('/planificador?q=bases');
  await signedIn(other, account);
  await openSearch(other);
  await expect(box(other)).toHaveValue('bases');
  await signOut(page, account);
  await expectNoTrace(other);
  await expect(dialog(other)).toHaveCount(0);
  await expect(other.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');
});

test.describe('una pestaña vieja descubre tarde que su sesión terminó', () => {
  /**
   * La primera pestaña es la vieja: no recibe los avisos de las demás, como una que el navegador tenía detenida. En la segunda se vence
   * la sesión e ingresa `person`.
   */
  async function replaced(page, context, account, person) {
    await page.addInitScript(() => addEventListener('storage', (event) => event.stopImmediatePropagation(), true));
    await busy(page, account);
    await mine(page);
    const fresh = await context.newPage();
    await fresh.goto('/planificador');
    await signedIn(fresh, account);
    await mine(fresh);
    await expire(fresh);
    await touch(fresh);
    await expect(dialog(fresh)).toContainText('Tu sesión venció');
    await signIn(fresh, person, async () => {});
    await expect(fresh.getByRole('heading', { level: 1 })).toHaveText(person.home);
    await search(fresh, 'bases');
    await expect.poll(() => query(fresh)).toContain('q=bases');
    return fresh;
  }
  const saved = (page) => page.evaluate(() => ({ ...localStorage }));
  /** El token que la pestaña vieja tenía en memoria ya no sirve. */
  const oldTokenFails = (page) => page.route('**/api/v1/**', (route) => (route.request().headers().authorization && !route.request().url().includes('/auth/')
    ? route.fulfill({ status: 401, json: { message: 'Token vencido' } }) : route.fallback()), { times: 1 });

  test('con otra persona: se limpia sola, y la sesión nueva sigue con su búsqueda, su carrera y su horario', async ({ page, context, account, request }) => {
    const next = await createAccount(request);
    await next.schedule('De la segunda');
    await next.schedule('Otro de la segunda');
    const fresh = await replaced(page, context, account, { ...next, home: 'De la segunda' });
    await fresh.getByRole('combobox', { name: '¿Qué estudias?' }).fill('industrial');
    await fresh.getByRole('option', { name: 'Ingeniería Industrial (015)' }).click();
    await expect(tags(fresh)).toHaveCount(1);
    await settled(fresh);
    const [before, address] = [await saved(fresh), fresh.url()];

    await oldTokenFails(page);
    await touch(page);
    await expect(dialog(page)).toContainText('Tu sesión venció');
    await expect.poll(() => query(page)).toBe('');
    expect(await saved(page)).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await openSearch(page);
    await expect(box(page)).toHaveValue('');

    // La sesión nueva no se enteró de nada, y sigue valiendo en el servidor.
    await expect(box(fresh)).toHaveValue('bases');
    expect(fresh.url()).toBe(address);
    await signedIn(fresh, next);
    await fresh.reload();
    await signedIn(fresh, next);
    await expect(fresh.getByRole('heading', { level: 1 })).toHaveText('De la segunda');
    await openSearch(fresh);
    await expect(box(fresh)).toHaveValue('bases');
    await expect(tags(fresh)).toHaveCount(1);
  });

  test('con otra persona, cerrar la sesión en la vieja no cierra la nueva', async ({ page, context, account, request }) => {
    const next = await createAccount(request);
    await next.schedule('De la segunda');
    const fresh = await replaced(page, context, account, { ...next, home: 'De la segunda' });
    const before = await saved(fresh);
    await signOut(page, account);
    expect(await saved(fresh)).toEqual(before);
    await fresh.reload();
    await signedIn(fresh, next);
  });

  test('con la misma persona: sigue con la sesión nueva sin avisar, y no cambia nada de la otra pestaña', async ({ page, context, account }) => {
    const fresh = await replaced(page, context, account, { ...account, home: 'Principal' });
    const [before, address] = [await saved(fresh), fresh.url()];
    await oldTokenFails(page);
    await touch(page);
    await expect(notice(page, 'Materia quitada.')).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    await signedIn(page, account);
    expect(await saved(page)).toEqual(before);
    await expect(box(fresh)).toHaveValue('bases');
    expect(fresh.url()).toBe(address);
    await fresh.reload();
    await signedIn(fresh, account);
  });
});
