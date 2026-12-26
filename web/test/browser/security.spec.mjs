// R141: la política de producción (vercel.json) no estorba en ninguna vista y sí bloquea lo ajeno, en los tres motores.
// `page` falla si algo se bloquea: el navegador lo anota en la consola.
import vercel from '../../vercel.json' with { type: 'json' };
import { calendarItem, card, createAccount, expect, notice, openResult, openSearch, openTab, planCsv, reviewPlans, settled, test, openPart } from './support.mjs';

const dialog = (page) => page.getByRole('dialog');
/** Ni React ni Radix pueden haber insertado una hoja de estilo: la política la bloquearía. */
const expectNoStyleSheets = (page) => expect(page.locator('style')).toHaveCount(0);

async function openFilterLists(page) {
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  for (const name of ['Plan de estudios', 'Sede']) {
    await settled(page);
    await page.getByRole('group', { name: 'Filtros' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole('listbox', { name })).toBeVisible();
  }
  await settled(page);
  await page.getByRole('button', { name: /^Cerrar (y ver|filtros)/ }).click();
}

async function closeForm(page, button, name) {
  await button.click();
  await expect(page.getByRole('form', { name })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('form', { name })).toHaveCount(0);
}
const POLICY = vercel.headers[0].headers.find(({ key }) => key === 'Content-Security-Policy').value;

async function openAndClose(page, button, title) {
  await button.click();
  await expect(dialog(page).getByRole('heading', { name: title }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
}

test('la interfaz envía la política de producción y, en local, no lleva HSTS', async ({ request }) => {
  for (const path of ['/', '/planificador', '/theme.js', '/no-existe.js']) {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy'], path).toBe(POLICY);
    expect(headers['x-content-type-options'], path).toBe('nosniff');
    expect(headers['strict-transport-security'], path).toBeUndefined();
  }
});

test('sin sesión: cada vista, el tema, los diálogos y las listas', async ({ page }) => {
  for (const path of ['/', '/guia', '/terminos', '/cuenta', '/mis-reportes', '/horarios', '/verificar', '/recuperar', '/restablecer#token=x', '/no-existe']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  const header = page.getByRole('banner');
  await header.getByRole('button', { name: /^Usar modo/ }).click();
  await openAndClose(page, header.getByRole('button', { name: 'Ingresar' }), 'Ingresar');
  await header.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await openAndClose(page, page.getByRole('contentinfo').getByRole('button', { name: 'Reportar un problema' }), 'Reportar un problema');
  await page.setViewportSize({ width: 390, height: 800 });
  await header.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('con cuenta de administrador: planificador, exportaciones, horarios, cuenta y administración', async ({ page, request, account }) => {
  test.slow();
  await account.setup('promote');
  const student = await createAccount(request);
  const { id: report } = await student.report('Reporte para la prueba de seguridad.');
  const { id } = await account.schedule('Principal', [['Cálculo Diferencial', '020-81']], [{ label: 'Trabajo', day: 5, startHour: 14, endHour: 16 }]);
  // La impresión no abre el cuadro del sistema en las pruebas; se cuenta que se pidió.
  await page.addInitScript(() => { window.printed = 0; window.print = () => { window.printed += 1; }; });

  await page.goto('/planificador');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Principal');
  await openResult(page, 'Bases de Datos I');
  await openSearch(page);
  await openFilterLists(page);
  // La posición y el color salen de estilos que React pone uno a uno; con la política siguen aplicándose.
  const item = calendarItem(page, /^Cálculo Diferencial/).first();
  expect(await item.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  await openTab(page, 'Mis materias (1)');
  await page.getByRole('button', { name: 'Cambiar color de Cálculo Diferencial' }).click();
  await page.getByRole('button', { name: /^Amarillo/ }).click();
  await expect(notice(page, 'Color cambiado.')).toBeVisible();
  // El selector propio dibuja su área y su muestra con estilos puestos uno a uno.
  await page.getByRole('button', { name: 'Cambiar color de Cálculo Diferencial' }).click();
  await page.getByRole('button', { name: 'Otro color' }).click();
  await page.getByRole('slider', { name: 'Intensidad' }).press('ArrowLeft');
  await page.getByRole('button', { name: 'Usar este color' }).click();
  await expect(notice(page, 'Color cambiado.').first()).toBeVisible();
  // La ventana de una clase lleva a su ficha, con sus grupos.
  await openTab(page, 'Buscar materias');
  await item.click();
  await page.getByRole('dialog', { name: 'Cálculo Diferencial' }).getByRole('button', { name: 'Cambiar de grupo' }).click();
  await expect(card(page, 'Cálculo Diferencial').getByRole('group', { name: 'Grupos de Cálculo Diferencial' })).toBeVisible();
  await closeForm(page, calendarItem(page, /^Trabajo/), 'Editar bloque personal');
  await closeForm(page, page.getByRole('button', { name: 'Bloque personal', exact: true }), 'Nuevo bloque personal');
  const schedules = page.getByRole('button', { name: 'Opciones de «Principal»' });
  for (const action of ['Renombrar', 'Eliminar']) {
    await schedules.click();
    await openAndClose(page, page.getByRole('menuitem', { name: action, exact: true }), `${action} horario`);
  }
  await page.getByRole('textbox', { name: 'Notas' }).fill('Nota de la prueba.');
  await page.getByRole('textbox', { name: 'Notas' }).blur();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toBeVisible();
  await expectNoStyleSheets(page);
  for (const name of ['PNG', 'JPG']) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar' }).click();
    await page.getByRole('menuitem', { name: `Imagen ${name}` }).click();
    await download;
    await expect(notice(page, `Imagen ${name} descargada.`)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: /^PDF/ }).click();
  await expect.poll(() => page.evaluate(() => window.printed)).toBe(1);
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: /^Imprimir/ }).click();
  await dialog(page).getByRole('radio', { name: /^En oscuro/ }).check();
  await dialog(page).getByRole('button', { name: 'Imprimir' }).click();
  await expect.poll(() => page.evaluate(() => window.printed)).toBe(2);
  // La hoja que se imprime, montada como la monta el navegador.
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('[data-print] [data-column]').first()).toBeAttached();
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));

  await page.goto('/horarios');
  await openAndClose(page, page.getByRole('button', { name: 'Renombrar Principal' }), 'Renombrar horario');
  await page.goto(`/horarios/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Principal');
  await openAndClose(page, calendarItem(page, /^Cálculo Diferencial/).first(), 'Cálculo Diferencial');
  await openAndClose(page, calendarItem(page, /^Trabajo/), 'Trabajo');
  await page.goto('/cuenta');
  await openAndClose(page, page.getByRole('main').getByRole('button', { name: 'Eliminar cuenta' }), 'Eliminar cuenta');
  await page.goto('/admin');
  await openAndClose(page, page.getByRole('button', { name: /^Activar/ }).first(), /^Activar/);
  await page.goto('/admin/planes');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planes de estudio');
  // Un archivo cuyo nombre no dice el plan pide la carrera en una lista. Solo se revisa: nada se guarda.
  await reviewPlans(page, planCsv('ficticio.csv', '990001,MATERIA FICTICIA,,2,1,NINGUNA,'));
  await page.getByRole('combobox', { name: 'Carrera' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/admin/reportes');
  await openAndClose(page, page.getByRole('button', { name: `Atender el reporte ${report}`, exact: true }), `Reporte ${report}`);
  await expectNoStyleSheets(page);
});

test('en el celular: las tres partes, la semana y el bloque personal en una hoja', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/planificador');
  await openSearch(page);
  await openFilterLists(page);
  await openResult(page, 'Cálculo Diferencial');
  await openPart(page, 'Mis materias');
  await openPart(page, 'Horario');
  await page.getByRole('radio', { name: 'Semana' }).click();
  await openAndClose(page, page.getByRole('button', { name: 'Bloque personal', exact: true }), 'Nuevo bloque personal');
  await expectNoStyleSheets(page);
});

test.describe('código insertado', () => {
  test.use({ allowed: [/Content[- ]Security[- ]Policy|Refused to|violates|status of 404/i] });

  test('un script en línea o de otro origen no se ejecuta, y un estilo en línea no se aplica', async ({ page }) => {
    // El otro origen sí respondería: si no corre, es por la política.
    await page.route('https://ajeno.invalid/**', (route) => route.fulfill({ contentType: 'text/javascript', body: 'window.ajeno = true;' }));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const result = await page.evaluate(async () => {
      const blocked = [];
      document.addEventListener('securitypolicyviolation', ({ effectiveDirective }) => blocked.push(effectiveDirective));
      const add = (tag, data) => document.head.append(Object.assign(document.createElement(tag), data));
      add('script', { textContent: 'window.enLinea = true;' });
      add('script', { src: 'https://ajeno.invalid/x.js' });
      add('style', { textContent: 'body { opacity: 0.5 }' });
      const holder = document.createElement('div');
      holder.innerHTML = '<img src="/no-existe.svg" onerror="window.evento = true">';
      document.body.append(holder);
      await new Promise((resolve) => { setTimeout(resolve, 500); });
      return { ran: [window.enLinea, window.ajeno, window.evento].filter(Boolean), opacity: getComputedStyle(document.body).opacity,
        blocked: new Set(blocked.map((name) => name.split('-')[0])).size };
    });
    expect(result).toEqual({ ran: [], opacity: '1', blocked: 2 });
  });
});
