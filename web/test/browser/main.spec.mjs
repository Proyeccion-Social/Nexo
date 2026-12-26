import { calendarItem, card, emailedToken, expect, group, newPerson, notice, openResult, openTab, test } from './support.mjs';

// El recorrido principal corre en los tres motores (R082).
test('la aplicación abre sin errores de consola ni bloqueos de la CSP', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Arma tu horario antes de inscribirlo');
  await expect(page.getByText('Busca en la oferta 2027-1')).toBeVisible();
});

test('R082: buscar, agregar, cambiar de grupo, mover un bloque, exportar, crear cuenta y encontrarlo guardado', async ({ page, request, allowed }) => {
  // El recorrido más largo, con la confirmación del correo: en WebKit no cabe en los 20 s de las demás.
  test.slow();
  // Al confirmar una cuenta nueva, la API pide la contraseña con un 400 que el navegador anota.
  allowed.push(/status of 400/);
  await page.goto('/');
  await page.getByRole('link', { name: 'Armar mi horario' }).click();
  const found = await openResult(page, 'Cálculo Diferencial');
  await group(found, '020-81').click();
  await expect(notice(page, 'Cálculo Diferencial agregada.')).toBeVisible();
  await group(found, '020-82').click();
  await expect(calendarItem(page, /^Cálculo Diferencial, Grupo 020-82/)).toHaveCount(2);

  await page.getByRole('button', { name: 'Bloque personal' }).click();
  const form = page.getByRole('form', { name: 'Nuevo bloque personal' });
  await form.getByLabel('Nombre').fill('Trabajo');
  await form.getByRole('button', { name: 'Agregar' }).click();
  await expect(calendarItem(page, /^Trabajo.*Lunes de 14:00 a 16:00/)).toBeVisible();
  await calendarItem(page, /^Trabajo/).focus();
  await page.keyboard.press('ArrowRight');
  await openTab(page, 'Mis materias (1)');
  await expect(card(page, 'Trabajo')).toContainText('Mar 14:00 a 16:00');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: 'Imagen PNG' }).click();
  expect((await download).suggestedFilename()).toBe('Horario_de_invitado.png');

  const person = newPerson();
  const dialog = page.getByRole('dialog');
  await page.getByRole('banner').getByRole('button', { name: 'Crear cuenta' }).click();
  await dialog.getByRole('region', { name: 'Términos y condiciones de uso' }).evaluate((box) => { box.scrollTop = box.scrollHeight; });
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Continuar' }).click();
  await dialog.getByLabel('Correo institucional').fill(person.email);
  await dialog.getByLabel('Apodo').fill(person.nickname);
  await dialog.getByLabel('Código estudiantil').fill(person.studentCode);
  await dialog.getByLabel('Contraseña').fill(person.password);
  await dialog.getByRole('button', { name: 'Crear cuenta' }).click();
  await dialog.getByRole('button', { name: 'Sí, es mi correo' }).click();
  await dialog.getByRole('button', { name: 'Entendido' }).click();
  await page.goto(`/verificar#token=${await emailedToken(request, person.email)}`);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByLabel('Contraseña').fill(person.password);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mi horario');
  await expect(calendarItem(page, /^Cálculo Diferencial, Grupo 020-82/)).toHaveCount(2);
  await expect(calendarItem(page, /^Trabajo.*Martes de 14:00 a 16:00/)).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Mis horarios' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
});
