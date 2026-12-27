import { calendarItem, card, cutTexts, emailedToken, expect, group, newPerson, notice, planCsv, test } from './support.mjs';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Avanza con Tab hasta el control indicado, como lo haría una persona sin ratón. */
async function tabTo(page, target, limit = 60) {
  for (let index = 0; index < limit; index++) {
    if (await target.evaluateAll((elements) => elements.includes(document.activeElement))) {
      // El foco se ve: está dentro de la ventana y tiene contorno, propio o de la pieza que lo contiene, como el del buscador.
      await expect(target).toBeInViewport();
      expect(await target.evaluate((element) => [[element], [element, '::after'], [element.parentElement], [element.parentElement.parentElement]]
        .some(([own, part]) => getComputedStyle(own, part).outlineStyle !== 'none'))).toBe(true);
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`No se llegó con Tab a ${target}`);
}

test('R057: el recorrido principal completo, solo con teclado y con movimiento reducido', async ({ page }) => {
  const main = page.getByRole('main');
  const press = async (target, key = 'Enter') => { await tabTo(page, target); await page.keyboard.press(key); };
  await page.goto('/');
  await press(main.getByRole('link', { name: 'Armar mi horario' }));
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await tabTo(page, page.getByRole('searchbox', { name: 'Buscar materias' }));
  await page.keyboard.type('Cálculo Diferencial');
  await expect(page.getByRole('article')).toHaveCount(1);
  await press(page.getByRole('button', { name: 'Cálculo Diferencial', exact: true }));
  await press(group(page.getByRole('article'), '020-81'));
  await expect(notice(page, 'Cálculo Diferencial agregada.')).toBeVisible();

  await press(page.getByRole('button', { name: 'Bloque personal', exact: true }));
  await expect(page.getByLabel('Nombre')).toBeFocused();
  await page.keyboard.type('Trabajo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('form')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bloque personal', exact: true })).toBeFocused();
  await press(calendarItem(page, /^Trabajo/), 'ArrowDown');
  await expect(notice(page, 'Trabajo: Lunes de 15:00 a 17:00.')).toBeVisible();

  // Las pestañas se recorren con las flechas.
  await press(page.getByRole('tab', { selected: true }), 'ArrowRight');
  await expect(page.getByRole('tab', { name: 'Mis materias (1)' })).toBeFocused();
  await expect(card(page, 'Trabajo')).toContainText('Lun 15:00 a 17:00');
  await press(page.getByRole('button', { name: 'Cálculo Diferencial', exact: true }));
  const options = page.getByRole('group', { name: 'Grupos de Cálculo Diferencial' });
  await tabTo(page, group(options, '020-83'));
  await expect(page.locator('[data-preview]')).toHaveCount(2);
  // Completa: nombre, grupo, sede y salón.
  for (const preview of await page.locator('[data-preview]').all()) await expect(preview).toHaveText(/^Cálculo Diferencial Grupo\s020-83 · .+(AULA|SALA|LABORATORIO)/);
  expect(await cutTexts(page)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Cálculo Diferencial: ahora con el grupo 020-83.')).toBeVisible();
  await expect(group(options, '020-83')).toHaveAttribute('aria-pressed', 'true');
  await expect(group(options, '020-83')).toBeFocused();

  await press(page.getByRole('button', { name: 'Quitar Cálculo Diferencial' }));
  await expect(page.getByRole('tab', { name: 'Mis materias (0)' })).toBeVisible();
  await expect(card(page, 'Trabajo')).toBeVisible();
  await expect(card(page, 'Cálculo Diferencial')).toHaveCount(0);
});

