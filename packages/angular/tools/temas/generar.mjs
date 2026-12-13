// Genera los temas de DevExtreme de CuentaClara (SPEC 12, T1) en src/app/theme/generado/:
//   dx-light.css, dx-dark.css                   Fluent compact con los colores que dependen del acento como variables
//                                               (--cc-dx-a<N>): esmeralda en :root y un bloque por cada otro acento.
//   dx-light-contrast.css, dx-dark-contrast.css Fluent compact con la paleta de alto contraste, sin variables.
//
// Cómo: compila Fluent una vez por acento y modo (12 veces) con una plantilla que configura `_palette.scss`
// ($acento, $contraste). En cada modo, los CSS de los 6 acentos tienen que tener la misma estructura y diferir solo en
// valores de color; cada color que varía pasa a var(--cc-dx-a<N>), una variable por combinación distinta de valores.
// Verifica que, reemplazando las variables por los valores de cada acento, el CSS sea exactamente el compilado con
// ese acento (12 de 12), y que los ids de los acentos coincidan en la paleta, en core/apariencia/acentos.ts y en el
// enum Acento de la API. Si algo falla, no escribe nada.
//
// Uso: npm run temas                 (escribe los archivos que cambian)
//      npm run temas -- --verificar  (no escribe; falla si algún archivo cambiaría)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const sass = require('sass');

const temasDir = dirname(fileURLToPath(import.meta.url));
const appDir = join(temasDir, '..', '..');
const repoDir = join(appDir, '..', '..');
const estilosDir = join(appDir, 'src', 'app', 'theme', 'styles');
const salidaDir = join(appDir, 'src', 'app', 'theme', 'generado');
const acentosTs = join(appDir, 'src', 'app', 'core', 'apariencia', 'acentos.ts');
const acentoCs = join(repoDir, 'api', 'CuentaClaraAPI', 'CuentaClara.Domain', 'Entities', 'Apariencia', 'Acento.cs');

const verificar = process.argv.includes('--verificar');
const versionDevExtreme = JSON.parse(readFileSync(require.resolve('devextreme/package.json'), 'utf8')).version;

const opcionesSass = {
  loadPaths: [join(repoDir, 'node_modules'), join(appDir, 'node_modules'), estilosDir],
  quietDeps: true,
  logger: sass.Logger.silent,
  // La plantilla "vive" junto a los estilos: así resuelve `palette` igual que los SCSS del tema.
  url: pathToFileURL(join(estilosDir, 'plantilla-temas.scss')),
};

function fallar(mensaje) {
  console.error(`npm run temas: ${mensaje}`);
  process.exit(1);
}

// ---------- Ids de los acentos: paleta, front y API ----------

