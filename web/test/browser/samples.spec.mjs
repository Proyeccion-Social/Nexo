import { createAccount, expect, expectAccessible, expectAnnounced, notice, test as base } from './support.mjs';

// La página la sirve Vite; los datos se preparan directamente en el servidor de prueba.
const test = base.extend({
  request: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:4173' });
    await use(context);
    await context.dispose();
  },
});

test.beforeEach(async ({ page }) => {
  await page.goto('/_componentes');
  await expect(page.getByRole('heading', { level: 1, name: 'Componentes' })).toBeVisible();
});

const inDialog = (page) => page.evaluate(() => Boolean(document.activeElement.closest('dialog')));

for (const [opener, title] of [['Abrir diálogo', 'Diálogo'], ['Abrir hoja', 'Hoja']]) {
  test(`R057: ${title}: el foco entra, no se sale, y Escape lo devuelve al botón`, async ({ page }) => {
    const button = page.getByRole('button', { name: opener });
    await button.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    expect(await inDialog(page)).toBe(true);
    for (let index = 0; index < 12; index++) {
      await page.keyboard.press('Tab');
      // Al dar la vuelta, el navegador puede pasar por su propia barra; nunca por la página de atrás.
      expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement.closest('dialog')))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });
}

test('R057: un clic fuera cierra el diálogo, y dentro no', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir diálogo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diálogo' });
  await dialog.getByRole('heading').click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test('R057: combobox completo con teclado, también dentro de un diálogo', async ({ page }) => {
  // La página también tiene un <select> nativo, con sus propias opciones.
  const options = page.getByRole('listbox').getByRole('option');
  async function choose(input) {
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await expect(options).toHaveCount(5);
    await page.keyboard.type('macarena');
    await expect(options).toHaveText(['Macarena A', 'Macarena B']);
    await page.keyboard.press('ArrowDown');
    const active = await input.getAttribute('aria-activedescendant');
    await expect(page.locator(`[id="${active}"]`)).toHaveText('Macarena B');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Macarena B');
    await expect(input).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(options).toHaveCount(0);
    await expect(input).toHaveValue('Macarena B');
  }
  await choose(page.getByRole('combobox', { name: 'Sede' }));
  await page.getByRole('button', { name: 'Abrir diálogo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diálogo' });
  await dialog.getByRole('combobox').click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.getByRole('option', { name: 'Vivero' }).click();
  await expect(dialog.getByRole('combobox')).toHaveValue('Vivero');
});

test('R056: un clic al lado de una etiqueta no enfoca ni abre nada, y sobre su texto sí', async ({ page }) => {
  const labels = page.locator('label');
  const count = await labels.count();
  expect(count).toBeGreaterThanOrEqual(6);
  for (let index = 0; index < count; index++) {
    const label = labels.nth(index);
    await label.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await label.boundingBox();
    await page.mouse.click(x + width + 6, y + height / 2);
    expect(await page.evaluate(() => document.activeElement.matches('input, select, textarea')), await label.innerText()).toBe(false);
    await expect(page.getByRole('listbox')).toHaveCount(0);
  }
  await expect(page.getByRole('checkbox', { name: 'Casilla' })).not.toBeChecked();
  await page.getByText('Sede', { exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Sede' })).toBeFocused();
});

for (const [kind, control, panel] of [
  ['la lista', (page) => page.getByRole('combobox', { name: 'Sede' }), (page) => page.getByRole('listbox')],
  ['el popover', (page) => page.getByRole('button', { name: 'Abrir popover' }), (page) => page.getByRole('dialog', { name: 'Información' })],
  ['el menú', (page) => page.getByRole('button', { name: 'Abrir menú de muestra' }), (page) => page.getByRole('menu')],
  ['los colores', (page) => page.getByRole('button', { name: 'Cambiar color de la muestra' }), (page) => page.getByRole('dialog', { name: 'Color de la muestra' })],
]) {
  test(`R056: el segundo clic cierra ${kind}, y el tercero la vuelve a abrir`, async ({ page }) => {
    await control(page).scrollIntoViewIfNeeded();
    for (const shown of [1, 0, 1]) {
      await control(page).click();
      await expect(panel(page)).toHaveCount(shown);
    }
  });
}

test('R057: popover y menú: el foco entra y vuelve; el menú se recorre con flechas', async ({ page }) => {
  const popover = page.getByRole('button', { name: 'Abrir popover' });
  await popover.press('Enter');
  await expect(page.getByRole('button', { name: 'Listo' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popover).toBeFocused();
  const menu = page.getByRole('button', { name: 'Abrir menú de muestra' });
  await menu.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Primera' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Segunda' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Elegiste la segunda.')).toBeVisible();
  await expect(menu).toBeFocused();
});

test('R057: el aviso se anuncia, también con un diálogo abierto, y se puede cerrar', async ({ page }) => {
  await page.getByRole('button', { name: 'Mostrar aviso' }).click();
  await expectAnnounced(page, 'Materia agregada.');
  await page.getByRole('button', { name: 'Cerrar aviso' }).last().click();
  await expect(notice(page, 'Materia agregada.')).toBeHidden();
  await page.getByRole('button', { name: 'Abrir diálogo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diálogo' });
  await dialog.getByRole('button', { name: 'Mostrar problema' }).click();
  await expectAnnounced(page, 'Se cruza con Cálculo.', dialog);
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Se cruza con Cálculo.' })).toBeVisible();
});

for (const mode of ['light', 'dark']) {
  test(`R057: axe sin errores en modo ${mode}, con y sin diálogo`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Mostrar problema' }).click();
    await page.getByRole('button', { name: 'Abrir menú de muestra' }).click();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Abrir diálogo' }).click();
    await page.getByRole('dialog').getByRole('combobox').click();
    await expectAccessible(page);
  });
}

test('R056: con movimiento reducido no hay animaciones ni transiciones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Abrir hoja' }).click();
  const moving = await page.evaluate(() => [...document.querySelectorAll('*')].filter((element) => {
    const { animationName, transitionProperty, transitionDuration } = getComputedStyle(element);
    return animationName !== 'none' || (transitionProperty !== 'none' && transitionDuration !== '0s');
  }).map((element) => element.outerHTML.slice(0, 80)));
  expect(moving).toEqual([]);
});

for (const [button, kind, text] of [['Reportar la materia', 'SUBJECT', null], ['Reportar el grupo', 'GROUP', 'Grupo'], ['Reportar la sesión', 'SESSION', /\d+:00 a \d+:00/]]) {
  test(`R122: ${button.toLowerCase()} abre el formulario ya lleno y se envía sin volver a escribirlo`, async ({ page, account }) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('banner').getByRole('button', { name: account.nickname })).toBeVisible();
    await page.getByRole('button', { name: button }).click();
    const dialog = page.getByRole('dialog', { name: 'Reportar un problema' });
    await expect(dialog).toContainText('Cálculo Diferencial');
    if (text) await expect(dialog).toContainText(text);
    await expectAccessible(page);
    await dialog.getByLabel('¿Qué quieres reportar?').selectOption('Error en el horario');
    await dialog.getByLabel('Descripción').fill('El horario publicado es otro.');
    await dialog.getByRole('button', { name: 'Enviar reporte' }).click();
    await expect(notice(page, 'Reporte enviado.')).toBeVisible();
    const { items: [report] } = await account.call('GET', '/me/reports');
    expect(report).toMatchObject({ type: 'ERROR_HORARIO', target: { kind, semester: '2027-1', subject: { name: 'Cálculo Diferencial' } } });
    if (kind === 'SESSION') expect(report.target.sessions).toHaveLength(1);
  });
}

