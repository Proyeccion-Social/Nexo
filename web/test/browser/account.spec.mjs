import { emailedToken, expect, expectAccessible, newPerson, notice, REJECTED, test } from './support.mjs';

test.use({ allowed: [REJECTED] });

const banner = (page) => page.getByRole('banner');
const openRegister = (page) => banner(page).getByRole('button', { name: 'Crear cuenta' }).click();
const dialog = (page) => page.getByRole('dialog');

async function acceptTerms(page) {
  await dialog(page).getByRole('region', { name: 'Términos y condiciones de uso' }).evaluate((box) => { box.scrollTop = box.scrollHeight; });
  await dialog(page).getByRole('checkbox').check();
  await dialog(page).getByRole('button', { name: 'Continuar' }).click();
  await expect(dialog(page)).toHaveAccessibleName('Crear cuenta');
}

async function fill(page, { email, nickname, studentCode, password }) {
  await dialog(page).getByLabel('Correo institucional').fill(email);
  if (nickname) await dialog(page).getByLabel('Apodo').fill(nickname);
  if (studentCode) await dialog(page).getByLabel('Código estudiantil').fill(studentCode);
  await dialog(page).getByLabel('Contraseña').fill(password);
}

test('R059: los términos van primero y solo se aceptan al llegar al final', async ({ page }) => {
  await page.goto('/');
  await openRegister(page);
  await expect(dialog(page)).toHaveAccessibleName('Antes de crear tu cuenta');
  const terms = dialog(page).getByRole('region', { name: 'Términos y condiciones de uso' });
  await expect(terms).toBeFocused();
  await expect(terms).toContainText('no es un sistema oficial');
  await expect(dialog(page).getByRole('checkbox')).toBeDisabled();
  await expect(dialog(page).getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await expect(page.locator('input[type=password], input[type=email]')).toHaveCount(0);
  // Con el teclado, como lo haría quien no usa ratón.
  await page.keyboard.press('End');
  await expect(dialog(page).getByRole('checkbox')).toBeEnabled();
  await dialog(page).getByRole('checkbox').check();
  await dialog(page).getByRole('button', { name: 'Continuar' }).click();
  await expect(dialog(page).getByLabel('Correo institucional')).toBeFocused();
});

test('R059: cerrar el diálogo descarta la aceptación', async ({ page }) => {
  await page.goto('/');
  await openRegister(page);
  await acceptTerms(page);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(banner(page).getByRole('button', { name: 'Crear cuenta' })).toBeFocused();
  await openRegister(page);
  await expect(dialog(page)).toHaveAccessibleName('Antes de crear tu cuenta');
  await expect(dialog(page).getByRole('checkbox')).not.toBeChecked();
});

test('R059: si el texto cabe completo, se puede aceptar de una vez', async ({ page }) => {
  await page.goto('/');
  await openRegister(page);
  await dialog(page).getByRole('region', { name: 'Términos y condiciones de uso' }).evaluate((box) => { box.style.maxHeight = 'none'; });
  await expect(dialog(page).getByRole('checkbox')).toBeEnabled();
});

/** Envía el formulario de registro y confirma el correo que muestra la interfaz. */
async function sendRegistration(page) {
  await dialog(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(dialog(page)).toHaveAccessibleName('Confirma tu correo');
  await dialog(page).getByRole('button', { name: 'Sí, es mi correo' }).click();
}

test('crear cuenta, confirmar el correo, salir y volver a ingresar contra la API real', async ({ page, request }) => {
  const person = newPerson();
  await page.goto('/planificador');
  await openRegister(page);
  await acceptTerms(page);
  await fill(page, { ...person, email: `mal.${person.email}` });
  await dialog(page).getByRole('button', { name: 'Crear cuenta' }).click();
  // Antes de enviar se ve el correo escrito y se puede corregir.
  await expect(dialog(page)).toContainText(`mal.${person.email}`);
  await expectAccessible(page);
  await dialog(page).getByRole('button', { name: 'Corregir' }).click();
  await dialog(page).getByLabel('Correo institucional').fill(person.email);
  await sendRegistration(page);
  await expect(dialog(page)).toHaveAccessibleName('Revisa tu correo');
  await expect(dialog(page)).toContainText(person.email);
  await dialog(page).getByRole('button', { name: 'Entendido' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');

  await page.goto(`/verificar#token=${await emailedToken(request, person.email)}`);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByLabel('Contraseña').fill('otra-clave');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Correo o contraseña incorrectos, o cuenta sin verificar');
  await page.getByLabel('Contraseña').fill(person.password);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(notice(page, 'Correo verificado. Ya iniciaste sesión.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aún no tienes horarios en este semestre');

  await banner(page).getByRole('button', { name: person.nickname }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');

  await banner(page).getByRole('button', { name: 'Ingresar' }).click();
  await fill(page, { email: ` ${person.email.toUpperCase()} `, password: person.password });
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Sesión iniciada.')).toBeVisible();
  await page.reload();
  await expect(banner(page).getByRole('button', { name: person.nickname })).toBeVisible();
});

test('los errores salen dentro del diálogo, con el mensaje de la API', async ({ page, account }) => {
  await page.goto('/');
  await banner(page).getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await banner(page).getByRole('button', { name: 'Ingresar' }).click();
  await fill(page, { email: account.email, password: 'otra-clave' });
  await dialog(page).getByRole('button', { name: 'Ingresar' }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Correo o contraseña incorrectos, o cuenta sin verificar');
  await expect(dialog(page).getByRole('link', { name: 'Reenviar el enlace de verificación' })).toBeVisible();
  await expect(dialog(page).getByRole('link', { name: '¿Olvidaste tu contraseña?' })).toBeVisible();
  // Pasar a registro cierra este diálogo y conserva a dónde vuelve el foco.
  await dialog(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await acceptTerms(page);
  await fill(page, { ...newPerson(), nickname: account.nickname });
  await sendRegistration(page);
  await expect(dialog(page).getByRole('alert')).toHaveText('Ese apodo ya está en uso');
  await fill(page, { ...newPerson(), studentCode: '123' });
  await sendRegistration(page);
  await expect(dialog(page).getByRole('alert')).toContainText('El código debe tener 11 dígitos');
  await page.keyboard.press('Escape');
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeFocused();
});

test('una sesión vencida se cierra sola y avisa', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('nexo.token', 'vencido'));
  await page.goto('/');
  await expect(notice(page, 'Tu sesión venció. Ingresa de nuevo.')).toBeVisible();
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
});
