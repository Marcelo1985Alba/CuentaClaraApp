import { currentPalette, registerPalette } from 'devextreme/viz/palette';

// Paleta de gráficos de marca (SPEC 02). Los colores salen de _palette.scss;
// se evita el azul marino porque no se ve sobre el fondo del tema oscuro.
export const CUENTACLARA_PALETTE = 'cuentaclara';

export function applyVizPalette(): void {
  registerPalette(CUENTACLARA_PALETTE, {
    simpleSet: ['#059669', '#f59e0b', '#0ea5e9', '#34d399', '#6366f1', '#64748b', '#e11d48', '#84cc16'],
    indicatingSet: ['#16a34a', '#f59e0b', '#dc2626'],
    gradientSet: ['#d1fae5', '#059669'],
  });
  currentPalette(CUENTACLARA_PALETTE);
}
