import Button from 'devextreme/ui/button';
import { custom } from 'devextreme/ui/dialog';
import { ICONOS_MENSAJE, IconoMensaje } from './iconos';

/** Escapa los datos que vienen del usuario (nombres, números) antes de ponerlos en el mensaje HTML de `confirmar()`. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Tono del diálogo (SPEC 13, M3): el ícono, su tinte y el botón de acción. */
export type TonoConfirmar = 'peligro' | 'atencion' | 'neutro';

/** Qué confirma el diálogo (SPEC 10, J4; SPEC 13, M3). */
export interface OpcionesConfirmar {
  /** Título del diálogo, ya traducido ("Borrar usuario"). */
  titulo: string;
  /** La pregunta, en HTML, ya traducida. Los datos que vienen del usuario van escapados (`escaparHtml`). */
  mensaje: string;
  /** Lo que se pierde o cambia, en texto plano (se escapa adentro). Va en su propio párrafo. */
  consecuencia?: string;
  /** Verbo del botón de acción, ya traducido ("Borrar", "Suspender"). */
  accion: string;
  /** `peligro` (papelera roja, acción en rojo), `atencion` (triángulo ámbar) o `neutro` (por defecto). */
  tono?: TonoConfirmar;
  /** Texto que hay que escribir para habilitar la acción (sin distinguir mayúsculas ni espacios de los extremos). */
  escribir?: string;
}

const ICONO_TONO: Readonly<Record<TonoConfirmar, IconoMensaje>> = {
  peligro: 'peligro',
  atencion: 'aviso',
  neutro: 'info',
};

let siguienteId = 0;

/** Compara lo escrito con lo pedido: sin mayúsculas ni los espacios de los extremos; las tildes cuentan. */
export function coincideTexto(escrito: string, pedido: string): boolean {
  return escrito.trim().toLocaleLowerCase('es') === pedido.trim().toLocaleLowerCase('es');
}

/**
 * Diálogo de confirmación de la app (SPEC 10, J4; SPEC 13, M3). Reemplaza a `confirm()` de DevExtreme: los botones
 * son `[Cancelar] [Acción]`, con el verbo de la acción.
 *
 * - Ícono de 20 px en un círculo de 40 px con el tinte del tono, al lado del título.
 * - La consecuencia va en su propio párrafo, debajo de la pregunta.
 * - Acción: peligro relleno con `peligro`, primario con `atencion` y `neutro`. Foco inicial en "Cancelar" con
 *   `peligro` y `atencion`, y en la acción con `neutro`.
 * - Con `escribir`: una etiqueta "Para confirmar, escribí «…»." y un campo; la acción queda deshabilitada hasta que
 *   coincide, el foco inicial va al campo y Enter con el texto correcto confirma.
 * - Resuelve `true` solo con la acción; "Cancelar" y Esc resuelven `false`. Al cerrarse, el foco vuelve a donde
 *   estaba (el botón que lo abrió), si sigue en la página y nadie lo movió.
 * - Estilos en theme/styles/_mensajes.scss (`.cc-dialogo`) y _botones.scss (`.dx-dialog-wrapper`).
 */
