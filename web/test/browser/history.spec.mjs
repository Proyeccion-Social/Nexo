// Deshacer y rehacer (R038), y los horarios en pestañas con su dirección (R039).
import { addSubject, calendarItem, card, dayButton, expect, expectAccessible, expectAnnounced, group, MODES, notice, openPlanner, openTab, REJECTED, scheduleAction, scheduleTab, settled, test, partButton } from './support.mjs';

const NAME = 'Cálculo Diferencial';
const CALCULUS = [NAME, '020-81'];
const DATA = ['Bases de Datos I', '020-82'];
const WORK = { label: 'Trabajo', day: 5, startHour: 14, endHour: 16 };
const undo = (page) => page.getByRole('button', { name: 'Deshacer', exact: true }).first();
const redo = (page) => page.getByRole('button', { name: 'Rehacer', exact: true });
const title = (page) => page.getByRole('heading', { level: 1 });
const remove = (page, name) => page.getByRole('button', { name: `Quitar ${name}` }).click();
/** Lo que hay en el calendario, en orden. */
const items = (page) => calendarItem(page, /./).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')).sort());

for (const mode of MODES) {
  test.describe(mode, () => {
    test('R038: tres cambios se deshacen y se rehacen en orden, y un cambio nuevo borra lo rehecho', async ({ page, request }) => {
      await openPlanner(page, request, mode, [], [WORK]);
      for (const button of [undo(page), redo(page)]) await expect(button).toHaveAttribute('aria-disabled', 'true');
      const states = [await items(page)];
      await addSubject(page, ...CALCULUS);
      states.push(await items(page));
      await group(page, '020-82').click();
      await expect(notice(page, 'ahora con el grupo 020-82')).toBeVisible();
      states.push(await items(page));
      await calendarItem(page, /^Trabajo/).press('ArrowDown');
      await expect(notice(page, 'Trabajo: Viernes de 15:00 a 17:00.')).toBeVisible();
      states.push(await items(page));
      for (const index of [2, 1, 0]) {
        await undo(page).click();
        await expect.poll(() => items(page)).toEqual(states[index]);
      }
      await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
      for (const index of [1, 2, 3]) {
        await redo(page).click();
        await expect.poll(() => items(page)).toEqual(states[index]);
      }
      await undo(page).click();
      await expect.poll(() => items(page)).toEqual(states[2]);
      await openTab(page, 'Mis materias (1)');
      await remove(page, NAME);
      await expect(redo(page)).toHaveAttribute('aria-disabled', 'true');
    });

    test('R038: con el teclado se deshace y se rehace, y cada uno se anuncia; en un campo se deshace lo escrito', async ({ page, request }) => {
      await openPlanner(page, request, mode, [CALCULUS]);
      await remove(page, NAME);
      await expect(calendarItem(page, /./)).toHaveCount(0);
      const notes = page.getByRole('textbox', { name: 'Notas' });
      await notes.pressSequentially('Hola');
      await page.keyboard.press('Control+z');
      await expect(notes).not.toHaveValue('Hola');
      await expect(calendarItem(page, /./)).toHaveCount(0);
      await notes.blur();
      const undone = expectAnnounced(page, 'Cambio deshecho.');
      await page.keyboard.press('Control+z');
      await undone;
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
      const redone = expectAnnounced(page, 'Cambio rehecho.');
      await page.keyboard.press('Control+Shift+Z');
      await redone;
      await expect(calendarItem(page, /./)).toHaveCount(0);
    });

    test('R038: después de recargar se puede deshacer, y un bloque de tres días se deshace de una vez', async ({ page, request }) => {
      await openPlanner(page, request, mode, [CALCULUS]);
      await remove(page, NAME);
      await expect(calendarItem(page, /./)).toHaveCount(0);
      await page.reload();
      await undo(page).click();
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
      await page.getByRole('button', { name: 'Bloque personal', exact: true }).click();
      const form = page.getByRole('region', { name: 'Nuevo bloque personal' }).or(page.getByRole('form', { name: 'Nuevo bloque personal' })).first();
      await form.getByLabel('Nombre').fill('Gym');
      for (const day of ['Jueves', 'Viernes', 'Sábado']) {
        const button = dayButton(form, day);
        if (await button.getAttribute('aria-pressed') !== 'true') await button.click();
      }
      await form.getByRole('button', { name: 'Agregar' }).click();
      await expect(calendarItem(page, /^Gym/)).not.toHaveCount(0);
      await undo(page).click();
      await expect(calendarItem(page, /^Gym/)).toHaveCount(0);
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
    });

    test.describe('dos ventanas', () => {
      test.use({ allowed: [REJECTED] });
      test('R038: si el horario cambió en otra, se dice, se ve como quedó y no se pierde lo de allá', async ({ page, request }) => {
        await openPlanner(page, request, mode, [CALCULUS, DATA]);
        await remove(page, NAME);
        await expect(calendarItem(page, /^Cálculo/)).toHaveCount(0);
        const other = await page.context().newPage();
        await other.goto('/planificador');
        await remove(other, 'Bases de Datos I');
        await expect(calendarItem(other, /./)).toHaveCount(0);
        await undo(page).click();
        await expect(notice(page, /No se deshizo nada: El horario cambió en otra ventana.*Aquí lo ves como quedó/)).toBeVisible();
        await expect(calendarItem(page, /./)).toHaveCount(0);
        await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
      });
    });
  });
}

