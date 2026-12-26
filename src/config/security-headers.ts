import type { Profile } from './env.js';

const API_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Hojas en línea de la página de Swagger UI. Si al actualizarlo cambian, falla test/security-headers.e2e.test.mjs. */
const DOCS_STYLES = ['sha256-/jDKvbQ8cdux+c5epDIqkjHbXDaIY8RucT1PmAe8FG4=', 'sha256-eaPyLWVdqMc60xuz5bTp2yBRgVpQSoUggte1+40ONPU='];
const DOCS_CSP = `default-src 'none'; script-src 'self'; style-src 'self' ${DOCS_STYLES.map((hash) => `'${hash}'`).join(' ')}; `
  + "img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Cabeceras de toda respuesta de la API (R141, D183 de la feature 15). `docs`: la página de Swagger, que solo existe fuera de producción. */
export function securityHeaders(profile: Profile, docs = false): Record<string, string> {
  return {
    'Content-Security-Policy': docs ? DOCS_CSP : API_CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...(profile === 'production' && { 'Strict-Transport-Security': 'max-age=31536000' }),
  };
}