export function confirmar({ titulo, mensaje, consecuencia, accion, tono = 'neutro', escribir }: OpcionesConfirmar): Promise<boolean> {
  const id = `cc-dialogo-${++siguienteId}`;
  const pedido = escribir?.trim() ?? '';
  const partes = [`<div class="cc-dialogo-cuerpo" id="${id}-cuerpo">`, `<div class="cc-dialogo-pregunta">${mensaje}</div>`];
  if (consecuencia) {
    partes.push(`<p class="cc-dialogo-consecuencia">${escaparHtml(consecuencia)}</p>`);
  }
  if (pedido) {
    const resaltado = `<strong>${escaparHtml(pedido)}</strong>`;
    partes.push(
      '<div class="cc-dialogo-escribir">',
      `<label class="cc-dialogo-escribir-etiqueta" for="${id}-campo">${$localize`Para confirmar, escribí «${resaltado}:texto:».`}</label>`,
      `<input id="${id}-campo" class="cc-dialogo-escribir-campo" type="text" autocomplete="off" autocapitalize="off" spellcheck="false">`,
      '</div>',
    );
  }
  partes.push('</div>');

  const dialogo = custom({
    title: titulo,
    messageHtml: partes.join(''),
    buttons: [
      { text: $localize`Cancelar`, type: 'normal', stylingMode: 'outlined', onClick: () => false },
      {
        text: accion,
        type: tono === 'peligro' ? 'danger' : 'default',
        stylingMode: 'contained',
        disabled: !!pedido,
        onClick: () => true,
      },
    ],
    popupOptions: {
      wrapperAttr: { class: `cc-dialogo cc-dialogo-${tono}`, id },
      // Como el de DevExtreme (que enfoca el primer botón), pero según el tono y el campo para escribir.
      onShown: () => enfocarInicial(id, tono, !!pedido),
    },
  } as Parameters<typeof custom>[0]);

  // Esc cierra como "Cancelar" (el diálogo de DevExtreme no lo trae).
  const alTeclear = (evento: KeyboardEvent): void => {
    if (evento.key === 'Escape') {
      evento.stopPropagation();
      dialogo.hide(false);
    }
  };
  document.addEventListener('keydown', alTeclear, true);
  const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const resultado = Promise.resolve(dialogo.show())
    .then((valor: unknown) => valor === true)
    .finally(() => {
      document.removeEventListener('keydown', alTeclear, true);
      // DevExtreme deja el foco en <body> al cerrar el diálogo (S11-D5).
      const actual = document.activeElement;
      if (previo?.isConnected && (!actual || actual === document.body)) {
        previo.focus();
      }
    });

  prepararDialogo(id, tono, pedido, () => dialogo.hide(true));
  return resultado;
}

function envoltorio(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function botones(id: string): HTMLElement[] {
  return Array.from(envoltorio(id)?.querySelectorAll<HTMLElement>('.dx-dialog-buttons .dx-button') ?? []);
}

/** Ícono al lado del título, la descripción del diálogo y el campo para escribir. */
function prepararDialogo(id: string, tono: TonoConfirmar, pedido: string, confirmarYa: () => void): void {
  const raiz = envoltorio(id);
  if (!raiz) {
    return;
  }
  const titulo = raiz.querySelector<HTMLElement>('.dx-popup-title .dx-toolbar-label .dx-item-content > div');
  if (titulo && !titulo.querySelector('.cc-dialogo-icono')) {
    const icono = document.createElement('span');
    icono.className = 'cc-dialogo-icono';
    icono.setAttribute('aria-hidden', 'true');
    icono.innerHTML = ICONOS_MENSAJE[ICONO_TONO[tono]];
    titulo.prepend(icono);
  }
  raiz.querySelector('.dx-overlay-content')?.setAttribute('aria-describedby', `${id}-cuerpo`);
  if (tono !== 'neutro') {
    raiz.querySelector('.dx-overlay-content')?.setAttribute('role', 'alertdialog');
  }

  const campo = raiz.querySelector<HTMLInputElement>('.cc-dialogo-escribir-campo');
  if (!campo || !pedido) {
    return;
  }
  const accion = (): Button | undefined => {
    const elemento = botones(id)[1];
    return elemento ? (Button.getInstance(elemento) as Button | undefined) : undefined;
  };
  campo.addEventListener('input', () => accion()?.option('disabled', !coincideTexto(campo.value, pedido)));
  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      if (coincideTexto(campo.value, pedido)) {
        confirmarYa();
      }
    }
  });
}

function enfocarInicial(id: string, tono: TonoConfirmar, conCampo: boolean): void {
  const raiz = envoltorio(id);
  if (!raiz) {
    return;
  }
  if (conCampo) {
    raiz.querySelector<HTMLInputElement>('.cc-dialogo-escribir-campo')?.focus();
    return;
  }
  const [cancelar, accion] = botones(id);
  (tono === 'neutro' ? accion : cancelar)?.focus();
}
