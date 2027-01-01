import { createAccount, expect, groupId, notice, planCsv, REJECTED, reviewPlans, test, watchRequests } from './support.mjs';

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

  test('ADMIN, R161: cargar un PDF muestra el avance, el error y el resultado; al volver a intentar, el error se va', async ({ page }) => {
    await page.getByRole('checkbox', { name: /Dejar como semestre activo/ }).uncheck();
    await upload(page, '2028-1', 'dañado');
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cargar horarios' })).toBeDisabled();
    await expect(page.getByText('No se encontraron horarios en el PDF.')).toBeVisible();
    await upload(page, '2028-1', 'bueno');
    await expect(page.getByText('No se encontraron horarios en el PDF.')).toHaveCount(0);
    // Mientras se procesa se puede seguir en otra vista.
    await expect(page.getByText('Procesando los PDF.')).toBeVisible();
    await page.getByRole('link', { name: 'Guía de inscripción' }).click();
    await page.getByRole('link', { name: 'Administrar' }).click();
    await expect(page.getByText('Semestre 2028-1: 1 asignaturas, 1 grupos y 1 sesiones.')).toBeVisible();
    await expect(page.getByRole('article').filter({ hasText: '2028-1' })).toContainText('1 asignaturas · 1 grupos');
    await expect(page.getByRole('article').filter({ hasText: '2027-1' })).toContainText('Activo');
    await expect(page.getByText('No se encontraron horarios en el PDF.')).toHaveCount(0);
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
    await expect(page.getByText('1 materia en la oferta 2028-1')).toBeVisible();
    await expect(page.getByRole('article')).toContainText('MATERIA IMPORTADA');
    await expect(page.getByRole('article')).toContainText('Créditos sin registrar');
    await page.getByRole('link', { name: 'Administrar' }).click();
    await page.getByRole('button', { name: 'Activar 2027-1' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Activar semestre' }).click();
    await expect(card('2027-1')).toContainText('Activo');
  });

  test('R072, R189: créditos por asignatura y en bloque; con la última, la sección se va y el foco pasa al título', async ({ page }) => {
    const section = page.getByRole('heading', { name: 'Créditos por asignatura' });
    const input = page.getByRole('spinbutton', { name: 'Créditos de MATERIA IMPORTADA' });
    const save = page.getByRole('button', { name: 'Guardar créditos de MATERIA IMPORTADA' });
    await expect(page.getByText('1 asignatura sin créditos.')).toBeVisible();
    await expect(page.getByText(/Son asignaturas nuevas: llegaron en los horarios y no están en ningún plan/)).toBeVisible();
    // Buscar algo que no está no la esconde.
    await page.getByRole('searchbox', { name: 'Buscar sin créditos' }).fill('zzzz');
    await expect(page.getByText('1 asignatura sin créditos. Se muestran 0.')).toBeVisible();
    await expect(section).toBeVisible();
    await page.getByRole('searchbox', { name: 'Buscar sin créditos' }).fill('');
    await input.fill('40');
    await save.click();
    await expect(notice(page, 'Escribe un número de 1 a 30.')).toBeVisible();
    const bulk = page.getByLabel('En bloque');
    await bulk.fill('1001 4');
    await page.getByRole('button', { name: 'Guardar en bloque' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'código,créditos' })).toBeVisible();
    await bulk.fill('1001,4\n777777,3');
    await page.getByRole('button', { name: 'Guardar en bloque' }).click();
    await expect(notice(page, '1 asignatura actualizada. No encontradas: 777777.')).toBeVisible();
    await expect(bulk).toHaveValue('777777,3');
    await input.fill('3');
    await save.click();
    await expect(notice(page, '1 asignatura actualizada. Ya no falta ninguna.')).toBeVisible();
    await expect(section).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Semestres' })).toBeVisible();
    await expect(section).toHaveCount(0);
  });

  test('R189: con dos faltantes se ven las dos y por qué; un fallo se explica y se puede reintentar', async ({ page, allowed }) => {
    allowed.push(/status of 500/);
    let answer = { status: 500, json: { message: 'No se pudo consultar.' } };
    await page.route('**/admin/subjects/missing-credits*', (route) => route.fulfill(answer));
    await page.reload();
    const section = page.getByRole('region', { name: 'Créditos por asignatura' });
    await expect(section.getByRole('alert')).toHaveText(/No se pudo consultar\./);
    answer = { json: { total: 2, items: [{ internalCode: '91', name: 'Ficticia Uno' }, { internalCode: '92', name: 'Ficticia Dos' }] } };
    await section.getByRole('button', { name: 'Reintentar' }).click();
    await expect(section.getByText('No se pudo consultar.')).toHaveCount(0);
    for (const text of ['2 asignaturas sin créditos.', 'Cód. 91', 'Cód. 92', 'no están en ningún plan de estudios']) await expect(section).toContainText(text);
  });

  const preview = (page) => page.getByRole('form', { name: 'Vista previa' });
  const plans = async (page) => {
    await page.getByRole('navigation', { name: 'Administración' }).getByRole('link', { name: 'Planes' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Planes de estudio');
  };

  const chosen = (page) => page.getByRole('list', { name: 'Archivos elegidos' }).getByRole('listitem');
  const subjectsOf = async (request, code, number) => {
    const plan = (await (await request.get('/api/v1/catalog/study-plans')).json()).find((item) => item.code === code && item.number === number);
    if (!plan) return null;
    const subjects = await (await request.get(`/api/v1/catalog/study-plans/${plan.id}/subjects`)).json();
    return subjects.map(({ internalCode, credits, level, prerequisites }) => [internalCode, credits, level, prerequisites.length]);
  };

  test('R130: pide lo que falta, también la carrera y el número que el nombre no dice', async ({ page }) => {
    await plans(page);
    const alert = page.getByRole('main').getByRole('alert').filter({ hasText: /^(Elige|Escribe)/ });
    await page.getByRole('button', { name: 'Revisar' }).click();
    await expect(alert).toHaveText('Elige al menos un archivo CSV.');
    const fields = page.getByRole('group', { name: 'Plan de sistemas.csv' });
    await reviewPlans(page, planCsv('sistemas.csv', '1001,Cálculo Diferencial,,,1,NINGUNA,'));
    await expect(alert).toHaveText('Elige la carrera de sistemas.csv.');
    await fields.getByLabel('Carrera').fill('577');
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: 'Revisar' }).click();
    await expect(alert).toHaveText('Escribe el número del plan de sistemas.csv.');
    await fields.getByLabel('Número del plan').fill('9');
    // Otra versión del mismo archivo conserva lo que se escribió.
    await reviewPlans(page, planCsv('sistemas.csv', '1001,Cálculo Diferencial,,,2,NINGUNA,'));
    await expect(chosen(page)).toHaveCount(1);
    await expect(preview(page).getByRole('heading', { level: 2 })).toHaveText('Vista previa: 577 · Tecnología en Gestión de la Producción Industrial, plan 9');
    await expect(preview(page)).toContainText('Semestre: 2');
    // Cambiar el plan o los archivos descarta la vista previa.
    await fields.getByLabel('Número del plan').fill('10');
    await expect(preview(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Quitar sistemas.csv' }).click();
    await expect(chosen(page)).toHaveCount(0);
    await expect(page.getByLabel('Archivos CSV')).toBeFocused();
  });

  test('R130: con errores dice en qué línea y no se puede aplicar', async ({ page }) => {
    await plans(page);
    await reviewPlans(page, planCsv('plan-577-1.csv', 'F001,MATERIA FICTICIA UNO,,45,1,,', 'F002,MATERIA FICTICIA DOS,,3,1,,', 'F002,MATERIA FICTICIA DOS,,3,1,,'));
    await expect(preview(page).getByRole('heading', { level: 2 })).toBeFocused();
    await expect(preview(page)).toContainText('2 errores en el archivo');
    await expect(preview(page).getByRole('listitem').filter({ hasText: 'Línea 2.' })).toContainText('de 1 a 30, y dice «45»');
    await expect(preview(page).getByRole('listitem').filter({ hasText: 'Línea 4.' })).toContainText('F002');
    await expect(page.getByRole('button', { name: /^Aplicar/ })).toHaveCount(0);
  });

  test('R041, R130, R131: un archivo; sin decidir nada se aplican las sugerencias', async ({ page, request }) => {
    await plans(page);
    // 1001 tiene 4 créditos en la oferta de prueba.
    const file = planCsv('plan-577-1.csv', 'F001,MATERIA FICTICIA UNO,,3,1,NINGUNA,', '1001,Cálculo Diferencial,,2,1,NINGUNA,F001', 'F002,MATERIA FICTICIA DOS,,2,,EXTRINSECA,"F001;1001"');
    await reviewPlans(page, file);
    await expect(chosen(page)).toContainText('577 · Tecnología en Gestión de la Producción Industrial, plan 1');
    await expect(preview(page)).toContainText('Este plan no existe en Nexo: se creará al aplicar.');
    await expect(preview(page)).toContainText('3 asignaturas entran al plan.');
    await expect(preview(page)).toContainText('Asignaturas que se crearán (2)');
    const conflict = preview(page).getByRole('group', { name: /Cálculo Diferencial/ });
    await expect(conflict).toContainText('020 · Ingeniería de Sistemas, plan 335');
    await expect(conflict.getByRole('radio', { name: 'Conservar 4 créditos Sugerido' })).toBeChecked();
    await page.getByRole('button', { name: 'Aplicar al plan' }).click();
    await expect(notice(page, 'Plan 1 de Tecnología en Gestión de la Producción Industrial actualizado: 3 asignaturas agregadas, 0 con cambios y 0 retiradas.')).toBeVisible();
    await expect(preview(page)).toHaveCount(0);
    await expect(chosen(page)).toHaveCount(0);
    await expect(page.getByLabel('Archivos CSV')).toBeFocused();
    expect(await subjectsOf(request, '577', 1)).toEqual([['1001', 4, 1, 1], ['F001', 3, 1, 0], ['F002', 2, null, 2]]);

    await reviewPlans(page, planCsv('plan-577-1.csv', 'F001,,,,,,', '1001,,,,,,', 'F002,,,,,,'));
    await expect(preview(page)).toContainText('El plan ya tiene estos datos: no hay nada que aplicar.');
    await expect(page.getByRole('button', { name: /^Aplicar/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(preview(page)).toHaveCount(0);
  });

  test('R130, R131: cambiar una sugerencia actualiza la vista previa, también la de otro archivo', async ({ page, request }) => {
    await plans(page);
    await reviewPlans(page, planCsv('plan-577-1.csv', 'F001,,,3,1,,', '1001,,,,,,'), planCsv('plan-577-2.csv', 'F001,MATERIA FICTICIA UNO,,6,1,,'),
      planCsv('plan-577-3.csv', 'F001,MATERIA FICTICIA UNO,,3,1,,'));
    await expect(preview(page)).toContainText('3 planes con cambios. 2 casos con sugerencia, que puedes cambiar.');
    const plan = (number) => preview(page).locator('details').filter({ hasText: `plan ${number}` }).first();
    const leaving = plan(1).getByRole('group', { name: /FICTICIA DOS/ });
    await expect(leaving).toContainText('Está en el plan y el archivo no la trae.');
    await leaving.getByRole('radio', { name: 'Dejarla en el plan' }).check();
    await expect(plan(1)).toContainText('Sin cambios.');
    await expect(page.getByRole('button', { name: 'Aplicar a 2 planes' })).toBeVisible();
    // El plan 3 coincide con Nexo mientras no se cambien los créditos en el 2.
    await expect(plan(3)).not.toContainText('caso');
    const change = plan(2).getByRole('radio', { name: 'Cambiar a 6 créditos' });
    await change.check();
    await expect(plan(3)).toContainText('1 caso con sugerencia.');
    await expect(change).toBeChecked();
    await expect(change).toBeFocused();
    // El 3 empezó cerrado: al abrirlo se piden sus filas.
    await plan(3).locator('summary').first().click();
    await expect(plan(3).getByRole('radio', { name: 'Conservar 6 créditos Sugerido' })).toBeChecked();
    await expect(plan(3)).toContainText('Entran al plan (1)');
    await plan(2).getByRole('button', { name: 'Ver las asignaturas del plan 2' }).click();
    await expect(plan(2)).toContainText('Créditos: de 3 a 6');
    await page.getByRole('button', { name: 'Aplicar a 2 planes' }).click();
    await expect(notice(page, '2 planes actualizados: 2 asignaturas agregadas, 0 con cambios y 0 retiradas.')).toBeVisible();
    expect((await subjectsOf(request, '577', 1)).map(([code]) => code)).toEqual(['1001', 'F001', 'F002']);
    expect(await subjectsOf(request, '577', 3)).toEqual([['F001', 6, 1, 0]]);
  });

  test('R130: tres archivos y uno con errores; los otros dos se cargan y ese se queda para corregirlo', async ({ page, request }) => {
    await plans(page);
    await reviewPlans(page, planCsv('plan-577-11.csv', 'F011,MATERIA FICTICIA ONCE,,3,1,,F012'), planCsv('plan-577-12.csv', 'F012,MATERIA FICTICIA DOCE,,3,1,PROPEDEUTICA,'),
      planCsv('plan-577-13.csv', 'F013,MATERIA FICTICIA TRECE,,99,1,,'));
    await expect(preview(page).getByRole('heading', { level: 2 })).toHaveText('Vista previa');
    await expect(preview(page)).toContainText('2 planes con cambios. 1 archivo con errores, que no se cargará.');
    // Con errores empieza abierto; los demás, cerrados.
    await expect(preview(page).getByText('Línea 2.')).toBeVisible();
    await expect(preview(page).locator('details[open]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Aplicar a 2 planes' }).click();
    await expect(notice(page, '2 planes actualizados: 2 asignaturas agregadas, 0 con cambios y 0 retiradas. 1 archivo con errores sin cargar.')).toBeVisible();
    await expect(chosen(page)).toHaveCount(1);
    await expect(chosen(page)).toContainText('plan-577-13.csv');
    // La 11 exige una materia que solo trae el otro archivo.
    expect(await subjectsOf(request, '577', 11)).toEqual([['F011', 3, 1, 1]]);
    expect(await subjectsOf(request, '577', 13)).toBe(null);
    await reviewPlans(page, planCsv('plan-577-13.csv', 'F013,MATERIA FICTICIA TRECE,,9,1,,'));
    await expect(chosen(page)).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Aplicar al plan' })).toBeVisible();
  });

  test('R130: si otro administrador cambió los datos, se ve la vista previa nueva', async ({ page, request }) => {
    await plans(page);
    await reviewPlans(page, planCsv('plan-577-11.csv', 'F011,,,5,,,', 'F012,,,,4,,'));
    await expect(preview(page).getByRole('group', { name: /FICTICIA ONCE/ })).toContainText('Conservar 3 créditos');
    await preview(page).getByRole('radio', { name: /^Cambiar a 5/ }).check();
    const other = await createAccount(request);
    await other.setup('promote');
    await other.call('PUT', '/admin/subjects/credits', { items: [{ internalCode: 'F011', credits: 6 }] });
    await page.getByRole('button', { name: 'Aplicar al plan' }).click();
    await expect(notice(page, 'Los datos de Nexo cambiaron mientras revisabas.')).toBeVisible();
    await expect(preview(page).getByRole('group', { name: /FICTICIA ONCE/ })).toContainText('Conservar 6 créditos');
    await expect(preview(page).getByRole('radio', { name: 'Conservar 6 créditos Sugerido' })).toBeChecked();
    await expect(preview(page).getByRole('heading', { level: 2 })).toBeFocused();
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
    await expect(page.getByText('Otro administrador cambió este reporte.')).toHaveCount(0);
    expect((await student.call('GET', `/me/reports/${id}`)).status).toBe('RESUELTO');
  });
});
