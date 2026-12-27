import { createAccount, dayButton, expect, expectAccessible, findProblems, groupId, guestData, hiddenHeight, openPlanner, openSearch, openTab, openWeek, planCsv, REAL_WEEK, scheduleTab, settled, test } from './support.mjs';

const WIDTHS = [360, 390, 768, 1024, 1200, 1280, 1440, 1920];
// Nombres largos, un domingo y una franja llena: el caso más apretado de la oferta de prueba.
const GROUPS = [['Cátedra Francisco José de Caldas', '020-81'], ['Física I: Mecánica Newtoniana', '020-83'], ['Arquitectura de Computadores', '020-81'],
  ['Contabilidad General', '015-82'], ['Cálculo Diferencial', '020-82']];
const BLOCKS = [{ label: 'Acompañamiento extracurricular', day: 7, startHour: 8, endHour: 9 }, { label: 'Trabajo', day: 3, startHour: 11, endHour: 14 }];

async function sweep(page, view) {
  const found = {};
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 740 : 800 });
    // La vista cambia de disposición un instante después del ancho, y lo que se mueve todavía no está en su lugar.
    await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
    await settled(page);
    const problems = await page.evaluate(findProblems);
    if (problems.length) found[`${view} a ${width} px`] = problems;
  }
  expect.soft(found).toEqual({});
}

/** axe en ambos modos, en celular y en escritorio. */
async function accessible(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    // axe no revisa lo que queda fuera de la ventana, y no lo avisa: un panel junto a un botón de más abajo pasaría siempre.
    const opener = page.locator('[aria-haspopup="dialog"][aria-expanded="true"]');
    if (await opener.count()) await opener.scrollIntoViewIfNeeded();
    for (const dialog of await page.getByRole('dialog').all()) await expect(dialog).toBeInViewport({ ratio: 1 });
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      await expectAccessible(page);
    }
  }
}

for (const [path, heading] of [['/', 'Arma tu horario antes de inscribirlo'], ['/horarios', 'Mis horarios'], ['/cuenta', 'Mi cuenta'],
  ['/mis-reportes', 'Mis reportes'], ['/guia', 'Guía de inscripción'],
  ['/terminos', 'Términos y condiciones'], ['/no-existe', 'Esta página no existe'], ['/planificador', 'Horario de invitado']]) {
  test(`R057, R081: ${path} sin sesión`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await expect(page.getByText('Cargando…')).toHaveCount(0);
    await sweep(page, path);
    await accessible(page);
  });
}

