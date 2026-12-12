// e2e de la PWA (SPEC 11, paso 18). Lo ejecuta `npm run e2e:pwa`:
// 1. `npm run build` con SITE_URL=http://localhost:8080 (ng build de es/en/pt + postbuild);
// 2. Playwright con e2e/playwright.pwa.config.ts (http-server sobre build/ en el puerto 8080).
// Los argumentos extra van a Playwright (por ejemplo, `npm run e2e:pwa -- -g "manifest"`). Con `--sin-build` usa el
// build que ya está.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, SITE_URL: 'http://localhost:8080' };
const argumentos = process.argv.slice(2);
const sinBuild = argumentos.includes('--sin-build');

function correr(comando, args) {
  // En Windows, npm y npx son .cmd: se ejecutan con la shell.
  const resultado = spawnSync(comando, args, {
    cwd: appDir, env, stdio: 'inherit', shell: process.platform === 'win32',
  });
  if (resultado.status !== 0) {
    process.exit(resultado.status ?? 1);
  }
}

if (!sinBuild) {
  correr('npm', ['run', 'build']);
}
correr('npx', ['playwright', 'test', '-c', 'e2e/playwright.pwa.config.ts', ...argumentos.filter((a) => a !== '--sin-build')]);
