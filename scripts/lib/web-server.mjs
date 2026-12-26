// Sirve la interfaz compilada (web/dist) y reenvía /api a la API, como hará Vercel. Lo usan la demo y las pruebas de navegador.
import { readFile } from 'node:fs/promises';
import { createServer, request as forward } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { localHeaders } from '../../web/local-headers.mjs';

const DIST = fileURLToPath(new URL('../../web/dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

/** `before(request, response, pathname)` atiende antes que lo demás; si devuelve `true`, ya respondió. */
export function createWebServer(apiUrl, before = async () => false) {
  const { hostname, port } = new URL(apiUrl);
  const files = new Map();
  async function staticFile(path) {
    if (!files.has(path)) {
      const body = await readFile(join(DIST, path)).catch(() => null);
      const type = TYPES[extname(path)];
      files.set(path, body && { type, gzip: type !== TYPES['.woff2'], body: type === TYPES['.woff2'] ? body : gzipSync(body) });
    }
    return files.get(path);
  }
  return createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (await before(request, response, pathname)) return;
    if (pathname.startsWith('/api/')) {
      const upstream = forward({ hostname, port, path: request.url, method: request.method, headers: request.headers }, (answer) => {
        response.writeHead(answer.statusCode, answer.headers);
        answer.pipe(response);
      });
      upstream.on('error', () => { response.writeHead(502).end(); });
      request.pipe(upstream);
      return;
    }
    const path = normalize(decodeURIComponent(pathname)).replaceAll('\\', '/').slice(1);
    // Una dirección sin extensión es una vista de la aplicación.
    const file = await staticFile(extname(path) ? path : 'index.html');
    if (!file) {
      response.writeHead(404, localHeaders).end();
      return;
    }
    response.writeHead(200, { ...localHeaders, 'content-type': file.type, 'content-length': file.body.length,
      'cache-control': 'no-store', ...(file.gzip && { 'content-encoding': 'gzip' }) }).end(file.body);
  });
}