test('R057, R081: planificador lleno, con una materia abierta', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
  await page.getByRole('button', { name: 'Física I: Mecánica Newtoniana', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Grupos de Física I: Mecánica Newtoniana' })).toBeVisible();
  await sweep(page, 'planificador');
  await accessible(page);
});

test('R057, R081: pestaña de búsqueda, con los filtros, una lista y una materia abiertos', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
  await openSearch(page);
  await page.getByRole('button', { name: 'Física I: Mecánica Newtoniana', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Grupos de Física I: Mecánica Newtoniana' })).toBeVisible();
  // Con varias marcadas, para que haya etiquetas. En pantallas angostas no están: la hoja se prueba aparte.
  const wide = async (view) => {
    for (const width of [1024, 1200, 1366, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await settled(page);
      expect(await page.evaluate(findProblems), `${view} a ${width} px`).toEqual([]);
    }
  };
  await wide('búsqueda');
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  await settled(page);
  for (const list of ['Plan de estudios', 'Sede']) {
    await page.getByRole('group', { name: 'Filtros' }).getByRole('button', { name: new RegExp(`^${list}`) }).click();
    await settled(page);
    const options = page.getByRole('listbox').getByRole('option');
    await options.nth(1).click();
    await options.nth(2).click();
    await settled(page);
    await wide(`filtros, ${list}`);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await expectAccessible(page);
    }
  }
});

for (const [width, height] of [[1024, 768], [1280, 800], [1920, 1080]]) {
  test(`R081: a ${width} px se ven la columna y el calendario a la vez, y recorrer la columna no lo mueve`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
    const calendar = page.locator('[data-calendar]');
    const place = () => calendar.evaluate((element) => [...element.querySelectorAll('[data-column]')].map((day) => { const { left, top, width: wide } = day.getBoundingClientRect(); return [left, top, wide]; }));
    const before = await place();
    expect(before).toHaveLength(7);
    for (const name of ['Mis materias (5)', 'Buscar materias']) {
      await openTab(page, name);
      await settled(page);
      const panel = page.locator('[role=tabpanel][data-state=active]');
      const [column, board] = [await panel.boundingBox(), await calendar.boundingBox()];
      expect(column.x + column.width).toBeLessThanOrEqual(board.x);
      expect(before.at(-1)[0] + before.at(-1)[2]).toBeLessThanOrEqual(width);
      await panel.hover();
      // Al acercarse al final llegan más materias (R177): se sigue bajando hasta que ya no hay.
      await expect.poll(async () => {
        await page.mouse.wheel(0, 20_000);
        return panel.evaluate((element) => Math.round(element.scrollHeight - element.clientHeight - element.scrollTop));
      }).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(await place()).toEqual(before);
    }
  });
}

for (const mode of ['invitado', 'cuenta']) {
  for (const width of [1024, 1280, 1440]) {
    test(`R081: a ${width} px, el nombre del horario y sus botones van en la misma fila (${mode})`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 800 });
      const account = await openPlanner(page, request, mode, GROUPS);
      const main = page.getByRole('main');
      // Con cuenta, el nombre está en su pestaña (R039); el título queda para los lectores de pantalla.
      const title = mode === 'cuenta' ? main.getByRole('tablist', { name: 'Horarios' }) : main.getByRole('heading', { level: 1 });
      const buttons = ['Deshacer', 'Rehacer', 'Bloque personal', 'Exportar', mode === 'cuenta' ? 'Nuevo horario' : 'Guardar horario']
        .map((name) => main.getByRole('button', { name, exact: true }));
      // Todo con el centro a la misma altura, sin montarse y sin salirse de la ventana.
      const sameRow = async () => {
        const [name, ...rest] = await Promise.all([title, ...buttons].map((place) => place.boundingBox()));
        for (const box of rest) {
          expect(box.y).toBeLessThan(name.y + name.height);
          expect(box.y + box.height).toBeGreaterThan(name.y);
          expect(box.x).toBeGreaterThanOrEqual(name.x + name.width);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
        const credits = await main.getByText(/de 21 créditos$/).boundingBox();
        if (width >= 1280) expect(credits.y).toBeLessThan(name.y + name.height);
        else expect(credits.y).toBeGreaterThanOrEqual(rest[0].y + rest[0].height);
      };
      await sameRow();
      if (mode !== 'cuenta') return;
      const long = 'Horario con un nombre larguísimo para el segundo semestre, B';
      const { id } = (await account.call('GET', '/schedules'))[0];
      await account.call('PATCH', `/schedules/${id}`, { name: long });
      await page.reload();
      // Se acorta con «…», pero un lector de pantalla lo lee entero.
      await expect(page.getByRole('heading', { level: 1, name: long })).toHaveCount(1);
      const text = scheduleTab(page, long).locator('span');
      expect(await text.evaluate((element) => element.scrollWidth > element.clientWidth && getComputedStyle(element).textOverflow)).toBe('ellipsis');
      await sameRow();
    });
  }
}