test('R120, R121, R122: reportar y eliminar la cuenta, solo con teclado', async ({ page, account }) => {
  await page.goto('/');
  const menu = page.getByRole('banner').getByRole('button', { name: account.nickname });
  const choose = async (name) => {
    await tabTo(page, menu);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem').first()).toBeFocused();
    // A ritmo de persona: el menú mueve el foco un instante después de cada letra, y sin pausa ese salto llega tarde.
    await page.keyboard.type(name, { delay: 60 });
    await expect(page.getByRole('menuitem', { name })).toBeFocused();
    await page.keyboard.press('Enter');
  };
  await choose('Reportar');
  await expect(page.getByLabel('¿Qué quieres reportar?')).toBeFocused();
  await page.keyboard.type('Suger');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Quisiera ver el mapa de cada sede.');
  await tabTo(page, page.getByRole('button', { name: 'Enviar reporte' }));
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Reporte enviado.')).toBeVisible();
  await expect(menu).toBeFocused();

  await choose('Mi cuenta');
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeFocused();
  const remove = page.getByRole('button', { name: 'Eliminar cuenta' });
  await tabTo(page, remove);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Escribe tu contraseña para confirmar')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.type(account.password);
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Tu cuenta se eliminó.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('R057: crear la cuenta, solo con teclado', async ({ page, request, allowed }) => {
  // Al confirmar una cuenta nueva, la API pide la contraseña con un 400 que el navegador anota.
  allowed.push(/status of 400/);
  const person = newPerson();
  await page.goto('/planificador');
  await tabTo(page, page.getByRole('banner').getByRole('button', { name: 'Crear cuenta' }));
  await page.keyboard.press('Enter');
  // «Fin» recorre el texto solo cuando ya tiene el foco, que llega al abrirse la ventana.
  await expect(page.getByRole('region', { name: 'Términos y condiciones de uso' })).toBeFocused();
  await page.keyboard.press('End');
  const accept = page.getByRole('checkbox');
  await expect(accept).toBeEnabled();
  await tabTo(page, accept);
  await page.keyboard.press('Space');
  await tabTo(page, page.getByRole('button', { name: 'Continuar' }));
  await page.keyboard.press('Enter');
  for (const [index, value] of [person.email, person.nickname, person.studentCode, person.password].entries()) {
    if (index) await page.keyboard.press('Tab');
    await page.keyboard.type(value);
  }
  await page.keyboard.press('Enter');
  // Antes de enviar se confirma el correo, con el foco ya puesto en el botón.
  await expect(page.getByRole('button', { name: 'Sí, es mi correo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Entendido' })).toBeFocused();
  await page.keyboard.press('Enter');

  await page.goto(`/verificar#token=${await emailedToken(request, person.email)}`);
  await tabTo(page, page.getByRole('button', { name: 'Confirmar' }));
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Contraseña')).toBeFocused();
  await page.keyboard.type(person.password);
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Correo verificado. Ya iniciaste sesión.')).toBeVisible();
});

test('R041, R057: revisar un plan de estudios, solo con teclado', async ({ page, account }) => {
  await account.setup('promote');
  await page.goto('/admin/planes');
  // Elegir los archivos abre una ventana del sistema: aquí se ponen directamente.
  await page.getByLabel('Archivos CSV').setInputFiles([planCsv('plan-134-1.csv', '1001,Cálculo Diferencial,,2,1,NINGUNA,'),
    planCsv('nuevo.csv', '1001,Cálculo Diferencial,,4,1,NINGUNA,'), planCsv('plan-134-3.csv', '1001,Cálculo Diferencial,,4,1,NINGUNA,')]);
  await tabTo(page, page.getByRole('combobox', { name: 'Carrera' }));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('134');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  await tabTo(page, page.getByRole('button', { name: 'Quitar plan-134-3.csv' }));
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Archivos CSV')).toBeFocused();
  await tabTo(page, page.getByRole('button', { name: 'Revisar' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Vista previa' })).toBeFocused();
  // La sugerida ya viene marcada, y el foco no se mueve al cambiarla.
  const keep = page.getByRole('radio', { name: 'Conservar 4 créditos Sugerido' });
  await tabTo(page, keep);
  await expect(keep).toBeChecked();
  await page.keyboard.press('ArrowDown');
  const change = page.getByRole('radio', { name: 'Cambiar a 2 créditos' });
  await expect(change).toBeChecked();
  // El otro archivo ahora contradice al primero.
  await expect(page.getByRole('form', { name: 'Vista previa' })).toContainText('2 casos con sugerencia');
  await expect(change).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(keep).toBeFocused();
  await expect(page.getByRole('form', { name: 'Vista previa' })).toContainText('1 caso con sugerencia');
  await expect(keep).toBeChecked();
  await tabTo(page, page.getByRole('button', { name: 'Descartar' }));
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Archivos CSV')).toBeFocused();
});
