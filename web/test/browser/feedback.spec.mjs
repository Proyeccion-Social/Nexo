// Feature 13: mi cuenta, el formulario de reporte y mis reportes. La bandeja está en admin.spec.mjs.
import { createAccount, emailedToken, expect, notice, REJECTED, test, watchRequests } from './support.mjs';

// Una lista nueva por prueba: aquí algunas le agregan elementos, y una fija la compartirían todas.
test.use({ allowed: async ({}, use) => { await use([REJECTED]); } });

const main = (page) => page.getByRole('main');
const dialog = (page) => page.getByRole('dialog');
const heading = (page) => page.getByRole('heading', { level: 1 });
const openReport = (page) => page.getByRole('contentinfo').getByRole('button', { name: 'Reportar un problema' }).click();

async function fillReport(page, type, description) {
  await dialog(page).getByLabel('¿Qué quieres reportar?').selectOption(type);
  await dialog(page).getByLabel('Descripción').fill(description);
  await dialog(page).getByRole('button', { name: 'Enviar reporte' }).click();
}

test('R120: mi cuenta muestra los datos propios y sus opciones', async ({ page, account }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: 'Mi cuenta' }).click();
  await expect(heading(page)).toHaveText('Mi cuenta');
  const { entrySemester } = await account.call('GET', '/auth/me');
  for (const text of [account.nickname, `${account.email} (confirmado)`, account.studentCode, entrySemester]) {
    await expect(main(page).getByText(text, { exact: true })).toBeVisible();
  }
  await main(page).getByRole('link', { name: 'Ver mis reportes' }).click();
  await expect(heading(page)).toHaveText('Mis reportes');
  await page.goBack();
  await main(page).getByRole('link', { name: 'Cambiar contraseña' }).click();
  await expect(heading(page)).toHaveText('Recuperar contraseña');
  await expect(page.getByLabel('Correo institucional')).toHaveValue(account.email);
});

test('R120, R123: sin sesión, invitan a ingresar y no piden datos', async ({ page }) => {
  const seen = watchRequests(page);
  for (const path of ['/cuenta', '/mis-reportes']) {
    await page.goto(path);
    await expect(main(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Crear cuenta' })).toBeVisible();
  }
  expect(seen.filter((request) => !request.includes('/catalog/'))).toEqual([]);
});

test('R121: eliminar la cuenta explica qué se borra, pide la contraseña y cierra la sesión', async ({ page, account, request }) => {
  await account.schedule('Principal');
  await page.goto('/cuenta');
  const open = () => main(page).getByRole('button', { name: 'Eliminar cuenta' }).click();
  const confirm = () => dialog(page).getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await open();
  await expect(dialog(page)).toContainText('todos tus horarios');
  await expect(dialog(page)).toContainText('tus reportes y sus respuestas');
  await confirm();
  await expect(dialog(page).getByRole('alert')).toHaveText('Escribe tu contraseña.');
  await dialog(page).getByLabel('Escribe tu contraseña').fill('no-es-esta');
  await confirm();
  await expect(dialog(page).getByRole('alert')).toHaveText('La contraseña no coincide.');
  await dialog(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await account.call('GET', '/schedules')).toHaveLength(1);

  await open();
  await dialog(page).getByLabel('Escribe tu contraseña').fill(account.password);
  await confirm();
  await expect(notice(page, 'Tu cuenta se eliminó.')).toBeVisible();
  await expect(heading(page)).toHaveText('Arma tu horario antes de inscribirlo');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Ingresar' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Ingresar' })).toBeVisible();
  const { email, password } = account;
  expect((await request.post('/api/v1/auth/login', { data: { email, password } })).status()).toBe(401);
});

test('R121: una cuenta sin verificar también se puede eliminar', async ({ page, account }) => {
  await account.setup('unverify');
  await page.goto('/cuenta');
  await expect(main(page).getByText(`${account.email} (sin confirmar)`)).toBeVisible();
  await main(page).getByRole('button', { name: 'Eliminar cuenta' }).click();
  await dialog(page).getByLabel('Escribe tu contraseña').fill(account.password);
  await dialog(page).getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await expect(notice(page, 'Tu cuenta se eliminó.')).toBeVisible();
});

test('R122: el reporte lleva solo el contexto anunciado y aparece en mis reportes', async ({ page, account }) => {
  await page.goto('/mis-reportes?q=secreto#token=secreto');
  await expect(main(page).getByText('Aún no has enviado reportes.')).toBeVisible();
  await openReport(page);
  await dialog(page).getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Elige qué quieres reportar.');
  await fillReport(page, 'Falla de Nexo', 'Corto');
  await expect(dialog(page).getByRole('alert')).toContainText('al menos 10 caracteres');
  expect((await account.call('GET', '/me/reports')).total).toBe(0);

  const sending = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/reports'));
  await fillReport(page, 'Falla de Nexo', 'El menú no abre en mi celular.\n<img src=x onerror=alert(1)>');
  expect((await sending).postDataJSON()).toEqual({
    type: 'FALLO_APP', description: 'El menú no abre en mi celular.\n<img src=x onerror=alert(1)>',
    context: { path: '/mis-reportes', appVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/), screen: { width: expect.any(Number), height: expect.any(Number) } },
  });
  await expect(notice(page, 'Reporte enviado. Sigue su estado en «Mis reportes».')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  // La lista abierta se actualiza sola, y lo escrito se muestra como texto.
  const card = page.getByRole('article');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Falla de Nexo');
  await expect(card).toContainText('Pendiente');
  await expect(card).toContainText('<img src=x onerror=alert(1)>');
  await expect(card.locator('img')).toHaveCount(0);
});

