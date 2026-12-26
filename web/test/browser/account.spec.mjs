import { calendarItem, card, createAccount, emailedToken, expect, expectAccessible, group, newPerson, notice, openPlanner, openResult, openTab, REJECTED, test } from './support.mjs';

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

/** Motivo que se ve sobre el formulario de ingreso cuando el servidor deja de aceptar la sesión. */
const expired = (page) => page.getByRole('dialog', { name: 'Ingresar' }).getByRole('alert').filter({ hasText: 'Tu sesión venció. Ingresa de nuevo para seguir donde estabas.' });

test('R044: una sesión que ya venció al abrir la página lleva a ingresar, con el motivo', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('nexo.token', 'vencido'));
  await page.goto('/');
  await expect(expired(page)).toBeVisible();
  await expect(banner(page).getByRole('button', { name: 'Ingresar' })).toBeVisible();
});

test('R044: si la sesión vence mientras se usa un horario, al ingresar se abre ese mismo', async ({ page, account }) => {
  await account.schedule('Principal');
  await account.schedule('Otro', [['Bases de Datos II', '020-81']]);
  await page.goto('/planificador');
  await page.getByRole('button', { name: 'Horarios' }).click();
  await page.getByRole('menuitem', { name: /^Otro/ }).click();
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Otro');
  const found = await openResult(page, 'Cálculo Diferencial');
  // El servidor ya no acepta ni el token ni la cookie con la que se renueva.
  await page.context().clearCookies();
  await page.route('**/api/v1/schedules/**', (route) => route.fulfill({ status: 401, json: { message: 'Unauthorized' } }));
  await group(found, '020-81').click();
  await expect(expired(page)).toBeVisible();
  await page.unroute('**/api/v1/schedules/**');
  await fill(page, { email: account.email, password: account.password });
  await dialog(page).getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(title).toHaveText('Otro');
  await expect(calendarItem(page, /^Bases de Datos II/)).toHaveCount(2);
  await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(0);
});

const GUEST = [['Cálculo Diferencial', '020-81'], ['Bases de Datos II', '020-81']];
const WORK = { label: 'Trabajo', color: '#CDFF8E', day: 2, startHour: 14, endHour: 16 };
const title = (page) => page.getByRole('heading', { level: 1 });
const signIn = async (page, account) => {
  await banner(page).getByRole('button', { name: 'Ingresar' }).click();
  await dialog(page).getByLabel('Correo institucional').fill(account.email);
  await dialog(page).getByLabel('Contraseña').fill(account.password);
  await dialog(page).getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
};
/** Lo que hay guardado en el navegador del horario de invitado: cuántas materias y cuántos bloques. */
const stored = (page) => page.evaluate(() => {
  const { entries = [], blocks = [] } = JSON.parse(localStorage.getItem('nexo.guest') ?? '{}');
  return [entries.length, blocks.length];
});
/** Horarios de la cuenta, como los tiene el servidor. */
const savedIn = async (account) => Promise.all((await account.call('GET', '/schedules')).map(({ id }) => account.call('GET', `/schedules/${id}`)));
/** El que se armó como invitado, ya guardado: mismas materias, grupos, colores y bloque. */
const whole = (schedule) => [schedule.entries.map(({ subject, group: own, color }) => [subject.name, own.code, color]),
  schedule.blocks.map(({ label, color, day, startHour, endHour }) => ({ label, color, day, startHour, endHour }))];
const WHOLE = [GUEST.map((entry) => [...entry, '#CFB9FF']), [WORK]];
const failure = (page) => page.getByRole('complementary', { name: 'Horario sin guardar' });

