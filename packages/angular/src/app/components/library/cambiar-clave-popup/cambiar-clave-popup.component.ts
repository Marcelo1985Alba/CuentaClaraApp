import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnChanges, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxPopupModule } from 'devextreme-angular/ui/popup';
import { DxTextBoxComponent, DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import type { TextEditorButton } from 'devextreme/common';
import { ClavesService } from 'src/app/core/auth/claves.service';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { avisar } from 'src/app/core/avisos/avisos';
import { cerrarConEscape } from 'src/app/core/avisos/cerrar-con-escape';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { BotonEstadoModule, EstadoBoton } from '../../utils/boton-estado/boton-estado.component';
import { ReglaClave, reglasClave } from '../usuario-panel/clave';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { enfocarPrimerInvalido } from 'src/app/core/avisos/validacion';

/** Clase del wrapper del popup (estilos en theme/styles/_admin.scss y selector de los e2e). */
export const CLASE_CLAVE_POPUP = 'cc-clave-popup';

type CampoClave = 'actual' | 'nueva' | 'repetida';

/** Mensaje de la API para la contraseña actual incorrecta (400). */
const CLAVE_ACTUAL_INCORRECTA = 'La contraseña actual no es correcta.';

/**
 * Cambiar mi contraseña (SPEC 09, K1). Lo abre "Cambiar contraseña" del menú de usuario del toolbar, para todos los
 * usuarios.
 *
 * - Contraseña actual, nueva y repetición, cada una con el ojo del login (`aria-pressed`).
 * - Las 5 reglas de Identity a la vista, que se tildan mientras se escribe la nueva (las mismas del alta de usuarios).
 * - `POST /api/Users/me/clave`: los errores van en el popup con `role="alert"` ("La contraseña actual no es
 *   correcta." o los errores de Identity en español). Al terminar bien avisa con `avisar()` y se cierra cuando el
 *   botón vuelve a `inicial`. Las sesiones abiertas siguen abiertas.
 * - `cerrado` avisa que el popup terminó de ocultarse: quien lo abrió devuelve el foco.
 */
@Component({
  selector: 'cambiar-clave-popup',
  templateUrl: './cambiar-clave-popup.component.html',
})
export class CambiarClavePopupComponent implements OnChanges {
  @ViewChild(DxValidationGroupComponent) grupo?: DxValidationGroupComponent;

  @ViewChild('formulario') formulario?: ElementRef<HTMLElement>;

  @ViewChild('editorActual') editorActual?: DxTextBoxComponent;

  @ViewChild('editorNueva') editorNueva?: DxTextBoxComponent;

  @ViewChild('editorRepetida') editorRepetida?: DxTextBoxComponent;

  @Input() visible = false;

  @Output() visibleChange = new EventEmitter<boolean>();

  @Output() cerrado = new EventEmitter<void>();

  readonly claseWrapper = CLASE_CLAVE_POPUP;

  readonly reglas: ReglaClave[] = reglasClave();

  readonly textos = {
    titulo: $localize`Cambiar contraseña`,
    guardar: $localize`Cambiar contraseña`,
    cumplida: $localize`Cumplida`,
    pendiente: $localize`Pendiente`,
  };

  readonly botones: Record<CampoClave, TextEditorButton[]> = {
    actual: this.botonesOjo('actual'),
    nueva: this.botonesOjo('nueva'),
    repetida: this.botonesOjo('repetida'),
  };

  claveActual = '';

  claveNueva = '';

  claveRepetida = '';

  visibles: Record<CampoClave, boolean> = { actual: false, nueva: false, repetida: false };

  estado: EstadoBoton = 'inicial';

  /** Mensajes de error del último intento, en líneas. */
  error: string[] | null = null;

  /** Cambia para volver a crear el formulario (editores y validación limpios) en cada apertura. */
  claveFormulario = 0;

  /** Quita el listener de Esc al ocultarse el popup. */
  private quitarEscape: (() => void) | null = null;

  constructor(private claves: ClavesService, private analytics: AnalyticsService) { }

  get ocupado(): boolean {
    return this.estado !== 'inicial';
  }

  /** Ancho del popup: 480 px, o el ancho de la pantalla menos 32 px. */
  ancho = (): number => Math.min(480, window.innerWidth - 32);

  /** La nueva cumple las 5 reglas. */
  validarNueva = (e: { value?: string }): boolean => this.reglas.every((regla) => regla.cumple(e.value ?? ''));

  /** La repetición coincide con la nueva. */
  claveAComparar = (): string => this.claveNueva;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible && !changes['visible'].previousValue) {
      this.preparar();
    }
  }

  cumple(regla: ReglaClave): boolean {
    return regla.cumple(this.claveNueva ?? '');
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

  /** Al terminar de mostrarse: el foco va a la contraseña actual y Esc cierra desde cualquier campo (si no guarda). */
  alMostrar(): void {
    const formulario = this.formulario?.nativeElement;
    formulario?.querySelector<HTMLInputElement>('.dx-texteditor-input')?.focus();
    this.quitarEscape?.();
    this.quitarEscape = cerrarConEscape(formulario, () => this.cerrar(), () => !this.ocupado);
  }

  alOcultar(): void {
    this.quitarEscape?.();
    this.claveActual = '';
    this.claveNueva = '';
    this.claveRepetida = '';
    this.cerrado.emit();
  }

  /** El botón volvió a `inicial` después del éxito: se cierra el popup. */
  alTerminar(estado: EstadoBoton): void {
    this.estado = estado;
    if (estado === 'inicial' && this.visible && !this.error) {
      this.cerrar();
    }
  }

  guardar(): void {
    if (this.ocupado) {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      this.analytics.trackValidation('clave', resultado.brokenRules);
      // El foco va al primer campo inválido (SPEC 13, M4).
      enfocarPrimerInvalido(resultado);
      return;
    }
    this.error = null;
    this.estado = 'cargando';
    this.claves.cambiarMia(this.claveActual, this.claveNueva).subscribe({
      next: () => {
        this.estado = 'exito';
        avisar($localize`Contraseña cambiada.`, 'exito');
      },
      error: (error) => {
        this.estado = 'inicial';
        this.error = this.mensajesError(error);
        if (this.error[0] === this.textoClaveIncorrecta()) {
          // La actual es la que está mal: se vacía y recibe el foco.
          this.claveActual = '';
          setTimeout(() => this.editorActual?.instance.focus());
        }
      },
    });
  }

  private preparar(): void {
    this.claveFormulario += 1;
    this.estado = 'inicial';
    this.error = null;
    this.claveActual = '';
    this.claveNueva = '';
    this.claveRepetida = '';
    this.visibles = { actual: false, nueva: false, repetida: false };
  }

  private textoClaveIncorrecta(): string {
    return $localize`La contraseña actual no es correcta.`;
  }

  /** 400 con la actual incorrecta (traducido) o con los errores de Identity; el resto, por status. */
  private mensajesError(error: unknown): string[] {
    const generico = $localize`No se pudo cambiar la contraseña.`;
    if (!(error instanceof HttpErrorResponse)) {
      return [generico];
    }
    const cuerpo = error.error as { message?: unknown; errors?: unknown } | null;
    const mensaje = typeof cuerpo?.message === 'string' ? cuerpo.message.trim() : '';
    const errores = Array.isArray(cuerpo?.errors)
      ? cuerpo.errors.filter((e): e is string => typeof e === 'string' && !!e.trim())
      : [];
    if (error.status === 400) {
      if (mensaje === CLAVE_ACTUAL_INCORRECTA || errores.includes(CLAVE_ACTUAL_INCORRECTA)) {
        return [this.textoClaveIncorrecta()];
      }
      return errores.length ? errores : [mensajeApi(error) ?? generico];
    }
    if (error.status === 0) {
      return [$localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`];
    }
    if (error.status >= 500) {
      return [$localize`El servidor tuvo un problema. Intentá de nuevo en unos minutos.`];
    }
    return [mensajeApi(error) ?? generico];
  }

  private botonesOjo(campo: CampoClave): TextEditorButton[] {
    return [{
      name: 'ver-clave',
      location: 'after',
      options: {
        stylingMode: 'text',
        icon: 'eyeopen',
        focusStateEnabled: true,
        tabIndex: 0,
        elementAttr: this.atributosOjo(false),
        onClick: () => this.alternar(campo),
      },
    }];
  }

  private alternar(campo: CampoClave): void {
    const visible = !this.visibles[campo];
    this.visibles = { ...this.visibles, [campo]: visible };
    const editor = { actual: this.editorActual, nueva: this.editorNueva, repetida: this.editorRepetida }[campo];
    const boton = (editor?.instance as unknown as {
      getButton?(nombre: string): { option(nombre: string, valor: unknown): void } | undefined;
    } | undefined)?.getButton?.('ver-clave');
    boton?.option('icon', visible ? 'eyeclose' : 'eyeopen');
    boton?.option('elementAttr', this.atributosOjo(visible));
  }

  private atributosOjo(visible: boolean): Record<string, string> {
    return {
      class: 'cc-clave-ojo',
      'aria-label': visible ? $localize`Ocultar contraseña` : $localize`Mostrar contraseña`,
      'aria-pressed': visible ? 'true' : 'false',
    };
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxPopupModule,
    DxTextBoxModule,
    DxValidatorModule,
    DxValidationGroupModule,
    BotonEstadoModule,
  ],
  declarations: [CambiarClavePopupComponent],
  exports: [CambiarClavePopupComponent],
})
export class CambiarClavePopupModule { }
