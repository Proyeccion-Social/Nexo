import { expect, test } from './support.mjs';

test('R083: del inicio al planificador con un clic y sin cuenta', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Armar mi horario' }).click();
  await expect(page).toHaveURL(/\/planificador$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');
  await expect(page.getByRole('searchbox', { name: 'Buscar' })).toBeVisible();
});

test('R083: sin sesión ofrece crear cuenta e ingresar; con sesión, los horarios', async ({ page, account }) => {
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: `Hola, ${account.nickname}` })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Armar mi horario' })).toBeVisible();
  await expect(main.getByRole('button')).toHaveCount(0);
  await main.getByRole('link', { name: 'Ir a mis horarios' }).click();
  await expect(page).toHaveURL(/\/horarios$/);
  await page.getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await page.getByRole('link', { name: 'Nexo, ir al inicio' }).click();
  await expect(main.getByRole('button')).toHaveText(['Crear cuenta', 'Ingresar']);
  await main.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('dialog', { name: 'Antes de crear tu cuenta' })).toBeVisible();
  await page.keyboard.press('Escape');
  await main.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('dialog', { name: 'Ingresar' })).toBeVisible();
});

test('R083: todos los enlaces tienen destino y nada anuncia funciones futuras', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Oferta vigente: 2027-1.')).toBeVisible();
  const paths = await page.getByRole('link').evaluateAll((links) => [...new Set(links.map((link) => new URL(link.href).pathname))]);
  expect(paths.sort()).toEqual(['/', '/guia', '/horarios', '/planificador', '/terminos']);
  await expect(page.locator('a:not([href])')).toHaveCount(0);
  await expect(page.getByText(/próximamente|muy pronto|en construcción/i)).toHaveCount(0);
  for (const section of await page.getByRole('main').locator('section').all()) expect((await section.innerText()).trim()).not.toBe('');
});

test.describe('con la API caída', () => {
  test.use({ allowed: [/Failed to load resource/] });
  test('R083: el inicio se ve completo y solo omite el semestre', async ({ page }) => {
    await page.route('**/api/**', (route) => route.abort());
    await page.goto('/');
    await expect(page.getByText('Busca en la oferta, combina grupos')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Guarda tus horarios', 'Cómo funciona']);
    await expect(page.getByText(/2027/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Armar mi horario' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('No se pudo abrir el planificador');
    await page.unroute('**/api/**');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');
  });
});