for (const width of [1024, 1280, 1440, 1920]) {
  test(`R072, R081: a ${width} px, el aviso de materias sin créditos se lee completo y el calendario le deja su lugar`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    await openWeek(page, request, REAL_WEEK.map(([name, code, sessions]) => [name, code, sessions]), { credits: 0 });
    const warning = page.getByRole('main').getByText('6 materias sin créditos registrados: confirma el límite en el Sistema de Gestión Académica (SGA).');
    await expect(warning).toBeVisible();
    const [text, board] = [await warning.boundingBox(), await page.locator('[data-calendar]').boundingBox()];
    expect(await warning.evaluate((element) => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight)).toBe(true);
    expect(text.x + text.width).toBeLessThanOrEqual(width);
    expect(text.y + text.height).toBeLessThanOrEqual(board.y);
    expect(await hiddenHeight(page)).toBeLessThanOrEqual(0);
  });
}

test('R081: con el horario vacío se abre en «Buscar materias»; con materias, en «Mis materias» con su cantidad', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Buscar materias');
  await page.evaluate((data) => localStorage.setItem('nexo.guest', data), JSON.stringify(await guestData(request, GROUPS, BLOCKS)));
  await page.reload();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Mis materias (5)');
});

test('R057, R081: planificador con cuenta', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', GROUPS, BLOCKS);
  await sweep(page, 'planificador con cuenta');
  await accessible(page);
});

test('R057, R043, R081: la búsqueda en celular y tableta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/planificador');
  await openSearch(page);
  await page.getByRole('article').first().getByRole('button').first().click();
  await expect(page.getByRole('group', { name: /^Grupos de/ })).toBeVisible();
  for (const view of ['búsqueda', 'búsqueda con filtros']) {
    if (view !== 'búsqueda') await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
    for (const width of [360, 390, 768, 1000]) {
      await page.setViewportSize({ width, height: 740 });
      await settled(page);
      expect(await page.evaluate(findProblems), `${view} a ${width} px`).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 390, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await expectAccessible(page);
});

