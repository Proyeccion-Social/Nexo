// R177: recorrer todos los resultados. R178: cuántos grupos sirven. R036, R179 y R181: los grupos de una materia.
import { dayButton, expect, expectAccessible, expectAnnounced, group, MODES, openPlanner, openResult, openSearch, openTab, search, settled, test } from './support.mjs';

const results = (page) => page.getByRole('article');
const names = (page) => results(page).evaluateAll((cards) => cards.map((card) => card.querySelector('button').textContent));
const summary = (page) => page.getByRole('status').filter({ hasText: /en la oferta/ });
const more = (page) => page.getByRole('button', { name: /^(Mostrar más|Cargando más|Reintentar)/ });
const place = (page) => page.evaluate(() => document.querySelector('[data-bar]').closest('[data-scroller]').scrollTop);
const wheel = async (page, y) => { const box = await page.locator('[role=tabpanel][data-state=active][data-scroller]').boundingBox(); await page.mouse.move(box.x + 100, box.y + box.height - 15); await page.mouse.wheel(0, y); };
const CALCULUS = 'Cálculo Diferencial';
const cards = (found) => found.getByRole('group', { name: /^Grupos de/ });
const codes = (found) => cards(found).getByRole('button', { name: /^Grupo / }).evaluateAll((buttons) => buttons.map((button) => /Grupo (\S+?)(?=Compatible|Elegido|Se cruza|No se|\s|$)/.exec(button.textContent)[1]));
const option = (page, text) => page.getByRole('option', { name: new RegExp(text) }).first();

