import notify from 'devextreme/ui/notify';
import { DUR_FAST_MS, EASE_OUT } from '../motion/animations';
import { prefersReducedMotion } from '../motion/reduced-motion';
import { ICONO_CERRAR, ICONOS_MENSAJE } from './iconos';

/**
 * Avisos de la app (SPEC 07, C2; SPEC 13, M1). Reemplazan a los `notify` sueltos: misma pila, mismas duraciones y
 * mismo estilo en todas las pantallas.
 *
 * - Pila abajo a la derecha; el aviso nuevo empuja a los anteriores hacia arriba (`up-push`).
 * - Contenido (SPEC 13, M1): ícono del tipo, título, detalle opcional, acción opcional y la cruz "Cerrar aviso".
 *   La acción es un atajo: la misma acción existe siempre en la pantalla.
 * - Duración por tipo: éxito e info 3 s, aviso 5 s, error 6 s; con una acción, 8 s. El tiempo se pausa mientras el
 *   mouse está encima o el foco está adentro, y vuelve a correr entero al salir (WCAG 2.2.1). `displayTime` de
 *   DevExtreme no se pausa: el aviso maneja su propio temporizador y llama a `hide()`.
 * - Estilo: `wrapperAttr` con `cc-aviso cc-aviso-<tipo>` (theme/styles/_mensajes.scss). Entra con resorte por CSS
 *   (`cc-aviso-entra`) y sale con un fundido de --dur-fast; con movimiento reducido, sin animación.
 * - Lectores de pantalla: "título. detalle." se escribe en una región `aria-live` propia, creada una sola vez en el
 *   body (`#cc-avisos-vivos`): `polite` para éxito e info, `assertive` para aviso y error.
 */
export type TipoAviso = 'exito' | 'info' | 'aviso' | 'error';

/** Qué dice un aviso (SPEC 13, M1). Los textos van ya traducidos. */
export interface ContenidoAviso {
  /** Una línea: qué pasó ("No se pudo descargar el Excel."). */
  titulo: string;
  /** Bajada opcional: el mensaje de la API o una instrucción. No se muestra si repite el título. */
  detalle?: string | null;
  /** Atajo a una acción que también existe en la pantalla ("Reintentar"). */
  accion?: { texto: string; alPulsar: () => void };
}

/** La acción "Reintentar" de un aviso de error (SPEC 13, M2): repite lo que falló. */
export function accionReintentar(alPulsar: () => void): NonNullable<ContenidoAviso['accion']> {
  return { texto: $localize`Reintentar`, alPulsar };
}

/** Cuánto queda visible cada tipo, en ms. */
export const DURACION_AVISO: Readonly<Record<TipoAviso, number>> = {
  exito: 3000,
  info: 3000,
  aviso: 5000,
  error: 6000,
};

/** Cuánto queda visible un aviso con acción, en ms (SPEC 13, M1). */
export const DURACION_AVISO_CON_ACCION = 8000;

/** Id del contenedor de las regiones `aria-live` (una `polite` y una `assertive`). */
export const ID_AVISOS_VIVOS = 'cc-avisos-vivos';

const TIPO_DEVEXTREME: Readonly<Record<TipoAviso, 'success' | 'info' | 'warning' | 'error'>> = {
  exito: 'success',
  info: 'info',
  aviso: 'warning',
  error: 'error',
};

const PILA = { position: 'bottom right', direction: 'up-push' } as const;

/** Pausa entre vaciar la región y escribir el mensaje: así un mensaje repetido se vuelve a anunciar. */
const PAUSA_ANUNCIO_MS = 60;

/** El temporizador lo maneja `avisar()`: a DevExtreme se le da un tiempo que no llega (el máximo de setTimeout). */
const SIN_LIMITE_MS = 2_000_000_000;

const anunciosPendientes = new Map<string, number>();

