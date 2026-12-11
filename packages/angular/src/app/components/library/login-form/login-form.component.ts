import { CommonModule } from '@angular/common';
import { Component, NgModule, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';

import { DxFormComponent, DxFormModule, DxFormTypes } from 'devextreme-angular/ui/form';
import { DxButtonModule, DxButtonTypes } from 'devextreme-angular/ui/button';
import { DxCheckBoxModule } from 'devextreme-angular/ui/check-box';
import { LoginService } from 'src/app/shared/services/login.service';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { httpFailureReason } from 'src/app/core/analytics/analytics-events';
import { mostrarSplash, ocultarSplash } from 'src/app/core/brand/splash';
import { ANILLO } from 'src/app/components/utils/logo/logo-paths';
import { ERROR_CLIENTE_SUSPENDIDO, ERROR_SIN_CLIENTE, MotivoSesionCortada } from 'src/app/core/clientes/cliente';

/** inicial → cargando → exito (y vuelta a inicial si falla). */
export type EstadoLogin = 'inicial' | 'cargando' | 'exito';

/**
 * Tipos de error del login (SPEC 05, F5), según el status de la respuesta. `empresa` (SPEC 09, F5): la empresa del
 * usuario está suspendida o el usuario no tiene empresa (403 del login, o la sesión cortada por el interceptor).
 */
export type ErrorLogin = 'credenciales' | 'sin-conexion' | 'servidor' | 'otro' | 'empresa' | null;

/** Los mensajes de la API van siempre en español: en los otros idiomas se usa el texto traducido por código. */
function idiomaEspanol(): boolean {
  return ($localize.locale || 'es').toLowerCase().startsWith('es');
}

interface DatosLogin {
  userName: string;
  password: string;
  rememberMe: boolean;
}

// El ojo muestra la acción: sin barra cuando la contraseña está oculta, con la barra (trazada) cuando está visible.
const OJO_SVG = `
  <svg class="login-ojo-svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"></path>
    <circle cx="12" cy="12" r="3"></circle>
    <path class="ojo-barra" d="M4 4l16 16"></path>
  </svg>`;

function movimientoReducido(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

@Component({
  selector: 'app-login-form',
  templateUrl: './login-form.component.html',
  styleUrls: ['./login-form.component.scss'],
})
export class LoginFormComponent implements OnInit, OnDestroy {
  @Input() resetLink = '/auth/reset-password';

  @ViewChild('formComponent', { static: false }) formComponent?: DxFormComponent;

  formData: DatosLogin = { userName: '', password: '', rememberMe: false };

  estado: EstadoLogin = 'inicial';

  error: ErrorLogin = null;

  sacudir = false;

  rememberMeText = $localize`Recordarme`;

  /** La C de la marca como anillo (logo-paths.ts): el indicador de carga del botón. */
  readonly anillo = ANILLO;

  /** Los dos arcos que, superpuestos, forman la C (ver .login-anillo en theme/styles/_auth.scss). */
  readonly arcos = ['a', 'b'];

  /** Caja del anillo completo (con el trazo): el anillo de 22 px mide su diámetro exterior. */
  readonly anilloViewBox = [
    ANILLO.cx - ANILLO.radio - ANILLO.trazo / 2,
    ANILLO.cy - ANILLO.radio - ANILLO.trazo / 2,
    ANILLO.radio * 2 + ANILLO.trazo,
    ANILLO.radio * 2 + ANILLO.trazo,
  ].join(' ');

  // valueChangeEvent 'input': formData se actualiza al tipear, así el mensaje de error se va mientras se escribe.
  // Con el default ('change') se iba recién en el blur del clic en "Iniciar sesión": el botón subía y el clic se perdía.
  readonly usuarioEditorOptions = {
    stylingMode: 'outlined',
    valueChangeEvent: 'input',
    inputAttr: { autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' },
  };

  readonly passwordEditorOptions = {
    stylingMode: 'outlined',
    valueChangeEvent: 'input',
    mode: 'password',
    inputAttr: { autocomplete: 'current-password' },
    buttons: [{
      name: 'ojo',
      location: 'after',
      options: {
        stylingMode: 'text',
        focusStateEnabled: true,
        tabIndex: 0,
        elementAttr: this.atributosOjo(false),
        template: (_datos: unknown, contenedor: HTMLElement) => {
          contenedor.innerHTML = OJO_SVG;
        },
        onClick: () => this.alternarContrasena(),
      },
    }],
  };

  private contrasenaVisible = false;

  private focoInicialHecho = false;

  /** Mientras se vacía la contraseña tras un 401, el cambio de datos no debe borrar el mensaje de error. */
  private limpiandoContrasena = false;

  private readonly mensajes: Record<Exclude<ErrorLogin, null | 'empresa'>, string> = {
    credenciales: $localize`Usuario o contraseña incorrectos.`,
    'sin-conexion': $localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`,
    servidor: $localize`El servidor tuvo un problema. Intentá de nuevo en unos minutos.`,
    otro: $localize`No se pudo iniciar sesión. Intentá de nuevo.`,
  };

  /** Mensajes por motivo (SPEC 09, F5): la sesión cortada (`?motivo=`) o el 403 del login fuera del español. */
  private readonly mensajesEmpresa: Record<MotivoSesionCortada, string> = {
    [ERROR_CLIENTE_SUSPENDIDO]: $localize`La cuenta de tu empresa está suspendida. Comunicate con CuentaClara.`,
    [ERROR_SIN_CLIENTE]: $localize`Tu usuario no tiene una empresa asignada. Comunicate con CuentaClara.`,
  };

  /** Texto del error `empresa`: el de la API (con el nombre de la empresa) o el del motivo. */
  private mensajeEmpresa = '';

  private readonly subs = new Subscription();

  constructor(
    private loginService: LoginService,
    private router: Router,
    private route: ActivatedRoute,
    private analytics: AnalyticsService,
  ) { }

  get mensajeError(): string {
    if (!this.error) {
      return '';
    }
    return this.error === 'empresa' ? this.mensajeEmpresa : this.mensajes[this.error];
  }

  /** `?motivo=cliente-suspendido|sin-cliente`: el interceptor cortó la sesión por la empresa (SPEC 09, F5). */
  ngOnInit(): void {
    this.subs.add(this.route.queryParamMap.subscribe((params) => {
      const motivo = params.get('motivo');
      if (motivo === ERROR_CLIENTE_SUSPENDIDO || motivo === ERROR_SIN_CLIENTE) {
        this.mensajeEmpresa = this.mensajesEmpresa[motivo];
        this.error = 'empresa';
      }
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  async onSubmit(e: Event): Promise<void> {
    e.preventDefault();
    if (this.estado !== 'inicial') {
      return;
    }
    const { userName, password, rememberMe } = this.formData;
    this.error = null;
    this.estado = 'cargando';
    this.analytics.track('login_attempt');

    try {
      const respuesta = await this.loginService.logIn(userName, password, rememberMe);
      if (!respuesta?.success) {
        this.analytics.track('login_error', { reason: 'invalid_credentials' });
        this.mostrarError('credenciales');
        return;
      }
      this.analytics.track('login_success');
      this.estado = 'exito';
      await this.entrar();
    } catch (respuestaError) {
      const status: number = (respuestaError as { status?: number })?.status ?? 0;
      this.analytics.track('login_error', { reason: httpFailureReason(status) });
      if (status === 403 && this.prepararErrorEmpresa(respuestaError)) {
        this.mostrarError('empresa');
        return;
      }
      this.mostrarError(this.tipoDeError(status));
    }
  }

  // El botón valida el formulario antes del submit: si falla, se registra qué campos (nunca sus valores) y el foco
  // va al primer campo inválido, que muestra su mensaje al enfocarse.
  onSignInClick = (e: DxButtonTypes.ClickEvent) => {
    const result = e.validationGroup?.validate();
    if (result && !result.isValid) {
      this.analytics.trackValidation('login', result.brokenRules);
      setTimeout(() => {
        const formulario = this.formComponent?.instance.element() as HTMLElement | undefined;
        formulario?.querySelector<HTMLInputElement>('.dx-invalid .dx-texteditor-input')?.focus();
      });
    }
  };

  /** Foco inicial en "Usuario" con mouse (quien entra a diario no necesita el clic); en táctil no abre el teclado. */
  onFormularioListo(e: DxFormTypes.ContentReadyEvent): void {
    if (this.focoInicialHecho) {
      return;
    }
    this.focoInicialHecho = true;
    const conMouse = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;
    if (conMouse) {
      setTimeout(() => {
        if (document.activeElement === document.body) {
          e.component.getEditor('userName')?.focus();
        }
      });
    }
  }

  /** Al editar cualquier campo después de un error, el mensaje desaparece. */
  onCampoCambiado(_e: DxFormTypes.FieldDataChangedEvent): void {
    if (this.error && !this.limpiandoContrasena) {
      this.error = null;
    }
  }

  onAnimationEnd(e: AnimationEvent): void {
    if (e.animationName === 'cc-sacudida') {
      this.sacudir = false;
    }
  }

  /**
   * Login → app ("la cuenta que cierra"): la pantalla de carga se abre desde el anillo del botón, se navega por
   * debajo y, cuando la app ya está, el anillo frena en la C y se traza el tilde. Si la navegación no llega, se
   * funde sin check. Con movimiento reducido no hay pantalla: se navega directo.
   */
  private async entrar(): Promise<void> {
    let navego = false;
    try {
      const formulario = this.formComponent?.instance.element() as HTMLElement | undefined;
      await mostrarSplash(formulario?.querySelector<HTMLElement>('.login-anillo'));
      navego = (await this.router.navigate(['/'])) === true;
    } finally {
      void ocultarSplash({ listo: navego });
    }
  }

  /**
   * 403 del login por la empresa (SPEC 09, F5): `errors` trae `cliente-suspendido` o `sin-cliente` y `message` el
   * texto en español con el nombre de la empresa. Devuelve si era uno de esos.
   */
  private prepararErrorEmpresa(error: unknown): boolean {
    const cuerpo = error instanceof HttpErrorResponse ? error.error as { message?: unknown; errors?: unknown } | null : null;
    const codigos = Array.isArray(cuerpo?.errors) ? cuerpo.errors : [];
    const motivo = ([ERROR_CLIENTE_SUSPENDIDO, ERROR_SIN_CLIENTE] as MotivoSesionCortada[]).find((c) => codigos.includes(c));
    if (!motivo) {
      return false;
    }
    const mensaje = typeof cuerpo?.message === 'string' ? cuerpo.message.trim() : '';
    this.mensajeEmpresa = mensaje && idiomaEspanol() ? mensaje : this.mensajesEmpresa[motivo];
    return true;
  }

  private tipoDeError(status: number): Exclude<ErrorLogin, null> {
    if (status === 401) {
      return 'credenciales';
    }
    if (status === 0) {
      return 'sin-conexion';
    }
    return status >= 500 ? 'servidor' : 'otro';
  }

  private mostrarError(tipo: Exclude<ErrorLogin, null>): void {
    this.estado = 'inicial';
    this.error = tipo;
    // La sacudida se reinicia aunque ya hubiera una en curso (sin ella con reduced motion).
    this.sacudir = false;
    if (!movimientoReducido()) {
      requestAnimationFrame(() => {
        this.sacudir = true;
      });
    }
    // dx-form deja de ser de solo lectura en el próximo ciclo: recién ahí se puede vaciar y enfocar la contraseña.
    setTimeout(() => this.despuesDelError(tipo));
  }

  private despuesDelError(tipo: Exclude<ErrorLogin, null>): void {
    const editor = this.formComponent?.instance.getEditor('password');
    if (!editor) {
      return;
    }
    if (tipo === 'credenciales') {
      this.limpiandoContrasena = true;
      this.formComponent!.instance.updateData('password', '');
      editor.option('value', '');
      // Vaciarla no es un error de validación: el mensaje de arriba ya explica qué pasó.
      editor.option({ isValid: true, validationStatus: 'valid' });
      this.limpiandoContrasena = false;
      editor.focus();
    }
  }

  private alternarContrasena(): void {
    this.contrasenaVisible = !this.contrasenaVisible;
    const editor = this.formComponent?.instance.getEditor('password');
    if (!editor) {
      return;
    }
    editor.option('mode', this.contrasenaVisible ? 'text' : 'password');
    const boton = (editor as unknown as { getButton(nombre: string): { option(nombre: string, valor: unknown): void } | undefined })
      .getButton('ojo');
    boton?.option('elementAttr', this.atributosOjo(this.contrasenaVisible));
  }

  private atributosOjo(visible: boolean): Record<string, string> {
    return {
      class: visible ? 'login-ojo login-ojo-visible' : 'login-ojo',
      'aria-label': visible ? $localize`Ocultar contraseña` : $localize`Mostrar contraseña`,
      'aria-pressed': visible ? 'true' : 'false',
    };
  }
}

@NgModule({
  imports: [
    CommonModule,
    RouterModule,
    DxFormModule,
    DxButtonModule,
    DxCheckBoxModule,
  ],
  declarations: [LoginFormComponent],
  exports: [LoginFormComponent],
})
export class LoginFormModule { }
