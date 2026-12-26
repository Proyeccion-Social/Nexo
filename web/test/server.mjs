// Servidor de las pruebas en navegador (D048): la interfaz compilada y la API real sobre PostgreSQL en memoria.
import { readFile } from 'node:fs/promises';
import { createServer, request as forward } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import '../../test/support/env.mjs';
import { createTestDatabase } from '../../test/support/database.mjs';
import { startApp } from '../../test/support/app.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// La política que tendrá producción (R062): nada en línea y nada de otro origen.
const CSP = "default-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

/** El PDF de prueba decide el resultado: uno que contiene «dañado» falla como fallaría el extractor real. */
const extractor = {
  async extract(files) {
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    if (files.some(({ content }) => content.toString('utf8').includes('dañado'))) throw new Error('No se encontraron horarios en el PDF.');
    return [{ codigo: '900001', nombre: 'MATERIA IMPORTADA', facultad: 'Ingenieria', carrera: 'INGENIERIA DE SISTEMAS', carrera_codigo: '020',
      grupos: [{ grupo: '020-81', docente: 'DOCENTE UNO', horarios: [{ dia: 'LUNES', horaInicio: 6, horaFin: 7, sede: 'CALLE 40', edificio: 'SABIO CALDAS', salon: 'AULA 301' }] }] }];
  },
};

const database = await createTestDatabase();
const sql = database.executor;
/** Salones escritos como en el PDF oficial, que son mucho más largos que los de la oferta de prueba (R081). */
const ROOMS = ['SABIO CALDAS SALA DE INFORMATICA 503', 'ADMINISTRATIVO LABORATORIO DE FOTOGRAMETRIA', 'SABIO CALDAS AULA 804',
  'SABIO CALDAS LABORATORIO DE MAQUINAS ELECTRICAS A', 'AULA DE CLASE 906', 'SABIO CALDAS LABORATORIO DE FOTOGRAMETRIA DIGITAL'];
await sql.query('UPDATE course_sessions SET room = ($1::text[])[1 + group_id % $2]', [ROOMS, ROOMS.length]);
const { baseUrl, mailer } = await startApp(sql, { extractor });
// El correo no sale: las pruebas leen aquí el enlace que habría llegado.

/** Preparación que la API no ofrece. Solo existe en este servidor de prueba. */
const setup = {
  async link({ email }) { return { token: mailer.token(email) ?? null }; },
  /** Deja la cuenta como las anteriores a la verificación: sin verificar y sin plazo. */
  async unverify({ email }) { await sql.query("UPDATE users SET email_verified_at = NULL, verify_by = NULL WHERE email = $1", [email]); },
  async promote({ email }) { await sql.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE email = $1", [email]); },
  /** Envejece los reportes de una persona, para poder enviar más de 10. */
  async age({ email }) {
    await sql.query(`UPDATE reports SET created_at = created_at - INTERVAL '2 days' WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [email]);
  },
  /** Pasa los horarios de una persona al semestre anterior, que es de solo lectura. */
  async archive({ email }) {
    await sql.query(`UPDATE schedules SET semester_id = (SELECT id FROM semesters WHERE NOT active ORDER BY code LIMIT 1)
      WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [email]);
  },
};

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

const files = new Map();
async function staticFile(path) {
  if (!files.has(path)) {
    const body = await readFile(join(DIST, path)).catch(() => null);
    const type = TYPES[extname(path)];
    files.set(path, body && { type, gzip: type !== TYPES['.woff2'], body: type === TYPES['.woff2'] ? body : gzipSync(body) });
  }
  return files.get(path);
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname.startsWith('/api/')) {
    // Todas las pruebas salen de la misma IP; los límites se prueban en test/rate-limit.e2e.test.mjs.
    if (pathname.startsWith('/api/v1/auth/')) await sql.query('DELETE FROM auth_attempts');
    const { hostname, port } = new URL(baseUrl);
    const upstream = forward({ hostname, port, path: request.url, method: request.method, headers: request.headers }, (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    });
    upstream.on('error', () => { response.writeHead(502).end(); });
    request.pipe(upstream);
    return;
  }
  if (pathname.startsWith('/__test/') && request.method === 'POST') {
    const result = await setup[pathname.slice('/__test/'.length)](JSON.parse(await readBody(request)));
    if (result) response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
    else response.writeHead(204).end();
    return;
  }
  const path = normalize(decodeURIComponent(pathname)).replaceAll('\\', '/').slice(1);
  // Una dirección sin extensión es una vista de la aplicación.
  const file = extname(path) ? await staticFile(path) : await staticFile('index.html');
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': file.type, 'content-security-policy': CSP, 'content-length': file.body.length,
    'cache-control': 'no-store', ...(file.gzip && { 'content-encoding': 'gzip' }) }).end(file.body);
});
server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1');
