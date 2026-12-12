import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

// Tests e2e de consentimiento y analítica (SPEC 02, Q1). Uso: npm run e2e (en packages/angular).
// - La API va mockeada con page.route y gtag.js stubeado: no hace falta backend ni red.
// - Navegador: Chromium de Playwright (npx playwright install chromium) o el Chrome instalado con PW_CHANNEL=chrome.
const E2E_PORT = 4300; // configuración "e2e": gaMeasurementId = G-TEST000000
const DEV_PORT = 4301; // configuración "development": gaMeasurementId vacío
const appDir = resolve(__dirname, '..');
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    channel,
    viewport: { width: 1366, height: 860 },
    locale: 'es-AR',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'e2e',
      // pwa.spec.ts corre sobre el build, con su propia configuración (npm run e2e:pwa).
      testIgnore: /sin-measurement-id|pwa\.spec/,
      use: { baseURL: `http://localhost:${E2E_PORT}/` },
    },
    {
      name: 'sin-measurement-id',
      testMatch: /sin-measurement-id\.spec\.ts/,
      use: { baseURL: `http://localhost:${DEV_PORT}/` },
    },
  ],
  webServer: [
    {
      command: `npx ng serve --configuration e2e --port ${E2E_PORT}`,
      cwd: appDir,
      url: `http://localhost:${E2E_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
    {
      command: `npx ng serve --configuration development --port ${DEV_PORT}`,
      cwd: appDir,
      url: `http://localhost:${DEV_PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
  ],
});
