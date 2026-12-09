import { CommonModule } from '@angular/common';
import {
  AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostBinding, NgModule, NgZone,
  OnDestroy, ViewChild,
} from '@angular/core';
import { etiquetaCategoria, nombreProcesadora, tipoCategoria } from 'src/app/core/liquidaciones/categorias';
import { CategoriaConcepto, TipoCategoria } from 'src/app/core/liquidaciones/liquidaciones.models';

interface RenglonEscena {
  concepto: string;
  importe: number;
  categoria: CategoriaConcepto;
}

interface RenglonVista extends RenglonEscena {
  etiqueta: string;
  tipo: TipoCategoria;
  texto: string;
}

// Liquidación ficticia: es solo una ilustración. 120.000 − 3.600 − 756 − 1.800 = 113.844.
const RENGLONES: RenglonEscena[] = [
  { concepto: $localize`Venta con tarjeta`, importe: 120000, categoria: 'VentasBrutas' },
  { concepto: $localize`Arancel`, importe: -3600, categoria: 'Arancel' },
  { concepto: $localize`IVA sobre el arancel`, importe: -756, categoria: 'IvaCreditoFiscal' },
  { concepto: $localize`Retención de IIBB`, importe: -1800, categoria: 'RetencionIibb' },
];

const NETO = RENGLONES.reduce((total, renglon) => total + renglon.importe, 0);

// Línea de tiempo (ms). Los renglones y los chips los anima _auth.scss con los mismos tiempos
// (--escena-paso y --escena-inicio); el conteo del neto y el cierre los marca este componente.
const INICIO_CONTEO = 2300;
const DURACION_CONTEO = 1000;
const FIN_ESCENA = 4000;

const LOCALES: Record<string, string> = { es: 'es-AR', en: 'en-US', pt: 'pt-BR' };

/** Pesos argentinos en los 3 idiomas: prefijo "$ " y separadores del idioma de la UI. */
function formatoPesos(): (importe: number) => string {
  const idioma = (typeof $localize !== 'undefined' && $localize.locale) || 'es';
  const opciones = {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    // 'always' agrupa también los miles de 4 cifras (3.600), que el español deja sin separar.
    useGrouping: 'always',
  } as unknown as Intl.NumberFormatOptions;
  let formato: Intl.NumberFormat;
  try {
    formato = new Intl.NumberFormat(LOCALES[idioma] ?? idioma, opciones);
  } catch {
    formato = new Intl.NumberFormat(LOCALES[idioma] ?? idioma, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return (importe: number) => `${importe < 0 ? '−' : ''}$ ${formato.format(Math.abs(importe))}`;
}

/**
 * Escena del panel de marca (SPEC 05, E1 y M7): renglones de una liquidación ficticia que se clasifican
 * hasta "Diferencia $ 0,00 ✓". Corre una sola vez al montarse, en menos de 5 s, y queda quieta en el estado
 * final (WCAG 2.2.2). Con reduced motion aparece directo en el estado final. Es decorativa: aria-hidden.
 */
@Component({
  selector: 'cc-auth-escena',
  templateUrl: './auth-escena.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthEscenaComponent implements AfterViewInit, OnDestroy {
  @HostBinding('attr.aria-hidden') readonly ariaHidden = 'true';

  @HostBinding('attr.data-estado') estado: 'animando' | 'final' = 'animando';

  @ViewChild('neto') netoEl?: ElementRef<HTMLElement>;

  readonly procesadora = nombreProcesadora('MercadoPago');

  readonly renglones: RenglonVista[];

  readonly netoFinal: string;

  readonly diferencia: string;

  private readonly pesos = formatoPesos();

  private temporizadores: number[] = [];

  private cuadro = 0;

  constructor(private zone: NgZone, private cdr: ChangeDetectorRef) {
    this.renglones = RENGLONES.map((renglon) => ({
      ...renglon,
      etiqueta: etiquetaCategoria(renglon.categoria),
      tipo: tipoCategoria(renglon.categoria),
      texto: this.pesos(renglon.importe),
    }));
    this.netoFinal = this.pesos(NETO);
    this.diferencia = this.pesos(0);
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.estado = 'final';
    }
  }

  ngAfterViewInit(): void {
    // El neto no tiene interpolación en la plantilla: lo escribe solo este componente (conteo incluido).
    const neto = this.netoEl?.nativeElement;
    if (neto) {
      neto.textContent = this.estado === 'final' ? this.netoFinal : this.pesos(0);
    }
    if (this.estado === 'final') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.temporizadores.push(window.setTimeout(() => this.contar(), INICIO_CONTEO));
      this.temporizadores.push(window.setTimeout(() => this.zone.run(() => this.terminar()), FIN_ESCENA));
    });
  }

  ngOnDestroy(): void {
    this.temporizadores.forEach((id) => clearTimeout(id));
    if (this.cuadro) {
      cancelAnimationFrame(this.cuadro);
    }
  }

  /** Conteo del neto: escribe el texto directo en el DOM para no disparar detección de cambios en cada cuadro. */
  private contar(): void {
    const el = this.netoEl?.nativeElement;
    if (!el) {
      return;
    }
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / DURACION_CONTEO);
      // "Sale rápido y frena suave", como --ease-out.
      const avance = 1 - (1 - t) ** 3;
      el.textContent = this.pesos(Math.round(NETO * avance));
      this.cuadro = t < 1 ? requestAnimationFrame(paso) : 0;
      if (t >= 1) {
        el.textContent = this.netoFinal;
      }
    };
    this.cuadro = requestAnimationFrame(paso);
  }

  private terminar(): void {
    this.estado = 'final';
    this.cdr.markForCheck();
  }
}

@NgModule({
  imports: [CommonModule],
  declarations: [AuthEscenaComponent],
  exports: [AuthEscenaComponent],
})
export class AuthEscenaModule { }
