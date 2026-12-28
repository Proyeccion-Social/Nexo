// R058: cada cambio pasa por posiciones intermedias, no estorba a la acción siguiente y no pesa en un equipo lento.
import { calendarItem, expect, group, notice, openPlanner, openResult, openTab, REJECTED, settled, test } from './support.mjs';

test.use({ allowed: [REJECTED] });

const NAME = 'Cálculo Diferencial';
const SIX = [['Bases de Datos II', '020-81'], ['Bases de Datos I', '020-81'], ['Análisis de Sistemas', '020-82'], ['Ética y Sociedad', '020-82'],
  ['Cálculo Integral', '020-82'], [NAME, '020-81']];
// Con las otras cinco puede pasar al grupo 020-81, que es viernes y sábado: al abrirla, el calendario muestra dos días más.
const FREE = 'Análisis de Sistemas';
const face = (page, name) => page.getByRole('button', { name, exact: true });
const picker = (page, name = NAME) => page.getByRole('group', { name: `Grupos de ${name}` });

/**
 * Hace algo y anota en cada cuadro, hasta que todo se queda quieto, dónde está y qué tan visible es cada elemento.
 * `targets` son selectores; el resultado trae una lista de cuadros por cada uno. Una ficha se reconoce por el nombre de su materia.
 */
async function frames(page, targets, action) {
  await settled(page);
  await page.evaluate((selectors) => {
    const seen = Object.fromEntries(Object.keys(selectors).map((key) => [key, []]));
    let quiet = 0;
    window.__frames = new Promise((resolve) => {
      const look = () => {
        for (const [key, selector] of Object.entries(selectors)) {
          seen[key].push([...document.querySelectorAll(selector)].map((element) => {
            const { left, top, width, height } = element.getBoundingClientRect();
            return { text: (element.querySelector('button:not([aria-label])') ?? element).textContent.slice(0, 40), left, top, width, height, opacity: Number(getComputedStyle(element).opacity) };
          }));
        }
        const moving = document.getAnimations().some(({ playState }) => playState === 'running');
        window.__moved ||= moving;
        quiet = moving || !window.__moved ? 0 : quiet + 1;
        if (quiet < 3) requestAnimationFrame(look);
        else resolve(seen);
      };
      window.__moved = false;
      requestAnimationFrame(look);
    });
  }, targets);
  await action();
  return page.evaluate(() => window.__frames);
}

/** Valores por los que pasa un número de cuadro en cuadro, sin los repetidos. */
const path = (values) => values.filter((value, index) => index === 0 || Math.abs(value - values[index - 1]) > 0.01);
/** El movimiento es gradual si entre el comienzo y el final hay varios valores intermedios y no se devuelve. */
function expectGradual(values, label) {
  const steps = path(values);
  const [from, to] = [steps[0], steps.at(-1)];
  const between = steps.slice(1, -1);
  expect(between.length, `${label}: ${steps.map((step) => step.toFixed(1)).join(' → ')}`).toBeGreaterThanOrEqual(3);
  for (let index = 1; index < steps.length; index++) expect(Math.sign(steps[index] - steps[index - 1]), label).toBe(Math.sign(to - from));
}
/** Alturas por las que pasa una ficha. Vacío si no se ve ni al comienzo ni al final: lo que nadie ve no se anima. */
function topsOf(seen, name, height) {
  const own = seen.map((cards) => cards.find(({ text }) => text === name)).filter(Boolean);
  return [own[0], own.at(-1)].some((card) => card && card.top < height && card.top + card.height > 0) ? own.map(({ top }) => top) : [];
}

test('R058: al agregar una materia, sus clases aparecen de a poco', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', SIX.slice(0, 5));
  const found = await openResult(page, NAME);
  const { items } = await frames(page, { items: '[data-calendar] button' }, () => group(found, '020-81').click());
  const own = items.map((frame) => frame.find(({ text }) => text.startsWith(NAME))?.opacity).filter((opacity) => opacity !== undefined);
  expectGradual(own, 'opacidad');
  expect(own.at(-1)).toBe(1);
});

