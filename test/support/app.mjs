import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../../dist/app.module.js';
import { configureApplication } from '../../dist/app.js';
import { SQL_EXECUTOR } from '../../dist/database/sql-executor.js';
import { OFFER_EXTRACTOR } from '../../dist/offer/extractor.js';
import { MAILER } from '../../dist/mail/mailer.js';
import { MIN_RESPONSE_MS } from '../../dist/auth/min-duration.js';

let database;

export const JWT_SECRET = 'test-secret-with-at-least-thirty-two-bytes-123';

/** Arranca la aplicación con la configuración real y la base de prueba; el extractor puede sustituir al real. */
export async function startApp(executor, { extractor, mailer = memoryMailer(), minimumMs = 0 } = {}) {
  process.env.JWT_SECRET = JWT_SECRET;
  database = executor;
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SQL_EXECUTOR).useValue(executor)
    .overrideProvider(MAILER).useValue(mailer)
    .overrideProvider(MIN_RESPONSE_MS).useValue(minimumMs);
  if (extractor) builder = builder.overrideProvider(OFFER_EXTRACTOR).useValue(extractor);
  const module = await builder.compile();
  const app = configureApplication(module.createNestApplication());
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  return { app, baseUrl, mailer, client: (token) => client(baseUrl, token) };
}

/** Mailer de las pruebas: guarda cada mensaje. `token` es el del último enlace enviado a un correo. */
export function memoryMailer() {
  const sent = [];
  return {
    sent,
    async send(mail) { sent.push(mail); },
    to: (email) => sent.filter((mail) => mail.to === email),
    token: (email) => sent.filter((mail) => mail.to === email && mail.html.includes('#token=')).at(-1)?.html.match(/#token=([\w-]+)/)[1],
  };
}

/** Abre una sesión para un usuario de la base de la última aplicación arrancada, sin pasar por el ingreso. */
export async function tokenFor(userId) {
  const [{ id }] = await database.query(`INSERT INTO sessions (user_id, token_hash, expires_at)
    VALUES ($1, repeat('0', 64), now() + interval '1 day') RETURNING id`, [userId]);
  return new JwtService().signAsync({ sub: userId, sid: id }, { secret: JWT_SECRET, expiresIn: '1h', algorithm: 'HS256' });
}

/** Cliente HTTP que devuelve el estado y el cuerpo sin lanzar por un rechazo, para poder comprobarlo. */
function client(baseUrl, token) {
  const call = async (method, path, body) => {
    const response = await fetch(`${baseUrl}/api/v1${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: response.status, body: json, headers: response.headers };
  };
  return {
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body ?? {}),
    patch: (path, body) => call('PATCH', path, body ?? {}),
    put: (path, body) => call('PUT', path, body ?? {}),
    del: (path) => call('DELETE', path),
  };
}