/** La región `aria-live` del nivel pedido; la primera vez crea el contenedor con las dos. */
function regionViva(nivel: 'polite' | 'assertive'): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) {
    return null;
  }
  let contenedor = document.getElementById(ID_AVISOS_VIVOS);
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.id = ID_AVISOS_VIVOS;
    contenedor.className = 'cc-sr-only';
    (['polite', 'assertive'] as const).forEach((valor) => {
      const region = document.createElement('div');
      region.setAttribute('aria-live', valor);
      region.setAttribute('aria-atomic', 'true');
      contenedor?.appendChild(region);
    });
    document.body.appendChild(contenedor);
  }
  return contenedor.querySelector<HTMLElement>(`[aria-live="${nivel}"]`);
}

function anunciar(mensaje: string, nivel: 'polite' | 'assertive'): void {
  const region = regionViva(nivel);
  if (!region) {
    return;
  }
  window.clearTimeout(anunciosPendientes.get(nivel));
  region.textContent = '';
  anunciosPendientes.set(nivel, window.setTimeout(() => {
    region.textContent = mensaje;
    anunciosPendientes.delete(nivel);
  }, PAUSA_ANUNCIO_MS));
}

/** "título. detalle.": cada parte termina con su punto (o el signo que traiga). */
export function textoAnuncio(titulo: string, detalle?: string | null): string {
  const conPunto = (texto: string): string => (/[.!?…»]$/.test(texto) ? texto : `${texto}.`);
  return detalle ? `${conPunto(titulo.trim())} ${conPunto(detalle.trim())}` : titulo.trim();
}

function normalizar(contenido: string | ContenidoAviso): ContenidoAviso | null {
  const datos = typeof contenido === 'string' ? { titulo: contenido } : contenido;
  const titulo = datos.titulo?.trim();
  if (!titulo) {
    return null;
  }
  const detalle = datos.detalle?.trim();
  return { ...datos, titulo, detalle: detalle && detalle !== titulo ? detalle : null };
}

interface InstanciaToast {
  hide(): unknown;
  content(): HTMLElement;
}

/** El contenido del aviso (DOM propio, sin HTML de afuera: los textos van con textContent). */
function armarContenido(contenido: ContenidoAviso, tipo: TipoAviso, cerrar: () => void): HTMLElement {
  const raiz = document.createElement('div');
  raiz.className = 'cc-aviso-cuerpo';

  const icono = document.createElement('span');
  icono.className = 'cc-aviso-icono';
  icono.innerHTML = ICONOS_MENSAJE[tipo];

  const texto = document.createElement('div');
  texto.className = 'cc-aviso-texto dx-toast-message';
  const titulo = document.createElement('p');
  titulo.className = 'cc-aviso-titulo';
  titulo.textContent = contenido.titulo;
  texto.appendChild(titulo);
  if (contenido.detalle) {
    // Un espacio entre los dos párrafos: el texto del aviso (textContent) se lee "título. detalle.", como la región viva.
    texto.append(' ');
    const detalle = document.createElement('p');
    detalle.className = 'cc-aviso-detalle';
    detalle.textContent = contenido.detalle;
    texto.appendChild(detalle);
  }
  if (contenido.accion) {
    const { texto: rotulo, alPulsar } = contenido.accion;
    const accion = document.createElement('button');
    accion.type = 'button';
    accion.className = 'cc-aviso-accion';
    accion.textContent = rotulo;
    accion.addEventListener('click', () => {
      cerrar();
      alPulsar();
    });
    texto.appendChild(accion);
  }

  const cruz = document.createElement('button');
  cruz.type = 'button';
  cruz.className = 'cc-aviso-cerrar';
  const etiqueta = $localize`Cerrar aviso`;
  cruz.setAttribute('aria-label', etiqueta);
  cruz.setAttribute('data-cc-tooltip', etiqueta);
  cruz.innerHTML = ICONO_CERRAR;
  cruz.addEventListener('click', cerrar);

  raiz.append(icono, texto, cruz);
  return raiz;
}

