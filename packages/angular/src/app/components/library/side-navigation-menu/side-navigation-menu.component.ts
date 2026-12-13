import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgModule,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DxTreeViewModule, DxTreeViewComponent, DxTreeViewTypes } from 'devextreme-angular/ui/tree-view';
import { DxTooltipModule } from 'devextreme-angular/ui/tooltip';
import { LogoModule } from 'src/app/components/utils/logo/logo.component';
import { SelectorClienteModule } from 'src/app/components/library/selector-cliente/selector-cliente.component';
import { SpotlightModule } from 'src/app/core/motion/spotlight.directive';
import { prefersReducedMotion } from 'src/app/core/motion/reduced-motion';
import { sinSplash } from 'src/app/core/brand/splash';
import { versionApp, versionCompleta, versionCorta } from 'src/app/core/version/version';
import { AparienciaService } from 'src/app/core/apariencia/apariencia.service';

/** Ítem que recibe el menú: el layout le pasa navegacionPara(usuario), ya filtrado por rol. */
export interface ItemMenu {
  id: string;
  text: string;
  seccion?: boolean;
  icon?: string;
  path?: string;
}

/** Título de sección: lo marca onItemRendered (DevExtreme pone dx-state-disabled en el ítem, no en el nodo). */
function esSeccion(nodo: Element): boolean {
  return nodo.classList.contains('cc-nav-nodo-seccion');
}

/** Estado de la entrada del sidebar (M1, M4): pendiente mientras está la pantalla de carga. */
type EstadoEntrada = 'pendiente' | 'animando' | 'lista';

// Lo que tarda la entrada: la aurora deriva en 1,2 s (--dur-spring × 2) y la cascada termina antes.
const ENTRADA_MS = 1300;

/**
 * Sidebar de CuentaClara (SPEC 06): logo, dx-tree-view plano con títulos de sección e íconos, indicador activo
 * que se desliza, rail con tooltips y el botón para alternar entre expandido y rail (solo en escritorio).
 * Los estilos son globales (theme/styles/_navegacion.scss) por el budget de 10 kB por componente.
 */
@Component({
  selector: 'side-navigation-menu',
  templateUrl: './side-navigation-menu.component.html',
  styleUrls: ['./side-navigation-menu.component.scss'],
})
export class SideNavigationMenuComponent implements OnChanges, AfterViewInit, OnDestroy {
  @ViewChild(DxTreeViewComponent, { static: true }) menu!: DxTreeViewComponent;

  @ViewChild('contenedor', { static: true }) contenedor!: ElementRef<HTMLElement>;

  @ViewChild('indicador', { static: true }) indicador!: ElementRef<HTMLElement>;

  /** Ítems visibles para el usuario (ya filtrados por rol). */
  @Input() items: ItemMenu[] = [];

  /** Ruta actual (sin query): define el ítem seleccionado. */
  @Input() rutaActual = '';

  /** true: rail de íconos (solo en escritorio). */
  @Input() rail = false;

  /** true en escritorio: muestra el botón de rail al pie. */
  @Input() conRail = false;

  /** Selector de cliente arriba del menú (SPEC 09, F2): administrador en el tramo cajón. */
  @Input() conSelector = false;

  @Output() navegar = new EventEmitter<string>();

  @Output() alternarRail = new EventEmitter<void>();

  readonly etiquetaNav = $localize`Navegación principal`;

  /** El sidebar sigue al modo (SPEC 12): el logo va en el tono de su fondo. */
  readonly oscuro$ = inject(AparienciaService).oscuro$;

  readonly textoContraer = $localize`Contraer menú`;

  readonly textoExpandir = $localize`Expandir menú`;

  entrada: EstadoEntrada = prefersReducedMotion() ? 'lista' : 'pendiente';

  /** Copia para el dx-tree-view: los títulos de sección van deshabilitados (no se seleccionan ni se pliegan). */
  itemsArbol: (ItemMenu & { disabled: boolean })[] = [];

  /** Tooltip compartido del rail (S2). */
  tooltipVisible = false;

  tooltipTarget: Element | null = null;

  tooltipTexto = '';

  /** Segunda línea del tooltip: la versión, en el del botón de rail (SPEC 13, V3). */
  tooltipDetalle = '';

  /** La versión del pie (SPEC 13, V3): `v1.13.0`, "Versión 1.13.0" para el lector y el detalle del tooltip. */
  readonly version = {
    corta: versionCorta(),
    etiqueta: $localize`Versión ${versionApp().numero}:numero:`,
    completa: versionCompleta(),
  };

  /** El indicador ya se ubicó una vez: recién ahí anima los cambios (al cargar aparece en su lugar). */
  indicadorListo = false;

  private destruido = false;

  private cuadro = 0;

  private temporizador = 0;

  private observadorTamano?: ResizeObserver;