test('R122: sin sesión, lo que se iba a reportar sigue ahí después de ingresar', async ({ page, request }) => {
  const person = await createAccount(request);
  await page.getByRole('button', { name: 'Reportar el grupo' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Cálculo Diferencial');
  await dialog.getByRole('button', { name: 'Ingresar' }).click();
  await expect(dialog).toHaveAccessibleName('Ingresar');
  await dialog.getByLabel('Correo institucional').fill(person.email);
  await dialog.getByLabel('Contraseña').fill(person.password);
  await dialog.getByRole('button', { name: 'Ingresar' }).click();
  await expect(dialog).toHaveAccessibleName('Reportar un problema');
  await expect(dialog).toContainText('Cálculo Diferencial');
  await expect(dialog.getByLabel('Descripción')).toBeVisible();
});

test('R183: el alto que se calcula para una clase es el que le da el navegador, con cada letra, y con nombres y salones largos', async ({ page }) => {
  // Aquí los módulos se pueden pedir uno por uno. Se dibuja cada texto con las medidas de `measure.ts` y se comparan los dos altos.
  const differences = await page.evaluate(async () => {
    const { dotWidth, heightFor, innerWidth, looksFor, TITLE_MORE, wordFits } = await import('/src/views/schedule/measure.ts');
    const { default: styles } = await import('/src/views/schedule/Calendar.module.css');
    await document.fonts.load('650 20px "Archivo Variable"');
    await document.fonts.ready;
    const texts = [
      { title: 'Cálculo Diferencial', detail: 'Grupo\u00a0020-81 · Calle\u00a040', rooms: ['SABIO CALDAS LABORATORIO DE FOTOGRAMETRIA DIGITAL'] },
      { title: 'Transmisión y distribución de energía', detail: 'Grupo\u00a0020-82 · Macarena\u00a0A', rooms: ['AULA\u00a0804', 'SALA DE INFORMATICA\u00a0503'] },
      { title: 'Electromagnetismo', detail: 'Grupo\u00a0015-83 · Ciudadela Universitaria Bosa Porvenir', rooms: ['AULA DE CLASE\u00a0906'] },
      { title: 'Internacionalización institucional', detail: 'Grupo\u00a0020-81', rooms: [] },
      { title: 'Acompañamiento extracurricular', detail: 'Bloque personal', rooms: [], block: true },
    ];
    const grid = document.createElement('div');
    grid.dataset.fit = '';
    document.body.append(grid);
    const found = [];
    for (const column of [70, 96, 121, 140, 157, 230]) {
      for (const look of looksFor(column, 0)) {
        const px = (values) => values.map((value) => `${value}px`).join(' ');
        for (const [name, value] of Object.entries({
          size: px([look.size]), title: px([look.size + TITLE_MORE]), line: px([look.line]), stretch: `${look.stretch}%`, margin: px(look.margin), padding: px(look.padding),
          text: look.flow ? 'block' : 'flex', 'title-line': look.flow ? '0' : `${look.line}px`, dot: look.flow ? '"· "' : 'none',
        })) grid.style.setProperty(`--fit-${name}`, value);
        for (const { title, detail, rooms, block = false } of texts) {
          const words = (text, bold, first) => text.split(' ').map((word, index) => {
            const width = innerWidth(column, look, 0) - (first && index === 0 ? dotWidth(look, block) : 0);
            const narrow = !wordFits(word, bold, look.size + (bold ? TITLE_MORE : 0), look.stretch, width);
            return `<span class="${styles.word}"${narrow ? ' data-narrow' : ''}>${word}</span>`;
          }).join(' ');
          grid.innerHTML = `<div class="${styles.item} ${block ? styles.block : ''}" style="width: ${column - 2 * look.margin[1]}px"><span class="${styles.text}"><strong>${words(title, true, true)}</strong> <span>${words(detail, false)}</span>${
            rooms.map((room) => ` <span class="${rooms.length > 1 ? styles.change : ''}">${words(room, false)}</span>`).join('')}</span></div>`;
          const real = grid.firstChild.getBoundingClientRect().height + 2 * look.margin[0];
          const counted = heightFor({ title, detail, rooms }, column, look, 0, block);
          if (Math.abs(real - counted) > 1) found.push(`${title}, columna de ${column}, letra ${look.size}${look.flow ? ' seguida' : ''}: ${counted} y mide ${real}`);
        }
      }
    }
    grid.remove();
    return found;
  });
  expect(differences).toEqual([]);
});
