// R161, D249: todos los avisos duran 6 segundos, se desvanecen y esperan a quien los está leyendo.
import { expect, expectAccessible, notice, openPlanner, search, test } from './support.mjs';

/** Opacidad del aviso, o null si ya no está. */
const opacity = (page) => page.evaluate(() => {
  const item = document.querySelector('[role=region][aria-label^=Avisos] li');
  return item && Number(getComputedStyle(item).opacity);
});
const card = (page, name) => page.getByRole('article').filter({ has: page.getByRole('button', { name, exact: true }) });

/** Detiene el reloj de la página y deja en pantalla un aviso con su botón. */
async function removed(page, request) {
  await page.clock.install();
  await openPlanner(page, request, 'invitado', [['Cálculo Diferencial', '020-81']]);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.getByRole('button', { name: 'Quitar Cálculo Diferencial', exact: true }).click();
  const shown = notice(page, 'Materia quitada.');
  await expect(shown).toBeVisible();
  await expect.poll(() => opacity(page)).toBe(1);
  return shown;
}

test('un aviso con «Deshacer» dura 6 segundos, se desvanece y se quita', async ({ page, request }) => {
  const shown = await removed(page, request);
  await page.clock.runFor(5900);
  expect(await opacity(page)).toBe(1);
  await page.clock.runFor(200);
  await expect.poll(() => opacity(page), { intervals: [20] }).not.toBe(1);
  await expect(shown).toHaveCount(0);
});

test('uno de información y uno de problema duran lo mismo', async ({ page, request }) => {
  await page.clock.install();
  await openPlanner(page, request, 'invitado');
  await search(page, 'Bases de Datos I');
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await card(page, 'Bases de Datos I').getByRole('button', { name: 'Agregar Bases de Datos I', exact: true }).click();
  await expect(notice(page, 'Bases de Datos I')).toBeVisible();
  await expect.poll(() => opacity(page)).toBe(1);
  await page.clock.runFor(5900);
  expect(await opacity(page)).toBe(1);
  await page.clock.runFor(200);
  await expect(notice(page, 'Bases de Datos I')).toHaveCount(0);

  await page.clock.resume();
  await page.goto('/planificador?sede=9999');
  await expect(notice(page, 'se ignoraron')).toBeVisible();
  await page.clock.pauseAt(new Date(Date.now() + 600_000));
  // La espera ya empezó: con seis segundos más se cumple, y nunca dura los nueve de antes.
  await page.clock.runFor(6100);
  await expect(notice(page, 'se ignoraron')).toHaveCount(0);
});

for (const [name, enter, leave] of [
  ['el cursor', (shown) => shown.hover(), (page) => page.mouse.move(700, 20)],
  ['el foco', (shown) => shown.getByRole('button', { name: 'Deshacer' }).focus(), (page) => page.getByRole('link', { name: 'Planificador' }).first().focus()],
]) {
  test(`con ${name} encima se detiene, y al retirarlo sigue con al menos dos segundos`, async ({ page, request }) => {
    const shown = await removed(page, request);
    await page.clock.runFor(5500);
    await enter(shown);
    await page.clock.runFor(20_000);
    expect(await opacity(page)).toBe(1);
    // axe necesita que el reloj ande. El aviso sigue detenido.
    await page.clock.resume();
    await expectAccessible(page);
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await leave(page);
    await page.clock.runFor(1900);
    expect(await opacity(page)).toBe(1);
    await page.clock.runFor(200);
    await expect(shown).toHaveCount(0);
  });

  test(`si ya se desvanecía, ${name} lo trae de vuelta entero y su botón funciona`, async ({ page, request }) => {
    const shown = await removed(page, request);
    // El desvanecido lo lleva el navegador, no el reloj de la página: se frena para alcanzarlo a la mitad.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.05 });
    await page.clock.runFor(6100);
    await expect.poll(() => opacity(page), { intervals: [50] }).toBeLessThan(0.98);
    await enter(shown);
    await expect.poll(() => opacity(page)).toBe(1);
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
    await page.clock.runFor(10_000);
    expect(await opacity(page)).toBe(1);
    await shown.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByRole('button', { name: 'Quitar Cálculo Diferencial', exact: true })).toBeVisible();
  });
}

test('con movimiento reducido dura lo mismo y se quita de una vez', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const shown = await removed(page, request);
  await page.clock.runFor(5900);
  expect(await opacity(page)).toBe(1);
  await page.clock.runFor(150);
  expect(await shown.count()).toBe(0);
});