test('R122: sin sesión se invita a ingresar, también desde el menú del celular', async ({ page, request }) => {
  const person = await createAccount(request);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/guia');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('menuitem', { name: 'Reportar un problema' }).click();
  await expect(dialog(page)).toContainText('Ingresa para reportar.');
  // Cerrar el ingreso sin entrar descarta el reporte.
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
  await expect(dialog(page)).toHaveAccessibleName('Ingresar');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  await openReport(page);
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
  await dialog(page).getByLabel('Correo institucional').fill(person.email);
  await dialog(page).getByLabel('Contraseña').fill(person.password);
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
  await expect(dialog(page)).toHaveAccessibleName('Reportar un problema');
  await fillReport(page, 'Sugerencia', 'Agreguen un mapa de las sedes.');
  await expect(notice(page, 'Reporte enviado.')).toBeVisible();
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Reportar un problema' })).toBeFocused();
});

test('R122: en el celular, la barra del planificador no tapa los enlaces del pie', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/planificador');
  await expect(page.getByRole('button', { name: 'Buscar materias' }).last()).toBeInViewport();
  await openReport(page);
  await expect(dialog(page)).toContainText('Ingresa para reportar.');
});

test('R122: sin verificar explica cómo confirmar el correo y reconoce que ya se confirmó', async ({ page, account, request }) => {
  await account.setup('unverify');
  await page.goto('/guia');
  await openReport(page);
  await expect(dialog(page)).toContainText(account.email);
  await dialog(page).getByRole('button', { name: 'Reenviar enlace' }).click();
  await expect(dialog(page).getByRole('status').filter({ hasText: `Te enviamos un enlace a ${account.email}.` })).toBeAttached();
  await page.keyboard.press('Escape');
  // Lo confirma en otra pestaña o en otro equipo.
  expect((await request.post('/api/v1/auth/verify', { data: { token: await emailedToken(request, account.email) } })).ok()).toBe(true);
  await openReport(page);
  await expect(dialog(page).getByLabel('Descripción')).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Correo sin verificar' })).toHaveCount(0);
});

test('R122: al llegar al límite del día se ve el motivo y no se pierde lo escrito', async ({ page, account, allowed }) => {
  allowed.push(/status of 429/);
  for (let index = 1; index <= 10; index++) await account.report(`Reporte de prueba ${index}`);
  await page.goto('/guia');
  await openReport(page);
  await fillReport(page, 'Sugerencia', 'Este es el número once.');
  await expect(dialog(page).getByRole('alert')).toContainText('Ya enviaste 10 reportes en 24 horas.');
  await expect(dialog(page).getByLabel('Descripción')).toHaveValue('Este es el número once.');
});

test('R123: se ve la respuesta del administrador, sin su nombre', async ({ page, account, request }) => {
  const { id } = await account.report('El aula del grupo no existe.');
  const admin = await createAccount(request);
  await admin.setup('promote');
  await admin.attend(id, 'RESUELTO', 'Ya corregimos el aula.');
  await page.goto('/mis-reportes');
  const card = page.getByRole('article');
  await expect(card).toContainText('Resuelto');
  await expect(card).toContainText('Ya corregimos el aula.');
  await expect(card).toContainText('Respuesta del');
  await expect(page.getByRole('main')).not.toContainText(admin.nickname);
});

test('R123: más de una página de reportes, y un error se puede reintentar', async ({ page, account, allowed }) => {
  allowed.push(/net::ERR_FAILED/);
  for (let index = 1; index <= 21; index++) {
    if (index % 10 === 1) await account.setup('age');
    await account.report(`Reporte de prueba ${index}`);
  }
  await page.route('**/api/v1/me/reports*', (route) => route.abort(), { times: 1 });
  await page.goto('/mis-reportes');
  await expect(main(page).getByRole('alert')).toContainText('No hay conexión');
  await main(page).getByRole('button', { name: 'Reintentar' }).click();
  await expect(main(page).getByRole('status')).toHaveText('20 de 21 reportes');
  await expect(page.getByRole('article').first()).toContainText('Reporte de prueba 21');
  await main(page).getByRole('button', { name: 'Ver más' }).click();
  await expect(main(page).getByRole('status')).toHaveText('21 de 21 reportes');
  await expect(page.getByRole('article').last()).toContainText('Reporte de prueba 1');
  await expect(main(page).getByRole('button', { name: 'Ver más' })).toHaveCount(0);
});
