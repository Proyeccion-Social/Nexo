// Demo local con datos ficticios (R143, D188 de la feature 15): pnpm run demo [--port 4180]. Todo vive en memoria y se pierde al cerrar.
import { once } from 'node:events';
import { createServer } from 'node:net';
import { VARIABLES } from '../dist/config/env.js';

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const port = Number(args[0] === '--port' ? args[1] : 4180);
if (!(Number.isInteger(port) && port > 0 && port < 65536) || (args.length && args[0] !== '--port')) {
  console.error('Uso: pnpm run demo [--port 4180]');
  process.exit(1);
}
const url = `http://127.0.0.1:${port}`;
const PASSWORD = 'Demo-Nexo-2027';

function stopIfBusy(error) {
  console.error(error.code === 'EADDRINUSE' ? `El puerto ${port} está ocupado. Prueba con otro: pnpm run demo --port ${port + 1}`
    : `No se pudo usar el puerto ${port} (${error.code}).`);
  process.exit(1);
}
const probe = createServer().on('error', stopIfBusy).listen(port, '127.0.0.1');
await once(probe, 'listening');
await new Promise((resolve) => { probe.close(resolve); });

// El perfil test es el único que no lee .env. Con esto la demo no puede conectarse a otra base ni enviar correos.
for (const name of VARIABLES) delete process.env[name];
process.env.NODE_ENV = 'test';
process.env.APP_URL = url;
const { createTestDatabase } = await import('../test/support/database.mjs');
const { memoryMailer, startApp } = await import('../test/support/app.mjs');
const { ConsoleMailer } = await import('../dist/mail/console-mailer.js');
const { createWebServer } = await import('./lib/web-server.mjs');

const { executor: sql } = await createTestDatabase();
// Mientras se crean los datos, los correos se leen aquí; después salen en la consola.
const inbox = memoryMailer();
let mailer = inbox;
const { baseUrl, client } = await startApp(sql, { mailer: { send: (mail) => mailer.send(mail) } });

async function ok(answer) {
  const { status, body } = await answer;
  if (status >= 300) throw new Error(`No se pudieron crear los datos de la demo (${status}).`);
  return body;
}
async function account(name, nickname, studentCode) {
  const email = `${name}@udistrital.edu.co`;
  await ok(client().post('/auth/register', { email, nickname, password: PASSWORD, studentCode }));
  const { accessToken } = await ok(client().post('/auth/verify', { token: inbox.token(email), password: PASSWORD }));
  return { email, api: client(accessToken) };
}

const student = await account('estudiante.demo', 'Estudiante_demo', '20243020001');
const admin = await account('admin.demo', 'Admin_demo', '20191020002');
await sql.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE email = $1", [admin.email]);

const groups = {};
let schedule = await ok(student.api.post('/schedules', { name: 'Mi horario' }));
// Cada materia lleva un color distinto de la paleta que ofrece Nexo (web/src/format/swatch.ts).
for (const [name, code, color] of [['Cálculo Diferencial', '020-81', '#CFB9FF'], ['Bases de Datos I', '020-81', '#ABEBC6'],
  ['Contabilidad General', '015-82', '#FAE9B7'], ['Seminario de Ingeniería', '020-82', '#FCD5D8']]) {
  const { items } = await ok(student.api.get(`/catalog/subjects?q=${encodeURIComponent(name)}`));
  groups[name] = items.find((subject) => subject.name === name).groups.find((group) => group.code === code).id;
  schedule = await ok(student.api.post(`/schedules/${schedule.id}/groups`, { groupId: groups[name], color }));
}
await ok(student.api.post(`/schedules/${schedule.id}/blocks`, { label: 'Trabajo', day: 5, startHour: 14, endHour: 18, color: '#E8E8E8' }));

const context = { path: '/planificador', appVersion: '0.1.0', screen: { width: 1366, height: 768 } };
for (const [type, description, about, ...changes] of [
  ['SUGERENCIA', 'Sería útil ver un mapa de las sedes.', {}],
  ['CAMBIO_SALON', 'La clase del lunes pasó a otro salón.', { groupId: groups['Cálculo Diferencial'] }, ['EN_REVISION', 'Lo estamos confirmando con el proyecto curricular.']],
  ['INFORMACION_INCORRECTA', 'El docente publicado no es el del grupo.', { groupId: groups['Bases de Datos I'] },
    ['EN_REVISION', 'Lo revisamos.'], ['RESUELTO', 'Corregido en la última carga de la oferta.']],
  ['FALLO_APP', 'La página tardó en abrir una vez.', {}, ['DESCARTADO', 'No pudimos reproducirlo. Si vuelve a pasar, cuéntanos.']],
]) {
  const { id } = await ok(student.api.post('/reports', { type, description, context, ...about }));
  for (const [status, note] of changes) {
    const { version } = await ok(admin.api.get(`/admin/reports/${id}`));
    await ok(admin.api.patch(`/admin/reports/${id}`, { status, note, version }));
  }
}
await sql.query('DELETE FROM auth_attempts');
mailer = new ConsoleMailer();

const server = createWebServer(baseUrl).on('error', stopIfBusy).listen(port, '127.0.0.1');
await once(server, 'listening');
console.log(`
Demo de Nexo lista en ${url}

  Estudiante:     ${student.email}
  Administrador:  ${admin.email}
  Contraseña:     ${PASSWORD}  (las dos)

Todo es ficticio y se pierde al cerrar. Los correos aparecen aquí. Para terminar: Ctrl+C.`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
