import {
  Component, ElementRef, NgModule, OnDestroy, OnInit, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxPopoverModule } from 'devextreme-angular/ui/popover';
import type { PositionConfig } from 'devextreme/common/core/animation';
import { AparienciaService } from 'src/app/core/apariencia/apariencia.service';
import { ModoApariencia } from 'src/app/core/apariencia/apariencia';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { animacionPopup } from 'src/app/core/motion/popups';

/** Una opción de modo del menú. */
interface OpcionModo {
  id: ModoApariencia;
  nombre: string;
  icono: 'sun' | 'moon' | 'sistema';
}

/** Parámetro de Mi cuenta que lleva a una sección (`/mi-cuenta?seccion=apariencia`). */
export const SECCION_APARIENCIA = 'apariencia';

/**
 * Botón "Apariencia" del toolbar y de `#/cookies` (SPEC 12, I1). Muestra el sol o la luna según el tema resuelto y
 * abre un menú con "Claro", "Oscuro" y "Según el sistema" (`menuitemradio`) y, con sesión, "Más opciones de
 * apariencia" (Mi cuenta).
 *
 * Teclado: al abrir, el foco va a la opción elegida; las flechas, Inicio y Fin recorren las opciones; Enter y Espacio
 * eligen; Esc cierra y devuelve el foco al botón; Tab cierra y sigue. Elegir un modo cierra el menú.
 * Sigue el patrón del panel de la campana (`dx-popover` anclado al botón). Estilos en theme/styles/_apariencia.scss.
 */
@Component({
  selector: 'theme-switcher',
  templateUrl: './theme-switcher.component.html',
})
export class ThemeSwitcherComponent implements OnInit, OnDestroy {
  @ViewChild('ancla', { static: true }) anclaRef!: ElementRef<HTMLElement>;

  @ViewChild('menu') menu?: ElementRef<HTMLElement>;

  readonly modos: readonly OpcionModo[] = [
    { id: 'Claro', nombre: $localize`Claro`, icono: 'sun' },
    { id: 'Oscuro', nombre: $localize`Oscuro`, icono: 'moon' },
    { id: 'Sistema', nombre: $localize`Según el sistema`, icono: 'sistema' },
  ];

  readonly textos = {
    boton: $localize`Apariencia`,
    masOpciones: $localize`Más opciones de apariencia`,
  };

  readonly posicion: PositionConfig = {
    my: { x: 'right', y: 'top' },
    at: { x: 'right', y: 'bottom' },
    offset: { x: 0, y: 6 },
    collision: 'fit flip',
  };

  /** DevExtreme evalúa la función en cada apertura: con movimiento reducido, sin escala ni fundido. */
  readonly animacion = animacionPopup as unknown as Record<string, unknown>;

  abierto = false;

  oscuro = false;

  modo: ModoApariencia = 'Sistema';

  /** "Más opciones de apariencia" solo con sesión: en `#/cookies` sin sesión, Mi cuenta pediría el login. */
  conSesion = false;

  atributosBoton: Record<string, string> = {};

  private devolverFoco = false;

  private readonly subs = new Subscription();

  constructor(
    private apariencia: AparienciaService,
    private sesion: SesionService,
    private router: Router,
  ) {
    this.cerrarAlTocarFuera = this.cerrarAlTocarFuera.bind(this);
    this.actualizarBoton();
  }

  get ancla(): HTMLElement {
    return this.anclaRef.nativeElement;
  }

  /** Tooltip del botón: el modo en uso y si sale del sistema (el ícono solo muestra claro u oscuro; S12-F2). */
  get pista(): string {
    if (this.modo === 'Sistema') {
      return this.oscuro ? $localize`Apariencia: oscuro, según el sistema` : $localize`Apariencia: claro, según el sistema`;
    }
    return this.oscuro ? $localize`Apariencia: oscuro` : $localize`Apariencia: claro`;
  }

