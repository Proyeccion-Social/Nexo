// R049–R054, R110 y R111: enviar, seguir y atender reportes (HOR-15, ESTUD-06, ADMIN-07).
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { place } from './support/offer.mjs';

const context = { path: '/planificador', appVersion: '1.0.0', screen: { width: 1366, height: 768 } };
const suggestion = { type: 'SUGERENCIA', description: 'Me gustaría imprimir el horario.', context };
const REPORT_KEYS = ['createdAt', 'description', 'id', 'note', 'status', 'target', 'type', 'updatedAt'];

let app;
let sql;
let http;
let group;

before(async () => {
  ({ executor: sql } = await createTestDatabase());
  ({ app, client: http } = await startApp(sql));
  // Un grupo de prueba con dos sesiones en el semestre activo.
  const [subject] = await sql.query("INSERT INTO subjects (internal_code, name, credits) VALUES ('R-900', 'Óptica Aplicada', 3) RETURNING id");
  const [{ id }] = await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
    SELECT id, $1, '020-90', 'DOCENTE DE PRUEBA' FROM semesters WHERE active RETURNING id`, [subject.id]);
  await sql.query(`INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
    SELECT $1, v.day, 6, 8, CASE WHEN v.day = 1 THEN (SELECT min(id) FROM campuses) END, v.room
    FROM (VALUES (1, 'AULA 301'), (3, 'AULA 302')) AS v(day, room)`, [id]);
  group = { id: Number(id), subjectId: Number(subject.id) };
});
beforeEach(() => sql.query('DELETE FROM reports'));
after(async () => { await app?.close(); });

/** Cuenta nueva con su cliente HTTP. */
async function account({ admin = false, verified = true } = {}) {
  const id = await insertStudent(sql, undefined, { verified });
  if (admin) await sql.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE id = $1", [id]);
  const token = await tokenFor(id);
  return { id, token, ...http(token) };
}
const count = async () => (await sql.query('SELECT count(*)::int AS n FROM reports'))[0].n;
const send = async (user, body = suggestion) => {
  const response = await user.post('/reports', body);
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body;
};
const openReport = async () => (await http().get(`/catalog/subjects?q=R-900`)).body.items[0].groups.map((g) => g.openReport);

test('R049: reportar una sesión guarda una copia de lo que estaba en la oferta', async () => {
  const user = await account();
  const report = await send(user, { type: 'CAMBIO_SALON', description: '  La clase pasó al aula 405.  ', context,
    groupId: group.id, session: { day: 1, startHour: 6 } });
  assert.deepEqual(Object.keys(report).sort(), REPORT_KEYS);
  assert.equal(report.status, 'PENDIENTE');
  assert.equal(report.description, 'La clase pasó al aula 405.');
  const [{ code }] = await sql.query('SELECT code FROM semesters WHERE active');
  const [{ name }] = await sql.query('SELECT name FROM campuses ORDER BY id LIMIT 1');
  assert.deepEqual(report.target, { kind: 'SESSION', semester: code, subject: { code: 'R-900', name: 'Óptica Aplicada' },
    group: { code: '020-90', teacher: 'DOCENTE DE PRUEBA' },
    sessions: [{ day: 1, startHour: 6, endHour: 8, campus: name, room: 'AULA 301' }] });
});

test('R049: también una asignatura, un grupo entero o nada', async () => {
  const user = await account();
  const subject = await send(user, { ...suggestion, type: 'INFORMACION_INCORRECTA', subjectId: group.subjectId });
  assert.equal(subject.target.kind, 'SUBJECT');
  assert.equal(subject.target.group, undefined);
  const whole = await send(user, { ...suggestion, type: 'ERROR_HORARIO', groupId: group.id });
  assert.equal(whole.target.kind, 'GROUP');
  assert.deepEqual(whole.target.sessions.map((s) => [s.day, s.campus === null]), [[1, false], [3, true]]);
  assert.equal((await send(user, { ...suggestion, subjectId: null, groupId: null, session: null })).target, null);
});

test('R049: sin sesión o sin verificar no se guarda nada', async () => {
  assert.equal((await http().post('/reports', suggestion)).status, 401);
  const unverified = await account({ verified: false });
  const response = await unverified.post('/reports', suggestion);
  assert.deepEqual([response.status, response.body.code], [403, 'EMAIL_NOT_VERIFIED']);
  assert.equal(await count(), 0);
});

test('R049, R050: datos inválidos o de más se rechazan sin guardar nada', async () => {
  const user = await account();
  const bad = [
    { type: 'OTRO' }, { type: undefined }, { description: 'corta    ' }, { description: `${' '.repeat(20)}corta` },
    { description: 'x'.repeat(2001) }, { description: '❤️'.repeat(1001) }, { description: '😀'.repeat(9) }, { description: 'con un nulo \0 dentro' }, { description: 12345678901 },
    { subjectId: group.subjectId, groupId: group.id }, { session: { day: 1, startHour: 6 } },
    { groupId: group.id, session: { day: 8, startHour: 6 } }, { groupId: group.id, session: { day: 1 } }, { groupId: '1; DROP' },
    { context: undefined }, { context: 'texto' }, { context: { ...context, path: 'https://nexo.example/planificador' } },
    { context: { ...context, path: '#token=abc' } }, { context: { ...context, path: '/<script>' } },
    { context: { ...context, appVersion: 'a b' } }, { context: { ...context, screen: { width: 0, height: 10 } } },
    { context: { ...context, screen: { width: 10, height: 10, depth: 24 } } },
    { context: { ...context, token: 'secreto' } }, { context: { ...context, schedule: { groups: [1] } } },
    { userId: '1' }, { status: 'RESUELTO' }, { photo: 'data:' },
  ];
  for (const change of bad) {
    const response = await user.post('/reports', { ...suggestion, ...change });
    assert.equal(response.status, 400, JSON.stringify(change));
  }
  assert.equal(await count(), 0);
  // Los límites exactos sí caben, y lo rechazado no gastó el límite.
  await send(user, { ...suggestion, description: 'x'.repeat(10) });
  await send(user, { ...suggestion, description: 'ñ'.repeat(2000) });
  await send(user, { ...suggestion, description: '❤️'.repeat(1000) });
  await send(user, { ...suggestion, description: '😀'.repeat(10) });
});

test('R049: lo que no está en la oferta activa responde igual, exista o no', async () => {
  const user = await account();
  const [{ id: semester }] = await sql.query("INSERT INTO semesters (code) VALUES ('2019-3') RETURNING id");
  const [{ id: subject }] = await sql.query("INSERT INTO subjects (internal_code, name, credits) VALUES ('R-901', 'Vieja', 2) RETURNING id");
  const [{ id: old }] = await sql.query("INSERT INTO course_groups (semester_id, subject_id, code) VALUES ($1, $2, '020-1') RETURNING id", [semester, subject]);
  const responses = [];
  for (const target of [{ groupId: Number(old) }, { subjectId: Number(subject) }, { groupId: 999999 }, { subjectId: 999999 },
    { groupId: Number.MAX_SAFE_INTEGER }, { groupId: group.id, session: { day: 5, startHour: 6 } }]) {
    responses.push(await user.post('/reports', { ...suggestion, ...target }));
  }
  for (const { status, body } of responses) {
    assert.deepEqual([status, body.code], [409, 'NOT_IN_ACTIVE_OFFER']);
    assert.deepEqual(body, responses[0].body);
  }
  assert.equal(await count(), 0);
});

test('R049: el reporte conserva su copia si la oferta se recarga o el grupo desaparece', async () => {
  const user = await account();
  const offer = (room, grupos) => [{ codigo: 'R-902', nombre: 'RECARGADA', facultad: 'Ingenieria', carrera: 'X', carrera_codigo: '996',
    grupos: grupos.map((grupo) => ({ grupo, docente: 'D', horarios: [{ dia: 'LUNES', horaInicio: 6, horaFin: 8, ...place(undefined, undefined, room) }] })) }];
  const [{ code: semester }] = await sql.query('SELECT code FROM semesters WHERE active');
  await importOffer(sql, semester, offer('AULA 1', ['996-1', '996-2']), false);
  const [{ id }] = await sql.query("SELECT id FROM course_groups WHERE code = '996-2'");
  const before = await send(user, { type: 'ERROR_HORARIO', description: 'El aula no existe.', context, groupId: Number(id), session: { day: 1, startHour: 6 } });

  await importOffer(sql, semester, offer('AULA 2', ['996-1', '996-2']), false);
  assert.deepEqual((await user.get(`/me/reports/${before.id}`)).body, before);
  assert.equal((await importOffer(sql, semester, offer('AULA 2', ['996-1']), false, true)).removedGroups, 1);
  assert.deepEqual((await user.get(`/me/reports/${before.id}`)).body, before);
  assert.match(before.target.sessions[0].room, /AULA 1/);
  // La asignatura se conserva para poder filtrar.
  const admin = await account({ admin: true });
  assert.equal((await admin.get('/admin/reports?subject=recargada')).body.total, 1);
});

test('R050: del contexto quedan cuatro datos y la ruta sin parámetros ni fragmento', async () => {
  const user = await account();
  await send(user, { ...suggestion, context: { ...context, path: '/planificador?groupIds=12&blocks=1-6-8#token=secreto' } });
  const [{ context: saved }] = await sql.query('SELECT context FROM reports');
  assert.deepEqual(Object.keys(saved).sort(), ['appVersion', 'browser', 'path', 'screen']);
  assert.equal(saved.path, '/planificador');
  assert.equal(typeof saved.browser, 'string');
  const [{ row }] = await sql.query('SELECT to_jsonb(r)::text AS row FROM reports r');
  for (const secret of ['secreto', 'groupIds', user.token]) assert.ok(!row.includes(secret));

  // Un navegador con una cabecera enorme no impide reportar.
  const response = await fetch(`http://127.0.0.1:${app.getHttpServer().address().port}/api/v1/reports`, { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}`, 'user-agent': 'N'.repeat(2000) }, body: JSON.stringify(suggestion) });
  assert.equal(response.status, 201);
  assert.equal((await sql.query("SELECT length(context->>'browser') AS n FROM reports ORDER BY id DESC LIMIT 1"))[0].n, 300);
});

