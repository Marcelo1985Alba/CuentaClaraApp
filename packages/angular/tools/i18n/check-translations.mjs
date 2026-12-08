// Compara las claves de src/locale/messages.json (español, fuente) con las de en y pt (SPEC 02, I1).
// Sale con código 1 si falta o sobra alguna clave, o si alguna traducción está vacía.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const localeDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'locale');
const read = (name) => JSON.parse(readFileSync(join(localeDir, name), 'utf8')).translations;

const source = read('messages.json');
const sourceKeys = Object.keys(source);
let problems = 0;

for (const locale of ['en', 'pt']) {
  const target = read(`messages.${locale}.json`);
  const missing = sourceKeys.filter((key) => !(key in target));
  const extra = Object.keys(target).filter((key) => !(key in source));
  const empty = Object.keys(target).filter((key) => String(target[key]).trim() === '');
  for (const key of missing) console.log(`[${locale}] falta: ${key}  →  "${source[key]}"`);
  for (const key of extra) console.log(`[${locale}] sobra: ${key}`);
  for (const key of empty) console.log(`[${locale}] vacía: ${key}`);
  problems += missing.length + extra.length + empty.length;
  console.log(`[${locale}] ${Object.keys(target).length}/${sourceKeys.length} claves`);
}

if (problems) {
  console.error(`\n${problems} problema(s) en las traducciones.`);
  process.exit(1);
}
console.log('Traducciones completas.');
