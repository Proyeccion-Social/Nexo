// R058: cambiar de vista o de horario funde lo anterior con lo nuevo, y no estorba. Corre en los tres motores: cada uno trae su propia transición.
import { gzipSync } from 'node:zlib';
import { newBlock, board, expect, openPlanner, openTab, scheduleTab, settled, test } from './support.mjs';

const ONE = [['Cálculo Diferencial', '020-81'], ['Bases de Datos I', '020-82']];
const TWO = [['Análisis de Sistemas', '020-82']];
const link = (page, name) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name });

/** Una cuenta con «Principal» abierto y «Tarde», y la página lista para anotar cada fundido. */
async function openBoth(page, request) {
  const account = await openPlanner(page, request, 'cuenta', ONE);
  await account.schedule('Tarde', TWO);
  await page.reload();
  await expect(scheduleTab(page, 'Tarde')).toBeVisible();
  await expect(board(page, 'Principal')).toBeVisible();
  await settled(page);
  // En cada cuadro del fundido: qué tan visible es la foto de lo anterior y dónde está la cabecera.
  await page.evaluate(() => {
    window.__fades = [];
    // Cinco veces más lento, para ver pasos intermedios aunque el equipo esté ocupado. Lo que dura de verdad se mira aparte.
    const { style } = document.documentElement;
    window.__time = getComputedStyle(document.documentElement).getPropertyValue('--time-move');
    style.setProperty('--time-move', '1s');
    if (!document.startViewTransition) return;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (change) => {
      const fade = { photo: [], header: [], done: false };
      window.__fades.push(fade);
      const transition = start(change);
      const look = () => {
        if (fade.done) return;
        const photo = document.getAnimations().find(({ effect }) => effect?.pseudoElement?.startsWith('::view-transition-old'));
        if (photo) fade.photo.push(photo.effect.getComputedTiming().progress);
        fade.header.push([...document.querySelectorAll('header a, header button')].map((one) => {
          const { left, top, width, height } = one.getBoundingClientRect();
          return [left, top, width, height].map(Math.round).join();
        }).join(' '));
        requestAnimationFrame(look);
      };
      transition.ready.then(look, () => {});
      transition.finished.finally(() => { fade.done = true; });
      return transition;
    };
  });
  return account;
}
const fades = async (page, count) => {
  await expect.poll(() => page.evaluate(() => window.__fades.filter(({ done }) => done).length)).toBe(count);
  return page.evaluate(() => window.__fades);
};
/** Gradual, y con la cabecera en su sitio desde el primer cuadro. */
function expectFade({ photo, header }) {
  expect(new Set(photo.map((step) => step?.toFixed(3))).size, photo.join(' ')).toBeGreaterThanOrEqual(3);
  expect(new Set(header).size).toBe(1);
}

test('R058: al cambiar de horario, el anterior se funde con el nuevo y la cabecera no se mueve', async ({ page, request }) => {
  await openBoth(page, request);
  await scheduleTab(page, 'Tarde').click();
  await expect(board(page, 'Tarde')).toBeVisible();
  const [fade, ...more] = await fades(page, 1);
  expect(more).toEqual([]);
  expectFade(fade);
  // Entre 150 y 300 ms.
  const [, amount, unit] = /^([\d.]+)(m?s)$/.exec(await page.evaluate(() => window.__time.trim()));
  const duration = amount * (unit === 's' ? 1000 : 1);
  expect(duration).toBeGreaterThanOrEqual(150);
  expect(duration).toBeLessThanOrEqual(300);
});

test('R058: al cambiar de vista, la anterior se queda hasta que la nueva está lista, y se cambia sin fundido', async ({ page, request }) => {
  await openBoth(page, request);
  // La nueva tarda en llegar, sin pasar de lo que se considera una espera.
  await page.route(/SchedulesPage.*\.js/, async (route) => {
    await new Promise((resolve) => { setTimeout(resolve, 150); });
    await route.continue();
  });
  // Cuánto pasó desde el clic la primera vez que la página se quedó sin título.
  await page.evaluate(() => {
    let clicked = Infinity;
    window.__empty = null;
    addEventListener('click', () => { clicked = performance.now(); }, true);
    new MutationObserver(() => { if (!document.querySelector('main h1')) window.__empty ??= performance.now() - clicked; })
      .observe(document.querySelector('main'), { subtree: true, childList: true });
  });
  await link(page, 'Mis horarios').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mis horarios');
  expect(await page.evaluate(() => window.__fades)).toEqual([]);
  // Solo se quita si ya se considera una espera (R161), que en un equipo ocupado puede pasar.
  expect(await page.evaluate(() => window.__empty) ?? Infinity).toBeGreaterThanOrEqual(300);
  // Al volver, el horario tampoco se funde: es un cambio de vista.
  await page.goBack();
  await expect(board(page, 'Principal')).toBeVisible();
  expect(await page.evaluate(() => window.__fades)).toEqual([]);
});

