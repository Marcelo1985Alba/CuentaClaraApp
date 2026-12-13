import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnChanges, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxPopupComponent, DxPopupModule } from 'devextreme-angular/ui/popup';
import { DxTextAreaModule } from 'devextreme-angular/ui/text-area';
import { DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import { IRoleDTO } from 'src/app/core/models/role/role-dto';
import { IRolResumen } from 'src/app/core/models/user/user-dto';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { cerrarConEscape } from 'src/app/core/avisos/cerrar-con-escape';
import { RolesService } from 'src/app/pages/admin-roles-list/roles.service';
import { BotonEstadoModule, EstadoBoton } from '../../utils/boton-estado/boton-estado.component';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { enfocarPrimerInvalido } from 'src/app/core/avisos/validacion';

/** Clase del wrapper del popup: la usa el Morph (`MorphService.toPopup`) para encontrar su contenido. */
export const CLASE_ROL_POPUP = 'cc-rol-popup';

/** Lo que la lista necesita después de guardar: el rol como quedó y si es nuevo. */
export interface RolGuardado {
  rol: IRoleDTO;
  creado: boolean;
}

/** Largo máximo del nombre de un rol (Identity: nvarchar(256)). */
const LARGO_NOMBRE = 256;

/**
 * Alta y edición de un rol (SPEC 07, R1). Reemplaza al formulario de rol de la plantilla. Se abre con Morph
 * desde la tarjeta o desde "Agregar rol" (la página llama a `MorphService.toPopup` con `popup.instance`).
 *
 * - En `Admin` y `Cliente` (roles del sistema) el nombre es de solo lectura; la descripción siempre se edita.
 * - Los 409 de la API van en línea con `role="alert"` ("Ya existe un rol con ese nombre." y el de los roles del
 *   sistema, con su texto traducido; cualquier otro, el mensaje de la API).
 * - "Guardar" / "Crear rol" con `cc-boton-estado`: al terminar bien queda en `exito` y el popup se cierra cuando el
 *   botón vuelve a `inicial` (1,2 s). Los avisos y el destello de la tarjeta los hace la página con `guardado`.
 * - `cerrado` avisa que el popup terminó de ocultarse: la página devuelve el foco a quien lo abrió.
 * Estilos en theme/styles/_admin.scss.
 */
@Component({
  selector: 'rol-popup',
  templateUrl: './rol-popup.component.html',
})
export class RolPopupComponent implements OnChanges {
  @ViewChild(DxPopupComponent, { static: true }) popup!: DxPopupComponent;

  @ViewChild(DxValidationGroupComponent) grupo?: DxValidationGroupComponent;

  @ViewChild('formulario') formulario?: ElementRef<HTMLElement>;

  @Input() visible = false;

  /** El rol a editar; `null` para el alta. */
  @Input() rol: IRolResumen | null = null;

  @Output() visibleChange = new EventEmitter<boolean>();

  @Output() guardado = new EventEmitter<RolGuardado>();

  @Output() cerrado = new EventEmitter<void>();

  readonly claseWrapper = CLASE_ROL_POPUP;

  readonly largoNombre = LARGO_NOMBRE;

  readonly textos = {
    nuevo: $localize`Nuevo rol`,
    editar: $localize`Editar rol`,
    crear: $localize`Crear rol`,
    guardar: $localize`Guardar`,
  };

  nombre = '';

  descripcion = '';

  estado: EstadoBoton = 'inicial';

  error: string | null = null;

  /** Cambia para volver a crear el formulario (editores y validación limpios) en cada apertura. */
  claveFormulario = 0;

  /** Quita el listener de Esc al ocultarse el popup. */
  private quitarEscape: (() => void) | null = null;

  constructor(private roles: RolesService, private analytics: AnalyticsService) { }

  get titulo(): string {
    return this.rol ? this.textos.editar : this.textos.nuevo;
  }

  get delSistema(): boolean {
    return !!this.rol?.delSistema;
  }

  get ocupado(): boolean {
    return this.estado !== 'inicial';
  }

  /** Ancho del popup: 480 px, o el ancho de la pantalla menos 32 px. */
  ancho = (): number => Math.min(480, window.innerWidth - 32);

  ngOnChanges(changes: SimpleChanges): void {
    const abriendo = !!changes['visible'] && this.visible && !changes['visible'].previousValue;
    if (abriendo || (changes['rol'] && this.visible && this.estado === 'inicial')) {
      this.preparar();
    }
  }

  alCambiarVisible(visible: boolean): void {
    if (visible === this.visible) {
      return;
    }
    this.visible = visible;
    this.visibleChange.emit(visible);
  }

  cerrar(): void {
    this.alCambiarVisible(false);
  }

  /**
   * Al terminar de mostrarse: el foco va al primer campo editable y Esc cierra desde cualquier campo (si no guarda).
   * Con el Morph (`MorphService.toPopup`), `onShown` llega en la misma detección de cambios que abre el popup:
   * - `formulario` todavía no está actualizado (en la primera apertura era `undefined`: ni foco ni Esc), así que el
   *   formulario sale del contenido del popup;
   * - `preparar()` vuelve a crear los campos (`claveFormulario`), así que el foco espera un cuadro (si no, caía en un
   *   campo que se quitaba y terminaba en `<body>`, donde Esc no cierra).
   */
  alMostrar(e?: { component?: { content(): unknown } }): void {
    const contenido = e?.component?.content();
    const formulario = (contenido instanceof HTMLElement ? contenido.querySelector<HTMLElement>('.cc-rol-form') : null)
      ?? this.formulario?.nativeElement;
    this.quitarEscape?.();
    this.quitarEscape = cerrarConEscape(formulario, () => this.cerrar(), () => !this.ocupado);
    requestAnimationFrame(() => {
      if (this.visible) {
        formulario?.querySelector<HTMLElement>('.dx-texteditor-input:not([readonly])')?.focus();
      }
    });
  }

  alOcultar(): void {
    this.quitarEscape?.();
    this.cerrado.emit();
  }

  /** El botón volvió a `inicial` después del éxito: se cierra el popup. */
  alTerminarGuardado(estado: EstadoBoton): void {
    this.estado = estado;
    if (estado === 'inicial' && this.visible) {
      this.cerrar();
    }
  }

  guardar(): void {
    if (this.ocupado) {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      this.analytics.trackValidation('role', resultado.brokenRules);
      // El foco va al primer campo inválido (SPEC 13, M4).
      enfocarPrimerInvalido(resultado);
      return;
    }
    const rol = this.rol;
    const datos: IRoleDTO = {
      id: rol?.id ?? '',
      name: rol?.delSistema ? rol.name : this.nombre.trim(),
      description: this.descripcion.trim(),
    };
    this.error = null;
    this.estado = 'cargando';
    const pedido = rol ? this.roles.actualizar(rol.id, datos) : this.roles.crear(datos);
    pedido.subscribe({
      next: (respuesta) => {
        if (!rol) {
          this.analytics.track('role_create', { result: 'ok' });
        }
        this.estado = 'exito';
        this.guardado.emit({ rol: { ...datos, ...(respuesta?.data ?? {}) }, creado: !rol });
      },
      error: (error) => {
        if (!rol) {
          this.analytics.track('role_create', { result: 'error' });
        }
        this.estado = 'inicial';
        this.error = this.mensajeError(error, !rol);
      },
    });
  }

  private preparar(): void {
    this.claveFormulario += 1;
    this.estado = 'inicial';
    this.error = null;
    this.nombre = this.rol?.name ?? '';
    this.descripcion = this.rol?.description ?? '';
  }

  /** Los 409 que el front conoce van con su texto traducido; el resto, el mensaje de la API o uno genérico. */
  private mensajeError(error: unknown, alta: boolean): string {
    const generico = alta ? $localize`No se pudo crear el rol.` : $localize`No se pudieron guardar los cambios del rol.`;
    if (!(error instanceof HttpErrorResponse)) {
      return generico;
    }
    const mensaje = mensajeApi(error) ?? '';
    const conocidos: Record<string, string> = {
      'Ya existe un rol con ese nombre.': $localize`Ya existe un rol con ese nombre.`,
      'Admin y Cliente son roles del sistema: no se pueden borrar ni renombrar.':
        $localize`Admin y Cliente son roles del sistema: no se pueden borrar ni renombrar.`,
    };
    if (error.status === 409) {
      return conocidos[mensaje] ?? (mensaje || $localize`Ya existe un rol con ese nombre.`);
    }
    if (error.status === 404) {
      return $localize`El rol ya no existe. Actualizá la lista.`;
    }
    if (error.status === 0) {
      return $localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`;
    }
    if (error.status >= 500) {
      return $localize`El servidor tuvo un problema. Intentá de nuevo en unos minutos.`;
    }
    return mensaje || generico;
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxPopupModule,
    DxTextAreaModule,
    DxTextBoxModule,
    DxValidatorModule,
    DxValidationGroupModule,
    BotonEstadoModule,
  ],
  declarations: [RolPopupComponent],
  exports: [RolPopupComponent],
})
export class RolPopupModule { }