test('R051: el reporte once responde 429, y el límite es de cada usuario y de 24 horas', async () => {
  const [user, other] = [await account(), await account()];
  const results = await Promise.all(Array.from({ length: 20 }, () => user.post('/reports', suggestion)));
  assert.equal(results.filter((r) => r.status === 201).length, 10);
  const limited = results.filter((r) => r.status === 429);
  assert.equal(limited.length, 10);
  assert.equal(limited[0].body.code, 'REPORT_LIMIT_REACHED');
  assert.match(limited[0].body.message, /24 horas/);
  const wait = Number(limited[0].headers.get('retry-after'));
  assert.ok(wait > 86000 && wait <= 86400, String(wait));
  assert.equal(await count(), 10);
  await send(other);

  // Cerrar un reporte no devuelve cupo; que salga de la ventana, sí.
  await sql.query("UPDATE reports SET status = 'DESCARTADO' WHERE user_id = $1", [user.id]);
  assert.equal((await user.post('/reports', suggestion)).status, 429);
  await sql.query(`UPDATE reports SET created_at = now() - interval '23 hours 59 minutes' WHERE user_id = $1`, [user.id]);
  const almost = await user.post('/reports', suggestion);
  assert.equal(almost.status, 429);
  assert.ok(Number(almost.headers.get('retry-after')) <= 60);
  await sql.query(`UPDATE reports SET created_at = now() - interval '24 hours 1 second'
    WHERE id = (SELECT min(id) FROM reports WHERE user_id = $1)`, [user.id]);
  await send(user);
  assert.equal((await user.post('/reports', suggestion)).status, 429);
});