test.describe('R177: la lista', () => {
  test('al bajar llega a la última, sin repetir ni mover las que ya se ven, y dice que son todas', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    await expect(summary(page)).toHaveText('40 materias en la oferta 2027-1, con 94 grupos. Se muestran 30.');
    const first = await names(page);
    await wheel(page, 2300);
    await expect(results(page)).toHaveCount(40);
    const all = await names(page);
    expect(all.slice(0, 30)).toEqual(first);
    expect(new Set(all).size).toBe(40);
    expect(await place(page)).toBeGreaterThan(1500);
    await expect(summary(page)).toHaveText('40 materias en la oferta 2027-1, con 94 grupos. Se muestran todas.');
    await expect(page.getByText('Eso es todo: 40 materias.')).toBeAttached();
    await expect(more(page)).toHaveCount(0);
  });

  test('con el teclado, «Mostrar más» lleva a la primera nueva y se anuncia', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    await expect(results(page)).toHaveCount(30);
    // Se retiene la que se pide sola al acercarse, para llegar al botón.
    let go;
    await page.route('**/catalog/subjects?*cursor=*', async (route) => { await new Promise((resolve) => { go = resolve; }); await route.continue(); });
    await more(page).focus();
    await page.keyboard.press('Enter');
    await expect(more(page)).toHaveText('Cargando más…');
    await expect.poll(() => Boolean(go)).toBe(true);
    const heard = expectAnnounced(page, 'Se muestran todas.');
    go();
    await heard;
    await expect(results(page)).toHaveCount(40);
    await expect(results(page).nth(30).getByRole('button').first()).toBeFocused();
  });

  test('si se cae la conexión se conservan las que había y se puede reintentar', async ({ page, request, allowed }) => {
    allowed.push(/ERR_FAILED/);
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    await expect(results(page)).toHaveCount(30);
    await page.route('**/catalog/subjects?*cursor=*', (route) => route.abort());
    await wheel(page, 2300);
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudieron cargar más materias.' })).toBeVisible();
    await expect(results(page)).toHaveCount(30);
    await page.unroute('**/catalog/subjects?*cursor=*');
    await more(page).click();
    await expect(results(page)).toHaveCount(40);
  });

  test('otra búsqueda después de cargar más empieza de nuevo', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    // Antes de que lleguen, la rueda no tiene qué desplazar.
    await expect(results(page)).toHaveCount(30);
    await wheel(page, 2300);
    await expect(results(page)).toHaveCount(40);
    await search(page, 'Bases');
    await expect(summary(page)).toHaveText(/^\d materias/);
    await expect.poll(() => place(page)).toBe(0);
    for (const name of await names(page)) expect(name).toContain('Bases');
  });

  test('con un solo plan sale por semestres, y las electivas al final; sin plan no hay títulos', async ({ page }) => {
    await page.goto('/planificador?plan=020-335');
    await expect(results(page).first()).toBeVisible();
    await wheel(page, 4000);
    await expect(page.getByText(/^Eso es todo/)).toBeAttached();
    const titles = await page.getByRole('tabpanel').getByRole('heading', { level: 3, name: /^(Semestre|Electivas|Sin semestre)/ }).allTextContents();
    const levels = titles.filter((title) => title.startsWith('Semestre')).map((title) => Number(title.split(' ')[1]));
    expect(levels.length).toBeGreaterThan(3);
    expect(levels).toEqual([...new Set(levels)].sort((a, b) => a - b));
    expect(titles.slice(0, levels.length).every((title) => title.startsWith('Semestre'))).toBe(true);
    expect(titles).toContain('Electivas');
    await page.goto('/planificador?dias=1,3');
    await expect(results(page).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /^(Semestre \d|Electivas|Sin semestre)/ })).toHaveCount(0);
  });

  test('lo que solo está en planes anteriores va aparte, al final, también si llega en otra página', async ({ page }) => {
    // La oferta de prueba no trae ninguna: se marcan las cinco últimas de la carrera. Con las de verdad lo prueba demo.e2e.test.mjs.
    const old = new Set();
    await page.route('**/catalog/subjects?*', async (route) => {
      const answer = await (await route.fetch()).json();
      if (!answer.nextCursor) for (const { id } of answer.items.slice(-5)) old.add(id);
      await route.fulfill({ json: { ...answer, items: answer.items.map((item) => (old.has(item.id) ? { ...item, section: 'UNPLACED', outsidePlan: true } : item)) } });
    });
    await page.goto('/planificador?plan=020');
    await expect(results(page).first()).toBeVisible();
    await wheel(page, 6000);
    await expect(page.getByText(/^Eso es todo/)).toBeAttached();
    const title = page.getByRole('heading', { level: 3, name: /^De planes anteriores/ });
    await expect(title).toHaveText('De planes anterioresNo están en el plan vigente');
    const after = await title.evaluate((heading) => [...document.querySelectorAll('[role=tabpanel] article')].filter((card) => heading.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).length);
    expect(after).toBe(old.size);
    expect(after).toBeGreaterThan(0);
    // Al final de todo, con el buscador escondido: a mitad de camino tapa parte de un botón, y axe lo señala.
    await wheel(page, 6000);
    await expectAccessible(page);
  });

  for (const [width, height] of [[360, 740], [1366, 768]]) {
    test(`a ${width} px, una carrera con varios planes vigentes sale por nombre y ofrece elegir uno`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      let career;
      await page.route('**/catalog/study-plans', async (route) => {
        const plans = await (await route.fetch()).json();
        career = plans.find(({ code, number }) => code === '020' && number === null).id;
        await route.fulfill({ json: plans.map((plan) => ({ ...plan, current: plan.code === '020' && plan.number !== null })) });
      });
      // Con varios vigentes el servidor no separa por semestres: lo prueba offer-search.e2e.test.mjs.
      await page.route('**/catalog/subjects?*', async (route) => {
        const answer = await (await route.fetch()).json();
        const whole = new URL(route.request().url()).searchParams.get('studyPlanId') === String(career);
        await route.fulfill({ json: whole ? { ...answer, items: answer.items.map((item) => ({ ...item, section: null })) } : answer });
      });
      await page.goto('/planificador?plan=020');
      const notice = page.getByRole('group', { name: 'Planes vigentes' });
      await openSearch(page);
      await expect(notice).toContainText('Esta carrera tiene 2 planes vigentes. Elige el tuyo');
      await expect(notice.getByRole('button')).toHaveText(['Plan 205', 'Plan 335']);
      await expect(page.getByRole('heading', { name: /^Semestre \d/ })).toHaveCount(0);
      await expectAccessible(page);
      await notice.getByRole('button', { name: 'Plan 335' }).click();
      await expect(notice).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Semestre 1', exact: true })).toBeVisible();
      await expect(page.getByRole('searchbox', { name: 'Buscar materias' })).toBeFocused();
    });
  }

  test('acercarse al final carga una página, no varias; con seiscientas cargadas, abrir una responde en 200 ms o menos', async ({ page, request }) => {
    // La primera página del servidor, repetida veinte veces con otros ids. Las cantidades de cada materia no cambian.
    let first;
    await page.route('**/catalog/subjects?*', async (route) => {
      first ??= await (await route.fetch()).json();
      const at = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
      const items = first.items.map((item, index) => (at ? { ...item, id: 100000 + at * 100 + index } : item));
      await route.fulfill({ json: { ...first, items, totals: { subjects: 600, groups: 1200 }, nextCursor: at < 19 ? String(at + 1) : null } });
    });
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    const bottom = () => page.evaluate(() => { const list = document.querySelector('[data-bar]').closest('[data-scroller]'); list.scrollTop = list.scrollHeight; });
    await expect(results(page)).toHaveCount(30);
    await bottom();
    await expect(results(page)).toHaveCount(60);
    await settled(page);
    await page.waitForTimeout(400);
    await expect(results(page)).toHaveCount(60);
    for (let count = 90; count <= 600; count += 30) {
      await bottom();
      await expect(results(page)).toHaveCount(count);
    }
    await page.evaluate(() => { document.querySelector('[data-bar]').closest('[data-scroller]').scrollTop = 0; });
    await settled(page);
    const times = [];
    for (const index of [0, 1, 2]) {
      const button = results(page).nth(index).locator('button[aria-expanded]');
      times.push(await button.evaluate((element) => new Promise((resolve) => {
        const start = performance.now();
        element.click();
        // Lo que tarda en pintarse la respuesta al clic.
        requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start)));
      })));
      await settled(page);
    }
    expect(times.sort((x, y) => x - y)[1], `${times.map(Math.round)} ms`).toBeLessThanOrEqual(200);
  });
});

