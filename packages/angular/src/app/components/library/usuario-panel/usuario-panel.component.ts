import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxSelectBoxModule, DxSelectBoxTypes } from 'devextreme-angular/ui/select-box';
import { DxTagBoxModule, DxTagBoxTypes } from 'devextreme-angular/ui/tag-box';
import { DxTextBoxComponent, DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import type { TextEditorButton } from 'devextreme/common';
import DataSource from 'devextreme/data/data_source';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { etiquetaRol, nombreCompleto } from 'src/app/core/models/user/usuarios';
import { ROL_ADMIN, ROL_CLIENTE } from 'src/app/core/auth/roles';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { ClavesService } from 'src/app/core/auth/claves.service';
import { IClienteElegido } from 'src/app/core/clientes/cliente';
import { ClientesService } from 'src/app/core/clientes/clientes.service';
import { OpcionCliente, crearFuenteClientes, textoOpcionCliente } from 'src/app/core/clientes/fuente-clientes';
import { avisar } from 'src/app/core/avisos/avisos';
import { confirmar, escaparHtml } from 'src/app/core/avisos/confirmar';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { UsersService } from 'src/app/pages/admin-users-list/users.service';
import { RolesService } from 'src/app/pages/admin-roles-list/roles.service';
import { BotonEstadoModule, EstadoBoton } from '../../utils/boton-estado/boton-estado.component';
import { FormPhotoComponent, FormPhotoModule } from '../../utils/form-photo/form-photo.component';
import { UserAvatarModule } from '../user-avatar/user-avatar.component';
import { ReglaClave, generarClave, reglasClave } from './clave';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { enfocarPrimerInvalido } from 'src/app/core/avisos/validacion';
import { mantenerDescripcion } from 'src/app/core/avisos/descripcion-campo';

/** `clave`: restablecer la contraseña del usuario (SPEC 09, K2). */
export type ModoUsuarioPanel = 'ver' | 'editar' | 'alta' | 'clave';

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
  /** Cliente del usuario (SPEC 09, A6); se ignora si tiene Admin. */
  clienteId: string | null;
  clienteNombre: string | null;
}

type AccionUsuario = 'alta' | 'editar' | 'borrar' | 'clave';

/** Caracteres que acepta Identity en el nombre de usuario (AllowedUserNameCharacters por defecto). */
const PATRON_USUARIO = /^[A-Za-z0-9._@+-]+$/;