const DIALOGS = {
  ingresar: (page) => page.getByRole('button', { name: 'Guardar horario' }).click(),
  términos: async (page) => {
    await page.getByRole('button', { name: 'Guardar horario' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Crear cuenta' }).click();
  },
  color: (page) => page.getByRole('button', { name: 'Cambiar color de Trabajo' }).click(),
  'otro color': async (page) => {
    await page.getByRole('button', { name: 'Cambiar color de Contabilidad General' }).click();
    await page.getByRole('button', { name: 'Otro color' }).click();
  },
  imprimir: async (page) => {
    await page.getByRole('button', { name: 'Exportar' }).click();
    await page.getByRole('menuitem', { name: 'Imprimir' }).click();
  },
};
for (const [name, open] of Object.entries(DIALOGS)) {
  test(`R057, R081: diálogo ${name}`, async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
    const dialog = page.getByRole('dialog');
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await expect(dialog).toBeVisible();
    await sweep(page, name);
    await accessible(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}

test('R057, R081, R162: formulario de bloque personal con varios días', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
  await page.getByRole('button', { name: 'Bloque personal', exact: true }).click();
  const form = page.getByRole('form', { name: 'Nuevo bloque personal' });
  await form.getByLabel('Nombre').fill('Acompañamiento extracurricular');
  for (const day of ['Miércoles', 'Viernes', 'Domingo']) await dayButton(form, day).click();
  await sweep(page, 'bloque');
  await accessible(page);
});

test('los diálogos se abren y se cierran uno tras otro', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
  const dialog = page.getByRole('dialog');
  for (const open of Object.values(DIALOGS)) {
    await open(page);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('R057, R081: mis horarios y detalle', async ({ page, account }) => {
  const { id } = await account.schedule('Horario con un nombre largo para el segundo semestre', GROUPS, BLOCKS);
  await account.schedule('B');
  await page.goto('/horarios');
  await expect(page.getByRole('article')).toHaveCount(2);
  await sweep(page, 'mis horarios');
  await accessible(page);
  await page.goto(`/horarios/${id}`);
  await expect(page.getByRole('table')).toBeVisible();
  await sweep(page, 'detalle');
  await accessible(page);
  // Sin columna al lado, el detalle de una clase es un diálogo.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('group', { name: /^Calendario/ }).getByRole('button', { name: /^Física I/ }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await sweep(page, 'detalle de una clase');
  await accessible(page);
  await page.keyboard.press('Escape');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /^Hola/ })).toBeVisible();
  await sweep(page, 'inicio con sesión');
});

test('R057, R081: administrar', async ({ page, account }) => {
  await account.setup('promote');
  await page.goto('/admin');
  await expect(page.getByRole('article').first()).toBeVisible();
  await sweep(page, 'administrar');
  await accessible(page);
});

test.describe('planes de estudio', () => {
  test.beforeEach(async ({ page, account }) => {
    await account.setup('promote');
    await page.goto('/admin/planes');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planes de estudio');
  });

  test('R041, R057, R081: planes de estudio', async ({ page }) => {
    await page.getByText('Columnas del archivo').click();
    await sweep(page, 'planes');
    await accessible(page);
  });

  // Todos los casos y avisos, con los nombres más largos. Solo se revisa: la oferta de este servidor es de todas las pruebas.
  const long = 'MATERIA FICTICIA CON NOMBRE LARGO '.repeat(4);
  const rows = (credits) => [`1001,Cálculo,FICTICIO-1,${credits},1,NINGUNA,"NOEXISTE;1002"`, `1002,Otro nombre ficticio,,2,1,,1001`, `1003,,,1,2,,"1003;1001"`,
    `01004,,,2,,,01005`, `F-ABCDEFGHIJKLMNOPQR,${long},,3,2,EXTRINSECA,"1001;1002;1003;1004;1005"`, `0777,${long},,,,,`, `777,${long},,,,PROPEDEUTICA,`];
  const views = [['vista previa', planCsv('plan-107-1.csv', ...rows(2))], ['vista previa con errores', planCsv('plan-107-1.csv', ...rows(99))],
    ['varios archivos', planCsv(`plan-107-${'9'.repeat(9)}.csv`, ...rows(3)), planCsv('plan-133-2.csv', ...rows(99)), planCsv(`${'nombre-largo-'.repeat(12)}.csv`, ...rows(2)),
      planCsv('plan-020-335.csv', '1001,,,,,,')]];
  for (const [name, ...files] of views) {
    test(`R041, R057, R081: planes de estudio, ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByLabel('Archivos CSV').setInputFiles(files);
      if (files.length > 1) {
        await page.getByRole('combobox', { name: 'Carrera' }).fill('107');
        await page.getByRole('option').first().click();
        await page.getByLabel('Número del plan').fill('3');
      }
      await page.getByRole('button', { name: 'Revisar' }).click();
      const form = page.getByRole('form', { name: 'Vista previa' });
      await expect(form).toBeVisible();
      // Se abren todas las listas para medirlas.
      await form.evaluate((element) => { for (const details of element.querySelectorAll('details')) details.open = true; });
      await sweep(page, name);
      await accessible(page);
    });
  }
});

// Texto sin espacios y con saltos de línea: el caso más apretado de un reporte.
const LONG_REPORT = `El salón cambió.\nVer https://ejemplo.invalid/${'ruta-muy-larga-'.repeat(8)}\n\nGracias.`;

test('R120, R121, R122: mi cuenta y sus diálogos', async ({ page, account }) => {
  const dialog = page.getByRole('dialog');
  await page.goto('/cuenta');
  await expect(page.getByText(account.studentCode)).toBeVisible();
  await sweep(page, 'mi cuenta');
  await accessible(page);
  for (const name of ['Eliminar cuenta', 'Reportar un problema']) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('main').getByRole('button', { name }).click();
    await dialog.getByRole('button', { name: /^(Eliminar mi cuenta|Enviar reporte)$/ }).click();
    await expect(dialog.getByRole('alert')).not.toBeEmpty();
    await sweep(page, name);
    await accessible(page);
    await page.keyboard.press('Escape');
  }
  await account.setup('unverify');
  await page.reload();
  await page.getByRole('main').getByRole('button', { name: 'Reportar un problema' }).click();
  await expect(dialog.getByRole('button', { name: 'Reenviar enlace' })).toBeVisible();
  await sweep(page, 'reporte sin verificar');
  await accessible(page);
});

test('R081, R120, R122: un correo ancho no se parte a mitad de palabra', async ({ page, request }) => {
  // Las letras más anchas, para que no dependa del correo aleatorio de las demás pruebas.
  const account = await createAccount(request, page.request, { email: `wmwmwmwm.${Date.now()}@udistrital.edu.co` });
  await page.addInitScript(() => localStorage.setItem('nexo.session', '1'));
  await page.goto('/cuenta');
  await expect(page.getByRole('main')).toContainText(account.email);
  await sweep(page, 'mi cuenta con correo ancho');
  await account.setup('unverify');
  await page.reload();
  await page.getByRole('main').getByRole('button', { name: 'Reportar un problema' }).click();
  await expect(page.getByRole('dialog')).toContainText(account.email);
  await sweep(page, 'reporte sin verificar con correo ancho');
});

test('R122: reporte sin sesión', async ({ page }) => {
  await page.goto('/guia');
  await page.getByRole('button', { name: 'Reportar un problema' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await sweep(page, 'reporte sin sesión');
  await accessible(page);
});

test('R123, R124: mis reportes, bandeja y detalle', async ({ page, request, account }) => {
  await page.goto('/mis-reportes');
  await expect(page.getByText('Aún no has enviado reportes.')).toBeVisible();
  await sweep(page, 'sin reportes');
  await accessible(page);
  const about = { groupId: await groupId(request, 'Física I: Mecánica Newtoniana', '020-83') };
  const { id } = await account.report(LONG_REPORT, 'INFORMACION_INCORRECTA', about);
  await account.setup('promote');
  await account.attend(id, 'EN_REVISION', LONG_REPORT);
  await account.report(LONG_REPORT);
  await page.reload();
  await expect(page.getByRole('article')).toHaveCount(2);
  await sweep(page, 'mis reportes');
  await accessible(page);
  await page.goto('/admin/reportes');
  await expect(page.getByRole('article').first()).toBeVisible();
  await sweep(page, 'bandeja');
  await accessible(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: `Atender el reporte ${id}`, exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial' })).toBeVisible();
  await sweep(page, 'atender');
  await accessible(page);
});

test('R060: inicio y planificador cargan en 3G en 5 s o menos y con 1 MB o menos', async ({ browser, baseURL, request }) => {
  const saved = JSON.stringify(await guestData(request, GROUPS, BLOCKS));
  for (const [path, ready, loaded] of [['/', 'Oferta vigente: 2027-1.', 'Oferta vigente: 2027-1.'], ['/planificador', 'Contabilidad General', 'Análisis de Sistemas']]) {
    // Contexto nuevo: nada en la caché.
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await page.addInitScript((data) => localStorage.setItem('nexo.guest', data), saved);
    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1_600_000 / 8, uploadThroughput: 768_000 / 8 });
    let bytes = 0;
    session.on('Network.loadingFinished', ({ encodedDataLength }) => { bytes += encodedDataLength; });
    const start = Date.now();
    await page.goto(path);
    // El planificador se abre en las materias del horario; la oferta también tiene que haber llegado, aunque esté en la otra pestaña.
    await page.getByText(ready).filter({ visible: true }).first().waitFor();
    await page.getByText(loaded).first().waitFor({ state: 'attached' });
    const seconds = (Date.now() - start) / 1000;
    await page.waitForLoadState('networkidle');
    test.info().annotations.push({ type: path, description: `${seconds.toFixed(1)} s, ${Math.round(bytes / 1000)} kB` });
    console.log(`${path}: ${seconds.toFixed(1)} s, ${Math.round(bytes / 1000)} kB`);
    expect(seconds).toBeLessThanOrEqual(5);
    expect(bytes).toBeLessThanOrEqual(1_000_000);
    await context.close();
  }
});
