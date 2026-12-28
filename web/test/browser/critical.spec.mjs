// R064: los flujos críticos por la interfaz, en los tres motores. Buscar, agregar, cambiar de grupo y guardar están en main.spec.mjs.
import { addSubject, calendarItem, card, createAccount, emailedToken, expect, group, newPerson, notice, openPlanner, openResult, openSearch, openTab, REJECTED, settled, test } from './support.mjs';

test.use({ allowed: [REJECTED] });

const dialog = (page) => page.getByRole('dialog');
const main = (page) => page.getByRole('main');
const banner = (page) => page.getByRole('banner');

async function signIn(page, { email, password }) {
  await banner(page).getByRole('button', { name: 'Ingresar' }).click();
  await dialog(page).getByLabel('Correo institucional').fill(email);
  await dialog(page).getByLabel('Contraseña').fill(password);
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
}
/** Abre la lista de un filtro, si no lo está, y pulsa una opción. La lista queda abierta: admite varias. */
async function choose(page, field, text) {
  await settled(page);
  const list = page.getByRole('listbox', { name: field });
  if (!(await list.isVisible())) {
    await page.getByRole('group', { name: 'Filtros' }).getByRole('button', { name: new RegExp(`^${field}`) }).click();
    await expect(list).toBeVisible();
    await settled(page);
  }
  await list.getByRole('option').filter({ hasText: text }).first().click();
}

