import { custom } from 'devextreme/ui/dialog';

/** Escapa los datos que vienen del usuario (nombres, números) antes de ponerlos en el mensaje HTML de `confirmar()`. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Qué confirma el diálogo (SPEC 10, J4). */
export interface OpcionesConfirmar {
  /** Título del diálogo, ya traducido ("Borrar usuario"). */
  titulo: string;
  /** Mensaje en HTML, ya traducido. Los datos que vienen del usuario van escapados (`escaparHtml`). */
  mensaje: string;
  /** Verbo del botón de acción, ya traducido ("Borrar", "Suspender"). */
  accion: string;
  /** Acción destructiva: el botón va en peligro relleno (rojo). */
  peligro?: boolean;
}

/**
 * Diálogo de confirmación de la app (SPEC 10, J4). Reemplaza a `confirm()` de DevExtreme, que mostraba "Sí" (relleno
 * verde) y "No" aun para borrar: acá los botones son `[Cancelar] [Acción]`, con el verbo de la acción, y una acción
 * destructiva va en rojo.
 *
 * - Resuelve `true` solo con el botón de acción; "Cancelar" y Esc resuelven `false`.
 * - El foco inicial queda en "Cancelar" (DevExtreme enfoca el primer botón): lo seguro es lo que se activa con Enter.
 * - Al cerrarse, el foco vuelve a donde estaba (el botón que lo abrió), si sigue en la página y nadie lo movió.
 * - Estilos en theme/styles/_botones.scss (`.dx-dialog-wrapper`); animación de apertura en core/motion/popups.ts.
 */
export function confirmar({ titulo, mensaje, accion, peligro = false }: OpcionesConfirmar): Promise<boolean> {
  const dialogo = custom({
    title: titulo,
    messageHtml: mensaje,
    buttons: [
      { text: $localize`Cancelar`, type: 'normal', stylingMode: 'outlined', onClick: () => false },
      { text: accion, type: peligro ? 'danger' : 'default', stylingMode: 'contained', onClick: () => true },
    ],
  });

  // Esc cierra como "Cancelar" (el diálogo de DevExtreme no lo trae).
  const alTeclear = (evento: KeyboardEvent): void => {
    if (evento.key === 'Escape') {
      evento.stopPropagation();
      dialogo.hide(false);
    }
  };
  document.addEventListener('keydown', alTeclear, true);
  const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  return Promise.resolve(dialogo.show())
    .then((resultado: unknown) => resultado === true)
    .finally(() => {
      document.removeEventListener('keydown', alTeclear, true);
      // DevExtreme deja el foco en <body> al cerrar el diálogo (S11-D5).
      const actual = document.activeElement;
      if (previo?.isConnected && (!actual || actual === document.body)) {
        previo.focus();
      }
    });
}
