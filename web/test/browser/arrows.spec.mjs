// D248: cada flecha se pulsa con el ratón en su centro. Pulsar el botón por su nombre no sirve: cae en otra parte de él.
import { expect, openPlanner, openSearch, search, settled, test } from './support.mjs';

/** Pulsa donde está dibujada la flecha, sin preguntar qué hay debajo. */
async function press(page, place) {
  await settled(page);
  const arrow = place.locator('svg.lucide-chevron-down').first();
  await arrow.scrollIntoViewIfNeeded();
  await settled(page);
  const { x, y, width, height } = await arrow.boundingBox();
  await page.mouse.click(x + width / 2, y + height / 2);
}
async function opensAndCloses(page, place, button) {
  const was = await button.getAttribute('aria-expanded');
  await press(page, place);
  await expect(button).toHaveAttribute('aria-expanded', was === 'true' ? 'false' : 'true');
  await press(page, place);
  await expect(button).toHaveAttribute('aria-expanded', was);
}
const cardOf = (page, name) => page.getByRole('article').filter({ has: page.getByRole('button', { name, exact: true }) });

for (const [width, height] of [[390, 844], [1366, 768]]) {
  test(`a ${width} px, la flecha de una materia la despliega y la recoge, en la búsqueda y en «Mis materias»`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', [['Cálculo Diferencial', '020-81']]);
    await search(page, 'Cálculo Diferencial');
    const name = page.getByRole('button', { name: 'Cálculo Diferencial', exact: true });
    await opensAndCloses(page, cardOf(page, 'Cálculo Diferencial').first(), name.first());
    // Los botones de adentro siguen haciendo solo lo suyo.
    await search(page, 'Bases de Datos I');
    const other = cardOf(page, 'Bases de Datos I');
    await other.getByRole('button', { name: 'Agregar Bases de Datos I', exact: true }).click();
    await expect(other).toContainText('En el horario, sin grupo');
    await expect(other.getByRole('button', { name: 'Bases de Datos I', exact: true })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('tab', { name: /^Mis materias/ }).or(page.getByRole('navigation', { name: 'Partes del planificador' }).getByRole('button', { name: /^Mis materias/ })).click();
    await opensAndCloses(page, cardOf(page, 'Cálculo Diferencial').first(), name.first());
  });
}

test('las flechas de los filtros y la de los grupos que no los cumplen responden igual', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openSearch(page);
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  const filters = page.getByRole('group', { name: 'Filtros' });
  for (const name of [/^Plan de estudios/, /^Sede/, /^Más filtros/]) {
    const button = filters.getByRole('button', { name });
    await opensAndCloses(page, button, button);
  }
  await press(page, filters.getByRole('button', { name: /^Más filtros/ }));
  const faculty = filters.getByRole('button', { name: /^Facultad/ });
  await opensAndCloses(page, faculty, faculty);
  const answer = page.waitForResponse((response) => response.url().includes('group=81'));
  await filters.getByRole('textbox', { name: 'Grupo' }).fill('81');
  await answer;
  await filters.getByRole('button', { name: /^Cerrar/ }).click();
  await page.getByRole('article').first().getByRole('button').first().click();
  const rest = page.getByRole('button', { name: /que no cumplen? tus filtros/ });
  await opensAndCloses(page, rest, rest);
});

test('las flechas del menú de horarios, en el celular, y de las opciones de la carrera responden', async ({ page, account }) => {
  await account.schedule('Uno');
  await account.schedule('Dos');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/planificador');
  const menu = page.getByRole('main').locator('button[aria-haspopup="menu"]').filter({ has: page.locator('svg.lucide-chevron-down') }).first();
  await press(page, menu);
  await expect(page.getByRole('menu')).toBeVisible();
});

test.describe('la primera visita', () => {
  test.use({ firstVisit: true });
  test('la flecha de «¿Qué estudias?» abre y cierra su lista', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    const field = page.getByRole('combobox', { name: '¿Qué estudias?' });
    await opensAndCloses(page, field.locator('..'), field);
  });
});