for (const mode of MODES) {
  test(`R178, ${mode}: la ficha dice cuántos grupos sirven, coincide al abrirla y cambia con el horario`, async ({ page, request }) => {
    await openPlanner(page, request, mode, [['Bases de Datos II', '020-81']]);
    // Bases II ocupa lunes y miércoles de 9 a 11, como el tercer grupo de Cálculo.
    const found = await openResult(page, CALCULUS);
    await expect(found).toContainText(/3 grupos.*2 te sirven/);
    await expect(cards(found).getByText('Compatible')).toHaveCount(2);
    await expect(cards(found).getByText('Se cruza', { exact: true })).toHaveCount(1);
    await search(page, 'a');
    await expect(summary(page)).toHaveText(/Se muestran|\./);
    const seminar = results(page).filter({ has: page.getByRole('button', { name: 'Bases de Datos I', exact: true }) });
    await expect(seminar).toContainText('Todos te sirven');
  });
}

test('R178: con el horario vacío solo dice cuántos grupos hay; si ninguno sirve, dice por qué', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await search(page, CALCULUS);
  await expect(results(page).first()).toContainText('3 grupos');
  await expect(results(page).first()).not.toContainText('te sirve');
  // Un horario que ocupa las horas de los tres.
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('nexo.guest'));
    data.blocks = [1].map((day) => ({ id: 1, label: 'Trabajo', day, startHour: 6, endHour: 22, color: '#E8E8E8' }));
    localStorage.setItem('nexo.guest', JSON.stringify(data));
  });
  await page.reload();
  // La búsqueda sigue en la dirección, y al recargar se hace sola (R176).
  await openSearch(page);
  await expect(results(page).first()).toContainText('Ninguno te sirve: se cruzan con tu horario');
});

test('R178: agregar algo pide solo las cantidades y no mueve la lista', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', [['Bases de Datos I', '020-82']]);
  await openSearch(page);
  await expect(results(page)).toHaveCount(30);
  await wheel(page, 500);
  await settled(page);
  const before = [await names(page), await place(page)];
  let searches = 0;
  page.on('request', (one) => { if (one.url().includes('/catalog/subjects?')) searches += 1; });
  const counted = page.waitForResponse((response) => response.url().endsWith('/selectable'));
  await results(page).filter({ has: page.getByRole('button', { name: 'Bases de Datos II', exact: true }) }).getByRole('button', { name: /^Agregar/ }).click();
  await counted;
  await settled(page);
  expect(await names(page)).toEqual(before[0]);
  expect(Math.abs(await place(page) - before[1])).toBeLessThan(60);
  expect(searches).toBe(0);
});

test('R178: al elegir un grupo, las fichas de las materias que se cruzan con él cambian su cantidad', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [['Bases de Datos I', '020-82']]);
  await openSearch(page);
  const calculus = results(page).filter({ has: page.getByRole('button', { name: CALCULUS, exact: true }) });
  await expect(calculus).toContainText('Todos te sirven');
  const second = results(page).filter({ has: page.getByRole('button', { name: 'Bases de Datos II', exact: true }) });
  await second.getByRole('button', { name: 'Bases de Datos II', exact: true }).click();
  await group(second, '020-81').click();
  await expect(calculus).toContainText(/3 grupos.*2 te sirven/);
});

