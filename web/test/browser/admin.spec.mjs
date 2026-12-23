import { expect, notice, REJECTED, test } from './support.mjs';

// La oferta es de todos: estas pruebas van en orden, en su propio servidor.
test.describe.configure({ mode: 'serial' });
test.use({ allowed: [REJECTED] });

const pdf = (text) => ({ name: 'horarios.pdf', mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n${text}`) });

test('una cuenta de estudiante no ve el enlace ni la vista', async ({ page, account }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta página no existe');
  await expect(page.getByRole('banner').getByRole('button', { name: account.nickname })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Administrar' })).toHaveCount(0);
});

test.describe('con cuenta de administrador', () => {
  test.beforeEach(async ({ page, account }) => {
    await account.setup('promote');
    await page.goto('/');
    await page.getByRole('navigation').getByRole('link', { name: 'Administrar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Administrar');
  });

  const upload = async (page, semester, text) => {
    await page.getByRole('textbox', { name: 'Semestre' }).fill(semester);
    await page.getByLabel('PDF de horarios').setInputFiles(pdf(text));
    await page.getByRole('button', { name: 'Cargar horarios' }).click();
  };

  test('ADMIN: cargar un PDF muestra el avance, el error y el resultado', async ({ page }) => {
    await page.getByRole('checkbox', { name: /Dejar como semestre activo/ }).uncheck();
    await upload(page, '2028-1', 'dañado');
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cargar horarios' })).toBeDisabled();
    await expect(page.getByText('No se encontraron horarios en el PDF.')).toBeVisible();
    await upload(page, '2028-1', 'bueno');
    // Mientras se procesa se puede seguir en otra vista.
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await page.getByRole('link', { name: 'Guía SGA' }).click();
    await page.getByRole('link', { name: 'Administrar' }).click();
    await expect(page.getByText('Semestre 2028-1: 1 asignaturas, 1 grupos y 1 sesiones.')).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: '2028-1' })).toContainText('1 asignaturas · 1 grupos');
    await expect(page.getByRole('article').filter({ hasText: '2027-1' })).toContainText('Activo');
  });

  test('un semestre mal escrito se rechaza con el mensaje de la API', async ({ page }) => {
    await upload(page, '2028', 'bueno');
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: /semestre/i })).toBeVisible();
  });

  test('ADMIN: activar un semestre pide confirmación', async ({ page }) => {
    const card = (code) => page.getByRole('article').filter({ hasText: code });
    await page.getByRole('button', { name: 'Activar 2028-1' }).click();
    const dialog = page.getByRole('dialog', { name: 'Activar 2028-1' });
    await expect(dialog).toContainText('Los horarios de otros semestres quedarán en solo lectura.');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(card('2027-1')).toContainText('Activo');
    await page.getByRole('button', { name: 'Activar 2028-1' }).click();
    await dialog.getByRole('button', { name: 'Activar semestre' }).click();
    await expect(notice(page, 'Semestre 2028-1 activado.')).toBeVisible();
    await expect(card('2028-1')).toContainText('Activo');
    await page.getByRole('link', { name: 'Planificador' }).click();
    await expect(page.getByRole('heading', { name: 'Oferta 2028-1' })).toBeVisible();
    await expect(page.getByRole('article')).toContainText('MATERIA IMPORTADA');
    await expect(page.getByRole('article')).toContainText('Créditos sin registrar');
    await page.getByRole('link', { name: 'Administrar' }).click();
    await page.getByRole('button', { name: 'Activar 2027-1' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Activar semestre' }).click();
    await expect(card('2027-1')).toContainText('Activo');
  });

  test('R072: créditos por asignatura y en bloque', async ({ page }) => {
    const input = page.getByRole('spinbutton', { name: 'Créditos de MATERIA IMPORTADA' });
    const save = page.getByRole('button', { name: 'Guardar créditos de MATERIA IMPORTADA' });
    await input.fill('40');
    await save.click();
    await expect(notice(page, 'Escribe un número de 1 a 30.')).toBeVisible();
    await input.fill('3');
    await save.click();
    await expect(notice(page, '1 asignatura actualizada.')).toBeVisible();
    await expect(input).toHaveCount(0);
    const bulk = page.getByLabel('En bloque');
    await bulk.fill('1001 4');
    await page.getByRole('button', { name: 'Guardar en bloque' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'código,créditos' })).toBeVisible();
    await bulk.fill('1001,4\n900001,2\n777777,3');
    await page.getByRole('button', { name: 'Guardar en bloque' }).click();
    await expect(notice(page, '2 asignaturas actualizadas. No encontradas: 777777.')).toBeVisible();
    await expect(bulk).toHaveValue('');
  });
});