test('un estudiante se registra, arma su horario y reporta; un administrador responde; lee la respuesta y elimina su cuenta', async ({ page, browser, request }) => {
  test.slow();
  const person = newPerson();
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await dialog(page).getByRole('region', { name: 'Términos y condiciones de uso' }).evaluate((box) => { box.scrollTop = box.scrollHeight; });
  await dialog(page).getByRole('checkbox').check();
  await dialog(page).getByRole('button', { name: 'Continuar' }).click();
  await dialog(page).getByLabel('Correo institucional').fill(person.email);
  await dialog(page).getByLabel('Apodo').fill(person.nickname);
  await dialog(page).getByLabel('Código estudiantil').fill(person.studentCode);
  await dialog(page).getByLabel('Contraseña').fill(person.password);
  await dialog(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await dialog(page).getByRole('button', { name: 'Sí, es mi correo' }).click();
  await dialog(page).getByRole('button', { name: 'Entendido' }).click();
  await page.goto(`/verificar#token=${await emailedToken(request, person.email)}`);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByLabel('Contraseña').fill(person.password);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByRole('button', { name: 'Crear mi primer horario' }).click();
  await dialog(page).getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Horario 1');
  await addSubject(page, 'Cálculo Diferencial', '020-81');

  const description = `El salón del lunes no es el publicado (${person.nickname}).`;
  await page.getByRole('contentinfo').getByRole('button', { name: 'Reportar un problema' }).click();
  await dialog(page).getByLabel('¿Qué quieres reportar?').selectOption('Cambio de salón');
  await dialog(page).getByLabel('Descripción').fill(description);
  await dialog(page).getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(dialog(page)).toHaveCount(0);

  // Otra persona, en su propio navegador.
  const admin = await createAccount(request);
  await admin.setup('promote');
  const office = await browser.newContext({ locale: 'es-CO', baseURL: test.info().project.use.baseURL });
  const desk = await office.newPage();
  const problems = [];
  desk.on('console', (message) => { if (message.type() === 'error' && !REJECTED.test(message.text())) problems.push(message.text()); });
  desk.on('pageerror', (error) => problems.push(String(error)));
  await desk.goto('/');
  await signIn(desk, admin);
  await desk.getByRole('navigation').getByRole('link', { name: 'Administrar' }).click();
  await desk.getByRole('navigation', { name: 'Administración' }).getByRole('link', { name: 'Reportes' }).click();
  await desk.getByRole('article').filter({ hasText: description }).getByRole('button', { name: /^Atender el reporte/ }).click();
  await dialog(desk).getByLabel('Estado nuevo').selectOption('Resuelto');
  await dialog(desk).getByLabel('Nota').fill('Gracias. Ya corregimos el salón.');
  await dialog(desk).getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(notice(desk, /: resuelto\.$/)).toBeVisible();
  await office.close();
  expect(problems).toEqual([]);

  await banner(page).getByRole('button', { name: person.nickname }).click();
  await page.getByRole('menuitem', { name: 'Mis reportes' }).click();
  await expect(page.getByRole('article')).toContainText('Resuelto');
  await expect(page.getByRole('article')).toContainText('Ya corregimos el salón.');

  await banner(page).getByRole('button', { name: person.nickname }).click();
  await page.getByRole('menuitem', { name: 'Mi cuenta' }).click();
  await expect(main(page).getByText(`${person.studentCode.slice(0, 4)}-${person.studentCode[4]}`, { exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Eliminar cuenta' }).click();
  await dialog(page).getByLabel(/contraseña/).fill(person.password);
  await dialog(page).getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
  await signIn(page, person);
  await expect(dialog(page).getByRole('alert')).not.toBeEmpty();
  await expect(banner(page).getByRole('button', { name: person.nickname })).toHaveCount(0);
});

test('elegir un grupo que se cruza dice con cuál, y el horario no cambia', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [['Cálculo Diferencial', '020-83']]);
  const found = await openResult(page, 'Seminario de Ingeniería');
  const blocked = group(found, '020-81');
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  // `force` no espera a que la ficha termine de abrirse.
  await settled(page);
  await blocked.click({ force: true });
  await expect(notice(page, /Cálculo Diferencial.* se cruza con |se cruza con Cálculo Diferencial/)).toBeVisible();
  await openTab(page, 'Mis materias (1)');
  await expect(card(page, 'Cálculo Diferencial')).toHaveCount(1);
  await expect(card(page, 'Seminario de Ingeniería')).toHaveCount(0);
  await expect(calendarItem(page, /^Seminario de Ingeniería/)).toHaveCount(0);
});

test('filtrar por sede y por plan, y quitar los filtros', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openSearch(page);
  const cards = page.getByRole('article');
  const other = cards.filter({ hasText: 'Análisis de Sistemas' });
  await expect(other).toBeVisible();
  const all = await cards.count();
  /** Aplica un filtro y comprueba que se ven exactamente las materias que respondió la API. */
  const filter = async (field, text, sent) => {
    const answer = page.waitForResponse((response) => response.url().includes('/catalog/subjects?') && sent(new URL(response.url()).searchParams));
    await choose(page, field, text);
    const { items } = await (await answer).json();
    await expect(cards).toHaveCount(items.length);
    for (const { name } of items.slice(0, 3)) await expect(cards.filter({ hasText: name }).first()).toBeVisible();
  };
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  // Sistemas (020) no tiene la materia en Bosa, y sí tiene clases allí: al elegir el plan, la sede se conserva.
  await filter('Sede', 'Ciudadela Universitaria Bosa Porvenir', (params) => params.has('campusId'));
  await expect(other).toHaveCount(0);
  await filter('Plan de estudios', '020', (params) => params.has('studyPlanId') && params.has('campusId'));
  await filter('Sede', 'Todas', (params) => params.has('studyPlanId') && !params.has('campusId'));
  await expect(other).toBeVisible();
  // La respuesta sin filtros puede venir de la que ya se tenía: aquí solo importa lo que se ve.
  await choose(page, 'Plan de estudios', 'Todos');
  await expect(cards).toHaveCount(all);
});

test('contraseña olvidada: entra con la nueva y la anterior deja de servir', async ({ page, request }) => {
  const person = await createAccount(request);
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'Ingresar' }).click();
  await dialog(page).getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
  // El diálogo se desvanece sobre la vista nueva: el campo se busca en ella.
  await main(page).getByLabel('Correo institucional').fill(person.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(main(page)).toContainText('Si existe una cuenta con ese correo');
  await page.goto(`/restablecer#token=${await emailedToken(request, person.email)}`);
  await page.getByLabel('Contraseña nueva').fill('Otra-clave-2');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(main(page)).toContainText('Contraseña cambiada');
  await signIn(page, person);
  await expect(dialog(page).getByRole('alert')).not.toBeEmpty();
  await dialog(page).getByLabel('Contraseña').fill('Otra-clave-2');
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
  await expect(banner(page).getByRole('button', { name: person.nickname })).toBeVisible();
});
