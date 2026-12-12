import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

// e2e de la PWA (SPEC 11, paso 18): corren sobre el build de producción (service worker, manifest y los 3 idiomas).
// Uso: npm run e2e:pwa (en packages/angular), que primero compila con SITE_URL=http://localhost:8080.
// - http-server sirve build/ en el puerto 8080, como `npm run serve:build`.
// - La API va mockeada con page.route sobre el mismo origen (environment.prod: apiUrl ''). Los pedidos a /api llevan
//   `ngsw-bypass`, así que el service worker no los atiende.
// - serviceWorkers: 'allow' (es el valor por defecto; se deja explícito porque estos tests dependen de él).
const PORT = 8080;
const appDir = resolve(__dirname, '..');
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: '.',
  testMatch: 'pwa.spec.ts',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    channel,
    viewport: { width: 1366, height: 860 },
    locale: 'es-AR',
    baseURL: `http://localhost:${PORT}/`,
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx http-server build -p ${PORT} -c-1 --silent`,
    cwd: appDir,
    url: `http://localhost:${PORT}/es/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