for (const [place, name] of [['la primera', SIX[0][0]], ['la última', NAME]]) {
  test(`R058: al abrir y cerrar ${place} materia, las fichas se mueven juntas y el calendario se queda quieto`, async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', SIX);
    for (const action of ['abrir', 'cerrar']) {
      await face(page, name).scrollIntoViewIfNeeded();
      const { cards, calendar } = await frames(page, { cards: '[role=tabpanel][data-state=active] article', calendar: '[data-calendar]' }, () => face(page, name).click());
      const moved = SIX.map(([other]) => topsOf(cards, other, page.viewportSize().height)).filter((tops) => tops.length && Math.abs(tops.at(-1) - tops[0]) > 1);
      expect(moved.length, action).toBeGreaterThan(0);
      for (const tops of moved) expectGradual(tops, action);
      // Juntas: todas empiezan y terminan en el mismo cuadro, con uno de diferencia por el redondeo.
      const last = moved.map((tops) => tops.findIndex((top) => Math.abs(top - tops.at(-1)) < 0.5));
      expect(Math.max(...last) - Math.min(...last), action).toBeLessThanOrEqual(1);
      expect(new Set(calendar.map(([{ left, top, width, height }]) => [left, top, width, height].join())).size, action).toBe(1);
    }
  });
}

test('R058: al cambiar de grupo, las clases pasan de a poco a su nuevo lugar', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [[NAME, '020-81']]);
  await face(page, NAME).click();
  await expect(group(picker(page), '020-82')).toBeVisible();
  // Con el teclado, para que no haya vista previa del ratón.
  await group(picker(page), '020-82').focus();
  const { items } = await frames(page, { items: '[data-calendar] button' }, () => page.keyboard.press('Enter'));
  expectGradual(items.map(([first]) => first.top), 'lugar');
  await expect(calendarItem(page, /^Cálculo Diferencial, Grupo 020-82/)).toHaveCount(2);
});

for (const [name, open, title] of [
  ['un diálogo', (page) => page.getByRole('button', { name: 'Guardar horario' }), 'Ingresar'],
  ['un popover', (page) => page.getByRole('button', { name: `Cambiar color de ${NAME}` }), `Color de ${NAME}`],
]) {
  test(`R058: al cerrar ${name}, se va de a poco y el foco vuelve enseguida`, async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [[NAME, '020-81']]);
    await open(page).click();
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    await settled(page);
    await page.keyboard.press('Escape');
    // En el mismo instante: el foco ya volvió, y lo que se cierra todavía se está desvaneciendo.
    const now = await page.evaluate(() => ({
      focused: document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent,
      leaving: document.getAnimations().filter(({ playState }) => playState === 'running').length,
    }));
    expect(now.focused).toMatch(name === 'un diálogo' ? /Guardar horario/ : new RegExp(`Cambiar color de ${NAME}`));
    expect(now.leaving).toBeGreaterThan(0);
    await settled(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('R058: abrir una materia mientras otra se cierra deja la columna igual que abrirla con todo quieto', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', SIX);
  const [first, second] = [SIX[0][0], 'Bases de Datos I'];
  const top = () => page.getByRole('article').first().evaluate((card) => Math.round(card.getBoundingClientRect().top));
  const groupsOf = (name) => page.getByRole('group', { name: `Grupos de ${name}`, exact: true });
  await face(page, second).press('Enter');
  await expect(groupsOf(second)).toBeVisible();
  await settled(page);
  const still = await top();
  await face(page, second).press('Enter');
  await face(page, first).press('Enter');
  await expect(groupsOf(first)).toBeVisible();
  await settled(page);
  // Con el movimiento diez veces más lento, la segunda se abre cuando la primera apenas empieza a cerrarse.
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function slow(frames, options) { return animate.call(this, frames, { ...options, duration: options.duration * 10 }); };
  });
  await face(page, first).evaluate((button) => button.click());
  await face(page, second).evaluate((button) => button.click());
  await expect(groupsOf(second)).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
  await settled(page);
  expect(await top()).toBe(still);
});

