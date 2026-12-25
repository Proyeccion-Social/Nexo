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
      const font = Object.keys(bundle ?? {}).find((file) => /geist-latin-wght-normal.*\.woff2$/.test(file));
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
  // La interfaz compilada que sirve Docker lleva las cabeceras de producción (D181).
  preview: { headers: localHeaders },
  // Nada va incrustado como data:, para que valga una CSP estricta.
  build: { assetsInlineLimit: 0 },
});
