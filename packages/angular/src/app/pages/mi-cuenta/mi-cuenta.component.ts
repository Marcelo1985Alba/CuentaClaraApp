import {
  Component, ElementRef, NgModule, OnDestroy, OnInit, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DxButtonComponent, DxButtonModule } from 'devextreme-angular/ui/button';
import { DxCheckBoxModule, DxCheckBoxTypes } from 'devextreme-angular/ui/check-box';
import { DxSwitchComponent, DxSwitchModule, DxSwitchTypes } from 'devextreme-angular/ui/switch';
import { DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { esAdmin, nombreRol } from 'src/app/core/auth/roles';
import { IActualizarPerfilDto, IUserDto } from 'src/app/core/models/user/user-dto';
import { etiquetaRol } from 'src/app/core/models/user/usuarios';
import { accionReintentar, avisar } from 'src/app/core/avisos/avisos';
import { avisoDeError, mensajeError } from 'src/app/core/avisos/mensaje-error';
import { PushService } from 'src/app/core/notificaciones/push.service';
import {
  IPreferenciasNotificacion, TIPO_SIEMPRE_AVISADO, TipoNotificacion,
} from 'src/app/core/notificaciones/notificaciones.models';
import { nombreTipoNotificacion } from 'src/app/core/notificaciones/textos-notificacion';
import { InstalacionService, esIos, esSafariIos } from 'src/app/core/pwa/instalacion';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { BotonEstadoModule, EstadoBoton } from 'src/app/components/utils/boton-estado/boton-estado.component';
import { FormPhotoComponent, FormPhotoModule } from 'src/app/components/utils/form-photo/form-photo.component';
import { CambiarClavePopupModule } from 'src/app/components/library/cambiar-clave-popup/cambiar-clave-popup.component';
import { AparienciaAjustesModule } from 'src/app/components/library/apariencia-ajustes/apariencia-ajustes.component';
import { SECCION_APARIENCIA } from 'src/app/components/library/theme-switcher/theme-switcher.component';
import { prefersReducedMotion } from 'src/app/core/motion/reduced-motion';
import { versionCompleta } from 'src/app/core/version/version';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { enfocarPrimerInvalido } from 'src/app/core/avisos/validacion';

/** Tipos que le llegan a un usuario de un cliente (M2). */
const TIPOS_CLIENTE: readonly TipoNotificacion[] = ['LiquidacionNueva', 'LiquidacionBorrada', 'ClienteReactivado', 'Anuncio'];

/** Tipos que le llegan a un administrador (M2). */
const TIPOS_ADMIN: readonly TipoNotificacion[] = ['ConceptosSinClasificar'];

/** Qué muestra la tarjeta App (M2). */
type EstadoApp = 'instalada' | 'instalable' | 'safari-ios' | 'menu';

/**
 * Mi cuenta (SPEC 11, M1–M2): cualquier usuario ve y corrige sus datos, cambia la contraseña, elige qué avisos recibe
 * como push y puede instalar la app. Cuatro tarjetas en una columna de 720 px como máximo.
 *
 * 1. Perfil: foto, nombre, apellido y teléfono (`PUT /api/Users/me`); usuario, email, empresa y roles solo se ven. Al
 *    guardar, `SesionService` actualiza el avatar y el nombre del toolbar.
 * 2. Seguridad: "Cambiar contraseña" abre `cambiar-clave-popup`.
 * 3. Notificaciones: el switch del push de este dispositivo (o el motivo por el que no se puede) y, por tipo, si llega
 *    como push (`PUT preferencias` en cada cambio). `ClaveCambiada` siempre llega.
 * 4. App: instalar, o cómo hacerlo en este navegador.
 * Estilos en theme/styles/_notificaciones.scss.
 */
@Component({
  selector: 'app-mi-cuenta',
  templateUrl: './mi-cuenta.component.html',
  styleUrl: './mi-cuenta.component.scss',
})
export class MiCuentaComponent implements OnInit, OnDestroy {
  @ViewChild(DxValidationGroupComponent) grupo?: DxValidationGroupComponent;

  @ViewChild(FormPhotoComponent, { read: ElementRef }) foto?: ElementRef<HTMLElement>;

  @ViewChild('botonClave') botonClave?: DxButtonComponent;

  @ViewChild('seccionApariencia') seccionApariencia?: ElementRef<HTMLElement>;

  @ViewChild('botonCambiarFoto', { read: ElementRef }) botonCambiarFoto?: ElementRef<HTMLElement>;

  @ViewChild('switchPush') switchPush?: DxSwitchComponent;

  readonly textos = {
    guardar: $localize`Guardar`,
  };

  readonly siempreAvisado = TIPO_SIEMPRE_AVISADO;

  /** Teléfono: dígitos, espacios, +, - y paréntesis (el largo lo controla otra regla). */
  readonly patronTelefono = /^[0-9 +()-]*$/;

  /** "Versión 1.13.0 · 7241d84 · compilada el 13/12/2026" (SPEC 13, V4). */
  readonly version = versionCompleta();

  usuario: IUserDto | null = null;

  perfil: IActualizarPerfilDto = {
    firstName: '', lastName: '', phoneNumber: '', imageUrl: null,
  };

  estadoGuardar: EstadoBoton = 'inicial';

  errorPerfil: string | null = null;

  /** Cambia para volver a crear el formulario (editores y validación limpios). */
  claveFormulario = 0;

  /** Cambia para volver a crear `form-photo` al quitar la foto. */
  claveFoto = 0;

  cambiandoClave = false;

  tipos: TipoNotificacion[] = [];

  preferencias: IPreferenciasNotificacion | null = null;

  cargandoPreferencias = true;

  errorPreferencias = false;

  guardandoTipos = false;

  pushActivo = false;

  procesandoPush = false;

  /** Botones con estado (SPEC 13, B2): "Enviar una de prueba" y "Cambiar foto" (mientras sube). */
  estadoPrueba: EstadoBoton = 'inicial';

  estadoFoto: EstadoBoton = 'inicial';

  /** El navegador bloqueó las notificaciones (también si se bloquea al pedir el permiso). */
  pushBloqueado = false;

  instalable = false;

  /** El perfil como está guardado: "Guardar" se habilita recién cuando el formulario difiere. */
  private original: IActualizarPerfilDto = {
    firstName: '', lastName: '', phoneNumber: '', imageUrl: null,
  };

  /** Lo último que confirmó el servidor de los tipos silenciados: a eso se vuelve si falla un guardado (S11-E1). */
  private silenciadasConfirmadas: TipoNotificacion[] | null = null;

  /** Hubo cambios en los tipos mientras se guardaba: al terminar se guarda lo que haya (gana el último). */
  private tiposPendientes = false;

  private readonly suscripciones = new Subscription();

  constructor(
    private sesion: SesionService,
    private push: PushService,
    private instalacion: InstalacionService,
    private ruta: ActivatedRoute,
    private router: Router,
  ) { }

  get guardando(): boolean {
    return this.estadoGuardar !== 'inicial';
  }

  /** El administrador no tiene a quién pedirle los cambios: se los hace él en Usuarios (S12-F13). */
  get esAdministrador(): boolean {
    return esAdmin(this.usuario);
  }

  /** Empresa del usuario cliente; un administrador no tiene. */
  get empresa(): string {
    return esAdmin(this.usuario) ? '' : (this.usuario?.clienteNombre ?? '');
  }

  get roles(): string {
    const roles = this.usuario?.roles ?? [];
    return roles.length ? roles.map(etiquetaRol).join(', ') : nombreRol(this.usuario);
  }

  /** Iniciales para la foto vacía, como en `user-avatar`: siguen al nombre y al apellido mientras se escriben. */
  get iniciales(): string {
    const letras = `${this.perfil.firstName.trim().charAt(0)}${this.perfil.lastName.trim().charAt(0)}`;
    return (letras || this.usuario?.userName?.charAt(0) || '').toUpperCase();
  }

  /** El formulario difiere de lo guardado (los textos se comparan sin los espacios de los extremos). */
  get hayCambios(): boolean {
    const normal = (p: IActualizarPerfilDto) => [
      p.firstName.trim(), p.lastName.trim(), (p.phoneNumber ?? '').trim(), p.imageUrl || null,
    ];
    const [a, b] = [normal(this.perfil), normal(this.original)];
    return a.some((valor, i) => valor !== b[i]);
  }

  /**
   * Por qué no hay switch (M2), en orden: iPhone o iPad sin la app instalada, sin service worker o sin Push API (también
   * con `ng serve`), push apagado en el servidor y permiso bloqueado. `null`: va el switch.
   */
  get mensajePush(): string | null {
    if (esIos() && !this.instalacion.instalada) {
      return $localize`En iPhone y iPad, primero instalá la app: Compartir → Agregar a inicio.`;
    }
    if (!this.push.soportado) {
      return $localize`Este navegador no permite notificaciones push.`;
    }
    if (!this.preferencias?.pushHabilitado) {
      return $localize`Las notificaciones push no están configuradas en el servidor.`;
    }
    if (this.pushBloqueado) {
      return $localize`Bloqueaste las notificaciones de CuentaClara. Habilitalas desde la configuración del navegador.`;
    }
    return null;
  }

  get estadoApp(): EstadoApp {
    if (this.instalacion.instalada) {
      return 'instalada';
    }
    if (this.instalable) {
      return 'instalable';
    }
    return esSafariIos() ? 'safari-ios' : 'menu';
  }

  ngOnInit(): void {
    this.suscripciones.add(this.sesion.usuario$.subscribe((usuario) => {
      const otro = usuario?.id !== this.usuario?.id;
      this.usuario = usuario;
      this.tipos = [...(esAdmin(usuario) ? TIPOS_ADMIN : TIPOS_CLIENTE), TIPO_SIEMPRE_AVISADO];
      // El formulario toma los datos de la sesión al entrar (y si /me trae otro usuario), no mientras se edita.
      if (otro && !this.guardando) {
        this.prepararPerfil();
      }
    }));
    this.suscripciones.add(this.instalacion.instalable$.subscribe((instalable) => {
      this.instalable = instalable;
    }));
    this.pushBloqueado = this.push.bloqueado;
    this.cargarPreferencias();
    // "Más opciones de apariencia" (SPEC 12, I1): ?seccion=apariencia lleva a la sección y se quita de la URL, así
    // volver a elegirlo desde el toolbar estando acá también funciona.
    this.suscripciones.add(this.ruta.queryParamMap.subscribe((parametros) => {
      if (parametros.get('seccion') === SECCION_APARIENCIA) {
        setTimeout(() => this.irAApariencia());
        this.router.navigate([], { relativeTo: this.ruta, queryParams: { seccion: null }, queryParamsHandling: 'merge', replaceUrl: true });
      }
    }));
  }

  ngOnDestroy(): void {
    this.suscripciones.unsubscribe();
  }

  // ---------- Perfil ----------

  /** La subida de la foto (form-photo): "Cambiar foto" muestra el anillo mientras sube y el check al terminar. */
  alSubirFoto(evento: 'inicio' | 'ok' | 'error'): void {
    this.estadoFoto = evento === 'inicio' ? 'cargando' : evento === 'ok' ? 'exito' : 'inicial';
  }

  cambiarFoto(): void {
    // form-photo abre el selector de archivos con un clic en su host (dialogTrigger).
    this.foto?.nativeElement.click();
  }

  quitarFoto(): void {
    this.perfil.imageUrl = null;
    this.claveFoto += 1;
    // "Quitar foto" desaparece: el foco pasa a "Cambiar foto" en lugar de caer a <body> (S11-E3).
    setTimeout(() => this.botonCambiarFoto?.nativeElement.querySelector<HTMLElement>('.dx-button')?.focus());
  }

  guardarPerfil(): void {
    if (this.guardando) {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      // El foco va al primer campo inválido (SPEC 13, M4).
      enfocarPrimerInvalido(resultado);
      return;
    }
    this.errorPerfil = null;
    this.estadoGuardar = 'cargando';
    const perfil: IActualizarPerfilDto = {
      firstName: this.perfil.firstName.trim(),
      lastName: this.perfil.lastName.trim(),
      phoneNumber: (this.perfil.phoneNumber ?? '').trim(),
      imageUrl: this.perfil.imageUrl || null,
    };
    this.sesion.guardarPerfil(perfil).subscribe({
      next: () => {
        this.original = perfil;
        this.estadoGuardar = 'exito';
        avisar($localize`Tus datos quedaron guardados.`, 'exito');
      },
      error: (error: unknown) => {
        this.estadoGuardar = 'inicial';
        this.errorPerfil = mensajeError(error, $localize`No se pudieron guardar tus datos.`);
      },
    });
  }

  alCerrarClave(): void {
    setTimeout(() => this.botonClave?.instance.focus());
  }

  // ---------- Notificaciones ----------

  cargarPreferencias(): void {
    this.cargandoPreferencias = true;
    this.errorPreferencias = false;
    this.push.preferencias().subscribe({
      next: async (preferencias) => {
        this.preferencias = preferencias;
        // El switch sigue a la suscripción de este navegador (no a cc-push, que puede haber quedado viejo), una vez que
        // terminó la renovación de esta carga (al cambiar de idioma, la suscripción pasa al service worker nuevo).
        await this.push.renovacionTerminada();
        this.pushActivo = !!(await this.push.suscripcionActual());
        this.cargandoPreferencias = false;
      },
      error: () => {
        this.cargandoPreferencias = false;
        this.errorPreferencias = true;
      },
    });
  }

  nombreTipo(tipo: TipoNotificacion): string {
    return nombreTipoNotificacion(tipo);
  }

  /** La casilla está marcada si el tipo llega como push (no está silenciado). */
  llega(tipo: TipoNotificacion): boolean {
    return tipo === TIPO_SIEMPRE_AVISADO || !this.preferencias?.silenciadas.includes(tipo);
  }

  alCambiarTipo(tipo: TipoNotificacion, e: DxCheckBoxTypes.ValueChangedEvent): void {
    const preferencias = this.preferencias;
    if (!e.event || !preferencias || tipo === TIPO_SIEMPRE_AVISADO) {
      return;
    }
    if (!this.guardandoTipos) {
      this.silenciadasConfirmadas = preferencias.silenciadas;
    }
    const anteriores = preferencias.silenciadas;
    const silenciadas = e.value
      ? anteriores.filter((t) => t !== tipo)
      : [...anteriores.filter((t) => t !== tipo), tipo];
    this.preferencias = { ...preferencias, silenciadas };
    // Las casillas no se deshabilitan mientras se guarda (DevExtreme les quita el tabindex y el foco caía a <body>,
    // S11-D2): un cambio de mientras tanto queda pendiente y se guarda al terminar el anterior (S11-E1).
    if (this.guardandoTipos) {
      this.tiposPendientes = true;
      return;
    }
    this.guardarTipos();
  }

  private reintentarTipos(silenciadas: TipoNotificacion[]): void {
    if (!this.preferencias || this.guardandoTipos) {
      return;
    }
    this.preferencias = { ...this.preferencias, silenciadas };
    this.guardarTipos();
  }

  private guardarTipos(): void {
    const silenciadas = this.preferencias?.silenciadas ?? [];
    this.guardandoTipos = true;
    this.tiposPendientes = false;
    this.push.guardarSilenciadas(silenciadas).subscribe({
      next: () => {
        this.silenciadasConfirmadas = silenciadas;
        if (this.tiposPendientes) {
          this.guardarTipos();
          return;
        }
        this.guardandoTipos = false;
        avisar($localize`Preferencias guardadas.`, 'exito');
      },
      error: (error: unknown) => {
        this.guardandoTipos = false;
        this.tiposPendientes = false;
        if (this.preferencias && this.silenciadasConfirmadas) {
          this.preferencias = { ...this.preferencias, silenciadas: this.silenciadasConfirmadas };
        }
        // "Reintentar" vuelve a pedir lo que se quiso guardar (las casillas ya volvieron a lo confirmado).
        avisar({
          ...avisoDeError($localize`No se pudieron guardar las preferencias.`, error),
          accion: accionReintentar(() => this.reintentarTipos(silenciadas)),
        }, 'error');
      },
    });
  }

  alCambiarPush(e: DxSwitchTypes.ValueChangedEvent): void {
    if (!e.event) {
      return;
    }
    if (this.procesandoPush) {
      // Un toque mientras se activa o desactiva: vuelve al valor que se está aplicando (el switch no se deshabilita
      // para no perder el foco).
      e.component.option('value', this.pushActivo);
      return;
    }
    this.cambiarPush(!!e.value);
  }

  /** La etiqueta del switch funciona como un `<label>`: lo alterna y le pasa el foco. */
  alTocarEtiquetaPush(): void {
    if (this.procesandoPush) {
      return;
    }
    this.switchPush?.instance.focus();
    this.cambiarPush(!this.pushActivo);
  }

  async cambiarPush(activar: boolean): Promise<void> {
    if (this.procesandoPush) {
      return;
    }
    this.pushActivo = activar;
    this.procesandoPush = true;
    if (activar) {
      const clave = this.preferencias?.clavePublica;
      const resultado = clave ? await this.push.activar(clave) : 'error';
      this.pushActivo = resultado === 'activado';
      if (resultado === 'activado') {
        avisar($localize`Las notificaciones quedaron activadas en este dispositivo.`, 'exito');
      } else if (resultado === 'denegado') {
        this.pushBloqueado = true;
      } else {
        avisar($localize`No se pudieron activar las notificaciones. Intentá de nuevo.`, 'error');
      }
    } else {
      await this.push.desactivar();
      avisar($localize`Las notificaciones de este dispositivo quedaron desactivadas.`, 'info');
    }
    this.procesandoPush = false;
  }

  async enviarPrueba(): Promise<void> {
    if (this.estadoPrueba !== 'inicial') {
      return;
    }
    this.estadoPrueba = 'cargando';
    try {
      await this.push.enviarPrueba();
      this.estadoPrueba = 'exito';
      avisar($localize`Te enviamos una notificación de prueba.`, 'exito');
    } catch (error) {
      this.estadoPrueba = 'inicial';
      avisar({
        ...avisoDeError($localize`No se pudo enviar la notificación de prueba.`, error),
        accion: accionReintentar(() => this.enviarPrueba()),
      }, 'error');
    }
  }

  // ---------- App ----------

  instalar(): void {
    this.instalacion.instalar();
  }

  // ---------- Privados ----------

  /** Lleva la sección "Apariencia" a la vista (el scroll es de .cc-mi-cuenta) y le pasa el foco a su título. */
  private irAApariencia(): void {
    const seccion = this.seccionApariencia?.nativeElement;
    if (!seccion) {
      return;
    }
    seccion.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    seccion.querySelector<HTMLElement>('.cc-cuenta-titulo')?.focus({ preventScroll: true });
  }

  private prepararPerfil(): void {
    this.claveFormulario += 1;
    this.claveFoto += 1;
    this.errorPerfil = null;
    this.perfil = {
      firstName: this.usuario?.firstName ?? '',
      lastName: this.usuario?.lastName ?? '',
      phoneNumber: this.usuario?.phoneNumber ?? '',
      imageUrl: this.usuario?.imageUrl || null,
    };
    this.original = { ...this.perfil };
  }

}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxCheckBoxModule,
    DxSwitchModule,
    DxTextBoxModule,
    DxValidatorModule,
    DxValidationGroupModule,
    EncabezadoPaginaModule,
    BotonEstadoModule,
    FormPhotoModule,
    CambiarClavePopupModule,
    AparienciaAjustesModule,
  ],
  declarations: [MiCuentaComponent],
})
export class MiCuentaModule { }