test('R052: cada quien ve solo los suyos, con el estado y la nota, y no quién los atendió', async () => {
  const [user, other, admin] = [await account(), await account(), await account({ admin: true })];
  const mine = [await send(user), await send(user), await send(user)];
  const foreign = await send(other);
  await admin.patch(`/admin/reports/${mine[0].id}`, { status: 'RESUELTO', note: 'Ya se corrigió.', version: 1 });

  const first = (await user.get('/me/reports?limit=2')).body;
  assert.equal(first.total, 3);
  assert.deepEqual(first.items.map((r) => r.id), [mine[2].id, mine[1].id]);
  const second = (await user.get(`/me/reports?limit=2&cursor=${first.nextCursor}`)).body;
  assert.deepEqual([second.total, second.nextCursor, second.items.length], [3, null, 1]);
  const [answered] = second.items;
  assert.deepEqual(Object.keys(answered).sort(), REPORT_KEYS);
  assert.deepEqual([answered.status, answered.note], ['RESUELTO', 'Ya se corrigió.']);
  assert.ok(answered.updatedAt);
  const [{ nickname }] = await sql.query('SELECT nickname FROM users WHERE id = $1', [admin.id]);
  assert.ok(!JSON.stringify(second).includes(nickname));

  const missing = await user.get('/me/reports/99999999');
  const alien = await user.get(`/me/reports/${foreign.id}`);
  assert.equal(alien.status, 404);
  assert.deepEqual(alien.body, missing.body);
  // Ser administrador no abre los ajenos por esta ruta.
  assert.equal((await admin.get(`/me/reports/${foreign.id}`)).status, 404);
  assert.equal((await user.get('/me/reports/99999999999999999999')).status, 404);
  assert.equal((await http().get('/me/reports')).status, 401);
  assert.deepEqual((await (await account()).get('/me/reports')).body, { total: 0, nextCursor: null, items: [] });
});