test('R036: con filtros, los que cumplen van primero y los demás se despliegan y se eligen igual', async ({ page }) => {
  await page.goto('/planificador?grupo=82&q=C%C3%A1lculo+Diferencial');
  const found = results(page).first();
  await found.getByRole('button', { name: CALCULUS, exact: true }).click();
  await expect(cards(found).getByRole('button', { name: /^Grupo / })).toHaveCount(1);
  await expect(group(found, '020-82')).toBeVisible();
  const rest = found.getByRole('button', { name: '2 grupos que no cumplen tus filtros' });
  await rest.click();
  await expect(cards(found).getByRole('button', { name: /^Grupo / })).toHaveCount(3);
  await group(found, '020-81').click();
  await expect(group(found, '020-81')).toHaveAttribute('aria-pressed', 'true');
  // El elegido sigue a la vista aunque no cumpla.
  await rest.or(found.getByRole('button', { name: /^\d grupos? que no/ })).first().click();
  await expect(group(found, '020-81')).toBeVisible();
  await expect(group(found, '020-81')).toHaveAttribute('aria-pressed', 'true');
});

test('R034: con una sede puesta se señala la clase que es en otra, y no la que no tiene sede', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await page.route('**/planner/options', async (route) => {
    const response = await route.fetch();
    const [first, ...others] = await response.json();
    const [one, two] = first.sessions;
    await route.fulfill({ response, json: [{ ...first, sessions: [one, { ...two, campus: { id: 999, name: 'Sede Vivero' }, campusStatus: 'OTHER' }, { ...two, day: 6, campus: null, room: 'Por asignar', campusStatus: 'UNKNOWN' }] }, ...others] });
  });
  await openSearch(page);
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  await page.getByRole('button', { name: /^Sede/ }).click();
  await settled(page);
  const asked = page.waitForRequest((one) => one.url().includes('campusId='));
  await option(page, 'Calle 40').click();
  await asked;
  await page.getByRole('button', { name: /^Cerrar y ver/ }).click();
  const sent = page.waitForRequest('**/planner/options');
  const found = await openResult(page, CALCULUS);
  expect((await sent).postDataJSON().campusIds).toHaveLength(1);
  await expect(found.getByText('otra sede')).toHaveCount(1);
  await expect(group(found, '020-81')).toContainText('Sede Vivero · otra sede');
});

test('R181: elegido, disponibles y bloqueados; el orden no cambia hasta volver a abrirla', async ({ page, request }) => {
  // Con Bases II el tercer grupo se cruza; el segundo es el elegido.
  await openPlanner(page, request, 'invitado', [[CALCULUS, '020-83'], ['Computación Gráfica', '020-81']]);
  const found = await openResult(page, CALCULUS);
  await expect(cards(found)).toBeVisible();
  const order = await codes(found);
  expect(order[0]).toBe('020-83');
  const states = async () => cards(found).getByText(/^(Elegido|Compatible|Se cruza)$/).allTextContents();
  const rank = ['Elegido', 'Compatible', 'Se cruza'];
  const seen = await states();
  expect(seen).toEqual([...seen].sort((a, b) => rank.indexOf(a) - rank.indexOf(b)));
  const free = cards(found).getByRole('button', { name: /Compatible/ }).first();
  const next = order[seen.indexOf('Compatible')];
  await free.click();
  await expect(group(found, next)).toHaveAttribute('aria-pressed', 'true');
  expect(await codes(found)).toEqual(order);
  const name = found.getByRole('button', { name: CALCULUS, exact: true });
  await name.click();
  await expect(cards(found)).toHaveCount(0);
  await name.click();
  await expect(cards(found)).toBeVisible();
  expect((await codes(found))[0]).toBe(next);
});