test('R038: al cerrar sesión no queda en el navegador nada de lo que se podía deshacer', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
  await remove(page, NAME);
  await expect(calendarItem(page, /./)).toHaveCount(0);
  const stored = () => page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('nexo.history') ?? '{}')));
  expect(await stored()).toHaveLength(1);
  await page.getByRole('banner').getByRole('button', { name: account.nickname }).click();
  await page.getByRole('menuitem', { name: /salir|Cerrar sesión/i }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Ingresar' })).toBeVisible();
  expect(await stored()).toEqual([]);
});

test('R039: otra pestaña trae todo lo de ese horario, cada uno deshace lo suyo y Atrás vuelve sin perder la búsqueda', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
  const second = await account.schedule('Segundo', [DATA]);
  await account.call('PATCH', `/schedules/${second.id}`, { notes: 'Las del segundo' });
  await page.reload();
  const [{ id: first }] = (await account.call('GET', '/schedules')).filter(({ name }) => name === 'Principal');
  await remove(page, NAME);
  await openTab(page, 'Buscar materias');
  await page.getByRole('searchbox').fill('ergo');
  await expect(page.getByRole('article')).toHaveCount(1);

  await scheduleTab(page, 'Segundo').click();
  await expect(title(page)).toHaveText('Segundo');
  await expect(page).toHaveURL(new RegExp(`/planificador/${second.id}\\?q=ergo$`));
  await expect(scheduleTab(page, 'Segundo')).toHaveAttribute('aria-selected', 'true');
  await expect(calendarItem(page, /./)).toHaveCount(1);
  await expect(page.getByText('3 de 21 créditos')).toBeVisible();
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('searchbox')).toHaveValue('ergo');
  await openTab(page, 'Mis materias (1)');
  await expect(page.getByLabel('Notas')).toHaveValue('Las del segundo');

  await page.goBack();
  await expect(title(page)).toHaveText('Principal');
  await expect(page).toHaveURL(new RegExp(`/planificador/${first}\\?q=ergo$`));
  await undo(page).click();
  await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
  await page.goForward();
  await expect(title(page)).toHaveText('Segundo');
  await expect(calendarItem(page, /./)).toHaveCount(1);
});

test('R039: duplicar abre la copia en su pestaña, y cambiarla no cambia el original', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS], [WORK]);
  await scheduleAction(page, 'Duplicar');
  await expect(notice(page, 'Horario duplicado.')).toBeVisible();
  await expect(title(page)).not.toHaveText('Principal');
  await expect(calendarItem(page, /./)).toHaveCount(3);
  await remove(page, NAME);
  await expect(calendarItem(page, /./)).toHaveCount(1);
  await scheduleTab(page, 'Principal').click();
  await expect(title(page)).toHaveText('Principal');
  await expect(calendarItem(page, /./)).toHaveCount(3);
  for (const name of ['Tres', 'Cuatro', 'Cinco']) await account.schedule(name);
  await page.reload();
  await scheduleAction(page, 'Duplicar');
  await expect(notice(page, 'Ya tienes 5 horarios en este semestre, que es el máximo. Elimina uno para crear otro.')).toBeVisible();
  expect(await account.call('GET', '/schedules')).toHaveLength(5);
});