  ngOnInit(): void {
    this.subs.add(this.apariencia.oscuro$.subscribe((oscuro) => {
      this.oscuro = oscuro;
    }));
    this.subs.add(this.apariencia.preferencias$.subscribe((preferencias) => {
      this.modo = preferencias.modo;
    }));
    this.subs.add(this.sesion.usuario$.subscribe((usuario) => {
      this.conSesion = !!usuario;
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  /** `hideOnOutsideClick` del popover: un clic en el botón no cuenta (si no, lo cierra y lo vuelve a abrir). */
  cerrarAlTocarFuera(evento: { target?: unknown }): boolean {
    return !(evento?.target instanceof Element && this.ancla.contains(evento.target));
  }

  alternar(): void {
    if (this.abierto) {
      this.cerrar(true);
    } else {
      this.abierto = true;
      this.actualizarBoton();
    }
  }

  alCambiarVisible(visible: boolean): void {
    if (visible !== this.abierto) {
      this.abierto = visible;
      this.actualizarBoton();
    }
  }

  /** Al abrir, el foco va a la opción elegida. */
  alMostrar(): void {
    const opciones = this.opciones();
    (opciones.find((opcion) => opcion.getAttribute('aria-checked') === 'true') ?? opciones[0])?.focus({ preventScroll: true });
  }

  alOcultar(): void {
    const activo = document.activeElement;
    const focoAdentro = !!activo && !!this.menu?.nativeElement.contains(activo);
    if (this.devolverFoco || focoAdentro || activo === document.body) {
      setTimeout(() => this.ancla.querySelector<HTMLElement>('.dx-button')?.focus());
    }
    this.devolverFoco = false;
  }

  elegir(modo: ModoApariencia): void {
    this.apariencia.cambiar({ modo });
    this.cerrar(true);
  }

  masOpciones(): void {
    this.cerrar(false);
    this.router.navigate(['/mi-cuenta'], { queryParams: { seccion: SECCION_APARIENCIA } });
  }

  alTeclear(evento: KeyboardEvent): void {
    const opciones = this.opciones();
    const actual = opciones.indexOf(document.activeElement as HTMLElement);
    const mover = (indice: number) => {
      evento.preventDefault();
      opciones[(indice + opciones.length) % opciones.length]?.focus();
    };
    switch (evento.key) {
      case 'ArrowDown':
        mover(actual + 1);
        break;
      case 'ArrowUp':
        mover(actual < 0 ? opciones.length - 1 : actual - 1);
        break;
      case 'Home':
        mover(0);
        break;
      case 'End':
        mover(opciones.length - 1);
        break;
      case 'Escape':
        evento.preventDefault();
        evento.stopPropagation();
        this.cerrar(true);
        break;
      case 'Tab':
        // El menú se dibuja al final del documento: Tab vuelve al botón y el navegador sigue desde ahí.
        this.devolverFoco = true;
        this.abierto = false;
        this.actualizarBoton();
        break;
      default:
        break;
    }
  }

  /** El foco salió del menú a otro control (no al botón, que lo alterna): se cierra sin moverlo. */
  alSalirFoco(evento: FocusEvent): void {
    const destino = evento.relatedTarget;
    if (this.abierto && destino instanceof Node && !this.menu?.nativeElement.contains(destino) && !this.ancla.contains(destino)) {
      this.cerrar(false);
    }
  }

  private cerrar(devolverFoco: boolean): void {
    this.devolverFoco = devolverFoco;
    this.abierto = false;
    this.actualizarBoton();
  }

  private opciones(): HTMLElement[] {
    return Array.from(this.menu?.nativeElement.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
  }

  /** Nombre accesible y estado (van por `elementAttr`: DevExtreme repinta los atributos del botón). */
  private actualizarBoton(): void {
    this.atributosBoton = {
      class: 'theme-button cc-apariencia-boton',
      'aria-label': this.textos.boton,
      'aria-haspopup': 'menu',
      'aria-expanded': this.abierto ? 'true' : 'false',
    };
  }
}

@NgModule({
  imports: [CommonModule, DxButtonModule, DxPopoverModule],
  declarations: [ThemeSwitcherComponent],
  exports: [ThemeSwitcherComponent],
})
export class ThemeSwitcherModule { }
