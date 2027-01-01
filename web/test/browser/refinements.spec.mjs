// Feature 19: ajustes de la revisión de interfaz.
import { expect, test } from '@playwright/test';

test('la contraseña se puede mirar y volver a ocultar sin perder lo escrito', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'Ingresar' }).click();
  const dialog = page.getByRole('dialog');
  const field = dialog.getByLabel('Contraseña');
  await field.fill('Clave-de-prueba-1');
  await expect(field).toHaveAttribute('type', 'password');
  await dialog.getByRole('button', { name: 'Mostrar' }).click();
  await expect(field).toHaveAttribute('type', 'text');
  await expect(field).toHaveValue('Clave-de-prueba-1');
  await dialog.getByRole('button', { name: 'Ocultar' }).click();
  await expect(field).toHaveAttribute('type', 'password');
});

test('en el celular, cerrar el aviso y los enlaces del pie miden al menos 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/guia');
  const footer = page.getByRole('contentinfo');
  for (const target of [page.getByRole('button', { name: 'Cerrar aviso' }),
    footer.getByRole('link', { name: 'Términos y condiciones' }), footer.getByRole('button', { name: 'Reportar un problema' })]) {
    const { width, height } = await target.boundingBox();
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  }
});

test('la guía y Mis horarios sin sesión llevan al planificador', async ({ page }) => {
  await page.goto('/guia');
  await page.getByRole('main').getByRole('link', { name: 'Armar mi horario' }).click();
  await expect(page).toHaveURL(/\/planificador$/);
  await page.goto('/horarios');
  await page.getByRole('main').getByRole('link', { name: 'Ir al planificador' }).click();
  await expect(page).toHaveURL(/\/planificador$/);
});
