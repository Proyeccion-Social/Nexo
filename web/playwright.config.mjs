import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env.CI);
// Los flujos críticos, la política de seguridad y el fundido entre vistas corren en los tres motores; lo demás, en Chromium (D048, D189 de la feature 15).
const EVERY_ENGINE = ['main.spec.mjs', 'critical.spec.mjs', 'security.spec.mjs', 'crossfade.spec.mjs'];
const server = (port) => ({
  command: 'node test/server.mjs', port, reuseExistingServer: false, timeout: 60_000, env: { PORT: String(port) },
});

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 20_000,
  use: { actionTimeout: 6000, baseURL: 'http://127.0.0.1:4173', locale: 'es-CO', colorScheme: 'light', trace: 'retain-on-failure' },
  webServer: [
    server(4173),
    // Administrar cambia la oferta para todos, así que tiene su propia base.
    server(4174),
    {
      command: 'node node_modules/vite/bin/vite.js --port 5174 --strictPort', port: 5174, reuseExistingServer: false,
      env: { NEXO_API_URL: 'http://127.0.0.1:4173' },
    },
  ],
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'], testIgnore: ['admin.spec.mjs', 'samples.spec.mjs', 'motion.spec.mjs'] },
    { name: 'firefox', use: devices['Desktop Firefox'], testMatch: EVERY_ENGINE },
    { name: 'webkit', use: devices['Desktop Safari'], testMatch: EVERY_ENGINE },
    { name: 'admin', use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4174' }, testMatch: 'admin.spec.mjs', fullyParallel: false },
    // La página de muestra solo existe en desarrollo.
    { name: 'samples', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5174' }, testMatch: 'samples.spec.mjs' },
    // Mide tiempos: corre sola y después de las demás, para que otra prueba no le quite procesador. Para correr solo esta, sin
    // repetir antes todas las otras: --project=motion --no-deps.
    {
      name: 'motion', use: devices['Desktop Chrome'], testMatch: 'motion.spec.mjs', fullyParallel: false, workers: 1,
      dependencies: ['chromium', 'firefox', 'webkit', 'admin', 'samples'],
    },
  ],
});
