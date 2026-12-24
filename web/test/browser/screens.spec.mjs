import { createAccount, expect, expectAccessible, groupId, guestData, openPlanner, planCsv, reviewPlan, test } from './support.mjs';

const WIDTHS = [360, 390, 768, 1024, 1200, 1280, 1440, 1920];
// Nombres largos, un domingo y una franja llena: el caso más apretado de la oferta de prueba.
const GROUPS = [['Cátedra Francisco José de Caldas', '020-81'], ['Física I: Mecánica Newtoniana', '020-83'], ['Arquitectura de Computadores', '020-81'],
  ['Contabilidad General', '015-82'], ['Cálculo Diferencial', '020-82']];
const BLOCKS = [{ label: 'Acompañamiento extracurricular', day: 7, startHour: 8, endHour: 9 }, { label: 'Trabajo', day: 3, startHour: 11, endHour: 14 }];

/** Lo que se sale de su contenedor o queda partido. Un contenido recortado no produce desplazamiento, por eso se mide. */
function findProblems() {
  const problems = new Set();
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth) problems.add(`desplazamiento horizontal de ${page.scrollWidth - page.clientWidth} px`);
  const top = document.querySelector('dialog[open]') ?? document.body;
  const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest('.sr-only, option, script, [aria-hidden="true"] svg') || !parent.checkVisibility({ visibilityProperty: true })) continue;
    range.selectNodeContents(node);
    const text = range.getBoundingClientRect();
    if (text.width < 2) continue;
    const name = `«${node.data.trim().slice(0, 40)}»`;
    const control = parent.closest('button, a, label');
    const box = control?.getBoundingClientRect();
    if (box && getComputedStyle(control).display !== 'inline'
      && (text.left < box.left - 1 || text.right > box.right + 1 || text.top < box.top - 2 || text.bottom > box.bottom + 2)) problems.add(`${name} se sale de su control`);
    let scrolls = false;
    for (let holder = parent; holder && holder !== page; holder = holder.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(holder);
      const frame = holder.getBoundingClientRect();
      if (overflowY === 'auto' || overflowY === 'scroll') scrolls = true;
      if (overflowX !== 'visible' && (text.right > frame.right + 1 || text.left < frame.left - 1)) problems.add(`${name} queda cortado a lo ancho`);
      if (!scrolls && ['hidden', 'clip'].includes(overflowY) && text.bottom > frame.bottom + 2) problems.add(`${name} queda cortado a lo alto`);
    }
    for (const { 0: word, index } of node.data.matchAll(/[\p{L}\p{N}]+/gu)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const lines = [...range.getClientRects()].filter((rect) => rect.width > 0);
      if (new Set(lines.map((rect) => Math.round(rect.top))).size < 2) continue;
      // Una palabra más ancha que su columna se puede separar por sílabas, con guion.
      const style = getComputedStyle(parent);
      const room = (style.display === 'inline-block' ? parent.parentElement : parent).getBoundingClientRect().width;
      const width = lines.reduce((sum, rect) => sum + rect.width, 0);
      if (style.hyphens !== 'auto' || width < room) problems.add(`«${word}» se parte en dos líneas`);
    }
  }
  for (const field of top.querySelectorAll('input:not([type=checkbox], [type=color], [type=file]), select')) {
    const context = document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(field);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const shown = field.tagName === 'SELECT' ? field.selectedOptions[0]?.text : field.value || field.placeholder;
    const room = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (field.checkVisibility() && context.measureText(shown ?? '').width > room + 1) problems.add(`«${shown}» no cabe en su campo`);
  }
  return [...problems];
}

async function sweep(page, view) {
  const found = {};
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 740 : 800 });
    // La vista cambia de disposición un instante después del ancho.
    await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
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
  ['/mis-reportes', 'Mis reportes'], ['/guia', 'Guía de inscripción en el SGA'],
  ['/terminos', 'Términos y condiciones'], ['/no-existe', 'Esta página no existe'], ['/planificador', 'Horario de invitado']]) {
  test(`R057, R081: ${path} sin sesión`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await expect(page.getByText('Cargando…')).toHaveCount(0);
    await sweep(page, path);
    await accessible(page);
  });
}

test('R057, R081: planificador lleno, con una materia abierta y resultados de búsqueda', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, BLOCKS);
  await page.getByRole('button', { name: 'Cambiar grupo de Física I: Mecánica Newtoniana' }).click();
  await page.getByRole('article').first().getByRole('button').first().click();
  await expect(page.getByText('Compatible').first()).toBeVisible();
  await sweep(page, 'planificador');
  await accessible(page);
});

test('R057, R081: planificador con cuenta', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', GROUPS, BLOCKS);
  await sweep(page, 'planificador con cuenta');
  await accessible(page);
});

test('R057, R081: hoja de búsqueda en celular y tableta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/planificador');
  await page.getByRole('button', { name: 'Buscar materias' }).last().click();
  await page.getByRole('dialog').getByRole('article').first().getByRole('button').first().click();
  for (const width of [360, 390, 768, 1000]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await page.evaluate(findProblems), `hoja a ${width} px`).toEqual([]);
  }
  await page.setViewportSize({ width: 390, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await expectAccessible(page);
});

const DIALOGS = {
  ingresar: (page) => page.getByRole('button', { name: 'Guardar horario' }).click(),
  bloque: (page) => page.getByRole('button', { name: 'Editar Trabajo' }).click(),
  términos: async (page) => {
    await page.getByRole('button', { name: 'Guardar horario' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Crear cuenta' }).click();
  },
  detalle: (page) => page.getByRole('group', { name: /^Calendario/ }).getByRole('button', { name: /^Física I/ }).click(),
  color: (page) => page.getByRole('button', { name: 'Cambiar color de Trabajo' }).click(),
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

test('R041, R057, R081: planes de estudio y su vista previa', async ({ page, account }) => {
  await account.setup('promote');
  await page.goto('/admin/planes');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planes de estudio');
  await page.getByText('Columnas del archivo').click();
  await sweep(page, 'planes');
  await accessible(page);
  for (const [name, credits] of [['vista previa', 2], ['vista previa con errores', 99]]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    // Solo se revisa: la oferta de este servidor es de todas las pruebas.
    await reviewPlan(page, '107', planCsv(`1001,Otro nombre ficticio,FICTICIO-1,${credits},1,NINGUNA,NOEXISTE`,
      `F-ABCDEFGHIJKLMNOPQR,${'MATERIA FICTICIA CON NOMBRE LARGO '.repeat(4)},,3,2,EXTRINSECA,"1001;1002;1003;1004;1005"`));
    await expect(page.getByRole('form', { name: 'Vista previa' })).toBeVisible();
    await sweep(page, name);
    await accessible(page);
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
  for (const [path, ready] of [['/', 'Oferta vigente: 2027-1.'], ['/planificador', 'Análisis de Sistemas']]) {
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
    await page.getByText(ready).first().waitFor();
    const seconds = (Date.now() - start) / 1000;
    await page.waitForLoadState('networkidle');
    test.info().annotations.push({ type: path, description: `${seconds.toFixed(1)} s, ${Math.round(bytes / 1000)} kB` });
    console.log(`${path}: ${seconds.toFixed(1)} s, ${Math.round(bytes / 1000)} kB`);
    expect(seconds).toBeLessThanOrEqual(5);
    expect(bytes).toBeLessThanOrEqual(1_000_000);
    await context.close();
  }
});