test('R058: con una barra de desplazamiento que ocupa espacio, la cabecera tampoco se corre al pasar a una vista más corta', async ({ page, request, browserName }) => {
  test.skip(browserName !== 'webkit', 'sin pantalla, solo WebKit dibuja una barra que ocupe espacio');
  await page.setViewportSize({ width: 1280, height: 768 });
  await page.addInitScript(() => {
    const bar = new CSSStyleSheet();
    // Con las propiedades estándar, que son las de Nexo, WebKit no mira esa regla: se quitan para poder dibujar la barra ancha.
    bar.replaceSync(':root { scrollbar-width: auto !important; scrollbar-color: auto !important; } ::-webkit-scrollbar { width: 15px; }');
    document.adoptedStyleSheets = [bar];
  });
  await openBoth(page, request);
  const room = () => page.evaluate(() => innerWidth - document.documentElement.clientWidth);
  expect(await room()).toBe(15);
  await link(page, 'Mis horarios').click();
  // En el planificador también hay dos fichas.
  await expect(page.getByRole('heading', { level: 1, name: 'Mis horarios' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(2);
  expect(await room()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('R058: durante el fundido se puede usar lo nuevo y la cabecera', async ({ page, request }) => {
  await openBoth(page, request);
  // Dura todavía más, para alcanzar a hacer clic mientras tanto.
  await page.evaluate(() => { document.documentElement.style.setProperty('--time-move', '4s'); });
  const fading = () => page.evaluate(() => window.__fades.filter(({ done }) => !done).length);
  await scheduleTab(page, 'Tarde').click();
  await expect(board(page, 'Tarde')).toBeVisible();
  await newBlock(page);
  expect(await fading()).toBe(1);
  await expect(page.getByRole('form', { name: 'Nuevo bloque personal' })).toBeVisible();
  // Otro cambio a mitad del fundido: gana el último.
  await scheduleTab(page, 'Principal').click();
  await link(page, 'Guía de inscripción').click();
  await expect(page).toHaveURL('/guia');
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Principal');
  await link(page, 'Planificador').click();
  await expect(board(page, 'Principal')).toBeVisible();
  await openTab(page, 'Mis materias (2)');
});

test('R058: después de un fundido, con un diálogo abierto la página de atrás no se desplaza, y al cerrarlo sí', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 400 });
  await page.goto('/planificador');
  await link(page, 'Guía de inscripción').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guía de inscripción');
  await settled(page);
  const top = () => page.evaluate(() => scrollY);
  await page.getByRole('banner').getByRole('button', { name: 'Ingresar' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await settled(page);
  const { x, y, width } = await dialog.boundingBox();
  // Sobre lo de atrás, el título del diálogo y su contenido.
  for (const [left, down] of [[10, 200], [x + width / 2, y + 20], [x + width / 2, 200]]) {
    await page.mouse.move(left, down);
    for (let turn = 0; turn < 3; turn += 1) await page.mouse.wheel(0, 300);
    await page.waitForTimeout(200);
    expect(await top()).toBe(0);
  }
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.mouse.move(500, 300);
  await page.mouse.wheel(0, 300);
  await expect.poll(top).toBeGreaterThan(0);
});

for (const [name, prepare] of [
  ['si el navegador no tiene esa transición', (page) => page.addInitScript(() => { delete Document.prototype.startViewTransition; })],
  ['con movimiento reducido', (page) => page.emulateMedia({ reducedMotion: 'reduce' })],
]) {
  test(`R058: ${name}, el cambio se ve de una vez y todo funciona igual`, async ({ page, request }) => {
    await prepare(page);
    await openBoth(page, request);
    await scheduleTab(page, 'Tarde').click();
    await expect(board(page, 'Tarde')).toBeVisible();
    await expect(page).toHaveURL(/\/planificador\/\d+$/);
    await link(page, 'Mis horarios').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mis horarios');
    await page.goBack();
    await expect(board(page, 'Tarde')).toBeVisible();
    expect(await page.evaluate(() => window.__fades)).toEqual([]);
  });
}

test('R161: si una vista tarda, se dice que está cargando; si no llega, se explica y se puede reintentar', async ({ page, allowed }) => {
  allowed.push(/ERR_FAILED|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|access control checks|Cross-Origin|NetworkError|Failed to load resource/);
  let arrive;
  const slow = new Promise((resolve) => { arrive = resolve; });
  await page.route(/GuidePage.*\.js/, async (route) => { await slow; await route.continue(); });
  await page.goto('/planificador');
  await link(page, 'Guía de inscripción').click();
  await expect(page.getByRole('main').getByText('Cargando…')).toBeVisible();
  arrive();
  await expect(page.getByRole('main').getByText('Cargando…')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guía de inscripción');
  await page.route(/LoginDialog.*\.js/, (route) => route.abort());
  await page.getByRole('banner').getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('region', { name: /^Avisos/ })).toContainText('No se pudo abrir. Revisa tu conexión e inténtalo de nuevo.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('R060: lo que se descarga para abrir el planificador no pasa de 200 KB comprimidos, sin la letra', async ({ page }) => {
  const files = [];
  page.on('response', (response) => { if (['document', 'script', 'stylesheet'].includes(response.request().resourceType())) files.push(response); });
  await page.goto('/planificador');
  await expect(page.getByRole('searchbox', { name: 'Buscar materias' })).toBeVisible();
  const sizes = await Promise.all(files.map(async (file) => [new URL(file.url()).pathname, gzipSync(await file.body()).length]));
  const total = sizes.reduce((sum, [, size]) => sum + size, 0);
  test.info().annotations.push({ type: 'peso', description: `${(total / 1000).toFixed(1)} KB: ${JSON.stringify(sizes)}` });
  // Si no hay al menos la página, el programa y los estilos, se midió mal.
  expect(sizes.length).toBeGreaterThanOrEqual(3);
  expect(total).toBeLessThanOrEqual(200_000);
});
