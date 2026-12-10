import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxTagBoxModule, DxTagBoxTypes } from 'devextreme-angular/ui/tag-box';
import { DxTextBoxComponent, DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import { confirm } from 'devextreme/ui/dialog';
import type { TextEditorButton } from 'devextreme/common';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { etiquetaRol, nombreCompleto } from 'src/app/core/models/user/usuarios';
import { ROL_ADMIN, ROL_CLIENTE } from 'src/app/core/auth/roles';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { avisar } from 'src/app/core/avisos/avisos';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { UsersService } from 'src/app/pages/admin-users-list/users.service';
import { RolesService } from 'src/app/pages/admin-roles-list/roles.service';
import { BotonEstadoModule, EstadoBoton } from '../../utils/boton-estado/boton-estado.component';
import { FormPhotoComponent, FormPhotoModule } from '../../utils/form-photo/form-photo.component';
import { UserAvatarModule } from '../user-avatar/user-avatar.component';
import { ReglaClave, generarClave, reglasClave } from './clave';

export type ModoUsuarioPanel = 'ver' | 'editar' | 'alta';

/** Lo que la lista necesita después de guardar: el usuario como quedó y si es nuevo. */
export interface UsuarioGuardado {
  usuario: IUserDto;
  creado: boolean;
}

interface OpcionRol {
  name: string;
  texto: string;
  /** El rol Admin del propio usuario: no se puede quitar. */
  disabled?: boolean;
}

interface FormularioUsuario {
  userName: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  imageUrl: string | null;
  roles: string[];
  password: string;
}

type AccionUsuario = 'alta' | 'editar' | 'borrar';

/** Caracteres que acepta Identity en el nombre de usuario (AllowedUserNameCharacters por defecto). */
const PATRON_USUARIO = /^[A-Za-z0-9._@+-]+$/;

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Panel de usuario (SPEC 07, U2): reemplaza al panel de edición de la plantilla. Se abre al costado de la
 * lista de Usuarios con Morph desde la fila, la tarjeta o "Agregar usuario".
 *
 * - `ver`: foto o iniciales, nombre, usuario, email, teléfono y roles. "Editar" y "Borrar usuario".
 * - `editar`: foto, nombre, apellido, email, teléfono y roles (el nombre de usuario no se cambia).
 * - `alta`: lo mismo con el nombre de usuario editable y la contraseña inicial (5 reglas visibles que se tildan
 *   mientras se escribe, "Generar" y "Copiar").
 *
 * Protecciones (también están en la API, que responde 409): sobre el propio usuario "Borrar usuario" queda
 * deshabilitado y el chip Admin no se puede quitar, cada uno con su explicación visible.
 * Los errores van dentro del panel con `role="alert"`; los avisos de éxito y la recarga de la lista los hace la
 * página con `guardado` y `borrado`. Esc cierra; la página devuelve el foco a quien lo abrió.
 * Estilos en theme/styles/_admin.scss.
 */
@Component({
  selector: 'usuario-panel',
  templateUrl: './usuario-panel.component.html',
})
export class UsuarioPanelComponent implements OnChanges, OnDestroy {
  @ViewChild(DxValidationGroupComponent) grupo?: DxValidationGroupComponent;

  @ViewChild('editorClave') editorClave?: DxTextBoxComponent;

  @ViewChild(FormPhotoComponent, { read: ElementRef }) foto?: ElementRef<HTMLElement>;

  @ViewChild('titulo') titulo?: ElementRef<HTMLElement>;

  @Input() abierto = false;

  @Input() modo: ModoUsuarioPanel = 'ver';

  /** El usuario de la fila o tarjeta (en `alta`, se ignora). */
  @Input() usuario: IUserDto | null = null;

  @Output() abiertoChange = new EventEmitter<boolean>();

  @Output() modoChange = new EventEmitter<ModoUsuarioPanel>();

  @Output() guardado = new EventEmitter<UsuarioGuardado>();

  @Output() borrado = new EventEmitter<IUserDto>();

  readonly reglas: ReglaClave[] = reglasClave();

  readonly patronUsuario = PATRON_USUARIO;

  readonly textoCrear = $localize`Crear usuario`;

  readonly textoGuardar = $localize`Guardar`;

  readonly textos = {
    cerrar: $localize`Cerrar el panel`,
    nuevo: $localize`Nuevo usuario`,
    editar: $localize`Editar usuario`,
    ver: $localize`Usuario`,
    cumplida: $localize`Cumplida`,
    pendiente: $localize`Pendiente`,
    sinRol: $localize`Sin rol`,
    noBorrarPropio: $localize`No podés borrar tu propio usuario.`,
    noQuitarAdmin: $localize`No podés quitarte el rol de administrador.`,
  };

  readonly botonesClave: TextEditorButton[] = [{
    name: 'ver-clave',
    location: 'after',
    options: {
      stylingMode: 'text',
      icon: 'eyeopen',
      focusStateEnabled: true,
      tabIndex: 0,
      elementAttr: this.atributosOjo(false),
      onClick: () => this.alternarClave(),
    },
  }];

  formulario: FormularioUsuario = UsuarioPanelComponent.formularioVacio();

  opcionesRoles: OpcionRol[] = [];

  estadoGuardar: EstadoBoton = 'inicial';

  borrando = false;

  /** Mensajes de error del último intento, en líneas (los `errors` de la API van uno por línea). */
  error: string[] | null = null;

  claveVisible = false;

  /** La lista del tag box de roles está abierta: Esc la cierra a ella y no al panel. */
  listaAbierta = false;

  /**
   * Cambia para volver a crear el formulario (editores y validación limpios) al abrir, cambiar de modo o de usuario.
   * Resetear el grupo de validación también vaciaría los valores recién cargados.
   */
  claveFormulario = 0;

  /** Cambia para volver a crear `form-photo` (solo lee su `link` al iniciarse). */
  claveFoto = 0;

  /** Id del usuario de la sesión: decide las protecciones. */
  private idSesion: string | null = null;

  private rolesCargados = false;

  private pedidoRoles?: Subscription;

  private readonly suscripciones: Subscription[] = [];

  private enfoque = 0;

  constructor(
    private usuarios: UsersService,
    private roles: RolesService,
    private analytics: AnalyticsService,
    sesion: SesionService,
  ) {
    this.suscripciones.push(sesion.usuario$.subscribe((usuario) => this.idSesion = usuario?.id ?? null));
  }

  /** Sobre el propio usuario no se puede borrar ni quitar Admin. */
  get esPropio(): boolean {
    return this.modo !== 'alta' && !!this.usuario?.id && this.usuario.id === this.idSesion;
  }

  /** El propio usuario es Admin: su chip Admin queda fijo. */
  get adminFijo(): boolean {
    return this.esPropio && !!this.usuario?.roles?.includes(ROL_ADMIN);
  }

  /** Mientras guarda (o muestra el éxito) el formulario queda de solo lectura. */
  get ocupado(): boolean {
    return this.estadoGuardar !== 'inicial' || this.borrando;
  }

  get textoModo(): string {
    if (this.modo === 'alta') {
      return this.textos.nuevo;
    }
    return this.modo === 'editar' ? this.textos.editar : this.textos.ver;
  }

  get tituloPanel(): string {
    return this.modo === 'alta' ? this.textos.nuevo : nombreCompleto(this.usuario);
  }

  get rolesVisibles(): string[] {
    return this.usuario?.roles ?? [];
  }

  private static formularioVacio(): FormularioUsuario {
    return {
      userName: '',
      firstName: '',
      lastName: '',
      email: '',
      phoneNumber: '',
      imageUrl: null,
      roles: [ROL_CLIENTE],
      password: '',
    };
  }

  /** Regla del validador de la contraseña: las 5 reglas a la vez. */
  validarClave = (e: { value?: string }): boolean => this.reglas.every((regla) => regla.cumple(e.value ?? ''));

  ngOnChanges(changes: SimpleChanges): void {
    const abriendo = !!changes['abierto'] && this.abierto && !changes['abierto'].previousValue;
    // Mientras guarda o muestra el éxito no se pisa el formulario (la página actualiza `usuario` con la respuesta).
    // Al abrir de nuevo, en cambio, se empieza de cero aunque el éxito anterior no haya terminado.
    if (abriendo || ((changes['modo'] || changes['usuario']) && this.estadoGuardar === 'inicial')) {
      this.prepararFormulario();
    }
    if (abriendo) {
      this.enfocarInicio();
    }
    if (changes['abierto'] && !this.abierto) {
      window.clearTimeout(this.enfoque);
      this.error = null;
    }
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.enfoque);
    this.pedidoRoles?.unsubscribe();
    this.suscripciones.forEach((s) => s.unsubscribe());
  }

  etiqueta(rol: string): string {
    return etiquetaRol(rol);
  }

  esRolFijo(rol: string): boolean {
    return rol === ROL_ADMIN && this.adminFijo;
  }

  cumple(regla: ReglaClave): boolean {
    return regla.cumple(this.formulario.password ?? '');
  }

  cerrar(): void {
    if (!this.abierto) {
      return;
    }
    this.abierto = false;
    this.abiertoChange.emit(false);
  }

  /** Esc cierra el panel, salvo con la lista de roles abierta (ahí la cierra DevExtreme). */
  alEscape(event: Event): void {
    if (this.listaAbierta) {
      return;
    }
    event.stopPropagation();
    this.cerrar();
  }

  /** DevExtreme cierra la lista con el mismo Esc que llega después al panel: se baja la marca en el cuadro siguiente. */
  alCerrarLista(): void {
    window.setTimeout(() => this.listaAbierta = false);
  }

  editar(): void {
    this.cambiarModo('editar');
  }

  cancelar(): void {
    if (this.modo === 'alta') {
      this.cerrar();
      return;
    }
    this.cambiarModo('ver');
  }

  /** El chip Admin propio no se puede quitar: ni con la cruz, ni con Retroceso, ni desde la lista. */
  alCambiarRoles(e: DxTagBoxTypes.ValueChangedEvent): void {
    const roles: string[] = Array.isArray(e.value) ? e.value : [];
    if (this.adminFijo && !roles.includes(ROL_ADMIN)) {
      this.formulario.roles = [ROL_ADMIN, ...roles];
      return;
    }
    // Solo si cambió: volver a asignar el mismo contenido haría que el tag box emita otro cambio.
    const actuales = this.formulario.roles;
    if (roles.length !== actuales.length || roles.some((rol, i) => rol !== actuales[i])) {
      this.formulario.roles = roles;
    }
  }

  cambiarFoto(): void {
    // form-photo abre el selector de archivos con un clic en su host (dialogTrigger).
    this.foto?.nativeElement.click();
  }

  quitarFoto(): void {
    this.formulario.imageUrl = null;
    this.claveFoto += 1;
  }

  generar(): void {
    this.formulario.password = generarClave();
    this.mostrarClave(true);
  }

  async copiarClave(): Promise<void> {
    const clave = this.formulario.password;
    if (!clave) {
      return;
    }
    try {
      await navigator.clipboard.writeText(clave);
      avisar($localize`Contraseña copiada.`, 'exito');
    } catch {
      avisar($localize`No se pudo copiar la contraseña. Seleccionala y copiala a mano.`, 'error');
    }
  }

  guardar(): void {
    if (this.ocupado || this.modo === 'ver') {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      this.analytics.trackValidation('user', resultado.brokenRules);
      const primera = resultado.brokenRules?.[0] as { validator?: { focus?: () => void } } | undefined;
      primera?.validator?.focus?.();
      return;
    }
    this.error = null;
    this.estadoGuardar = 'cargando';
    if (this.modo === 'alta') {
      this.crear();
    } else {
      this.actualizar();
    }
  }

  /** El botón volvió a `inicial` después del éxito: el panel pasa a ver el usuario guardado. */
  alTerminarGuardado(estado: EstadoBoton): void {
    this.estadoGuardar = estado;
    if (estado === 'inicial') {
      this.cambiarModo('ver');
    }
  }

  async borrar(): Promise<void> {
    const usuario = this.usuario;
    if (!usuario?.id || this.esPropio || this.ocupado) {
      return;
    }
    const nombre = escaparHtml(nombreCompleto(usuario));
    const confirmado = await confirm(
      $localize`¿Borrar a ${nombre}:nombre:? Ya no va a poder entrar a CuentaClara. Esta acción no se puede deshacer.`,
      $localize`Borrar usuario`,
    );
    if (!confirmado) {
      return;
    }
    this.borrando = true;
    this.error = null;
    this.usuarios.borrar(usuario.id)
      .pipe(finalize(() => this.borrando = false))
      .subscribe({
        next: () => this.borrado.emit(usuario),
        error: (error) => this.error = this.mensajesError(error, 'borrar'),
      });
  }

  private crear(): void {
    const f = this.formulario;
    const datos = {
      userName: f.userName.trim(),
      email: f.email.trim(),
      password: f.password,
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      phoneNumber: f.phoneNumber?.trim() ?? '',
      imageUrl: f.imageUrl || null,
      roles: [...f.roles],
    };
    this.usuarios.crear(datos).subscribe({
      next: (respuesta) => {
        this.analytics.track('user_save', { result: 'ok' });
        const enviado: IUserDto = {
          id: '',
          userName: datos.userName,
          email: datos.email,
          firstName: datos.firstName,
          lastName: datos.lastName,
          phoneNumber: datos.phoneNumber,
          imageUrl: datos.imageUrl,
          roles: datos.roles,
        };
        this.terminarGuardado({ ...enviado, ...(respuesta?.data ?? {}) }, true);
      },
      error: (error) => this.fallarGuardado(error, 'alta'),
    });
  }

  private actualizar(): void {
    const usuario = this.usuario;
    if (!usuario?.id) {
      this.estadoGuardar = 'inicial';
      return;
    }
    const f = this.formulario;
    const datos = {
      email: f.email.trim(),
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      phoneNumber: f.phoneNumber?.trim() ?? '',
      roles: [...f.roles],
      imageUrl: f.imageUrl || null,
    };
    this.usuarios.actualizar(usuario.id, datos).subscribe({
      next: (respuesta) => {
        this.analytics.track('user_save', { result: 'ok' });
        this.terminarGuardado({ ...usuario, ...datos, ...(respuesta?.data ?? {}) }, false);
      },
      error: (error) => this.fallarGuardado(error, 'editar'),
    });
  }

  private terminarGuardado(usuario: IUserDto, creado: boolean): void {
    this.estadoGuardar = 'exito';
    this.guardado.emit({ usuario, creado });
  }

  private fallarGuardado(error: unknown, accion: AccionUsuario): void {
    this.analytics.track('user_save', { result: 'error' });
    this.estadoGuardar = 'inicial';
    this.error = this.mensajesError(error, accion);
  }

  /**
   * Los textos que el front ya conoce van traducidos (409 del alta y las protecciones); el resto es el mensaje de
   * la API (en español) o, sin mensaje, uno genérico por acción.
   */
  private mensajesError(error: unknown, accion: AccionUsuario): string[] {
    const conocidos: Record<string, string> = {
      'No podés borrar tu propio usuario.': this.textos.noBorrarPropio,
      'No podés quitarte el rol de administrador.': this.textos.noQuitarAdmin,
      'Tiene que quedar al menos un administrador.': $localize`Tiene que quedar al menos un administrador.`,
    };
    const generico = {
      alta: $localize`No se pudo crear el usuario.`,
      editar: $localize`No se pudieron guardar los cambios.`,
      borrar: $localize`No se pudo borrar el usuario.`,
    }[accion];
    if (!(error instanceof HttpErrorResponse)) {
      return [generico];
    }
    const cuerpo = error.error as { message?: unknown; errors?: unknown } | null;
    const mensaje = typeof cuerpo?.message === 'string' ? cuerpo.message.trim() : '';
    const errores = Array.isArray(cuerpo?.errors)
      ? cuerpo.errors.filter((e): e is string => typeof e === 'string' && !!e.trim())
      : [];
    if (error.status === 409) {
      return accion === 'alta'
        ? [$localize`Ya existe un usuario con ese nombre de usuario o email.`]
        : [conocidos[mensaje] ?? (mensaje || generico)];
    }
    if (error.status === 400) {
      return errores.length ? errores : [mensajeApi(error) ?? generico];
    }
    if (error.status === 404) {
      return [$localize`El usuario ya no existe. Actualizá la lista.`];
    }
    if (error.status === 0) {
      return [$localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`];
    }
    if (error.status >= 500) {
      return [$localize`El servidor tuvo un problema. Intentá de nuevo en unos minutos.`];
    }
    return [mensajeApi(error) ?? generico];
  }

  private cambiarModo(modo: ModoUsuarioPanel): void {
    if (this.modo === modo) {
      return;
    }
    this.modo = modo;
    this.modoChange.emit(modo);
    this.prepararFormulario();
    this.enfocarInicio();
  }

  private prepararFormulario(): void {
    this.error = null;
    this.estadoGuardar = 'inicial';
    this.claveFormulario += 1;
    this.claveFoto += 1;
    this.listaAbierta = false;
    this.mostrarClave(false);
    const usuario = this.modo === 'alta' ? null : this.usuario;
    this.formulario = usuario
      ? {
        userName: usuario.userName ?? '',
        firstName: usuario.firstName ?? '',
        lastName: usuario.lastName ?? '',
        email: usuario.email ?? '',
        phoneNumber: usuario.phoneNumber ?? '',
        imageUrl: usuario.imageUrl || null,
        roles: [...(usuario.roles ?? [])],
        password: '',
      }
      : UsuarioPanelComponent.formularioVacio();
    if (this.modo !== 'ver') {
      this.cargarRoles();
    }
    this.armarOpcionesRoles();
  }

  /** Las opciones del tag box: los roles de la API más los que ya tiene el usuario (por si la carga falló). */
  private armarOpcionesRoles(nombres: string[] = this.opcionesRoles.map((o) => o.name)): void {
    const todos = Array.from(new Set([...nombres, ...this.formulario.roles]));
    this.opcionesRoles = todos.map((name) => ({
      name,
      texto: etiquetaRol(name),
      disabled: name === ROL_ADMIN && this.adminFijo,
    }));
  }

  private cargarRoles(): void {
    if (this.rolesCargados || this.pedidoRoles) {
      return;
    }
    this.pedidoRoles = this.roles.listar()
      .pipe(finalize(() => this.pedidoRoles = undefined))
      .subscribe({
        next: (roles) => {
          this.rolesCargados = true;
          this.armarOpcionesRoles(roles.map((rol) => rol.name));
        },
        // Sin la lista, el tag box ofrece al menos los roles que el usuario ya tiene (y Cliente en el alta).
        error: () => this.armarOpcionesRoles([ROL_ADMIN, ROL_CLIENTE]),
      });
  }

  private alternarClave(): void {
    this.mostrarClave(!this.claveVisible);
  }

  private mostrarClave(visible: boolean): void {
    this.claveVisible = visible;
    const boton = (this.editorClave?.instance as unknown as {
      getButton?(nombre: string): { option(nombre: string, valor: unknown): void } | undefined;
    } | undefined)?.getButton?.('ver-clave');
    boton?.option('icon', visible ? 'eyeclose' : 'eyeopen');
    boton?.option('elementAttr', this.atributosOjo(visible));
  }

  private atributosOjo(visible: boolean): Record<string, string> {
    return {
      'aria-label': visible ? $localize`Ocultar contraseña` : $localize`Mostrar contraseña`,
      'aria-pressed': visible ? 'true' : 'false',
    };
  }

  /** Al abrir o cambiar de modo: en el alta, el primer campo; si no, el título (así Esc y Tab siguen en el panel). */
  private enfocarInicio(): void {
    window.clearTimeout(this.enfoque);
    // Después del Morph (que abre el panel sin transición) y del render de los editores.
    this.enfoque = window.setTimeout(() => {
      if (!this.abierto) {
        return;
      }
      const panel = this.titulo?.nativeElement.closest('.cc-usuario-panel');
      const primerCampo = this.modo === 'alta'
        ? panel?.querySelector<HTMLInputElement>('.cc-usuario-form .dx-texteditor-input:not([readonly])')
        : null;
      (primerCampo ?? this.titulo?.nativeElement)?.focus({ preventScroll: true });
    }, 60);
  }
}

@NgModule({
  imports: [
    CommonModule,
    DxButtonModule,
    DxTagBoxModule,
    DxTextBoxModule,
    DxValidatorModule,
    DxValidationGroupModule,
    BotonEstadoModule,
    FormPhotoModule,
    UserAvatarModule,
  ],
  declarations: [UsuarioPanelComponent],
  exports: [UsuarioPanelComponent],
})
export class UsuarioPanelModule { }
