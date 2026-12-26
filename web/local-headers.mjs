import vercel from './vercel.json' with { type: 'json' };

/** Las cabeceras de producción (vercel.json) para servir la interfaz compilada en local, donde HSTS no corresponde (D181 de la feature 15). */
export const localHeaders = Object.fromEntries(vercel.headers[0].headers
  .filter(({ key }) => key !== 'Strict-Transport-Security').map(({ key, value }) => [key, value]));
