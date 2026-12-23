import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../../dist/app.module.js';
import { configureApplication } from '../../dist/app.js';
import { SQL_EXECUTOR } from '../../dist/database/sql-executor.js';
import { USER_REPOSITORY } from '../../dist/auth/user.repository.js';
import { OFFER_EXTRACTOR } from '../../dist/offer/extractor.js';
import { sqlUsers } from './database.mjs';

export const JWT_SECRET = 'test-secret-with-at-least-thirty-two-bytes-123';

/** Arranca la aplicación con la configuración real y la base de prueba; extractor y users sustituyen a los reales. */
export async function startApp(executor, { extractor, users = sqlUsers(executor) } = {}) {
  process.env.JWT_SECRET = JWT_SECRET;
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(SQL_EXECUTOR).useValue(executor)
    .overrideProvider(USER_REPOSITORY).useValue(users);
  if (extractor) builder = builder.overrideProvider(OFFER_EXTRACTOR).useValue(extractor);
  const module = await builder.compile();
  const app = configureApplication(module.createNestApplication());
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  return { app, baseUrl, client: (token) => client(baseUrl, token) };
}

/** Token de una hora para un usuario de la base de prueba, sin pasar por el ingreso. */
export function tokenFor(userId) {
  return new JwtService().signAsync({ sub: userId }, { secret: JWT_SECRET, expiresIn: '1h', algorithm: 'HS256' });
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
