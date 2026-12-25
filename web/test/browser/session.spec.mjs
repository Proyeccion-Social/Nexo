// R045 y R087: la sesión sigue al recargar y entre pestañas, y cerrarla la termina.
import { expect, REJECTED, test } from './support.mjs';

test.use({ allowed: [REJECTED] });

const banner = (page) => page.getByRole('banner');
const signedIn = (page, account) => expect(banner(page).getByRole('button', { name: account.nickname })).toBeVisible();

test('la sesión sigue al recargar, sin ningún token guardado que un script pueda leer', async ({ page, context, account }) => {
  await page.goto('/');
  await signedIn(page, account);
  await page.reload();
  await signedIn(page, account);
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  expect(stored).not.toContain('eyJ');
  expect(stored).not.toContain('nexo_refresh');
  const [cookie] = (await context.cookies()).filter(({ name }) => name === 'nexo_refresh');
  expect([cookie.httpOnly, cookie.sameSite, cookie.path]).toEqual([true, 'Lax', '/api/v1/auth']);
});

test('dos pestañas que renuevan a la vez siguen dentro, y cerrar sesión en una la termina en la otra', async ({ page, context, account }) => {
  await page.goto('/');
  await signedIn(page, account);
  const other = await context.newPage();
  await other.goto('/');
  await signedIn(other, account);
  await Promise.all([page.reload(), other.reload()]);
  await signedIn(page, account);
  await signedIn(other, account);

  await banner(page).getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
  await other.reload();
  await expect(banner(other).getByRole('button', { name: 'Ingresar' })).toBeVisible();
  await page.reload();
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
});

test('un visitante no pide renovar ninguna sesión', async ({ page }) => {
  const calls = [];
  page.on('request', (request) => { if (request.url().includes('/api/v1/auth/')) calls.push(request.url()); });
  await page.goto('/');
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
  expect(calls).toEqual([]);
});