test.describe('R044: el horario de invitado pasa a la cuenta', () => {
  test('al crear la cuenta: se puede cambiar mientras se confirma el correo, y luego está completo, también al recargar', async ({ page, request }) => {
    const person = newPerson();
    await openPlanner(page, request, 'invitado', GUEST.slice(0, 1), [WORK]);
    await page.getByRole('textbox', { name: 'Notas', exact: true }).fill('Preguntar por el laboratorio');
    await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible();
    await openRegister(page);
    await acceptTerms(page);
    await fill(page, person);
    await sendRegistration(page);
    await expect(dialog(page)).toHaveAccessibleName('Revisa tu correo');
    await dialog(page).getByRole('button', { name: 'Entendido' }).click();
    // Todavía sin cuenta: sigue siendo el de este navegador, y se puede cambiar.
    await expect(title(page)).toHaveText('Horario de invitado');
    await group(await openResult(page, 'Bases de Datos II'), '020-81').click();
    await expect(notice(page, 'Bases de Datos II agregada.')).toBeVisible();

    await page.goto(`/verificar#token=${await emailedToken(request, person.email)}`);
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.getByLabel('Contraseña').fill(person.password);
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
    for (const visit of ['al entrar', 'al recargar']) {
      await expect(title(page), visit).toHaveText('Mi horario');
      await openTab(page, 'Mis materias (2)');
      for (const [name, code] of GUEST) await expect(card(page, name), visit).toContainText(`Grupo ${code}`);
      await expect(calendarItem(page, /^Trabajo.*Martes de 14:00 a 16:00/), visit).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Notas', exact: true }), visit).toHaveValue('Preguntar por el laboratorio');
      await page.reload();
    }
    await expect(title(page)).toHaveText('Mi horario');
    expect(await stored(page)).toEqual([0, 0]);
    await page.getByRole('navigation').getByRole('link', { name: 'Mis horarios' }).click();
    await expect(page.getByRole('article')).toHaveCount(1);
  });

  test('al ingresar a una cuenta con horarios: se abre como uno nuevo y el otro no cambia', async ({ page, request }) => {
    const account = await createAccount(request);
    await account.schedule('Principal', [['Análisis de Sistemas', '020-82']]);
    const [before] = await savedIn(account);
    await openPlanner(page, request, 'invitado', GUEST, [WORK]);
    await signIn(page, account);
    await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
    await expect(title(page)).toHaveText('Mi horario');
    await expect(calendarItem(page, /^Trabajo/)).toHaveCount(1);
    const after = await savedIn(account);
    expect(after).toHaveLength(2);
    expect(after.find(({ id }) => id === before.id)).toEqual(before);
    expect(whole(after.find(({ id }) => id !== before.id))).toEqual(WHOLE);
    expect(await stored(page)).toEqual([0, 0]);
  });

  test('un invitado sin nada armado no crea ningún horario', async ({ page, request }) => {
    const account = await createAccount(request);
    await openPlanner(page, request, 'invitado');
    await signIn(page, account);
    await expect(title(page)).toHaveText('Aún no tienes horarios en este semestre');
    expect(await savedIn(account)).toEqual([]);
  });

  test('con cinco horarios se explica, no se pierde nada y se puede reintentar al borrar uno', async ({ page, request }) => {
    const account = await createAccount(request);
    for (const name of ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco']) await account.schedule(name);
    const before = await savedIn(account);
    await openPlanner(page, request, 'invitado', GUEST, [WORK]);
    await signIn(page, account);
    await expect(failure(page).getByRole('alert')).toContainText('No se pudo guardar en tu cuenta el horario que armaste. Sigue en este navegador.');
    await expect(failure(page).getByRole('alert')).toContainText(/5|cinco/);
    await expectAccessible(page);
    expect(await savedIn(account)).toEqual(before);
    expect(await stored(page)).toEqual([2, 1]);
    await account.call('DELETE', `/schedules/${before[0].id}`);
    await failure(page).getByRole('button', { name: 'Reintentar' }).click();
    await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
    await expect(failure(page)).toHaveCount(0);
    await expect(title(page)).toHaveText('Mi horario');
    expect(whole((await savedIn(account)).find(({ name }) => name === 'Mi horario'))).toEqual(WHOLE);
  });

  test('si la página se cierra a la mitad, al volver se borra el incompleto y queda uno solo y completo', async ({ page, request }) => {
    const account = await createAccount(request);
    await openPlanner(page, request, 'invitado', GUEST, [WORK]);
    // El segundo grupo nunca recibe respuesta, y ahí se cierra la pestaña.
    let sent = 0;
    await page.route('**/schedules/*/groups', (route) => (++sent === 1 ? route.continue() : undefined));
    await signIn(page, account);
    await expect.poll(() => sent).toBe(2);
    const [half] = await savedIn(account);
    expect(half.entries).toHaveLength(1);
    await page.close();
    const again = await page.context().newPage();
    await again.goto('/planificador');
    await expect(notice(again, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
    await expect(title(again)).toHaveText('Mi horario');
    const all = await savedIn(account);
    expect(all).toHaveLength(1);
    expect(all[0].id).not.toBe(half.id);
    expect(whole(all[0])).toEqual(WHOLE);
    expect(await stored(again)).toEqual([0, 0]);
  });

  test('una cuenta anterior sin confirmar: se explica, y se guarda en cuanto lo confirma', async ({ page, request }) => {
    const account = await createAccount(request);
    await account.setup('unverify');
    await openPlanner(page, request, 'invitado', GUEST, [WORK]);
    await signIn(page, account);
    const warning = page.getByRole('complementary', { name: 'Correo sin verificar' });
    await expect(warning).toContainText('Confirma tu correo para guardar en tu cuenta el horario que armaste. Mientras tanto sigue en este navegador.');
    expect(await stored(page)).toEqual([2, 1]);
    await warning.getByRole('button', { name: 'Reenviar enlace' }).click();
    await expect(notice(page, `Te enviamos un enlace a ${account.email}.`)).toBeVisible();
    await page.goto(`/verificar#token=${await emailedToken(request, account.email)}`);
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Planificador' }).click();
    await expect(title(page)).toHaveText('Mi horario');
    expect(whole((await savedIn(account))[0])).toEqual(WHOLE);
  });
});

test.describe('R044: fallas al guardar', () => {
  test.use({ allowed: [/status of (401|500)/] });
  for (const [part, path] of [['un grupo', '**/schedules/*/groups'], ['un bloque', '**/schedules/*/blocks']]) {
    test(`si falla ${part}, no queda un horario a medias, la copia sigue y se puede reintentar`, async ({ page, request }) => {
      const account = await createAccount(request);
      await openPlanner(page, request, 'invitado', GUEST, [WORK]);
      await page.route(path, (route) => route.fulfill({ status: 500, json: { message: 'El servidor no pudo guardar.' } }));
      await signIn(page, account);
      await expect(failure(page).getByRole('alert')).toContainText('Sigue en este navegador.');
      expect(await savedIn(account)).toEqual([]);
      expect(await stored(page)).toEqual([2, 1]);
      await page.unroute(path);
      await failure(page).getByRole('button', { name: 'Reintentar' }).click();
      await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
      const all = await savedIn(account);
      expect(all).toHaveLength(1);
      expect(whole(all[0])).toEqual(WHOLE);
    });
  }
});
