/**
 * Íconos de los mensajes (SPEC 13, M1, M3 y M5), en SVG con `currentColor`: el color lo pone el CSS según el tipo
 * (theme/styles/_mensajes.scss). Los usan los avisos y los diálogos (HTML de DevExtreme); `cc-alerta` los repite en
 * su template, porque Angular no deja pasar `<svg>` por `[innerHTML]`.
 *
 * Trazo de 1,75 sobre una grilla de 20: se leen igual a 14, 16 y 20 px.
 */
export type IconoMensaje = 'exito' | 'info' | 'aviso' | 'error' | 'peligro';

const ABRE = '<svg class="cc-icono-mensaje" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" '
  + 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">';

export const ICONOS_MENSAJE: Readonly<Record<IconoMensaje, string>> = {
  // Check en un círculo.
  exito: `${ABRE}<circle cx="10" cy="10" r="7.75"/><path d="M6.75 10.25l2.25 2.25 4.25-4.75"/></svg>`,
  // "i" en un círculo.
  info: `${ABRE}<circle cx="10" cy="10" r="7.75"/><path d="M10 9.25v4.5"/><path d="M10 6.5v.01" stroke-width="2.25"/></svg>`,
  // Triángulo con el signo de admiración.
  aviso: `${ABRE}<path d="M8.6 3.6 2.4 14.4a1.6 1.6 0 0 0 1.4 2.4h12.4a1.6 1.6 0 0 0 1.4-2.4L11.4 3.6a1.6 1.6 0 0 0-2.8 0z"/>`
    + '<path d="M10 7.75v3.75"/><path d="M10 14v.01" stroke-width="2.25"/></svg>',
  // Cruz en un círculo.
  error: `${ABRE}<circle cx="10" cy="10" r="7.75"/><path d="M7.5 7.5l5 5M12.5 7.5l-5 5"/></svg>`,
  // Papelera (diálogo de borrar).
  peligro: `${ABRE}<path d="M3.75 5.75h12.5"/><path d="M8 5.75V4.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.25"/>`
    + '<path d="M5.25 5.75l.7 9.6a1.5 1.5 0 0 0 1.5 1.4h5.1a1.5 1.5 0 0 0 1.5-1.4l.7-9.6"/><path d="M8.5 9v4.5M11.5 9v4.5"/></svg>',
};

/** Cruz de cerrar de los avisos (16 px). */
export const ICONO_CERRAR = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" '
  + 'stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
