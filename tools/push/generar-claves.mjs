#!/usr/bin/env node
// Genera un par de claves VAPID (P-256) para las notificaciones push de CuentaClara (SPEC 11, E1).
// Solo usa node:crypto. Imprime las claves en base64url (la pública sin comprimir: 0x04 || x || y, 65 bytes;
// la privada: el escalar d, 32 bytes) y los comandos para guardarlas.
//
//   node tools/push/generar-claves.mjs                                   # Push:Asunto = https://localhost:7062
//   node tools/push/generar-claves.mjs --asunto https://cuentaclara.azurewebsites.net
//   node tools/push/generar-claves.mjs --asunto mailto:soporte@ejemplo.com
//
// Cada entorno usa su propio par (desarrollo y Azure). Si se cambia el par, las suscripciones existentes dejan de
// servir: cada dispositivo tiene que volver a activar el push desde Mi cuenta. La clave privada no se versiona.

import { generateKeyPairSync } from 'node:crypto';

const ASUNTO_POR_DEFECTO = 'https://localhost:7062';

function leerAsunto(argumentos) {
  const indice = argumentos.indexOf('--asunto');
  if (indice === -1) return ASUNTO_POR_DEFECTO;
  const valor = argumentos[indice + 1];
  if (!valor) {
    console.error('Falta el valor de --asunto (una URL https:// o un mailto:).');
    process.exit(1);
  }
  return valor;
}

function asuntoValido(asunto) {
  if (/^mailto:.+/i.test(asunto)) return true;
  try {
    return new URL(asunto).protocol === 'https:';
  } catch {
    return false;
  }
}

const argumentos = process.argv.slice(2);
if (argumentos.includes('--help') || argumentos.includes('-h')) {
  console.log('Uso: node tools/push/generar-claves.mjs [--asunto <https://... | mailto:...>]');
  process.exit(0);
}

const asunto = leerAsunto(argumentos);
if (!asuntoValido(asunto)) {
  console.error(`El asunto "${asunto}" no sirve: tiene que ser una URL https:// o un mailto:.`);
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const publica = publicKey.export({ format: 'jwk' });
const privada = privateKey.export({ format: 'jwk' });

const x = Buffer.from(publica.x, 'base64url');
const y = Buffer.from(publica.y, 'base64url');
const d = Buffer.from(privada.d, 'base64url');
if (x.length !== 32 || y.length !== 32 || d.length !== 32) {
  console.error('La clave generada no tiene el largo esperado (32 bytes por coordenada).');
  process.exit(1);
}

const clavePublica = Buffer.concat([Buffer.from([0x04]), x, y]).toString('base64url');
const clavePrivada = d.toString('base64url');

console.log('Claves VAPID (P-256, base64url):');
console.log(`  Push:ClavePublica = ${clavePublica}`);
console.log(`  Push:ClavePrivada = ${clavePrivada}`);
console.log(`  Push:Asunto       = ${asunto}`);
console.log('');
console.log('En desarrollo (desde api/CuentaClaraAPI):');
console.log(`  dotnet user-secrets set "Push:ClavePublica" "${clavePublica}" --project CuentaClaraAPI`);
console.log(`  dotnet user-secrets set "Push:ClavePrivada" "${clavePrivada}" --project CuentaClaraAPI`);
console.log(`  dotnet user-secrets set "Push:Asunto" "${asunto}" --project CuentaClaraAPI`);
console.log('');
console.log('En Azure, como variables de la Web App: Push__ClavePublica, Push__ClavePrivada y Push__Asunto.');
console.log('Generá un par propio para cada entorno y no guardes la clave privada en un archivo versionado.');