/**
 * Panel de usuario (SPEC 07, U2): reemplaza al panel de edición de la plantilla. Se abre al costado de la
 * lista de Usuarios con Morph desde la fila, la tarjeta o "Agregar usuario".
 *
 * - `ver`: foto o iniciales, nombre, usuario, email, teléfono y roles. "Editar" y "Borrar usuario".
 * - `editar`: foto, nombre, apellido, email, teléfono y roles (el nombre de usuario no se cambia).
 * - `alta`: lo mismo con el nombre de usuario editable y la contraseña inicial (5 reglas visibles que se tildan
 *   mientras se escribe, "Generar" y "Copiar").
 *
 * - `clave` (SPEC 09, K2): "Restablecer contraseña" con las mismas reglas, "Generar" y "Copiar". Al terminar, la
 *   contraseña queda a la vista (solo lectura) para copiarla y pasársela al usuario; "Listo" vuelve a `ver`.
 *
 * Cliente (SPEC 09, F3): en `editar` y `alta`, el campo "Cliente" (con búsqueda) es obligatorio si no está marcado
 * Admin y se oculta si lo está (un administrador no pertenece a un cliente). El PUT siempre manda `clienteId`.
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

  /** Cliente ya elegido en el alta (por ejemplo, "Agregar usuario" desde Clientes). */
  @Input() clienteInicial: IClienteElegido | null = null;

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
    restablecer: $localize`Restablecer contraseña`,
    sinClienteAdmin: $localize`Ninguno: es administrador`,
    buscarCliente: $localize`Buscar cliente`,
    sinClientes: $localize`Ningún cliente coincide.`,
  };

  readonly textoCliente = textoOpcionCliente;

  /** Lista remota de clientes del campo "Cliente". */
  readonly fuenteClientes: DataSource<OpcionCliente, string>;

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

  /** Botones con estado (SPEC 13, B2): "Borrar usuario" y "Cambiar foto" (mientras sube). */
  estadoBorrar: EstadoBoton = 'inicial';

  estadoFoto: EstadoBoton = 'inicial';

  /** El usuario borrado mientras "Borrar usuario" muestra el éxito: se avisa a la página al terminar. */
  private borradoPendiente: IUserDto | null = null;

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

  /** En `clave`: la contraseña ya se restableció y queda a la vista para copiarla. */
  claveRestablecida = false;

  /** Clientes conocidos (el del usuario y el inicial): el campo los muestra sin pedirlos. */
  private readonly clientesConocidos = new Map<string, OpcionCliente>();

  /** Id del usuario de la sesión: decide las protecciones. */
  private idSesion: string | null = null;

  private rolesCargados = false;

  private pedidoRoles?: Subscription;

  private readonly suscripciones: Subscription[] = [];

  private enfoque = 0;

  /** Sube con cada formulario nuevo: la respuesta de un guardado anterior ya no toca el panel. */
  private versionGuardado = 0;

  /** Campos de contraseña que ya conservan sus reglas en el `aria-describedby` (ver `describirCon`). */
  private descritos = new WeakSet<Element>();

  constructor(
    private usuarios: UsersService,
    private roles: RolesService,
    private claves: ClavesService,
    private analytics: AnalyticsService,
    sesion: SesionService,
    clientes: ClientesService,
  ) {
    this.suscripciones.push(sesion.usuario$.subscribe((usuario) => this.idSesion = usuario?.id ?? null));
    this.fuenteClientes = crearFuenteClientes(clientes, { conocidos: this.clientesConocidos });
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
    return this.estadoGuardar !== 'inicial' || this.estadoBorrar !== 'inicial';
  }

  /** Con Admin marcado el usuario no tiene cliente: el campo se oculta. */
  get conAdmin(): boolean {
    return this.formulario.roles.includes(ROL_ADMIN);
  }

  /** En `ver`: el nombre del cliente del usuario, o vacío. */
  get clienteVisible(): string {
    return this.usuario?.clienteNombre ?? '';
  }

  get esAdminVisible(): boolean {
    return !!this.usuario?.roles?.includes(ROL_ADMIN);
  }

  get textoModo(): string {
    if (this.modo === 'alta') {
      return this.textos.nuevo;
    }
    if (this.modo === 'clave') {
      return this.textos.restablecer;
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
      clienteId: null,
      clienteNombre: null,
    };
  }

  /** Regla del validador de la contraseña: las 5 reglas a la vez. */
  validarClave = (e: { value?: string }): boolean => this.reglas.every((regla) => regla.cumple(e.value ?? ''));

  ngOnChanges(changes: SimpleChanges): void {
    const abriendo = !!changes['abierto'] && this.abierto && !changes['abierto'].previousValue;
    // Si desde afuera cambian el modo mientras guarda o muestra el éxito (se toca otra fila, por ejemplo), el botón con
    // estado desaparece sin volver a `inicial` y el panel quedaría ocupado: ese guardado se da por cerrado.
    if (this.estadoGuardar !== 'inicial' && changes['modo']) {
      this.estadoGuardar = 'inicial';
    }
    // Lo mismo con el borrado: si muestra el éxito y el panel pasa a otro usuario, el borrado se da por terminado.
    if (this.estadoBorrar !== 'inicial' && (changes['usuario'] || changes['modo'] || abriendo)) {
      this.terminarBorrado();
    }
    if (abriendo || changes['usuario']) {
      this.estadoFoto = 'inicial';
    }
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
    this.fuenteClientes.dispose();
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

  /** "Restablecer contraseña" (SPEC 09, K2). */
  restablecerClave(): void {
    this.cambiarModo('clave');
  }

  /** "Listo" después de restablecer: vuelve a ver el usuario. */
  terminarClave(): void {
    this.cambiarModo('ver');
  }

  cancelar(): void {
    if (this.modo === 'alta') {
      this.cerrar();
      return;
    }
    this.cambiarModo('ver');
  }

  /** El nombre del cliente elegido viaja con el usuario guardado (la lista lo muestra sin recargar). */
  alCambiarCliente(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const opcion = e.component.option('selectedItem') as OpcionCliente | null;
    this.formulario.clienteId = (e.value as string | null) ?? null;
    this.formulario.clienteNombre = opcion?.nombre ?? (this.formulario.clienteId ? this.formulario.clienteNombre : null);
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

  /** La subida de la foto (form-photo): "Cambiar foto" muestra el anillo mientras sube y el check al terminar. */
  /**
   * Las reglas de la contraseña siguen en el `aria-describedby` del campo mientras es inválido: DevExtreme lo pisa con
   * el id del mensaje y lo borra entero cuando el error se va (S13-D10).
   */
  describirCon(e: { element: unknown }, id: string): void {
    const campo = (e.element as HTMLElement | undefined)?.querySelector?.('.dx-texteditor-input');
    if (campo && !this.descritos.has(campo)) {
      this.descritos.add(campo);
      mantenerDescripcion(campo, id);
    }
  }

  alSubirFoto(evento: 'inicio' | 'ok' | 'error'): void {
    this.estadoFoto = evento === 'inicio' ? 'cargando' : evento === 'ok' ? 'exito' : 'inicial';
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
      avisar({ titulo: $localize`No se pudo copiar la contraseña.`, detalle: $localize`Seleccionala y copiala a mano.` }, 'error');
    }
  }

  guardar(): void {
    if (this.ocupado || this.modo === 'ver' || this.claveRestablecida) {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      this.analytics.trackValidation('user', resultado.brokenRules);
      // El foco va al primer campo inválido (SPEC 13, M4).
      enfocarPrimerInvalido(resultado);
      return;
    }
    this.error = null;
    this.estadoGuardar = 'cargando';
    if (this.modo === 'alta') {
      this.crear();
    } else if (this.modo === 'clave') {
      this.restablecer();
    } else {
      this.actualizar();
    }
  }

  /**
   * El botón volvió a `inicial` después del éxito: el panel pasa a ver el usuario guardado. Después de restablecer
   * la contraseña se queda en `clave`, con la contraseña a la vista para copiarla.
   */
  alTerminarGuardado(estado: EstadoBoton): void {
    this.estadoGuardar = estado;
    if (estado !== 'inicial') {
      return;
    }
    if (this.modo !== 'clave') {
      this.cambiarModo('ver');
    } else if (this.claveRestablecida) {
      // El botón con estado deja lugar a "Listo": el foco pasa ahí.
      window.setTimeout(() => this.titulo?.nativeElement.closest('.cc-usuario-panel')
        ?.querySelector<HTMLElement>('.cc-usuario-clave-listo')?.focus());
    }
  }

  async borrar(): Promise<void> {
    const usuario = this.usuario;
    if (!usuario?.id || this.esPropio || this.ocupado) {
      return;
    }
    const nombre = escaparHtml(nombreCompleto(usuario));
    const confirmado = await confirmar({
      titulo: $localize`Borrar usuario`,
      mensaje: $localize`¿Borrar a ${nombre}:nombre:?`,
      consecuencia: $localize`Ya no va a poder entrar a CuentaClara. Esta acción no se puede deshacer.`,
      accion: $localize`Borrar`,
      tono: 'peligro',
    });
    if (!confirmado) {
      return;
    }
    this.estadoBorrar = 'cargando';
    this.error = null;
    this.usuarios.borrar(usuario.id).subscribe({
      next: () => {
        if (this.usuario?.id !== usuario.id) {
          // El panel ya muestra a otro: la lista se actualiza igual.
          this.borrado.emit(usuario);
          return;
        }
        // El check se ve 1,2 s y recién ahí el panel se cierra (alTerminarBorrado), como cambiar-clave-popup.
        this.borradoPendiente = usuario;
        this.estadoBorrar = 'exito';
      },
      error: (error) => {
        if (this.usuario?.id === usuario.id) {
          this.estadoBorrar = 'inicial';
          this.error = this.mensajesError(error, 'borrar');
        } else {
          avisar({ titulo: $localize`No se pudo borrar el usuario.`, detalle: this.mensajesError(error, 'borrar').join(' ') }, 'error');
        }
      },
    });
  }

  alTerminarBorrado(estado: EstadoBoton): void {
    this.estadoBorrar = estado;
    if (estado === 'inicial') {
      this.terminarBorrado();
    }
  }

  /** Avisa el borrado que esperaba el fin del éxito (la página cierra el panel y quita la fila). */
  private terminarBorrado(): void {
    this.estadoBorrar = 'inicial';
    const usuario = this.borradoPendiente;
    this.borradoPendiente = null;
    if (usuario) {
      this.borrado.emit(usuario);
    }
  }

  /** `clienteId` del formulario: `null` si tiene Admin (SPEC 09, A6). */
  private clienteAEnviar(): { clienteId: string | null; clienteNombre: string | null } {
    const f = this.formulario;
    return this.conAdmin || !f.clienteId
      ? { clienteId: null, clienteNombre: null }
      : { clienteId: f.clienteId, clienteNombre: f.clienteNombre };
  }

  private crear(): void {
    const version = this.versionGuardado;
    const f = this.formulario;
    const cliente = this.clienteAEnviar();
    const datos = {
      userName: f.userName.trim(),
      email: f.email.trim(),
      password: f.password,
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      phoneNumber: f.phoneNumber?.trim() ?? '',
      imageUrl: f.imageUrl || null,
      roles: [...f.roles],
      clienteId: cliente.clienteId,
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
          clienteId: cliente.clienteId,
          clienteNombre: cliente.clienteNombre,
        };
        this.terminarGuardado({ ...enviado, ...(respuesta?.data ?? {}) }, true, version);
      },
      error: (error) => this.fallarGuardado(error, 'alta', version),
    });
  }

  private actualizar(): void {
    const version = this.versionGuardado;
    const usuario = this.usuario;
    if (!usuario?.id) {
      this.estadoGuardar = 'inicial';
      return;
    }
    const f = this.formulario;
    const cliente = this.clienteAEnviar();
    const datos = {
      email: f.email.trim(),
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      phoneNumber: f.phoneNumber?.trim() ?? '',
      roles: [...f.roles],
      imageUrl: f.imageUrl || null,
      clienteId: cliente.clienteId,
    };
    this.usuarios.actualizar(usuario.id, datos).subscribe({
      next: (respuesta) => {
        this.analytics.track('user_save', { result: 'ok' });
        this.terminarGuardado({
          ...usuario, ...datos, clienteNombre: cliente.clienteNombre, ...(respuesta?.data ?? {}),
        }, false, version);
      },
      error: (error) => this.fallarGuardado(error, 'editar', version),
    });
  }

  /** `POST /api/Users/{id}/clave` (SPEC 09, K2). */
  private restablecer(): void {
    const version = this.versionGuardado;
    const usuario = this.usuario;
    if (!usuario?.id) {
      this.estadoGuardar = 'inicial';
      return;
    }
    this.claves.restablecer(usuario.id, this.formulario.password).subscribe({
      next: () => {
        if (version !== this.versionGuardado) {
          // El panel ya muestra otra cosa: la contraseña se cambió igual, pero ya no está a la vista para copiarla.
          avisar($localize`Contraseña restablecida.`, 'exito');
          return;
        }
        this.estadoGuardar = 'exito';
        this.claveRestablecida = true;
        avisar({ titulo: $localize`Contraseña restablecida.`, detalle: $localize`Copiala y pasásela al usuario.` }, 'exito');
      },
      error: (error) => {
        const mensajes = this.mensajesError(error, 'clave');
        if (version !== this.versionGuardado) {
          avisar({ titulo: $localize`No se pudo guardar el usuario.`, detalle: mensajes.join(' ') }, 'error');
          return;
        }
        this.estadoGuardar = 'inicial';
        this.error = mensajes;
      },
    });
  }

  /** Con el panel ya en otra cosa (versión vieja), solo se avisa a la página para que actualice la lista. */
  private terminarGuardado(usuario: IUserDto, creado: boolean, version: number): void {
    if (version === this.versionGuardado) {
      this.estadoGuardar = 'exito';
    }
    this.guardado.emit({ usuario, creado });
  }

  private fallarGuardado(error: unknown, accion: AccionUsuario, version: number): void {
    this.analytics.track('user_save', { result: 'error' });
    const mensajes = this.mensajesError(error, accion);
    if (version !== this.versionGuardado) {
      avisar({ titulo: $localize`No se pudo guardar el usuario.`, detalle: mensajes.join(' ') }, 'error');
      return;
    }
    this.estadoGuardar = 'inicial';
    this.error = mensajes;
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
      clave: $localize`No se pudo restablecer la contraseña.`,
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
    this.versionGuardado += 1;
    this.error = null;
    this.estadoGuardar = 'inicial';
    this.claveFormulario += 1;
    this.claveFoto += 1;
    this.listaAbierta = false;
    this.claveRestablecida = false;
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
        clienteId: usuario.clienteId ?? null,
        clienteNombre: usuario.clienteNombre ?? null,
      }
      : { ...UsuarioPanelComponent.formularioVacio(), clienteId: this.clienteInicial?.id ?? null, clienteNombre: this.clienteInicial?.nombre ?? null };
    if (this.formulario.clienteId && this.formulario.clienteNombre && !this.clientesConocidos.has(this.formulario.clienteId)) {
      this.clientesConocidos.set(this.formulario.clienteId, { id: this.formulario.clienteId, nombre: this.formulario.clienteNombre });
    }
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
      class: 'cc-clave-ojo',
      'aria-label': visible ? $localize`Ocultar contraseña` : $localize`Mostrar contraseña`,
      'aria-pressed': visible ? 'true' : 'false',
    };
  }

  /**
   * Al abrir o cambiar de modo: en el alta y al restablecer, el primer campo; si no, el título (así Esc y Tab siguen
   * en el panel).
   */
  private enfocarInicio(): void {
    window.clearTimeout(this.enfoque);
    // Después del Morph (que abre el panel sin transición) y del render de los editores.
    this.enfoque = window.setTimeout(() => {
      if (!this.abierto) {
        return;
      }
      const panel = this.titulo?.nativeElement.closest('.cc-usuario-panel');
      const primerCampo = this.modo === 'alta' || this.modo === 'clave'
        ? panel?.querySelector<HTMLInputElement>('.cc-usuario-form .dx-texteditor-input:not([readonly])')
        : null;
      (primerCampo ?? this.titulo?.nativeElement)?.focus({ preventScroll: true });
    }, 60);
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxSelectBoxModule,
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
