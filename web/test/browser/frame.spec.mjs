import { expect, openPlanner, test } from './support.mjs';

const VIEWS = [
  ['/', 'Arma tu horario antes de inscribirlo', 'Inicio'], ['/planificador', 'Horario de invitado', 'Planificador'],
  ['/horarios', 'Mis horarios', 'Mis horarios'], ['/cuenta', 'Mi cuenta', 'Mi cuenta'], ['/mis-reportes', 'Mis reportes', 'Mis reportes'],
  ['/guia', 'Guía de inscripción en el SGA', 'Guía de inscripción en el SGA'],
  ['/terminos', 'Términos y condiciones', 'Términos y condiciones'], ['/no-existe', 'Esta página no existe', 'Esta página no existe'],
];
const heading = (page) => page.getByRole('heading', { level: 1 });

for (const [path, text, title] of VIEWS) {
  test(`R027: ${path} abre directo, se puede recargar y tiene título y pie`, async ({ page }) => {
    await page.goto(path);
    for (const visit of ['abrir', 'recargar']) {
      await expect(heading(page), visit).toHaveText(text);
      await expect(page).toHaveTitle(`${title} · Nexo`);
      await page.reload();
    }
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('Nexo no es un sistema oficial');
    await expect(footer).toContainText('puede tener errores');
    await expect(footer).toContainText('Proyección Social');
    await expect(footer.getByRole('link', { name: 'Términos y condiciones' })).toHaveAttribute('href', '/terminos');
    await expect(page.getByRole('banner')).not.toContainText('Proyección Social');
  });
}

test('R027: al navegar, el foco va al encabezado y Atrás vuelve a la vista anterior', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Guía SGA' }).click();
  await expect(heading(page)).toHaveText('Guía de inscripción en el SGA');
  await expect(heading(page)).toBeFocused();
  await expect(page.getByRole('link', { name: 'Guía SGA' }).first()).toHaveAttribute('aria-current', 'page');
  await page.getByRole('contentinfo').getByRole('link').click();
  await expect(heading(page)).toHaveText('Términos y condiciones');
  await expect(heading(page)).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(/\/guia$/);
  await expect(heading(page)).toHaveText('Guía de inscripción en el SGA');
});

test('R057: el primer Tab ofrece saltar al contenido', async ({ page }) => {
  await page.goto('/guia');
  await expect(heading(page)).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveURL(/\/guia$/);
});

test('R059: la franja se cierra una vez y no vuelve; el aviso sigue en el pie', async ({ page }) => {
  await page.goto('/');
  const strip = page.getByRole('complementary', { name: 'Aviso' });
  await expect(strip).toContainText('no un sistema oficial');
  await strip.getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(strip).toBeHidden();
  for (const [path, text] of VIEWS) {
    await page.goto(path);
    await expect(heading(page)).toHaveText(text);
    await expect(strip).toBeHidden();
    await expect(page.getByRole('contentinfo')).toContainText('Nexo no es un sistema oficial');
  }
});

test('R027: no queda rastro de Progreso, tampoco con sesión', async ({ page, account }) => {
  await account.schedule('Principal', [['Cálculo Diferencial', '020-81']]);
  for (const path of ['/progreso', '/progress', '/app/']) {
    await page.goto(path);
    await expect(heading(page)).toHaveText('Esta página no existe');
  }
  await page.goto('/planificador');
  await expect(heading(page)).toHaveText('Principal');
  await expect(page.getByText(/progreso|avance/i)).toHaveCount(0);
  // La única barra es la de los créditos.
  await expect(page.locator('progress')).toHaveCount(1);
});

test('R059: la guía conserva sus seis pasos y /terminos muestra los cuatro términos', async ({ page }) => {
  await page.goto('/guia');
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Antes de inscribir', 'Arma alternativas en Nexo',
    'Respeta el límite de créditos', 'Exporta o imprime', 'Inscribe en el SGA oficial', 'Verifica el resultado']);
  await page.goto('/terminos');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(4);
});

for (const session of ['sin sesión', 'con sesión']) {
  test(`R081: ${session}, los enlaces quedan en el centro de la cabecera en todas las vistas`, async ({ page, request }) => {
    if (session === 'con sesión') await openPlanner(page, request, 'cuenta');
    for (const width of [1024, 1366, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      for (const [path] of VIEWS) {
        await page.goto(path);
        await expect(heading(page)).toBeVisible();
        const [header, nav] = [await page.getByRole('banner').boundingBox(), await page.getByRole('navigation', { name: 'Principal' }).boundingBox()];
        expect(Math.abs(nav.x + nav.width / 2 - (header.x + header.width / 2)), `${path} a ${width} px`).toBeLessThanOrEqual(1);
      }
    }
  });
}

test('en el celular la navegación está en el menú', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Planificador', 'Mis horarios', 'Guía SGA', 'Ingresar', 'Crear cuenta', 'Reportar un problema']);
  await page.getByRole('menuitem', { name: 'Ingresar' }).click();
  await expect(page.getByRole('dialog', { name: 'Ingresar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Abrir menú' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Guía SGA' }).click();
  await expect(heading(page)).toHaveText('Guía de inscripción en el SGA');
});