test('R039: con las flechas se pasa de una pestaña a otra y Enter la abre', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
  await account.schedule('Segundo');
  await page.reload();
  await scheduleTab(page, 'Principal').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const start = await page.evaluate(() => document.activeElement.textContent);
  expect(start).toBe('Principal');
  await page.keyboard.press('ArrowRight');
  await expect(scheduleTab(page, 'Segundo')).toBeFocused();
  await expect(title(page)).toHaveText('Principal');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Segundo');
  await expect(scheduleTab(page, 'Segundo')).toBeFocused();
});

test('R039: al eliminar el abierto se abre otro, y sin ninguno se ofrece crear', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
  await account.schedule('Segundo');
  await page.reload();
  for (const next of ['Segundo', 'Aún no tienes horarios en este semestre']) {
    await scheduleAction(page, 'Eliminar');
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar horario' }).click();
    await expect(title(page)).toHaveText(next);
  }
  await expect(page).toHaveURL(/\/planificador$/);
});

test('R039: la dirección de un horario lo abre; una ajena, una que no existe o una mal escrita abren el propio', async ({ page, request, browser }) => {
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const stranger = await openPlanner(await other.newPage(), request, 'cuenta');
  const [{ id: foreign }] = await stranger.call('GET', '/schedules');
  await other.close();
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
  const second = await account.schedule('Segundo');
  await page.goto(`/planificador/${second.id}`);
  await expect(title(page)).toHaveText('Segundo');
  for (const wrong of [foreign, 99999999, 'abc']) {
    await page.goto(`/planificador/${wrong}`);
    await expect(title(page)).toHaveText('Segundo');
    await expect(page).toHaveURL(new RegExp(`/planificador/${second.id}$`));
  }
});

for (const [width, height] of [[1024, 768], [1280, 800], [1366, 768], [1920, 1080]]) {
  test(`R039, R081: a ${width} px caben cinco horarios con nombres largos, y todas las pestañas se alcanzan`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
    const tall = async () => { await settled(page); return (await page.locator('[data-calendar]').boundingBox()).height; };
    const before = await tall();
    const names = ['Dos', 'Tres', 'Cuatro', 'Cinco'].map((name) => `${name}, un horario con nombre larguísimo para este semestre`);
    for (const name of names) await account.schedule(name);
    await page.reload();
    await expect(scheduleTab(page, names[3])).toBeAttached();
    const buttons = ['Opciones de «Principal»', 'Nuevo horario', 'Deshacer', 'Rehacer', 'Bloque personal', 'Exportar'];
    for (const name of buttons) await expect(page.getByRole('main').getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    expect(await tall()).toBeGreaterThanOrEqual(before);
    for (const name of names) {
      await scheduleTab(page, name).click();
      await expect(title(page)).toHaveText(name);
      await settled(page);
      await expect(scheduleTab(page, name)).toBeInViewport({ ratio: 0.99 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    if (width === 1024) await expectAccessible(page);
  });
}

test('R039: sin cuenta no hay pestañas y se ofrece guardarlo; en el celular los horarios son un menú', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS]);
  await expect(page.getByRole('tablist', { name: 'Horarios' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Guardar horario' })).toBeVisible();
  await expect(page.getByText('Con una cuenta puedes tener hasta 5 horarios')).toBeVisible();
});

test('R039: a 360 px, el nombre del abierto y un menú con los demás y sus acciones', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
  for (const name of ['Segundo', 'Tercero']) await account.schedule(name);
  await page.reload();
  await expect(title(page)).toHaveText('Principal');
  const menu = page.getByRole('button', { name: 'Horarios', exact: true });
  await menu.click();
  for (const name of [/^Nuevo horario/, 'Renombrar «Principal»', 'Duplicar «Principal»', 'Eliminar «Principal»', /^Tercero/]) await expect(page.getByRole('menuitem', { name })).toBeVisible();
  await page.getByRole('menuitem', { name: /^Segundo/ }).click();
  await expect(title(page)).toHaveText('Segundo');
  await expect(partButton(page, 'Mis materias')).toHaveText('Mis materias (0)');
  await expect(card(page, NAME)).toHaveCount(0);
  await menu.click();
  await page.getByRole('menuitem', { name: 'Duplicar «Segundo»' }).click();
  await expect(notice(page, 'Horario duplicado.')).toBeVisible();
  expect(await account.call('GET', '/schedules')).toHaveLength(4);
});