/**
 * El temporizador del aviso: corre `duracion` desde que se muestra, se pausa con el mouse encima o el foco adentro y
 * vuelve a correr entero al salir.
 */
function temporizar(superficie: HTMLElement, duracion: number, cerrar: () => void): () => void {
  let reloj = 0;
  let encima = false;
  let foco = false;
  const correr = (): void => {
    window.clearTimeout(reloj);
    if (!encima && !foco) {
      reloj = window.setTimeout(cerrar, duracion);
    }
  };
  const pausar = (): void => window.clearTimeout(reloj);
  const escuchas: [string, (e: Event) => void][] = [
    ['pointerenter', () => { encima = true; pausar(); }],
    ['pointerleave', () => { encima = false; correr(); }],
    ['focusin', () => { foco = true; pausar(); }],
    ['focusout', (e) => {
      const destino = (e as FocusEvent).relatedTarget as Node | null;
      if (!destino || !superficie.contains(destino)) {
        foco = false;
        correr();
      }
    }],
  ];
  escuchas.forEach(([evento, escucha]) => superficie.addEventListener(evento, escucha));
  correr();
  return () => {
    window.clearTimeout(reloj);
    escuchas.forEach(([evento, escucha]) => superficie.removeEventListener(evento, escucha));
  };
}

/**
 * Muestra un aviso (toast) y lo anuncia a los lectores de pantalla.
 * @param contenido el título (texto ya traducido o el mensaje de la API) o un `ContenidoAviso`.
 * @param tipo `info` por defecto.
 */
export function avisar(contenido: string | ContenidoAviso, tipo: TipoAviso = 'info'): void {
  const datos = normalizar(contenido);
  if (!datos) {
    return;
  }
  anunciar(textoAnuncio(datos.titulo, datos.detalle), tipo === 'aviso' || tipo === 'error' ? 'assertive' : 'polite');

  const duracion = datos.accion ? DURACION_AVISO_CON_ACCION : DURACION_AVISO[tipo];
  let instancia: InstanciaToast | null = null;
  let cerrado = false;
  let soltar: (() => void) | null = null;
  const cerrar = (): void => {
    if (cerrado) {
      return;
    }
    cerrado = true;
    soltar?.();
    instancia?.hide();
  };

  notify({
    type: TIPO_DEVEXTREME[tipo],
    displayTime: SIN_LIMITE_MS,
    width: 'min(400px, calc(100vw - 32px))',
    maxWidth: 'min(400px, calc(100vw - 32px))',
    wrapperAttr: { class: `cc-aviso cc-aviso-${tipo}` },
    contentTemplate: (elemento: HTMLElement) => {
      // DevExtreme arma antes un `.dx-toast-message` vacío con `role="alert"` (y el ícono de Fluent): se quitan, el
      // texto y el ícono son los nuestros y el anuncio lo hace #cc-avisos-vivos.
      elemento.querySelectorAll(':scope > .dx-toast-message, :scope > .dx-toast-icon').forEach((nodo) => nodo.remove());
      elemento.appendChild(armarContenido(datos, tipo, cerrar));
    },
    // La entrada la hace el CSS (resorte con --ease-spring); DevExtreme solo funde la salida.
    animation: {
      show: null,
      hide: prefersReducedMotion() ? null : { type: 'fade', duration: DUR_FAST_MS, easing: EASE_OUT, from: 1, to: 0 },
    },
    onContentReady: (e: { component: InstanciaToast }) => {
      instancia = e.component;
    },
    onShown: (e: { component: InstanciaToast }) => {
      instancia = e.component;
      const superficie = e.component.content()?.closest<HTMLElement>('.dx-overlay-content') ?? e.component.content();
      soltar = temporizar(superficie, duracion, cerrar);
    },
    onHiding: () => {
      cerrado = true;
      soltar?.();
    },
  }, PILA);
}
