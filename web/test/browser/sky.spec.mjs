// R058 y R188: la respuesta al cursor y el fondo del inicio y del planificador.
import { calendarItem, card, expect, expectAccessible, findProblems, openPart, openPlanner, openTab, settled, test } from './support.mjs';

const CALCULUS = ['Cálculo Diferencial', '020-81']; // Lunes y miércoles de 7 a 9.
const BASES = ['Bases de Datos I', '020-81'];
const WORK = { label: 'Trabajo', day: 5, startHour: 14, endHour: 16 };
const LIFTED = 'matrix(1, 0, 0, 1, 0, -2)';
const css = (locator, pseudo, name) => locator.evaluate((element, [part, key]) => getComputedStyle(element, part)[key], [pseudo, name]);
// Las que se ven: la ficha de la misma materia en la búsqueda está en la otra pestaña.
const lit = (page) => page.locator('[data-lit]:visible').evaluateAll((all) => all.map(({ tagName }) => tagName).sort());

test.describe('R058: respuesta al cursor', () => {
  test('la ficha y sus clases responden juntas, desde cualquiera de las dos, y vuelven al salir', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [CALCULUS, BASES], [WORK]);
    const lesson = calendarItem(page, /^Cálculo/).first();
    const place = await lesson.boundingBox();
    for (const target of [card(page, CALCULUS[0]), calendarItem(page, /^Cálculo/).last()]) {
      await target.hover();
      expect(await lit(page)).toEqual(['ARTICLE', 'BUTTON', 'BUTTON']);
      await expect.poll(() => css(lesson, '::before', 'transform')).toBe(LIFTED);
      await expect.poll(() => css(lesson, '::after', 'opacity')).toBe('1');
      // Se alza la cara, no lo que miden los demás.
      expect(await lesson.boundingBox()).toEqual(place);
      await expect.poll(() => css(card(page, CALCULUS[0]).locator('> div').first(), '::before', 'opacity')).toBe('1');
      await page.mouse.move(5, 5);
      expect(await lit(page)).toEqual([]);
      await expect.poll(() => css(lesson, '::before', 'transform')).toBe('none');
    }
    await calendarItem(page, /^Trabajo/).hover();
    expect(await lit(page)).toEqual(['ARTICLE', 'BUTTON']);
  });

  test('también con el foco del teclado, y ningún componente se vuelve a dibujar', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [CALCULUS, BASES]);
    await page.waitForLoadState('networkidle');
    await settled(page);
    await page.evaluate(() => {
      window.changes = [];
      new MutationObserver((all) => window.changes.push(...all.map(({ type, attributeName, target }) => attributeName ?? `${type} ${target.outerHTML?.slice(0, 200)}`)))
        .observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await card(page, CALCULUS[0]).hover();
    await page.mouse.move(5, 5);
    await page.getByRole('button', { name: `Cambiar color de ${CALCULUS[0]}` }).focus();
    await page.keyboard.press('Tab');
    expect(await lit(page)).toEqual(['ARTICLE', 'BUTTON', 'BUTTON']);
    await page.evaluate(() => document.activeElement.blur());
    await expect.poll(() => lit(page)).toEqual([]);
    expect([...new Set(await page.evaluate(() => window.changes))]).toEqual(['data-lit']);
  });

  test('con movimiento reducido responde sin moverse', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openPlanner(page, request, 'invitado', [CALCULUS]);
    const lesson = calendarItem(page, /^Cálculo/).first();
    await lesson.hover();
    expect(await css(lesson, '::after', 'opacity')).toBe('1');
    expect(await css(lesson, '::before', 'transform')).toBe('none');
    expect(await css(lesson, '::before', 'transitionProperty')).toBe('none');
  });

  test.describe('con el dedo', () => {
    test.use({ hasTouch: true });
    test('la ficha se abre al primer toque y nada queda resaltado', async ({ page, request }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openPlanner(page, request, 'invitado', [CALCULUS]);
      await openPart(page, 'Mis materias');
      const name = page.getByRole('button', { name: CALCULUS[0], exact: true });
      await name.tap();
      await expect(name).toHaveAttribute('aria-expanded', 'true');
      expect(await lit(page)).toEqual([]);
    });
  });
});

test.describe('R188: fondo con degradado', () => {
  const sky = (page) => page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);

  test('está quieto en el inicio y en el planificador, y en ninguna otra vista', async ({ page, request }) => {
    await openPlanner(page, request, 'cuenta', [CALCULUS]);
    for (const path of ['/planificador', '/']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect.poll(() => sky(page)).toContain('radial-gradient');
      expect(await page.evaluate(() => document.getAnimations().filter(({ effect }) => effect.target === document.body).length)).toBe(0);
    }
    for (const [name, path] of [['Guía de inscripción', '/guia'], ['Mis horarios', '/horarios']]) {
      await page.getByRole('navigation').getByRole('link', { name }).first().click();
      await expect(page).toHaveURL(path);
      await expect.poll(() => sky(page)).toBe('none');
    }
  });

  test('no sale al imprimir ni con colores forzados', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [CALCULUS]);
    for (const media of [{ media: 'print' }, { media: 'screen', forcedColors: 'active' }]) {
      await page.emulateMedia(media);
      expect(await sky(page)).toBe('none');
    }
  });

  for (const colorScheme of ['light', 'dark']) {
    for (const [width, height] of [[360, 740], [768, 1024], [1366, 768], [1920, 1080]]) {
      test(`nada pierde contraste ni se sale en ${colorScheme} a ${width} px`, async ({ page, request }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height });
        await openPlanner(page, request, 'invitado', [CALCULUS], [WORK]);
        if (width >= 1024) await openTab(page, /^Mis materias/);
        else await openPart(page, 'Mis materias');
        for (const path of [null, '/']) {
          if (path) await page.goto(path);
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
          await settled(page);
          expect(await page.evaluate(findProblems)).toEqual([]);
          await expectAccessible(page);
        }
      });
    }
  }
});