  constructor(private zone: NgZone, private cdr: ChangeDetectorRef) { }

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['items']) {
      this.itemsArbol = (this.items ?? []).map((item) => ({ ...item, disabled: !!item.seccion }));
    }
    if (cambios['rutaActual'] && !cambios['rutaActual'].firstChange) {
      this.seleccionarRuta();
    }
    if (cambios['rail'] && !cambios['rail'].firstChange) {
      this.tooltipVisible = false;
      this.ubicarIndicador();
    }
  }

  ngAfterViewInit(): void {
    this.registrarTeclado();
    this.seleccionarRuta();
    if (this.entrada === 'pendiente') {
      sinSplash().then(() => this.iniciarEntrada());
    }
    // Las fuentes autoalojadas pueden cambiar el alto de los ítems después del primer render.
    document.fonts?.ready.then(() => this.ubicarIndicador());
    if (typeof ResizeObserver !== 'undefined') {
      this.zone.runOutsideAngular(() => {
        this.observadorTamano = new ResizeObserver(() => this.ubicarIndicador());
        this.observadorTamano.observe(this.contenedor.nativeElement);
      });
    }
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.observadorTamano?.disconnect();
    cancelAnimationFrame(this.cuadro);
    clearTimeout(this.temporizador);
  }

  /** El dx-tree-view volvió a dibujarse (cambio de ítems por rol): se vuelve a seleccionar y a medir. */
  onContentReady(): void {
    this.seleccionarRuta();
  }

  onItemClick(evento: DxTreeViewTypes.ItemClickEvent): void {
    const item = evento.itemData as ItemMenu | undefined;
    if (!item?.path || item.seccion) {
      return;
    }
    this.tooltipVisible = false;
    this.navegar.emit(item.path);
  }

  // Enter y espacio sobre el ítem enfocado ya disparan onItemClick (lo resuelve el dx-tree-view). Las flechas,
  // Inicio y Fin los maneja registrarTeclado(). Con el foco, el rail muestra el tooltip.
  onKeyUp(): void {
    this.mostrarTooltipDelFoco();
  }

  /** Tooltip del rail con el mouse. */
  onPointerOver(evento: PointerEvent): void {
    if (!this.rail) {
      return;
    }
    const item = (evento.target as Element | null)?.closest('.dx-treeview-item');
    const nodo = item?.closest('.dx-treeview-node');
    if (!item || !nodo || esSeccion(nodo)) {
      return;
    }
    this.mostrarTooltip(item, nodo);
  }

  onPointerLeave(): void {
    this.tooltipVisible = false;
  }

  onFocusOut(): void {
    this.tooltipVisible = false;
  }

  /** El dx-tree-view no guarda el id en el DOM: se lo agrega cada nodo para el teclado y los e2e. */
  onItemRendered(evento: DxTreeViewTypes.ItemRenderedEvent): void {
    const item = evento.itemData as ItemMenu | undefined;
    const nodo = (evento.itemElement as unknown as HTMLElement | undefined)?.closest?.('.dx-treeview-node');
    if (item && nodo) {
      nodo.setAttribute('data-item-id', item.id);
      if (item.seccion) {
        nodo.classList.add('cc-nav-nodo-seccion');
      }
    }
  }

  private mostrarTooltipDelFoco(): void {
    if (!this.rail) {
      return;
    }
    const nodo = this.contenedor.nativeElement.querySelector('.dx-treeview-node.dx-state-focused');
    const item = nodo?.querySelector(':scope > .dx-treeview-item');
    if (nodo && item && !esSeccion(nodo)) {
      this.mostrarTooltip(item, nodo);
    }
  }

  /** En rail, el botón de rail muestra su acción y la versión (SPEC 13, V3). Con el foco, solo desde el teclado. */
  mostrarTooltipRail(boton: HTMLElement, conFoco = false): void {
    if (!this.rail || (conFoco && !boton.matches(':focus-visible'))) {
      return;
    }
    this.tooltipTarget = boton;
    this.tooltipTexto = this.textoExpandir;
    this.tooltipDetalle = this.version.corta;
    this.tooltipVisible = true;
  }

  private mostrarTooltip(item: Element, nodo: Element): void {
    const id = nodo.getAttribute('data-item-id');
    const texto = this.items.find((i) => i.id === id)?.text;
    if (!texto) {
      return;
    }
    this.tooltipTarget = item;
    this.tooltipTexto = texto;
    this.tooltipDetalle = '';
    this.tooltipVisible = true;
  }

  /**
   * Teclado (S4): las flechas del dx-tree-view no saltan los ítems deshabilitados, así que arriba, abajo, Inicio y
   * Fin se reemplazan por un recorrido de las pantallas (sin los títulos de sección).
   */
  private registrarTeclado(): void {
    const instancia = this.menu?.instance;
    if (!instancia) {
      return;
    }
    const opciones = instancia as unknown as { option(nombre: string, valor?: unknown): unknown };
    const mover = (hacia: 'arriba' | 'abajo' | 'primero' | 'ultimo') => (evento?: { preventDefault?: () => void }) => {
      evento?.preventDefault?.();
      const nodos = this.pantallas();
      if (!nodos.length) {
        return;
      }
      const actual = nodos.indexOf(opciones.option('focusedElement') as HTMLElement);
      let destino = 0;
      if (hacia === 'abajo') {
        destino = actual < 0 ? 0 : Math.min(actual + 1, nodos.length - 1);
      } else if (hacia === 'arriba') {
        destino = actual < 0 ? 0 : Math.max(actual - 1, 0);
      } else if (hacia === 'ultimo') {
        destino = nodos.length - 1;
      }
      opciones.option('focusedElement', nodos[destino]);
      nodos[destino].querySelector(':scope > .dx-treeview-item')?.scrollIntoView({ block: 'nearest' });
    };
    instancia.registerKeyHandler('upArrow', mover('arriba'));
    instancia.registerKeyHandler('downArrow', mover('abajo'));
    instancia.registerKeyHandler('home', mover('primero'));
    instancia.registerKeyHandler('end', mover('ultimo'));
  }

  /** Nodos de pantallas (sin los títulos de sección), en orden. */
  private pantallas(): HTMLElement[] {
    return Array.from(this.contenedor.nativeElement.querySelectorAll<HTMLElement>('.dx-treeview-node'))
      .filter((nodo) => !esSeccion(nodo));
  }

  private seleccionarRuta(): void {
    const instancia = this.menu?.instance;
    if (!instancia) {
      return;
    }
    const item = this.items.find((i) => i.path && i.path === this.rutaActual);
    if (item) {
      instancia.selectItem(item.id);
      // Al entrar con Tab, el foco arranca en la pantalla actual y no en un título de sección.
      const nodo = this.pantallas().find((n) => n.getAttribute('data-item-id') === item.id);
      if (nodo) {
        (instancia as unknown as { option(nombre: string, valor: unknown): void }).option('focusedElement', nodo);
      }
    } else {
      // Pantalla fuera del menú (Mi cuenta): sin selección ni foco guardado. Si no, el nodo de la pantalla anterior
      // conservaba .dx-state-focused y quedaba resaltado (una pastilla clara sobre el fondo).
      instancia.unselectAll();
      (instancia as unknown as { option(nombre: string, valor: unknown): void }).option('focusedElement', null);
    }
    this.ubicarIndicador();
  }

  /**
   * Indicador activo (M3): se mide el ítem seleccionado y la píldora se mueve con transform. Si la medición falla,
   * el ítem activo conserva su fondo estático (`.cc-sidebar:not(.cc-indicador-listo)`).
   */
  private ubicarIndicador(): void {
    cancelAnimationFrame(this.cuadro);
    this.cuadro = requestAnimationFrame(() => {
      if (this.destruido) {
        return;
      }
      const contenedor = this.contenedor.nativeElement;
      const pildora = this.indicador.nativeElement;
      const item = contenedor.querySelector<HTMLElement>('.dx-treeview-node.dx-state-selected > .dx-treeview-item');
      if (!item || !item.offsetHeight) {
        pildora.style.opacity = '0';
        return;
      }
      const caja = item.getBoundingClientRect();
      const base = contenedor.getBoundingClientRect();
      // Durante la cascada de entrada el nodo está corrido (cc-fade-up, translateY): se descuenta para ubicar la
      // píldora donde va a quedar el ítem, aunque la medición caiga en medio de la animación.
      const transformacion = item.parentElement ? getComputedStyle(item.parentElement).transform : 'none';
      const corrimiento = transformacion && transformacion !== 'none' ? new DOMMatrixReadOnly(transformacion).m42 : 0;
      const y = caja.top - base.top + contenedor.scrollTop - corrimiento;
      pildora.style.transform = `translateY(${Math.round(y)}px)`;
      pildora.style.height = `${Math.round(caja.height)}px`;
      pildora.style.opacity = '1';
      if (!this.indicadorListo) {
        // Primera ubicación sin animar; desde el cuadro siguiente, los cambios se deslizan.
        requestAnimationFrame(() => {
          this.zone.run(() => {
            this.indicadorListo = true;
            this.cdr.markForCheck();
          });
        });
      }
    });
  }

  private iniciarEntrada(): void {
    if (this.destruido) {
      return;
    }
    this.entrada = 'animando';
    this.cdr.markForCheck();
    this.temporizador = window.setTimeout(() => {
      this.entrada = 'lista';
      this.cdr.markForCheck();
      // Red de seguridad: con los ítems ya quietos, la píldora queda exactamente sobre el activo.
      this.ubicarIndicador();
    }, ENTRADA_MS);
  }
}

@NgModule({
  imports: [CommonModule, RouterModule, DxTreeViewModule, DxTooltipModule, LogoModule, SpotlightModule, SelectorClienteModule],
  declarations: [SideNavigationMenuComponent],
  exports: [SideNavigationMenuComponent],
})
export class SideNavigationMenuModule { }