function idsDePaleta() {
  // Solo el valor de la propiedad: si _palette.scss tuviera un comentario /* */, Sass lo copiaría al CSS.
  const css = sass.compileString('@use "palette"; @use "sass:map"; a { cc-ids: map.keys(palette.$cc-acentos); }', opcionesSass).css;
  const valor = css.match(/cc-ids:\s*([^;]*);/)?.[1] ?? '';
  return [...valor.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function idsDeAcentosTs() {
  return [...readFileSync(acentosTs, 'utf8').matchAll(/\{\s*id:\s*'(\w+)'/g)].map((m) => m[1]);
}

function idsDeAcentoCs() {
  if (!existsSync(acentoCs)) {
    fallar(`no existe ${relative(repoDir, acentoCs)} (el enum Acento de la API).`);
  }
  const cuerpo = readFileSync(acentoCs, 'utf8').match(/enum\s+Acento\s*\{([^}]*)\}/);
  if (!cuerpo) {
    fallar(`no encontré "enum Acento { ... }" en ${relative(repoDir, acentoCs)}.`);
  }
  return cuerpo[1].split(',').map((s) => s.trim()).filter(Boolean);
}

const ids = idsDePaleta();
{
  const fuentes = {
    '$cc-acentos (_palette.scss)': ids,
    'ACENTOS (core/apariencia/acentos.ts)': idsDeAcentosTs(),
    'enum Acento (API)': idsDeAcentoCs(),
  };
  const normalizados = Object.values(fuentes).map((lista) => lista.map((id) => id.toLowerCase()).join(','));
  if (new Set(normalizados).size !== 1 || !ids.length) {
    fallar(`los ids de los acentos no coinciden (mismos ids y en el mismo orden, sin distinguir mayúsculas):\n${
      Object.entries(fuentes).map(([fuente, lista]) => `  ${fuente}: ${lista.join(', ')}`).join('\n')}`);
  }
}

// ---------- Plantilla de Fluent (la configuración de los dx-theme-*.scss de antes del SPEC 12) ----------

function plantilla(modo, acento, contraste) {
  const p = (nombre) => `palette.cc("${modo}", "${nombre}")`;
  // Con alto contraste, los estados de Fluent también llegan a 7:1 (los de siempre son los de la marca).
  const exito = contraste ? p('success-text') : 'palette.$cc-success';
  const peligro = contraste ? p('danger-text') : 'palette.$cc-danger';
  const advertencia = contraste ? p('warning-text') : 'palette.$cc-accent';
  return `@use "palette" as palette with ($acento: "${acento}", $contraste: ${contraste});
@use "devextreme/scss/widgets/fluent/colors" with (
  $color: "blue",
  $mode: "${modo}",
  $base-font-family: palette.$cc-font-sans,
  $base-accent: ${p('accent')},
  $base-accent-hover: ${p('accent-hover')},
  $base-success: ${exito},
  $base-danger: ${peligro},
  $base-warning: ${advertencia},
  $base-typography-bg: ${p('bg')},
  $base-bg: ${p('surface')},
  $base-text-color: ${p('text')},
  $base-border-color: ${p('border')},
  $base-label-color: ${p('label')},
  $base-icon-color: ${p('icon')},
  $base-foreground-disabled: ${p('disabled')}
);
@use "devextreme/scss/widgets/fluent/sizes" with ($size: "compact");
@use "devextreme/scss/widgets/fluent/textEditor/colors" as texteditor-colors with (
  $texteditor-placeholder-color: ${p('label')}
);
${modo === 'light'
    // Foco de las grillas en claro: Fluent lo mezcla al 20 % con el fondo y no llega a 3:1 (SPEC 03, I4).
    ? `@use "devextreme/scss/widgets/fluent/gridBase/colors" as grid-colors with (
  $datagrid-focused-border-color: ${p('accent-text')}
);`
    : ''}
@use "devextreme/scss/widgets/fluent/typography";
@use "devextreme/scss/widgets/fluent/icons";
@use "devextreme/scss/widgets/fluent/widget";
@use "devextreme/scss/widgets/fluent/card";
@use "devextreme/scss/widgets/fluent/fieldset";
@use "devextreme/scss/widgets/fluent/common";
@use "devextreme/scss/widgets/base/resizable";
@use "devextreme/scss/widgets/base/draggable";
@use "devextreme/scss/widgets/base/ui";
@use "devextreme/scss/widgets/fluent";
`;
}

function compilar(modo, acento, contraste = false) {
  try {
    return sass.compileString(plantilla(modo, acento, contraste), opcionesSass).css;
  } catch (error) {
    fallar(`no compila Fluent ${modo} con el acento "${acento}"${contraste ? ' (alto contraste)' : ''}:\n${error.message}`);
  }
}

// ---------- Colores como variables ----------

const NOMBRES = ('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown '
  + 'burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod '
  + 'darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon '
  + 'darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray '
  + 'dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green '
  + 'greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon '
  + 'lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon '
  + 'lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta '
  + 'maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen '
  + 'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab '
  + 'orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peru pink plum powderblue '
  + 'purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue '
  + 'slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white '
  + 'whitesmoke yellow yellowgreen transparent').split(' ').join('|');

// Un color: hex, rgb()/rgba(), hsl()/hsla(), hex dentro de una data: URL (%23...) o un nombre de color suelto. Con el
// grupo de captura, `split` deja el texto en los índices pares y los colores en los impares.
const COLOR = new RegExp(
  `(#[0-9a-fA-F]{3,8}\\b|rgba?\\([^()]*\\)|hsla?\\([^()]*\\)|%23[0-9a-fA-F]{3,8}\\b|(?<![\\w-])(?:${NOMBRES})(?![\\w-]))`,
);

const SELECTOR_ACENTO = (id) => `html[data-zona="app"][data-acento="${id}"]`;

function encabezado(detalle) {
  return `/* Generado por \`npm run temas\` (tools/temas/generar.mjs, SPEC 12) con DevExtreme ${versionDevExtreme}. No editar a mano.\n   ${detalle} */\n`;
}

/** Inserta el encabezado después de un @charset inicial (tiene que ser lo primero del archivo). */
// Las fuentes de íconos: Fluent las pide como url("icons/dxiconsfluent.*"), relativas a su SCSS. Desde el CSS generado
// apuntan a devextreme/dist/css/icons (los mismos archivos); el build de Angular las copia a media/ con hash.
const iconosDir = join(dirname(require.resolve('devextreme/package.json')), 'dist', 'css', 'icons');
const rutaIconos = relative(salidaDir, iconosDir).split('\\').join('/');

function conFuentes(css) {
  for (const extension of ['woff2', 'woff', 'ttf']) {
    if (!existsSync(join(iconosDir, `dxiconsfluent.${extension}`))) {
      fallar(`no existe la fuente de íconos ${relative(repoDir, join(iconosDir, `dxiconsfluent.${extension}`))}.`);
    }
  }
  const resultado = css.replace(/url\((["']?)icons\//g, `url($1${rutaIconos}/`);
  const sueltas = resultado.match(/url\((["']?)(?!data:|%23|#|\.\.\/)[^)"']+/g);
  if (sueltas) {
    fallar(`el CSS de Fluent pide recursos que el generador no sabe ubicar: ${[...new Set(sueltas)].join(', ')}.`);
  }
  return resultado;
}

function conEncabezado(css, detalle) {
  const conRutas = conFuentes(css);
  const charset = conRutas.match(/^@charset "[^"]+";\n/);
  return charset
    ? `${charset[0]}${encabezado(detalle)}${conRutas.slice(charset[0].length)}`
    : `${encabezado(detalle)}${conRutas}`;
}

function generarModo(modo) {
  const css = ids.map((id) => compilar(modo, id));
  const partes = css.map((c) => c.split(COLOR));
  const cantidades = new Set(partes.map((p) => p.length));
  if (cantidades.size !== 1) {
    fallar(`modo ${modo}: los acentos no generan la misma estructura (${[...cantidades].join(', ')} piezas).`);
  }

  const nombres = new Map(); // valores de los 6 acentos unidos por "|" → nombre de la variable
  const resultado = [];
  let enValor = false; // si la pieza actual está dentro de una declaración (después de ":" y antes de ";")
  for (let i = 0; i < partes[0].length; i++) {
    const valores = partes.map((p) => p[i]);
    const iguales = valores.every((v) => v === valores[0]);
    if (i % 2 === 0) {
      if (!iguales) {
        fallar(`modo ${modo}: los acentos no generan la misma estructura (texto distinto cerca de "${valores[0].slice(-80)}").`);
      }
      const corte = Math.max(valores[0].lastIndexOf('{'), valores[0].lastIndexOf('}'), valores[0].lastIndexOf(';'));
      enValor = corte >= 0 ? valores[0].slice(corte + 1).includes(':') : enValor || valores[0].includes(':');
      resultado.push(valores[0]);
      continue;
    }
    if (iguales) {
      resultado.push(valores[0]);
      continue;
    }
    if (!enValor || valores.some((v) => v.startsWith('%23'))) {
      fallar(`modo ${modo}: un color que depende del acento no está en una declaración ni puede ser una variable (${valores.join(', ')}).`);
    }
    const clave = valores.join('|');
    if (!nombres.has(clave)) {
      nombres.set(clave, `--cc-dx-a${nombres.size + 1}`);
    }
    resultado.push(`var(${nombres.get(clave)})`);
  }

  const cuerpo = resultado.join('');
  const bloques = ids.map((id, indice) => {
    const declaraciones = [...nombres].map(([clave, nombre]) => `  ${nombre}: ${clave.split('|')[indice]};`).join('\n');
    return `${indice === 0 ? ':root' : SELECTOR_ACENTO(id)} {\n${declaraciones}\n}\n`;
  });

  // Verificación (12 de 12): con los valores de cada acento, el CSS es exactamente el compilado.
  ids.forEach((id, indice) => {
    let reconstruido = cuerpo;
    for (const [clave, nombre] of [...nombres].reverse()) {
      reconstruido = reconstruido.split(`var(${nombre})`).join(clave.split('|')[indice]);
    }
    if (reconstruido !== css[indice]) {
      fallar(`modo ${modo}: con los valores de "${id}" el CSS no da igual al compilado.`);
    }
  });

  const detalle = `Los ${nombres.size} colores que dependen del acento son variables: esmeralda en :root y los demás en `
    + 'html[data-zona="app"][data-acento] (fuera de la zona interna, como en /auth/*, siempre esmeralda).';
  return conEncabezado(`${cuerpo}\n/* Acentos */\n${bloques.join('\n')}`, detalle);
}

function generarContraste(modo) {
  return conEncabezado(compilar(modo, ids[0], true), 'Alto contraste: paleta y acento fijos (SPEC 12, C1).');
}

// ---------- Salida ----------

const archivos = {
  'dx-light.css': generarModo('light'),
  'dx-dark.css': generarModo('dark'),
  'dx-light-contrast.css': generarContraste('light'),
  'dx-dark-contrast.css': generarContraste('dark'),
};

// Con core.autocrlf, git puede dejar los archivos con CRLF: se comparan sin mirar los fines de línea.
const sinCr = (texto) => texto.replace(/\r\n/g, '\n');
const distintos = Object.entries(archivos).filter(([nombre, contenido]) => {
  const ruta = join(salidaDir, nombre);
  return !existsSync(ruta) || sinCr(readFileSync(ruta, 'utf8')) !== contenido;
}).map(([nombre]) => nombre);

if (verificar) {
  if (distintos.length) {
    fallar(`estos temas generados no están al día: ${distintos.join(', ')}. Corré npm run temas.`);
  }
  console.log(`Temas al día (${ids.length} acentos, DevExtreme ${versionDevExtreme}).`);
} else {
  mkdirSync(salidaDir, { recursive: true });
  for (const nombre of distintos) {
    writeFileSync(join(salidaDir, nombre), archivos[nombre]);
  }
  console.log(distintos.length
    ? `Escritos: ${distintos.join(', ')} (${ids.length} acentos, DevExtreme ${versionDevExtreme}).`
    : 'Sin cambios: los temas generados ya estaban al día.');
}