test('R058: elegir otro grupo y volver enseguida al de antes deja el de antes, aunque el servidor no haya respondido', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', SIX);
  await face(page, FREE).press('Enter');
  await expect(group(picker(page, FREE), '020-81')).toContainText('Compatible');
  // El servidor no responde el primer cambio hasta que ya se pidió el segundo.
  let answer;
  const asked = new Promise((resolve) => { answer = resolve; });
  await page.route('**/planner/validate', async (route) => { await asked; await route.continue(); });
  await group(picker(page, FREE), '020-81').press('Enter');
  await group(picker(page, FREE), '020-82').press('Enter');
  answer();
  await expect(notice(page, `${FREE}: ahora con el grupo 020-82.`)).toBeVisible();
  await expect(group(picker(page, FREE), '020-82')).toHaveAttribute('aria-pressed', 'true');
  // Elegir el que ya está no avisa nada ni envía otra solicitud.
  const sent = [];
  page.on('request', (one) => { if (one.url().includes('/planner/validate')) sent.push(one.url()); });
  await notice(page, `${FREE}: ahora con el grupo 020-82.`).getByRole('button', { name: 'Cerrar aviso' }).click();
  await group(picker(page, FREE), '020-82').press('Enter');
  await settled(page);
  await expect(notice(page, `${FREE}: ahora con el grupo 020-82.`)).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('R058: otra acción a mitad del movimiento se atiende y todo queda en su lugar', async ({ page, request }) => {
  // Alto de sobra para cualquier ficha abierta. Si no cabe, la columna se corre para mostrarla y ahí se queda al cerrarla. En
  // 720 px cabe o no según cómo dibuje la letra cada sistema: con 0,1 px más por letra, dos salones ocupan otro renglón.
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPlanner(page, request, 'invitado', SIX);
  const first = SIX[0][0];
  const tops = () => page.getByRole('article').evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().top)));
  const before = await tops();
  // Abrir, cerrar, abrir otra y cambiar de grupo, sin esperar a que termine nada.
  await face(page, first).press('Enter');
  await face(page, first).press('Enter');
  await face(page, 'Bases de Datos I').press('Enter');
  await face(page, 'Bases de Datos I').press('Enter');
  await settled(page);
  expect(await tops()).toEqual(before);
  await face(page, FREE).press('Enter');
  await group(picker(page, FREE), '020-81').press('Enter');
  await group(picker(page, FREE), '020-82').press('Enter');
  await expect(notice(page, `${FREE}: ahora con el grupo 020-82.`)).toBeVisible();
  await settled(page);
  await expect(calendarItem(page, /^Análisis de Sistemas, Grupo 020-82/)).toHaveCount(2);
  await page.getByRole('button', { name: `Quitar ${first}` }).press('Enter');
  await page.getByRole('button', { name: 'Quitar Bases de Datos I' }).press('Enter');
  await settled(page);
  await expect(page.getByRole('article')).toHaveCount(4);
  await expect(page.locator('[inert] article, article[inert]')).toHaveCount(0);
});

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`R058: al elegir un grupo que se cruza se resalta con cuál${reducedMotion === 'reduce' ? ', sin mover nada' : ', y su tarjeta tiembla apenas'}`, async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion });
    // 020-83 es de 9 a 11, a la misma hora que Bases de Datos II.
    await openPlanner(page, request, 'invitado', [[NAME, '020-81'], ['Bases de Datos II', '020-81']]);
    await face(page, NAME).click();
    await expect(group(picker(page), '020-83')).toHaveAttribute('aria-disabled', 'true');
    const [other, own] = [/^Bases de Datos II/, /^Cálculo Diferencial/].map((name) => calendarItem(page, name).first());
    const outline = (item) => item.evaluate((element) => getComputedStyle(element).outlineStyle);
    expect(await outline(other)).toBe('none');
    await settled(page);
    const card = group(picker(page), '020-83').locator('..');
    await card.scrollIntoViewIfNeeded();
    const before = await card.boundingBox();
    await card.evaluate((element) => {
      const seen = window.__card = [];
      let left = 60;
      const look = () => { seen.push(element.getBoundingClientRect().left); if (left--) requestAnimationFrame(look); };
      requestAnimationFrame(look);
    });
    // Está marcado como no disponible, y Playwright no le hace clic si no se le pide.
    await group(picker(page), '020-83').click({ force: true });
    await expect.poll(() => outline(other)).toBe('solid');
    expect(await outline(own)).toBe('none');
    // Se quita solo, y nada cambió.
    await expect.poll(() => outline(other)).toBe('none');
    const moved = (await page.evaluate(() => window.__card)).map((left) => Math.abs(left - before.x));
    expect(Math.max(...moved)).toBeLessThanOrEqual(3.01);
    if (reducedMotion === 'reduce') expect(Math.max(...moved)).toBe(0);
    else expect(Math.max(...moved)).toBeGreaterThan(1);
    expect(await card.boundingBox()).toEqual(before);
    await expect(calendarItem(page, /^Cálculo Diferencial, Grupo 020-81/)).toHaveCount(2);
  });
}

