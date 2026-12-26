// R087: reenviar el enlace, recuperar la contraseña y aviso de las cuentas anteriores sin verificar.
import { emailedToken, expect, expectAccessible, group, newPerson, notice, openResult, REJECTED, test } from './support.mjs';

test.use({ allowed: [REJECTED] });

const banner = (page) => page.getByRole('banner');
const main = (page) => page.getByRole('main');

async function signOut(page, nickname) {
  await banner(page).getByRole('button', { name: nickname }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
}

test('recuperar la contraseña desde el ingreso y entrar con la nueva', async ({ page, request, account }) => {
  await page.goto('/');
  await signOut(page, account.nickname);
  await banner(page).getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('dialog').getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recuperar contraseña');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expectAccessible(page);
  await page.getByLabel('Correo institucional').fill(account.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(main(page)).toContainText('Si existe una cuenta con ese correo');

  const link = await emailedToken(request, account.email);
  await page.goto(`/restablecer#token=${link}`);
  await expectAccessible(page);
  await page.getByLabel('Contraseña nueva').fill('Otra-clave-2');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(main(page)).toContainText('Contraseña cambiada');
  await main(page).getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('dialog').getByLabel('Correo institucional').fill(account.email);
  await page.getByRole('dialog').getByLabel('Contraseña').fill('Otra-clave-2');
  await page.getByRole('dialog').getByRole('button', { name: 'Ingresar' }).click();
  await expect(banner(page).getByRole('button', { name: account.nickname })).toBeVisible();

  await page.goto(`/restablecer#token=${link}x`);
  await page.getByLabel('Contraseña nueva').fill('Otra-clave-3');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(main(page).getByRole('alert')).toContainText('ya se usó o venció');
});

test('cambiar la contraseña con la sesión abierta la cierra y lo dice', async ({ page, request, account }) => {
  await page.goto('/recuperar');
  await expect(banner(page).getByRole('button', { name: account.nickname })).toBeVisible();
  await page.getByLabel('Correo institucional').fill(account.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(main(page)).toContainText('Si existe una cuenta');
  await page.goto(`/restablecer#token=${await emailedToken(request, account.email)}`);
  await page.getByLabel('Contraseña nueva').fill('Otra-clave-2');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ingresar' });
  await expect(dialog.getByRole('alert').filter({ hasText: 'Tu sesión venció. Ingresa de nuevo para seguir donde estabas.' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
});

test('un enlace vencido ofrece pedir otro', async ({ page, request }) => {
  const person = newPerson();
  await request.post('/api/v1/auth/register', { data: person });
  const first = await emailedToken(request, person.email);
  await page.goto('/verificar');
  await expectAccessible(page);
  await page.getByLabel('Correo institucional').fill(person.email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  // En el mensaje de estado, porque la página ya trae esa frase antes de enviar.
  await expect(main(page).getByRole('status')).toContainText('te enviamos un enlace');
  expect(await emailedToken(request, person.email)).not.toBe(first);
  await page.goto(`/verificar#token=${first}`);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(main(page).getByRole('alert').first()).toContainText('ya se usó o venció');
  await expect(page.getByRole('button', { name: 'Enviar enlace' })).toBeVisible();
});

test('una cuenta anterior sin verificar entra, ve el aviso, no guarda y lo confirma', async ({ page, request, account }) => {
  await account.schedule('Principal');
  await account.setup('unverify');
  await page.goto('/horarios');
  const warning = page.getByRole('complementary', { name: 'Correo sin verificar' });
  await expect(warning).toContainText('Confirma tu correo para guardar cambios.');
  await expect(main(page).getByRole('article')).toHaveCount(1);
  await expectAccessible(page);
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  // El planificador muestra el mensaje con el que la API rechaza el guardado.
  await page.goto('/planificador');
  const card = await openResult(page, 'Cálculo Diferencial');
  await group(card, '020-81').click();
  await expect(notice(page, 'Confirma tu correo para guardar cambios.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Mis materias (0)' })).toBeVisible();

  await warning.getByRole('button', { name: 'Reenviar enlace' }).click();
  await expect(notice(page, `Te enviamos un enlace a ${account.email}.`)).toBeVisible();
  await page.goto(`/verificar#token=${await emailedToken(request, account.email)}`);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(main(page)).toContainText('Tu correo quedó verificado');
  await expect(warning).toHaveCount(0);
});

test('las páginas de la cuenta caben en un celular angosto', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ['/verificar', '/verificar#token=x', '/recuperar', '/restablecer#token=x', '/restablecer']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    await expectAccessible(page);
  }
});