test('R053: la bandeja filtra por estado, tipo y asignatura, y pagina', async () => {
  const [user, admin] = [await account(), await account({ admin: true })];
  const a = await send(user, { ...suggestion, type: 'ERROR_HORARIO', groupId: group.id });
  const b = await send(user, { ...suggestion, type: 'CAMBIO_SALON', groupId: group.id });
  const c = await send(user);
  await admin.patch(`/admin/reports/${a.id}`, { status: 'EN_REVISION', note: 'Lo miramos.', version: 1 });
  const ids = async (query) => {
    const { status, body } = await admin.get(`/admin/reports?${query}`);
    assert.equal(status, 200, query);
    assert.equal(body.total, body.items.length, query);
    return body.items.map((r) => r.id);
  };
  assert.deepEqual(await ids(''), [c.id, b.id, a.id]);
  assert.deepEqual(await ids('status=PENDIENTE'), [c.id, b.id]);
  assert.deepEqual(await ids('type=ERROR_HORARIO'), [a.id]);
  for (const subject of ['optica', 'ÓPTICA apli', 'r-900']) assert.deepEqual(await ids(`subject=${encodeURIComponent(subject)}`), [b.id, a.id], subject);
  assert.deepEqual(await ids('subject=%25'), []);
  assert.deepEqual(await ids('status=PENDIENTE&type=CAMBIO_SALON&subject=optica'), [b.id]);
  assert.deepEqual(await ids('status=RESUELTO&subject=optica'), []);

  const page = (await admin.get('/admin/reports?limit=2')).body;
  assert.deepEqual([page.total, page.items.length, page.nextCursor], [3, 2, b.id]);
  assert.deepEqual((await admin.get(`/admin/reports?limit=2&cursor=${b.id}`)).body.items.map((r) => r.id), [a.id]);
  assert.deepEqual(Object.keys(page.items[0]).sort(), [...REPORT_KEYS, 'context', 'version'].sort());
  for (const query of ['status=ABIERTO', 'type=OTRO', 'limit=51', 'cursor=0', 'cursor=x', 'cursor=99999999999999999999', 'subject=%00', 'user=1']) {
    assert.equal((await admin.get(`/admin/reports?${query}`)).status, 400, query);
  }
});

test('R053: sin el rol, o con el correo sin verificar, la bandeja no existe para esa persona', async () => {
  const user = await account();
  const { id } = await send(user);
  const change = { status: 'RESUELTO', note: 'Me lo resuelvo solo.', version: 1 };
  for (const who of [user, await account({ admin: true, verified: false })]) {
    assert.equal((await who.get('/admin/reports')).status, 403);
    assert.equal((await who.get(`/admin/reports/${id}`)).status, 403);
    assert.equal((await who.patch(`/admin/reports/${id}`, change)).status, 403);
  }
  assert.equal((await http().get('/admin/reports')).status, 401);
  assert.equal((await user.get(`/me/reports/${id}`)).body.status, 'PENDIENTE');
});

test('R053, R110: cada cambio queda en el historial y uno atrasado no pisa al anterior', async () => {
  const [user, first, second] = [await account(), await account({ admin: true }), await account({ admin: true })];
  const { id } = await send(user);
  const path = `/admin/reports/${id}`;
  const opened = (await first.get(path)).body;
  assert.deepEqual([opened.version, opened.events, opened.context.path], [1, [], '/planificador']);

  const changed = await first.patch(path, { status: 'EN_REVISION', note: '  Lo estamos revisando.  ', version: 1 });
  assert.equal(changed.status, 200);
  assert.deepEqual([changed.body.status, changed.body.version, changed.body.note], ['EN_REVISION', 2, 'Lo estamos revisando.']);
  const late = await second.patch(path, { status: 'DESCARTADO', note: 'No aplica.', version: 1 });
  assert.deepEqual([late.status, late.body.code], [409, 'REPORT_CHANGED']);
  const same = await second.patch(path, { status: 'EN_REVISION', note: 'Otra vez.', version: 2 });
  assert.deepEqual([same.status, same.body.code], [409, 'REPORT_STATUS_UNCHANGED']);
  // Vuelve al estado de antes: la versión sigue distinguiéndolo.
  assert.equal((await second.patch(path, { status: 'PENDIENTE', note: 'Falta información.', version: 2 })).status, 200);
  assert.equal((await first.patch(path, { status: 'RESUELTO', note: 'Listo.', version: 1 })).body.code, 'REPORT_CHANGED');

  const names = await sql.query('SELECT id::text AS id, nickname FROM users WHERE id = ANY($1::bigint[])', [[first.id, second.id]]);
  const name = (account) => names.find((row) => row.id === account.id).nickname;
  const { events } = (await first.get(path)).body;
  assert.deepEqual(events.map(({ at, ...event }) => { assert.ok(!Number.isNaN(Date.parse(at))); return event; }), [
    { from: 'PENDIENTE', to: 'EN_REVISION', note: 'Lo estamos revisando.', by: name(first) },
    { from: 'EN_REVISION', to: 'PENDIENTE', note: 'Falta información.', by: name(second) }]);

  for (const body of [{ status: 'RESUELTO', version: 3 }, { status: 'RESUELTO', note: '   ', version: 3 },
    { status: 'RESUELTO', note: 'x'.repeat(1001), version: 3 }, { status: 'CERRADO', note: 'x', version: 3 },
    { status: 'RESUELTO', note: 'x' }, { status: 'RESUELTO', note: 'x', version: 3, actorId: '1' }]) {
    assert.equal((await first.patch(path, body)).status, 400, JSON.stringify(body).slice(0, 80));
  }
  assert.equal((await first.patch('/admin/reports/99999999', { status: 'RESUELTO', note: 'x', version: 1 })).status, 404);
  assert.equal((await first.patch('/admin/reports/99999999999999999999', { status: 'RESUELTO', note: 'x', version: 1 })).status, 404);
});