test('R058: con movimiento reducido no se mueve nada y el resultado es el mismo', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPlanner(page, request, 'invitado', SIX);
  await page.evaluate(() => {
    window.__animations = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function count(...how) { window.__animations++; return animate.apply(this, how); };
  });
  await face(page, FREE).click();
  await group(picker(page, FREE), '020-81').click();
  await expect(calendarItem(page, /^Análisis de Sistemas, Grupo 020-81/)).toHaveCount(2);
  await page.getByRole('button', { name: `Quitar ${FREE}` }).click();
  await expect(page.getByRole('article')).toHaveCount(5);
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => [window.__animations, document.getAnimations().length])).toEqual([0, 0]);
});

test('R058: con el procesador seis veces más lento responde en 200 ms y el movimiento no se detiene', async ({ page, request }) => {
  // Son cinco intentos de cada acción con el equipo frenado.
  test.setTimeout(90_000);
  await openPlanner(page, request, 'invitado', SIX.filter(([name]) => name !== FREE));
  await page.evaluate(() => {
    const seen = window.__seen = { tasks: [], clicked: 0, started: 0, painted: 0 };
    new PerformanceObserver((list) => { seen.tasks.push(...list.getEntries().map(({ startTime, duration }) => ({ startTime, duration }))); })
      .observe({ type: 'longtask' });
    addEventListener('pointerup', ({ timeStamp }) => Object.assign(seen, { tasks: [], clicked: timeStamp, started: 0, painted: 0 }), true);
    // El movimiento empieza con la primera animación, y se ve cuando termina el cuadro en que se creó.
    const animate = Element.prototype.animate;
    Element.prototype.animate = function record(...how) {
      if (!seen.started) {
        seen.started = performance.now();
        requestAnimationFrame(() => setTimeout(() => { seen.painted = performance.now(); }));
      }
      return animate.apply(this, how);
    };
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  /** Hace un clic y mide cuánto tarda en verse el resultado, con la consulta al servidor incluida, y la tarea más larga que empieza después. */
  async function measure(target) {
    await target.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await target.boundingBox();
    // El cursor llega antes: lo que se mide es el clic.
    await page.mouse.move(x + width / 2, y + Math.min(height / 2, 20));
    await page.waitForTimeout(250);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(700);
    return page.evaluate(() => {
      const { tasks, clicked, started, painted } = window.__seen;
      return { response: Math.round(painted - clicked), task: Math.round(Math.max(0, ...tasks.filter(({ startTime }) => startTime > started).map(({ duration }) => duration))) };
    });
  }
  const results = {};
  const note = async (name, target) => { (results[name] ??= []).push(await measure(target)); };
  for (let attempt = 0; attempt < 5; attempt++) {
    const found = await openResult(page, FREE);
    await expect(group(found, '020-82')).toBeVisible();
    await settled(page);
    await note('agregar una materia', group(found, '020-82'));
    await expect(notice(page, `${FREE} agregada.`).last()).toBeVisible();
    await face(page, FREE).click();
    await openTab(page, 'Mis materias (6)');
    await settled(page);
    await note('abrir los grupos', face(page, FREE));
    await expect(group(picker(page, FREE), '020-81')).toBeVisible();
    await settled(page);
    await note('cambiar de grupo', group(picker(page, FREE), '020-81'));
    await expect(calendarItem(page, /^Análisis de Sistemas, Grupo 020-81/)).toHaveCount(2);
    await settled(page);
    await note('cerrar los grupos', face(page, FREE));
    await page.getByRole('button', { name: `Quitar ${FREE}` }).click();
    await expect(page.getByRole('article')).toHaveCount(5);
    await openTab(page, 'Buscar materias');
    await page.getByRole('searchbox', { name: 'Buscar materias' }).fill('');
  }
  // De la respuesta cuenta la mediana de los cinco intentos; de las tareas, la peor: ninguna puede detener el movimiento.
  const median = (values) => [...values].sort((a, b) => a - b)[2];
  const summary = Object.fromEntries(Object.entries(results).map(([name, all]) => [name,
    { response: median(all.map(({ response }) => response)), task: Math.max(...all.map(({ task }) => task)) }]));
  test.info().annotations.push({ type: 'medidas', description: JSON.stringify(summary) });
  for (const [name, { response, task }] of Object.entries(summary)) {
    expect.soft(response, `${name}: respuesta`).toBeGreaterThan(0);
    expect.soft(response, `${name}: respuesta`).toBeLessThanOrEqual(200);
    expect.soft(task, `${name}: tarea más larga durante el movimiento`).toBeLessThanOrEqual(50);
  }
});