for (const where of ['la búsqueda', '«Mis materias»']) {
  test(`R181: con más de ocho grupos hay un filtro rápido en ${where}, que solo afecta a esa materia`, async ({ page, request }) => {
    // Los datos de prueba no traen una materia tan grande: se le agregan diez grupos que el filtro, que sí va al servidor, no conoce.
    await page.route('**/planner/options', async (route) => {
      const response = await route.fetch();
      const groups = await response.json();
      const extra = Array.from({ length: 10 }, (_, index) => ({ ...groups[0], id: 90000 + index, code: `020-${100 + index}`, status: 'AVAILABLE', reason: null }));
      await route.fulfill({ response, json: [...groups, ...extra] });
    });
    await openPlanner(page, request, 'invitado', where === 'la búsqueda' ? [] : [[CALCULUS, '020-81']]);
    let found;
    if (where === 'la búsqueda') found = await openResult(page, CALCULUS);
    else {
      await openTab(page, /^Mis materias/);
      found = page.getByRole('article').filter({ has: page.getByRole('button', { name: CALCULUS, exact: true }) });
      await found.getByRole('button', { name: CALCULUS, exact: true }).click();
    }
    await expect(cards(found).getByRole('button', { name: /^Grupo / })).toHaveCount(13);
    const address = page.url();
    await found.getByRole('button', { name: 'Filtrar estos 13 grupos' }).click();
    const sent = page.waitForRequest((one) => one.url().includes('subjectId='));
    await dayButton(found, 'Lunes').click();
    await dayButton(found, 'Miércoles').click();
    expect(new URL((await sent).url()).searchParams.has('q')).toBe(false);
    await expect(found.getByText('Quedan 3 de 13 grupos.')).toBeVisible();
    await expect(cards(found).getByRole('button', { name: /^Grupo / })).toHaveCount(3);
    expect(page.url()).toBe(address);
    await expectAccessible(page);
    await found.getByRole('textbox', { name: 'Docente' }).fill('nadie se llama asi');
    await expect(found.getByText('Ningún grupo cumple este filtro.')).toBeVisible();
    await expect(cards(found).getByRole('button', { name: /^Grupo / })).toHaveCount(0);
    await found.getByRole('button', { name: 'Quitar el filtro', exact: true }).click();
    await expect(cards(found).getByRole('button', { name: /^Grupo / })).toHaveCount(13);
    await expect(found.getByRole('button', { name: 'Filtrar estos 13 grupos' })).toBeFocused();
  });
}

test('R181: con tres grupos no hay filtro rápido', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  const found = await openResult(page, CALCULUS);
  await expect(cards(found)).toBeVisible();
  await expect(found.getByRole('button', { name: /^Filtrar estos/ })).toHaveCount(0);
});

test('R179: «¿Algo está mal?» abre el reporte con la materia y el grupo, y no elige la tarjeta', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta');
  const found = await openResult(page, CALCULUS);
  await found.getByRole('button', { name: /¿Algo está mal\? Reportar el grupo 020-82/ }).click();
  const form = page.getByRole('dialog', { name: 'Reportar un problema' });
  await expect(form).toContainText(CALCULUS);
  await expect(form).toContainText('Grupo 020-82');
  await page.keyboard.press('Escape');
  await expect(group(found, '020-82')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('tab', { name: 'Mis materias (0)' })).toBeVisible();
});

test('R179: un grupo con un reporte abierto lo dice y se puede elegir', async ({ page, request }) => {
  await page.route('**/planner/options', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: (await response.json()).map((one) => ({ ...one, openReport: one.code === '020-82' })) });
  });
  await openPlanner(page, request, 'invitado');
  const found = await openResult(page, CALCULUS);
  await expect(found.getByText('Hay un reporte en revisión')).toHaveCount(1);
  await group(found, '020-82').click();
  await expect(group(found, '020-82')).toHaveAttribute('aria-pressed', 'true');
  // Al elegir se vuelven a pedir: la prueba termina sin esperar esa respuesta.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('R179: al abrirla se ven los prerrequisitos del plan elegido; sin plan no se dice nada', async ({ page }) => {
  await page.route('**/prerequisites?*', async (route) => {
    const id = Number(new URL(route.request().url()).searchParams.get('studyPlanId').split(',')[0]);
    await route.fulfill({ json: [{ studyPlan: { id, code: '020', name: 'Ingeniería de Sistemas', number: 335 }, prerequisites: [{ id: 7, internalCode: '1002', name: 'Programación Básica' }] }] });
  });
  await page.goto('/planificador?plan=020-335&q=Bases+de+Datos+II');
  const found = results(page).first();
  await found.getByRole('button', { name: 'Bases de Datos II', exact: true }).click();
  await expect(found.getByRole('heading', { name: 'Prerrequisitos' })).toBeVisible();
  await expect(found).toContainText('PrerrequisitosProgramación Básica');
  await expect(found).toContainText('Nexo no comprueba si ya los aprobaste.');
  await page.getByRole('button', { name: /^Quitar el filtro 020/ }).click();
  await expect(found.getByRole('heading', { name: 'Prerrequisitos' })).toHaveCount(0);
});
