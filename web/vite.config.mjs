import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { localHeaders } from './local-headers.mjs';
import web from './package.json' with { type: 'json' };

/** Pide la fuente desde el HTML, sin esperar a los estilos, para que el texto no cambie de forma al cargar. */
const preloadFont = {
  name: 'nexo-preload-font',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      const font = Object.keys(bundle ?? {}).find((file) => /archivo-latin-standard-normal.*\.woff2$/.test(file));
      return font ? [{ tag: 'link', injectTo: 'head',
        attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${font}`, crossorigin: '' } }] : [];
    },
  },
};

export default defineConfig({
  plugins: [react(), preloadFont],
  // Acompaña a cada reporte (R050).
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(web.version) },
  server: {
    port: 5173,
    strictPort: true,
    // Mismo origen en local, como hará la reescritura de Vercel (D037).
    proxy: { '/api': process.env.NEXO_API_URL ?? 'http://localhost:3000' },
  },
  // La interfaz compilada que sirve Docker lleva las cabeceras de producción (D181 de la feature 15).
  preview: { headers: localHeaders },
  // Nada va incrustado como data:, para que valga una CSP estricta.
  build: {
    assetsInlineLimit: 0,
    // Los primeros navegadores que entienden `light-dark()`. Con el valor por defecto, Vite lo reescribe de una forma que
    // no respeta el modo de cada zona (D185 de la feature 16). Todos son anteriores a los que pide R082.
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
  },
});
