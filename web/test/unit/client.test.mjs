import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { api, ApiError, handleUnauthorized, token } from '../../src/api/client.ts';

beforeEach(() => { sessionStorage.clear(); handleUnauthorized(() => {}); });

test('todas las rutas llevan /api/v1, y el prefijo está en un solo lugar', async () => {
  const calls = fakeApi(() => ({ body: { items: [{ id: 1 }] } }));
  await api.semesters();
  assert.deepEqual(await api.searchSubjects({ q: ' cálculo ', campusIds: [2, 5], studyPlanIds: [] }), { items: [{ id: 1 }] });
  await api.admin.missingCredits('');
  assert.deepEqual(calls.map(({ url }) => url),
    ['/api/v1/catalog/semesters', '/api/v1/catalog/subjects?limit=30&q=c%C3%A1lculo&campusId=2%2C5', '/api/v1/admin/subjects/missing-credits?q=']);
  const src = new URL('../../src/', import.meta.url);
  const withPrefix = readdirSync(src, { recursive: true }).filter((path) => /\.tsx?$/.test(path))
    .filter((path) => /['"`]\/api\//.test(readFileSync(new URL(path.replaceAll('\\', '/'), src), 'utf8')));
  assert.deepEqual(withPrefix.map((path) => path.replaceAll('\\', '/')), ['api/client.ts']);
});

test('un error de la API conserva mensaje, code y conflicts', async () => {
  const conflicts = [{ day: 1 }];
  fakeApi(() => ({ status: 409, body: { message: 'Se cruza', code: 'SCHEDULE_CONFLICT', conflicts } }));
  await assert.rejects(api.addGroup(1, 2, '#FFFFFF'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.deepEqual([error.status, error.message, error.code, error.conflicts], [409, 'Se cruza', 'SCHEDULE_CONFLICT', conflicts]);
    return true;
  });
  fakeApi(() => ({ status: 400, body: { message: ['Uno', 'Dos'] } }));
  await assert.rejects(api.semesters(), { message: 'Uno. Dos', code: null, conflicts: [] });
});

test('una respuesta que no es JSON o una red caída dan un mensaje entendible', async () => {
  fakeApi(() => ({ status: 502, text: '<html>Bad gateway</html>' }));
  await assert.rejects(api.semesters(), { status: 502, message: 'El servidor no responde. Inténtalo de nuevo.' });
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(api.semesters(), { status: 0, message: 'No hay conexión con el servidor. Inténtalo de nuevo.' });
});

test('un 401 con sesión la cierra y avisa; una clave incorrecta sin sesión no', async () => {
  let closed = 0;
  handleUnauthorized(() => { closed += 1; });
  const calls = fakeApi(() => ({ status: 401, body: { message: 'No autorizado' } }));
  await assert.rejects(api.login('a@b.co', 'x'), { status: 401 });
  assert.equal(closed, 0);
  assert.equal(calls[0].headers.authorization, undefined);
  token.set('abc');
  await assert.rejects(api.me(), { status: 401 });
  assert.deepEqual([closed, token.get(), calls[1].headers.authorization], [1, null, 'Bearer abc']);
});

test('los archivos viajan como formulario, sin content-type propio', async () => {
  const calls = fakeApi(() => ({ status: 202, body: { id: 'x' } }));
  await api.admin.upload(new FormData());
  assert.ok(calls[0].body instanceof FormData);
  assert.equal(calls[0].headers['content-type'], undefined);
});

/** Token con la forma de un JWT, del que la interfaz solo lee a quién pertenece. */
const jwt = (sub, n) => `x.${Buffer.from(JSON.stringify({ sub, n })).toString('base64url')}.x`;

test('un 401 renueva la sesión una sola vez, aunque fallen dos solicitudes, y las repite', async () => {
  const [old, fresh] = [jwt('1', 1), jwt('1', 2)];
  const calls = fakeApi(({ url, headers }) => {
    if (url.endsWith('/auth/refresh')) return { body: { accessToken: fresh } };
    return headers.authorization === `Bearer ${fresh}` ? { body: [] } : { status: 401, body: { message: 'Vencido' } };
  });
  token.set(old);
  await Promise.all([api.schedules(), api.campuses()]);
  const refreshes = calls.filter(({ url }) => url.endsWith('/auth/refresh'));
  assert.equal(refreshes.length, 1);
  assert.equal(refreshes[0].headers['content-type'], 'application/json');
  assert.equal(calls.length, 5);
});

test('si en otra pestaña ingresó otra persona, no se sigue con su cuenta', async () => {
  let closed = 0;
  handleUnauthorized(() => { closed += 1; });
  const calls = fakeApi(({ url }) => url.endsWith('/auth/refresh')
    ? { body: { accessToken: jwt('2', 1) } } : { status: 401, body: { message: 'Vencido' } });
  token.set(jwt('1', 1));
  await assert.rejects(api.createSchedule('Nuevo', ''), { status: 401 });
  assert.equal(calls.length, 2, 'la solicitud no se repite con la otra cuenta');
  assert.deepEqual([closed, token.get(), token.saved()], [1, null, true]);
});

test('el token de acceso no se guarda en el navegador: solo una marca sin datos', () => {
  token.set('secreto-de-prueba');
  assert.equal(localStorage.getItem('nexo.session'), '1');
  assert.equal(sessionStorage.getItem('nexo.token'), null);
  token.clear();
  assert.equal(localStorage.getItem('nexo.session'), null);
});