test('R053: la base rechaza editar el historial', async () => {
  const [user, admin] = [await account(), await account({ admin: true })];
  const { id } = await send(user);
  await admin.patch(`/admin/reports/${id}`, { status: 'RESUELTO', note: 'Corregido.', version: 1 });
  for (const change of ["note = 'otra'", "to_status = 'PENDIENTE'", 'created_at = now()', `actor_id = ${user.id}`, "actor_id = NULL, note = 'otra'"]) {
    await assert.rejects(sql.query(`UPDATE report_events SET ${change} WHERE report_id = $1`, [id]), /no se edita/, change);
  }
});

test('R054: la búsqueda marca solo el grupo con un reporte de horario abierto, sin más datos', async () => {
  const [user, admin] = [await account(), await account({ admin: true })];
  assert.deepEqual(await openReport(), [false]);
  await send(user, { ...suggestion, groupId: group.id });
  await send(user, { ...suggestion, type: 'ERROR_HORARIO', subjectId: group.subjectId });
  assert.deepEqual(await openReport(), [false]);
  const reports = [await send(user, { ...suggestion, type: 'ERROR_HORARIO', description: 'Texto privado del reporte.', groupId: group.id }),
    await send(user, { ...suggestion, type: 'CAMBIO_SALON', groupId: group.id, session: { day: 1, startHour: 6 } })];
  assert.deepEqual(await openReport(), [true]);
  const everything = (await http().get('/catalog/subjects?limit=50')).body;
  assert.equal(everything.items.flatMap((item) => item.groups).filter((g) => g.openReport).length, 1);
  assert.ok(!JSON.stringify(everything).includes('Texto privado'));

  const change = (report, status, version) => admin.patch(`/admin/reports/${report.id}`, { status, note: 'Revisado.', version });
  await change(reports[0], 'RESUELTO', 1);
  assert.deepEqual(await openReport(), [true]);
  await change(reports[1], 'EN_REVISION', 1);
  assert.deepEqual(await openReport(), [true]);
  await change(reports[1], 'DESCARTADO', 2);
  assert.deepEqual(await openReport(), [false]);
});

test('R111: borrar la cuenta se lleva sus reportes, y lo que atendió queda sin su identidad', async () => {
  const [user, author, admin] = [await account(), await account(), await account({ admin: true })];
  const own = await send(admin);
  const kept = await send(author);
  const gone = await send(user);
  for (const { id } of [kept, gone, own]) await admin.patch(`/admin/reports/${id}`, { status: 'RESUELTO', note: 'Corregido.', version: 1 });

  await sql.query('DELETE FROM users WHERE id = $1', [user.id]);
  await sql.query('DELETE FROM users WHERE id = $1', [admin.id]);
  assert.deepEqual((await sql.query('SELECT id::int AS id FROM reports')).map((r) => r.id), [kept.id]);
  assert.deepEqual(await sql.query('SELECT report_id::int AS report, actor_id, to_status, note FROM report_events'),
    [{ report: kept.id, actor_id: null, to_status: 'RESUELTO', note: 'Corregido.' }]);
  const other = await account({ admin: true });
  assert.equal((await other.get(`/admin/reports/${kept.id}`)).body.events[0].by, null);
  assert.equal((await author.get(`/me/reports/${kept.id}`)).body.note, 'Corregido.');
});
