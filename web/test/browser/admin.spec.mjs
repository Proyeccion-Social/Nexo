import { createAccount, expect, groupId, notice, planCsv, REJECTED, reviewPlan, test, watchRequests } from './support.mjs';

// La oferta es de todos: estas pruebas van en orden, en su propio servidor.
test.describe.configure({ mode: 'serial' });
test.use({ allowed: [REJECTED] });

const pdf = (text) => ({ name: 'horarios.pdf', mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n${text}`) });

test('una cuenta de estudiante no ve el enlace ni la vista', async ({ page, account }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta página no existe');
  await expect(page.getByRole('banner').getByRole('button', { name: account.nickname })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Administrar' })).toHaveCount(0);
});

test('R041, R124: un estudiante no ve los planes ni la bandeja, y no se pide nada de administración', async ({ page }) => {
  const seen = watchRequests(page);
  for (const path of ['/admin/reportes', '/admin/planes']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta página no existe');
  }
  expect(seen.filter((request) => request.includes('/admin/'))).toEqual([]);
});

test.describe('con cuenta de administrador', () => {
  test.beforeEach(async ({ page, account }) => {
    await account.setup('promote');
    await page.goto('/');
    await page.getByRole('navigation').getByRole('link', { name: 'Administrar' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Administrar');
  });

  const upload = async (page, semester, text) => {
    await page.getByRole('textbox', { name: 'Semestre' }).fill(semester);
    await page.getByLabel('PDF de horarios').setInputFiles(pdf(text));
    await page.getByRole('button', { name: 'Cargar horarios' }).click();
  };

  test('ADMIN: cargar un PDF muestra el avance, el error y el resultado', async ({ page }) => {
    await page.getByRole('checkbox', { name: /Dejar como semestre activo/ }).uncheck();
    await upload(page, '2028-1', 'dañado');
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cargar horarios' })).toBeDisabled();
    await expect(page.getByText('No se encontraron horarios en el PDF.')).toBeVisible();
    await upload(page, '2028-1', 'bueno');
    // Mientras se procesa se puede seguir en otra vista.
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await page.getByRole('link', { name: 'Guía SGA' }).click();
    await page.getByRole('link', { name: 'Administrar' }).click();
    await expect(page.getByText('Semestre 2028-1: 1 asignaturas, 1 grupos y 1 sesiones.')).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: '2028-1' })).toContainText('1 asignaturas · 1 grupos');
    await expect(page.getByRole('article').filter({ hasText: '2027-1' })).toContainText('Activo');
  });

  test('R133: al recargar la página se retoma la carga, y luego se ve la última', async ({ page }) => {
    await page.getByRole('checkbox', { name: /Dejar como semestre activo/ }).uncheck();
    await upload(page, '2028-1', 'bueno');
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cargar horarios' })).toBeDisabled();
    await expect(page.getByText('Semestre 2028-1: 1 asignaturas, 1 grupos y 1 sesiones.')).toBeVisible();
    await page.reload();
    await expect(page.getByText(/^Última carga, /)).toBeVisible();
    await expect(page.getByText('Semestre 2028-1: 1 asignaturas, 1 grupos y 1 sesiones.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cargar horarios' })).toBeEnabled();
  });

  test('un semestre mal escrito se rechaza con el mensaje de la API', async ({ page }) => {
    await upload(page, '2028', 'bueno');
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: /semestre/i })).toBeVisible();
  });

  test('ADMIN: activar un semestre pide confirmación', async ({ page }) => {
    const card = (code) => page.getByRole('article').filter({ hasText: code });
    await page.getByRole('button', { name: 'Activar 2028-1' }).click();
    const dialog = page.getByRole('dialog', { name: 'Activar 2028-1' });
    await expect(dialog).toContainText('Los horarios de otros semestres quedarán en solo lectura.');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(card('2027-1')).toContainText('Activo');
    await page.getByRole('button', { name: 'Activar 2028-1' }).click();
    await dialog.getByRole('button', { name: 'Activar semestre' }).click();
    await expect(notice(page, 'Semestre 2028-1 activado.')).toBeVisible();
    await expect(card('2028-1')).toContainText('Activo');
    await page.getByRole('link', { name: 'Planificador' }).click();
    await expect(page.getByRole('heading', { name: 'Oferta 2028-1' })).toBeVisible();
    await expect(page.getByRole('article')).toContainText('MATERIA IMPORTADA');
    await expect(page.getByRole('article')).toContainText('Créditos sin registrar');
    await page.getByRole('link', { name: 'Administrar' }).click();
    await page.getByRole('button', { name: 'Activar 2027-1' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Activar semestre' }).click();
    await expect(card('2027-1')).toContainText('Activo');
  });

  test('R072: créditos por asignatura y en bloque', async ({ page }) => {
    const input = page.getByRole('spinbutton', { name: 'Créditos de MATERIA IMPORTADA' });
    const save = page.getByRole('button', { name: 'Guardar créditos de MATERIA IMPORTADA' });
    await input.fill('40');
    await save.click();
    await expect(notice(page, 'Escribe un número de 1 a 30.')).toBeVisible();
    await input.fill('3');
    await save.click();
    await expect(notice(page, '1 asignatura actualizada.')).toBeVisible();
    await expect(input).toHaveCount(0);
    const bulk = page.getByLabel('En bloque');
    await bulk.fill('1001 4');
    await page.getByRole('button', { name: 'Guardar en bloque' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'código,créditos' })).toBeVisible();
    await bulk.fill('1001,4\n900001,2\n777777,3');
    await page.getByRole('button', { name: 'Guardar en bloque' }).click();
    await expect(notice(page, '2 asignaturas actualizadas. No encontradas: 777777.')).toBeVisible();
    await expect(bulk).toHaveValue('');
  });

  const preview = (page) => page.getByRole('form', { name: 'Vista previa' });
  const plans = async (page) => {
    await page.getByRole('navigation', { name: 'Administración' }).getByRole('link', { name: 'Planes' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planes de estudio');
  };

  test('R130, R132: dice lo que falta, y con errores no se puede aplicar', async ({ page }) => {
    await plans(page);
    const alert = page.getByRole('alert').filter({ hasText: /^Elige/ });
    await page.getByRole('button', { name: 'Revisar archivo' }).click();
    await expect(alert).toHaveText('Elige el proyecto curricular.');
    await reviewPlan(page, '577', planCsv('F001,MATERIA FICTICIA UNO,,45,1,,', 'F002,MATERIA FICTICIA DOS,,3,1,,F003', 'F003,MATERIA FICTICIA TRES,,3,2,,F002'));
    await expect(preview(page).getByRole('heading', { level: 2 })).toBeFocused();
    await expect(preview(page)).toContainText('2 errores en el archivo');
    await expect(preview(page).getByRole('listitem').filter({ hasText: 'Línea 2.' }).first()).toContainText('de 1 a 30, y dice «45»');
    await expect(preview(page)).toContainText('Los prerrequisitos forman un ciclo: F002 → F003 → F002.');
    await expect(page.getByRole('button', { name: 'Aplicar al plan' })).toHaveCount(0);
    // Cambiar el plan o el archivo descarta la vista previa.
    await page.getByLabel('Versión').selectOption('Pensum antiguo');
    await expect(preview(page)).toHaveCount(0);
  });

  test('R041, R130, R131: revisar, elegir créditos y aplicar', async ({ page, request }) => {
    await plans(page);
    // 1001 tiene 4 créditos en la oferta de prueba.
    const file = planCsv('F001,MATERIA FICTICIA UNO,,3,1,NINGUNA,', '1001,Cálculo Diferencial,,2,1,NINGUNA,F001', 'F002,MATERIA FICTICIA DOS,,2,,EXTRINSECA,"F001;1001"');
    await reviewPlan(page, '577', file, 'Pensum antiguo');
    await expect(preview(page)).toContainText('Esta versión del plan no existe en Nexo: se creará al aplicar.');
    await expect(preview(page)).toContainText('3 asignaturas entran al plan. 1 asignatura con créditos distintos.');
    await expect(preview(page)).toContainText('Asignaturas que se crearán (2)');
    await page.getByRole('button', { name: 'Aplicar al plan' }).click();
    await expect(preview(page).getByRole('alert')).toHaveText('Elige qué créditos valen en: 1001.');
    const conflict = preview(page).getByRole('group', { name: /Cálculo Diferencial/ });
    await expect(conflict).toContainText('020 · Ingeniería de Sistemas');
    await conflict.getByRole('radio', { name: 'Conservar 4 créditos, como está en Nexo' }).check();
    await page.getByRole('button', { name: 'Aplicar al plan' }).click();
    await expect(notice(page, 'Plan 577 actualizado: 3 asignaturas agregadas y 0 con cambios.')).toBeVisible();
    await expect(preview(page)).toHaveCount(0);
    await expect(page.getByLabel('Archivo CSV')).toBeFocused();

    const plan = (await (await request.get('/api/v1/catalog/study-plans')).json()).find(({ code, version }) => code === '577' && version === 'ANTIGUO');
    const subjects = await (await request.get(`/api/v1/catalog/study-plans/${plan.id}/subjects`)).json();
    expect(subjects.map(({ internalCode, credits, level, prerequisites }) => [internalCode, credits, level, prerequisites.length]))
      .toEqual([['1001', 4, 1, 1], ['F001', 3, 1, 0], ['F002', 2, null, 2]]);
    await reviewPlan(page, '577', planCsv('F001,MATERIA FICTICIA UNO,,3,1,NINGUNA,'), 'Pensum antiguo');
    await expect(preview(page)).toContainText('El plan ya tiene estos datos: no hay nada que aplicar.');
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(preview(page)).toHaveCount(0);
  });

  test('R130: si otro administrador cambió los datos, se ve la vista previa nueva', async ({ page, request }) => {
    await plans(page);
    await reviewPlan(page, '577', planCsv('F001,,,5,,,', 'F002,,,,4,,'), 'Pensum antiguo');
    await expect(preview(page).getByRole('group', { name: /FICTICIA UNO/ })).toContainText('Conservar 3 créditos');
    await preview(page).getByRole('radio', { name: /^Cambiar a 5/ }).check();
    const other = await createAccount(request);
    await other.setup('promote');
    await other.call('PUT', '/admin/subjects/credits', { items: [{ internalCode: 'F001', credits: 6 }] });
    await page.getByRole('button', { name: 'Aplicar al plan' }).click();
    await expect(notice(page, 'Los datos de Nexo cambiaron mientras revisabas.')).toBeVisible();
    await expect(preview(page).getByRole('group', { name: /FICTICIA UNO/ })).toContainText('Conservar 6 créditos');
    await expect(preview(page).getByRole('radio', { checked: true })).toHaveCount(0);
  });

  const inbox = async (page) => {
    await page.getByRole('navigation', { name: 'Administración' }).getByRole('link', { name: 'Reportes' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reportes recibidos');
  };
  const count = (page, text) => expect(page.getByRole('main').getByRole('status')).toHaveText(text);

  test('R124: la bandeja se filtra por estado, tipo y asignatura', async ({ page, request }) => {
    await inbox(page);
    await expect(page.getByText('Aún no hay reportes.')).toBeVisible();
    const student = await createAccount(request);
    await student.report('El aula del grupo cambió.', 'CAMBIO_SALON', { groupId: await groupId(request, 'Cálculo Diferencial', '020-81') });
    await student.report('Agreguen un mapa de las sedes.');
    const { id } = await student.report('La página tarda en abrir.', 'FALLO_APP');
    await page.reload();
    await count(page, '3 de 3 reportes');
    await expect(page.getByRole('main')).not.toContainText(student.nickname);
    await page.getByLabel('Tipo').selectOption('Falla de Nexo');
    await count(page, '1 de 1 reporte');
    await expect(page.getByRole('article')).toContainText(`N.º ${id}`);
    await page.getByLabel('Tipo').selectOption('Todos');
    await page.getByLabel('Asignatura').fill('calculo');
    await count(page, '1 de 1 reporte');
    await expect(page.getByRole('article')).toContainText('grupo 020-81');
    await expect(page.getByLabel('Asignatura')).toBeFocused();
    await page.getByLabel('Estado').selectOption('Resuelto');
    await expect(page.getByText('Ningún reporte coincide con los filtros.')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await count(page, '3 de 3 reportes');
    await expect(page.getByLabel('Asignatura')).toHaveValue('');
  });

  test('R124: cambiar el estado exige una nota y queda en el historial', async ({ page, request, account }) => {
    const student = await createAccount(request);
    const { id } = await student.report('El docente publicado no es el del grupo.', 'INFORMACION_INCORRECTA');
    await inbox(page);
    const card = page.getByRole('article').filter({ hasText: `N.º ${id}` });
    const open = card.getByRole('button', { name: `Atender el reporte ${id}` });
    const sheet = page.getByRole('dialog', { name: `Reporte ${id}` });
    await open.click();
    await expect(sheet).toContainText('desde /planificador');
    await sheet.getByRole('button', { name: 'Guardar cambio' }).click();
    await expect(sheet.getByRole('alert').last()).toHaveText('Elige el estado nuevo.');
    await sheet.getByLabel('Estado nuevo').selectOption('En revisión');
    await sheet.getByRole('button', { name: 'Guardar cambio' }).click();
    await expect(sheet.getByRole('alert').last()).toHaveText('Escribe una nota para quien reportó.');
    await sheet.getByLabel('Nota').fill('Lo consultamos con el proyecto.');
    await sheet.getByRole('button', { name: 'Guardar cambio' }).click();
    await expect(notice(page, `Reporte ${id}: en revisión.`)).toBeVisible();
    await expect(card).toContainText('En revisión');
    await expect(open).toBeFocused();
    await open.click();
    await expect(sheet.getByRole('listitem').first()).toContainText('Pendiente → En revisión');
    await expect(sheet.getByRole('listitem').first()).toContainText(account.nickname);
    await expect(sheet.getByRole('listitem').first()).toContainText('Lo consultamos con el proyecto.');
    await expect(sheet.getByLabel('Estado nuevo').getByRole('option', { name: 'En revisión' })).toHaveCount(0);
    expect((await student.call('GET', `/me/reports/${id}`)).note).toBe('Lo consultamos con el proyecto.');
  });

  test('R124: si otro administrador se adelantó, se ve su cambio y la nota escrita sigue ahí', async ({ page, request }) => {
    const student = await createAccount(request);
    const { id } = await student.report('El grupo aparece dos veces.', 'ERROR_HORARIO');
    const other = await createAccount(request);
    await other.setup('promote');
    await inbox(page);
    await page.getByRole('button', { name: `Atender el reporte ${id}` }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Estado nuevo').selectOption('Descartado');
    await sheet.getByLabel('Nota').fill('No lo encontramos.');
    await other.attend(id, 'EN_REVISION', 'Lo estoy revisando.');
    await sheet.getByRole('button', { name: 'Guardar cambio' }).click();
    await expect(sheet.getByRole('alert').last()).toContainText('Otro administrador cambió este reporte.');
    await expect(sheet).toContainText('Lo estoy revisando.');
    await expect(sheet.getByLabel('Nota')).toHaveValue('No lo encontramos.');
    await sheet.getByLabel('Estado nuevo').selectOption('Resuelto');
    await sheet.getByRole('button', { name: 'Guardar cambio' }).click();
    await expect(notice(page, `Reporte ${id}: resuelto.`)).toBeVisible();
    expect((await student.call('GET', `/me/reports/${id}`)).status).toBe('RESUELTO');
  });
});
