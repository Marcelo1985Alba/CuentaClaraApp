import {
  AfterViewInit, Component, DoCheck, ElementRef, NgModule, NgZone, OnDestroy, OnInit, QueryList, ViewChild, ViewChildren,
} from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, debounceTime, forkJoin, lastValueFrom } from 'rxjs';
import { DxButtonModule, DxButtonTypes } from 'devextreme-angular/ui/button';
import { DxDataGridComponent, DxDataGridModule, DxDataGridTypes } from 'devextreme-angular/ui/data-grid';
import { DxSelectBoxModule, DxSelectBoxTypes } from 'devextreme-angular/ui/select-box';
import { DxTextBoxModule, DxTextBoxTypes } from 'devextreme-angular/ui/text-box';
import CustomStore from 'devextreme/data/custom_store';
import DataSource from 'devextreme/data/data_source';
import type { LoadOptions } from 'devextreme/common/data';
import { UsersService, TAKE_MAXIMO_USUARIOS } from './users.service';
import { CLIENTE_FILTRO_SIN_CLIENTE, IUserDto, ROL_FILTRO_SIN_ROL } from 'src/app/core/models/user/user-dto';
import { IClienteElegido } from 'src/app/core/clientes/cliente';
import { ClientesService } from 'src/app/core/clientes/clientes.service';
import { OpcionCliente, crearFuenteClientes, textoOpcionCliente } from 'src/app/core/clientes/fuente-clientes';
import { etiquetaRol, nombreCompleto } from 'src/app/core/models/user/usuarios';
import { ROL_ADMIN, ROL_CLIENTE } from 'src/app/core/auth/roles';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { actualizarUsuarioGuardado, leerUsuarioGuardado } from 'src/app/core/auth/usuario-guardado';
import { avisar } from 'src/app/core/avisos/avisos';
import { FilaElegida, destacarFilaGuardada } from 'src/app/core/liquidaciones/filas';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { MorphService } from 'src/app/core/motion/morph.service';
import { Cascada } from 'src/app/core/motion/cascada';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import { animarSalida } from 'src/app/core/motion/salida';
import { SpotlightModule } from 'src/app/core/motion/spotlight.directive';
import { GridSkeletonModule } from 'src/app/components/utils/grid-skeleton/grid-skeleton.component';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { EstadoVacioModule, medirFilasGrilla } from 'src/app/components/utils/estado-vacio/estado-vacio.component';
import { UserAvatarModule } from 'src/app/components/library/user-avatar/user-avatar.component';
import {
  ModoUsuarioPanel, UsuarioGuardado, UsuarioPanelModule,
} from 'src/app/components/library/usuario-panel/usuario-panel.component';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { avisoDeError } from 'src/app/core/avisos/mensaje-error';
import { botonesFiltro } from 'src/app/core/combos/combos';

export type VistaUsuarios = 'grilla' | 'tarjetas';

/** Vista elegida (SPEC 07, U1). Sobrevive al logout; sin un valor válido decide el ancho. */
export const CLAVE_VISTA_USUARIOS = 'cc-usuarios-vista';

/** Desde este ancho, sin una elección previa, la vista es la grilla. */
const ANCHO_GRILLA = '(min-width: 1024px)';

/** Desde este ancho, la columna "Usuario" de la grilla tiene un ancho fijo (ver `anchoUsuario`). */
const ANCHO_USUARIO_FIJO = '(min-width: 600px)';

const ANCHO_COLUMNA_USUARIO = 340;

/** Las tarjetas cargan de a 48 (SPEC 07, U1). */
export const PAGINA_TARJETAS = 48;

/** Página de la grilla con scroll virtual (como mucho 200, el `take` máximo de la API). */
const PAGINA_GRILLA = 50;

const ESPERA_BUSQUEDA_MS = 300;

/** Valor del filtro de rol que no filtra (el select no acepta `null` como valor elegido). */
const ROL_TODOS = 'todos';

/** Lo mismo para el filtro de cliente (SPEC 09, F3). */
const CLIENTE_TODOS = 'todos';

interface OpcionRol {
  valor: string;
  texto: string;
}

/** Orden de la API (`nombre`, `usuario`, `email`) por columna de la grilla. */
const ORDEN_POR_CAMPO: Readonly<Record<string, string>> = {
  firstName: 'nombre',
  userName: 'usuario',
  email: 'email',
};

function leerVistaGuardada(): VistaUsuarios | null {
  try {
    const valor = localStorage.getItem(CLAVE_VISTA_USUARIOS);
    return valor === 'grilla' || valor === 'tarjetas' ? valor : null;
  } catch {
    return null;
  }
}

function anchoColumnaUsuario(): number | undefined {
  return typeof window !== 'undefined' && window.matchMedia?.(ANCHO_USUARIO_FIJO).matches ? ANCHO_COLUMNA_USUARIO : undefined;
}

function vistaInicial(): VistaUsuarios {
  const guardada = leerVistaGuardada();
  if (guardada) {
    return guardada;
  }
  return typeof window !== 'undefined' && window.matchMedia?.(ANCHO_GRILLA).matches ? 'grilla' : 'tarjetas';
}

/**
 * Usuarios (SPEC 07, U1 y U3). Dos vistas con la misma búsqueda, el mismo filtro de rol y la misma fuente
 * (GET /api/Users paginado):
 * - Grilla: `CustomStore` con paginado y orden en el servidor, scroll virtual y orden solo por "Usuario" (nombre) y
 *   "Nombre de usuario". Sin header filter, filtros de columna ni export.
 * - Tarjetas: `cc-usuario-tarjeta` en una cuadrícula; páginas de 48 y la siguiente cuando el centinela
 *   (IntersectionObserver) llega a la vista.
 * La vista se recuerda en `localStorage['cc-usuarios-vista']`; `?rol=<nombre>` preselecciona el filtro (lo usa
 * "Ver usuarios" de Roles). El detalle, la edición, el alta y el borrado van en `usuario-panel` (U2).
 *
 * SPEC 09, F3: columna "Cliente", el cliente en las tarjetas y el filtro "Cliente" (con "Administradores (sin
 * cliente)"); `?cliente=<id>|sin-cliente` lo preselecciona (lo usa "Ver usuarios" de Clientes). Con un cliente en el
 * filtro, "Agregar usuario" lo trae elegido.
 * Estilos en theme/styles/_admin.scss.
 */
@Component({
  selector: 'app-admin-users',
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss'
})
export class AdminUsersListComponent implements OnInit, AfterViewInit, DoCheck, OnDestroy {
  @ViewChild(DxDataGridComponent) grilla?: DxDataGridComponent;

  @ViewChild('zonaTarjetas') zonaTarjetas?: ElementRef<HTMLElement>;

  @ViewChildren('tarjeta', { read: ElementRef }) tarjetasRef?: QueryList<ElementRef<HTMLElement>>;

  @ViewChildren('centinela', { read: ElementRef }) centinelas?: QueryList<ElementRef<HTMLElement>>;

  readonly textos = {
    actualizar: $localize`Actualizar`,
    buscar: $localize`Buscar usuarios`,
    filtroRol: $localize`Filtrar por rol`,
    filtroCliente: $localize`Filtrar por cliente`,
    sinClientes: $localize`Ningún cliente coincide.`,
    vista: $localize`Vista de la lista`,
    lista: $localize`Usuarios`,
    cargando: $localize`Cargando…`,
    sinRol: $localize`Sin rol`,
    rol: $localize`Rol`,
    cliente: $localize`Cliente`,
  };

  /** La cruz de los filtros (SPEC 13, C4): vuelve cada uno al valor de "Limpiar filtros". */
  readonly botonesRol = botonesFiltro(this.textos.rol, () => this.quitarFiltro('rol'));

  readonly botonesCliente = botonesFiltro(this.textos.cliente, () => this.quitarFiltro('cliente'));

  readonly tamanoPaginaGrilla = PAGINA_GRILLA;

  readonly esqueleto = Array.from({ length: 8 });

  readonly esqueletoMas = Array.from({ length: 4 });

  /** Cascada de las primeras filas o tarjetas: primera carga, "Actualizar" y cambio de filtros (SPEC 07, C6). */
  readonly cascada = new Cascada();

  /** La fila del usuario abierto en el panel (SPEC 10, G6). */
  private readonly filaElegida = new FilaElegida();

  vista: VistaUsuarios = vistaInicial();

  /** Texto del cuadro de búsqueda y búsqueda aplicada (con debounce). */
  textoBusqueda = '';

  busqueda = '';

  rol = ROL_TODOS;

  opcionesRol: OpcionRol[] = AdminUsersListComponent.opcionesBase();

  /** Filtro de cliente: `todos`, `sin-cliente` o el id de un cliente. */
  cliente = CLIENTE_TODOS;

  readonly textoCliente = textoOpcionCliente;

  /** Opciones del filtro de cliente: las dos fijas y los clientes, con búsqueda remota. */
  readonly fuenteClientes: DataSource<OpcionCliente, string>;

  /** Cliente que trae elegido el alta (el del filtro, si es uno). */
  clienteAlta: IClienteElegido | null = null;

  /** Orden de la última carga de la grilla; las tarjetas lo reusan (por defecto, `nombre`). */
  orden: string | undefined;

  fuenteGrilla: CustomStore<IUserDto, string> | null = null;

  /** Carga desde cero en curso (skeleton y giro de "Actualizar"); las páginas siguientes no cuentan. */
  cargando = true;

  /** Error de carga (C3): `null` sin error; si no, el mensaje de la API ('' si no vino ninguno). */
  error: string | null = null;

  /** Total de usuarios con los filtros actuales (-1: todavía no se sabe). */
  total = -1;

  tarjetas: IUserDto[] = [];

  cargandoMas = false;

  errorMas = false;

  panelAbierto = false;

  modoPanel: ModoUsuarioPanel = 'ver';

  usuarioPanel: IUserDto | null = null;

  /**
   * Ancho de la columna "Usuario": fijo desde 600 px. Sin él, DevExtreme la daba por truncada (el email más largo
   * pide más que el reparto parejo) y escondía "Teléfono" aun a 1440 (Impeccable, SPEC 07). Más angosta queda
   * automática, para no desbordar la grilla.
   */
  anchoUsuario: number | undefined = anchoColumnaUsuario();

  /** Cambia con cada carga desde cero: una respuesta vieja no pisa a una nueva. */
  private turno = 0;

  private readonly busquedas = new Subject<string>();

  private readonly suscripciones: Subscription[] = [];

  private pedidoTarjetas?: Subscription;

  private observador?: IntersectionObserver;

  private centinelaObservado: HTMLElement | null = null;

  /** Tarjetas que ya pasaron por la cascada (las páginas siguientes no animan). */
  private tarjetasVistas = new WeakSet<HTMLElement>();

  /** Quien abrió el panel: recibe el foco al cerrarlo. */
  private disparador: HTMLElement | null = null;

  /** Nombre del cliente del filtro (para el alta). */
  private nombreClienteFiltro = '';

  constructor(
    private usuarios: UsersService,
    private morph: MorphService,
    private sesion: SesionService,
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private zone: NgZone,
    clientes: ClientesService,
  ) {
    this.fuenteClientes = crearFuenteClientes(clientes, {
      extras: [
        { id: CLIENTE_TODOS, nombre: $localize`Todos los clientes`, especial: true },
        { id: CLIENTE_FILTRO_SIN_CLIENTE, nombre: $localize`Administradores (sin cliente)`, especial: true },
      ],
    });
  }

  /** Estado de la lista (el de error va aparte, con su mensaje). */
  get estado(): 'vacio' | 'sin-resultados' | null {
    if (this.cargando || this.error !== null || this.total !== 0) {
      return null;
    }
    return this.hayFiltros ? 'sin-resultados' : 'vacio';
  }

  get hayFiltros(): boolean {
    return !!this.busqueda || this.rol !== ROL_TODOS || this.cliente !== CLIENTE_TODOS;
  }

  private static opcionesBase(): OpcionRol[] {
    return [
      { valor: ROL_TODOS, texto: $localize`Todos los roles` },
      { valor: ROL_ADMIN, texto: etiquetaRol(ROL_ADMIN) },
      { valor: ROL_CLIENTE, texto: etiquetaRol(ROL_CLIENTE) },
      { valor: ROL_FILTRO_SIN_ROL, texto: $localize`Sin rol` },
    ];
  }

  ngOnInit(): void {
    const consulta = typeof window !== 'undefined' ? window.matchMedia?.(ANCHO_USUARIO_FIJO) : undefined;
    if (consulta) {
      const alCambiar = () => this.zone.run(() => {
        this.anchoUsuario = anchoColumnaUsuario();
      });
      consulta.addEventListener('change', alCambiar);
      this.suscripciones.push(new Subscription(() => consulta.removeEventListener('change', alCambiar)));
    }
    this.suscripciones.push(
      this.busquedas.pipe(debounceTime(ESPERA_BUSQUEDA_MS)).subscribe(() => this.aplicarBusqueda()),
      // `?rol=<nombre>` (desde "Ver usuarios" de Roles) y `?cliente=<id>|sin-cliente` (desde Clientes). La primera
      // emisión es síncrona: arranca la primera carga.
      this.route.queryParamMap.subscribe((parametros) => {
        const rol = this.rolDeParametro(parametros.get('rol'));
        const cliente = parametros.get('cliente')?.trim() || CLIENTE_TODOS;
        if (rol !== this.rol || cliente !== this.cliente || this.turno === 0) {
          this.rol = rol;
          if (cliente !== this.cliente) {
            this.nombreClienteFiltro = '';
          }
          this.cliente = cliente;
          this.recargar();
        }
      }),
    );
  }

  ngAfterViewInit(): void {
    this.suscripciones.push(
      this.tarjetasRef?.changes.subscribe(() => this.prepararCascadaTarjetas()) ?? Subscription.EMPTY,
      this.centinelas?.changes.subscribe(() => this.observarCentinela()) ?? Subscription.EMPTY,
    );
    this.observarCentinela();
  }

  /** La fila elegida sigue al panel: se marca al abrirlo, cambia con otro usuario y se apaga en el alta o al cerrarlo. */
  ngDoCheck(): void {
    const elegido = this.vista === 'grilla' && this.panelAbierto && this.modoPanel !== 'alta' ? this.usuarioPanel?.id : null;
    this.filaElegida.revisar(this.grilla?.instance, elegido);
  }

  ngOnDestroy(): void {
    this.suscripciones.forEach((s) => s.unsubscribe());
    this.pedidoTarjetas?.unsubscribe();
    this.observador?.disconnect();
    this.fuenteClientes.dispose();
  }

  nombre(usuario: IUserDto): string {
    return nombreCompleto(usuario);
  }

  etiqueta(rol: string): string {
    return etiquetaRol(rol);
  }

  porId(_indice: number, usuario: IUserDto): string {
    return usuario.id;
  }

  // ---------- Filtros y vista ----------

  alEscribirBusqueda(e: DxTextBoxTypes.ValueChangedEvent): void {
    this.textoBusqueda = e.value ?? '';
    this.busquedas.next(this.textoBusqueda);
  }

  /** Aplica la búsqueda escrita (Enter, o 300 ms después de la última tecla). */
  aplicarBusqueda(): void {
    const busqueda = this.textoBusqueda.trim();
    if (busqueda === this.busqueda) {
      return;
    }
    this.busqueda = busqueda;
    this.recargar();
  }

  alCambiarRol(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const rol = (e.value as string | null) ?? ROL_TODOS;
    if (rol === this.rol) {
      return;
    }
    this.rol = rol;
    this.sincronizarUrl();
    this.recargar();
  }

  alCambiarCliente(e: DxSelectBoxTypes.ValueChangedEvent): void {
    const cliente = (e.value as string | null) ?? CLIENTE_TODOS;
    const opcion = e.component.option('selectedItem') as OpcionCliente | null;
    this.nombreClienteFiltro = opcion && !opcion.especial ? opcion.nombre : '';
    if (cliente === this.cliente) {
      return;
    }
    this.cliente = cliente;
    this.sincronizarUrl();
    this.recargar();
  }

  quitarFiltro(filtro: 'rol' | 'cliente'): void {
    if (filtro === 'rol' ? this.rol === ROL_TODOS : this.cliente === CLIENTE_TODOS) {
      return;
    }
    if (filtro === 'rol') {
      this.rol = ROL_TODOS;
    } else {
      this.cliente = CLIENTE_TODOS;
      this.nombreClienteFiltro = '';
    }
    this.sincronizarUrl();
    this.recargar();
  }

  limpiarFiltros(): void {
    this.textoBusqueda = '';
    this.busqueda = '';
    this.rol = ROL_TODOS;
    this.cliente = CLIENTE_TODOS;
    this.nombreClienteFiltro = '';
    this.sincronizarUrl();
    this.recargar();
  }

  elegirVista(vista: VistaUsuarios): void {
    try {
      localStorage.setItem(CLAVE_VISTA_USUARIOS, vista);
    } catch {
      // Sin almacenamiento la elección dura lo que la pantalla.
    }
    if (vista === this.vista) {
      return;
    }
    this.vista = vista;
    this.recargar();
  }

  actualizar(): void {
    this.recargar();
  }

  // ---------- Grilla ----------

  onRowPrepared(e: DxDataGridTypes.RowPreparedEvent): void {
    if (e.rowType === 'data') {
      this.cascada.preparar(e.rowElement);
      this.filaElegida.preparar(e.rowElement, e.key);
    }
  }

  onContentReady(): void {
    this.cascada.listo();
    medirFilasGrilla(this.grilla?.instance.element());
  }

  alClicFila(e: DxDataGridTypes.RowClickEvent<IUserDto, string>): void {
    if (e.rowType !== 'data' || !e.data) {
      return;
    }
    const celda = (e.event?.target as Element | null)?.closest?.('td');
    this.abrirUsuario(e.data, e.rowElement, (celda as HTMLElement | null) ?? e.rowElement);
  }

  /** Enter sobre una fila abre su panel, como el clic. */
  alTeclaGrilla(e: DxDataGridTypes.KeyDownEvent): void {
    const evento = e.event as unknown as KeyboardEvent | undefined;
    if (evento?.key !== 'Enter') {
      return;
    }
    const fila = (evento.target as Element | null)?.closest?.('.dx-data-row');
    const visible = fila
      ? e.component.getVisibleRows().find((row) => e.component.getRowElement(row.rowIndex)?.[0] === fila)
      : undefined;
    if (!fila || visible?.rowType !== 'data' || !visible.data) {
      return;
    }
    evento.preventDefault();
    this.abrirUsuario(visible.data as IUserDto, fila, evento.target as HTMLElement);
  }

  // ---------- Tarjetas ----------

  alClicTarjeta(usuario: IUserDto, evento: MouseEvent): void {
    const tarjeta = evento.currentTarget as HTMLElement;
    this.abrirUsuario(usuario, tarjeta, tarjeta);
  }

  cargarMasTarjetas(): void {
    this.cargarTarjetas(false);
  }

  // ---------- Panel ----------

  agregarUsuario(e: DxButtonTypes.ClickEvent): void {
    const boton = e.element as HTMLElement;
    this.disparador = boton;
    const abrir = () => {
      this.usuarioPanel = null;
      this.clienteAlta = this.clienteDelFiltro();
      this.modoPanel = 'alta';
      this.panelAbierto = true;
    };
    if (this.panelAbierto) {
      abrir();
      return;
    }
    this.morph.run(boton, abrir, () => document.querySelector('usuario-panel .cc-usuario-panel.is-abierto'));
  }

  alCambiarPanel(abierto: boolean): void {
    this.panelAbierto = abierto;
    if (!abierto) {
      this.devolverFoco();
    }
  }

  /** Creado o guardado: aviso, recarga de la página actual y destello en la fila o tarjeta (C9). */
  alGuardarUsuario({ usuario, creado }: UsuarioGuardado): void {
    avisar(creado ? $localize`Usuario creado.` : $localize`Usuario actualizado.`, 'exito');
    // Si mientras guardaba se abrió otro usuario, el panel sigue con ese.
    if (!this.usuarioPanel || this.usuarioPanel.id === usuario.id) {
      this.usuarioPanel = usuario;
    }
    this.actualizarSesionSiEsPropio(usuario);
    this.refrescar(usuario.id);
  }

  /** Borrado: la fila o tarjeta sale (cc-sale), se recarga la lista y se avisa. */
  async alBorrarUsuario(usuario: IUserDto): Promise<void> {
    this.panelAbierto = false;
    this.disparador = null;
    const indice = this.tarjetas.findIndex((u) => u.id === usuario.id);
    await animarSalida(this.elementosDe(usuario.id));
    if (this.vista === 'tarjetas') {
      this.tarjetas = this.tarjetas.filter((u) => u.id !== usuario.id);
      this.total = Math.max(0, this.total - 1);
    }
    this.refrescar();
    avisar($localize`Usuario borrado.`, 'exito');
    this.enfocarDespuesDeBorrar(indice);
  }

  // ---------- Privados ----------

  /** Abre el panel en `ver`. Con el panel cerrado, la fila o tarjeta se transforma en él (Morph). */
  private abrirUsuario(usuario: IUserDto, origen: Element | null, disparador: HTMLElement | null): void {
    this.disparador = disparador;
    const abrir = () => {
      this.usuarioPanel = usuario;
      this.modoPanel = 'ver';
      this.panelAbierto = true;
    };
    if (this.panelAbierto) {
      abrir();
      return;
    }
    this.morph.run(origen, abrir, () => document.querySelector('usuario-panel .cc-usuario-panel.is-abierto'));
  }

  /** Carga desde cero de la vista actual: skeleton, cascada y vuelta al principio de la lista. */
  private recargar(): void {
    this.turno += 1;
    this.cascada.armar();
    this.tarjetasVistas = new WeakSet<HTMLElement>();
    this.error = null;
    this.total = -1;
    this.cargando = true;
    this.errorMas = false;
    this.cargandoMas = false;
    this.pedidoTarjetas?.unsubscribe();
    if (this.vista === 'grilla') {
      this.tarjetas = [];
      this.fuenteGrilla = this.crearFuenteGrilla(this.turno);
    } else {
      this.fuenteGrilla = null;
      this.cargarTarjetas(true);
    }
  }

  /** Vuelve a pedir lo que se ve, sin skeleton ni cascada, y destella el usuario guardado. */
  private refrescar(destacarId?: string): void {
    if (this.vista === 'grilla') {
      const grilla = this.grilla?.instance;
      if (!grilla) {
        return;
      }
      Promise.resolve(grilla.refresh()).then(() => {
        if (destacarId) {
          const indice = grilla.getRowIndexByKey(destacarId);
          if (indice >= 0) {
            destacarFilaGuardada(grilla.getRowElement(indice));
          }
        }
      });
      return;
    }
    this.recargarTarjetas(destacarId);
  }

  private crearFuenteGrilla(turno: number): CustomStore<IUserDto, string> {
    return new CustomStore<IUserDto, string>({
      key: 'id',
      load: (opciones: LoadOptions<IUserDto>) => {
        const orden = this.ordenDe(opciones.sort);
        this.orden = orden;
        const take = Math.min(TAKE_MAXIMO_USUARIOS, opciones.take && opciones.take > 0 ? opciones.take : PAGINA_GRILLA);
        return lastValueFrom(this.usuarios.listar({
          skip: opciones.skip ?? 0,
          take,
          orden,
          busqueda: this.busqueda,
          rol: this.rolConsulta(),
          cliente: this.clienteConsulta(),
        })).then(
          (pagina) => {
            if (turno === this.turno) {
              this.total = pagina.total;
              this.error = null;
              this.cargando = false;
            }
            return { data: pagina.items, totalCount: pagina.total };
          },
          (error: unknown) => {
            // El 401 lo resuelve el interceptor (vuelve al login); el resto es un estado con "Reintentar" (C3).
            if (turno === this.turno) {
              this.error = mensajeApi(error) ?? '';
              this.cargando = false;
            }
            throw error;
          },
        );
      },
    });
  }

  /** El orden de la grilla en el formato de la API; sin orden, la API usa `nombre`. */
  private ordenDe(orden: LoadOptions<IUserDto>['sort']): string | undefined {
    const primero = Array.isArray(orden) ? orden[0] : orden;
    if (!primero) {
      return undefined;
    }
    const descriptor = primero as { selector?: unknown; desc?: boolean } | string;
    const selector = typeof descriptor === 'string' ? descriptor : descriptor.selector;
    const campo = typeof selector === 'string' ? ORDEN_POR_CAMPO[selector] : undefined;
    if (!campo) {
      return undefined;
    }
    return typeof descriptor === 'object' && descriptor.desc ? `-${campo}` : campo;
  }

  private rolConsulta(): string | undefined {
    return this.rol === ROL_TODOS ? undefined : this.rol;
  }

  private clienteConsulta(): string | undefined {
    return this.cliente === CLIENTE_TODOS ? undefined : this.cliente;
  }

  /** El cliente del filtro, si es uno (no "Todos" ni "Administradores"). */
  private clienteDelFiltro(): IClienteElegido | null {
    return this.cliente === CLIENTE_TODOS || this.cliente === CLIENTE_FILTRO_SIN_CLIENTE
      ? null
      : { id: this.cliente, nombre: this.nombreClienteFiltro };
  }

  /** `Admin`, `Cliente`, `sin-rol` u otro rol (que se suma a las opciones con su nombre). */
  private rolDeParametro(valor: string | null): string {
    const rol = valor?.trim();
    if (!rol) {
      return ROL_TODOS;
    }
    const base = AdminUsersListComponent.opcionesBase();
    const conocida = base.find((opcion) => opcion.valor.toLowerCase() === rol.toLowerCase());
    if (conocida) {
      this.opcionesRol = base;
      return conocida.valor;
    }
    this.opcionesRol = [...base, { valor: rol, texto: rol }];
    return rol;
  }

  /** La URL refleja los filtros de rol y cliente sin navegar (así no se repite la transición de página). */
  private sincronizarUrl(): void {
    const rol = this.rolConsulta();
    const url = this.router.serializeUrl(this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: { rol: rol ?? null, cliente: this.clienteConsulta() ?? null },
      queryParamsHandling: 'merge',
    }));
    this.location.replaceState(url);
  }

  private cargarTarjetas(desdeCero: boolean): void {
    if (!desdeCero && (this.cargando || this.cargandoMas || this.error !== null || this.tarjetas.length >= this.total)) {
      return;
    }
    if (desdeCero) {
      this.tarjetas = [];
    } else {
      this.cargandoMas = true;
      this.errorMas = false;
    }
    const turno = this.turno;
    this.pedidoTarjetas = this.usuarios.listar({
      skip: desdeCero ? 0 : this.tarjetas.length,
      take: PAGINA_TARJETAS,
      orden: this.orden,
      busqueda: this.busqueda,
      rol: this.rolConsulta(),
      cliente: this.clienteConsulta(),
    }).subscribe({
      next: (pagina) => {
        if (turno !== this.turno) {
          return;
        }
        const vistos = new Set(this.tarjetas.map((u) => u.id));
        const nuevos = pagina.items.filter((u) => !vistos.has(u.id));
        this.tarjetas = [...this.tarjetas, ...nuevos];
        // Una página sin usuarios nuevos corta la carga infinita aunque el total diga otra cosa.
        this.total = nuevos.length || desdeCero ? pagina.total : this.tarjetas.length;
        this.cargando = false;
        this.cargandoMas = false;
        this.revisarCentinela();
      },
      error: (error: unknown) => {
        if (turno !== this.turno) {
          return;
        }
        if (desdeCero) {
          this.error = mensajeApi(error) ?? '';
          this.cargando = false;
        } else {
          this.errorMas = true;
          this.cargandoMas = false;
        }
      },
    });
  }

  /** Vuelve a pedir las páginas ya cargadas (después de guardar o borrar) y destella el usuario guardado. */
  private recargarTarjetas(destacarId?: string): void {
    this.pedidoTarjetas?.unsubscribe();
    this.cargandoMas = false;
    const turno = ++this.turno;
    const paginas = Math.max(1, Math.ceil(this.tarjetas.length / PAGINA_TARJETAS));
    const consultas = Array.from({ length: paginas }, (_, i) => this.usuarios.listar({
      skip: i * PAGINA_TARJETAS,
      take: PAGINA_TARJETAS,
      orden: this.orden,
      busqueda: this.busqueda,
      rol: this.rolConsulta(),
      cliente: this.clienteConsulta(),
    }));
    this.pedidoTarjetas = forkJoin(consultas).subscribe({
      next: (resultado) => {
        if (turno !== this.turno) {
          return;
        }
        const porId = new Map<string, IUserDto>();
        resultado.forEach((pagina) => pagina.items.forEach((u) => porId.set(u.id, u)));
        this.tarjetas = Array.from(porId.values());
        this.total = resultado[resultado.length - 1]?.total ?? this.tarjetas.length;
        this.cargando = false;
        if (destacarId) {
          // Después de pintar la lista nueva (trackBy conserva las tarjetas que siguen).
          window.setTimeout(() => destacarFilaGuardada(this.elementosDe(destacarId)));
        }
        this.revisarCentinela();
      },
      error: (error: unknown) => {
        if (turno === this.turno) {
          avisar(avisoDeError($localize`No se pudo actualizar la lista de usuarios.`, error), 'error');
        }
      },
    });
  }

  /** La fila (sus `tr`) o la tarjeta del usuario, si se ve. */
  private elementosDe(id: string): Element[] {
    if (this.vista === 'grilla') {
      const grilla = this.grilla?.instance;
      const indice = grilla ? grilla.getRowIndexByKey(id) : -1;
      return grilla && indice >= 0 ? Array.from(grilla.getRowElement(indice) ?? []) : [];
    }
    const tarjeta = this.zonaTarjetas?.nativeElement
      .querySelector(`.cc-usuario-tarjeta[data-usuario-id="${CSS.escape(id)}"]`);
    return tarjeta ? [tarjeta] : [];
  }

  /** Cascada de las tarjetas nuevas de una carga desde cero (las de "cargar más" aparecen sin animar). */
  private prepararCascadaTarjetas(): void {
    const nuevas = (this.tarjetasRef?.toArray() ?? [])
      .map((ref) => ref.nativeElement)
      .filter((el) => !this.tarjetasVistas.has(el));
    nuevas.forEach((el) => {
      this.tarjetasVistas.add(el);
      this.cascada.preparar(el);
    });
    if (nuevas.length) {
      this.cascada.listo();
    }
  }

  private observarCentinela(): void {
    const centinela = this.centinelas?.first?.nativeElement ?? null;
    if (centinela === this.centinelaObservado) {
      return;
    }
    this.observador?.disconnect();
    this.observador = undefined;
    this.centinelaObservado = centinela;
    if (!centinela || typeof IntersectionObserver === 'undefined') {
      return;
    }
    this.observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) {
        this.zone.run(() => this.cargarTarjetas(false));
      }
    }, { root: this.zonaTarjetas?.nativeElement ?? null, rootMargin: '0px 0px 320px 0px' });
    this.observador.observe(centinela);
  }

  /**
   * Después de cargar una página: si el centinela sigue a la vista (pantalla alta, pocas tarjetas), el observador
   * no vuelve a avisar solo. Dejar de observarlo y volver a hacerlo dispara un aviso con el estado actual.
   */
  private revisarCentinela(): void {
    window.setTimeout(() => {
      const centinela = this.centinelaObservado;
      if (this.observador && centinela) {
        this.observador.unobserve(centinela);
        this.observador.observe(centinela);
      }
    });
  }

  private devolverFoco(): void {
    const disparador = this.disparador;
    const id = this.usuarioPanel?.id;
    this.disparador = null;
    window.setTimeout(() => {
      if (disparador?.isConnected) {
        disparador.focus({ preventScroll: true });
        return;
      }
      // La fila o tarjeta se volvió a pintar (después de guardar): el foco va a la versión nueva.
      const nuevo = id ? this.elementosDe(id)[0] : null;
      if (nuevo instanceof HTMLElement && this.vista === 'tarjetas') {
        nuevo.focus({ preventScroll: true });
      } else if (nuevo && this.grilla) {
        const celda = nuevo.querySelector('td');
        if (celda) {
          this.grilla.instance.focus(celda);
        }
      }
    });
  }

  private enfocarDespuesDeBorrar(indice: number): void {
    window.setTimeout(() => {
      const zona = this.zonaTarjetas?.nativeElement;
      const tarjetas = zona ? Array.from(zona.querySelectorAll<HTMLElement>('.cc-usuario-tarjeta[data-usuario-id]')) : [];
      const destino = tarjetas[Math.min(Math.max(indice, 0), tarjetas.length - 1)]
        ?? document.querySelector<HTMLElement>('.cc-usuarios-agregar');
      destino?.focus({ preventScroll: true });
    });
  }

  /**
   * Si el admin se editó a sí mismo, el toolbar muestra enseguida el nombre y la foto nuevos. Los roles quedan los
   * de la sesión: un cambio de roles recién se aplica al volver a iniciar sesión.
   */
  private actualizarSesionSiEsPropio(usuario: IUserDto): void {
    const guardado = leerUsuarioGuardado();
    if (!guardado || guardado.id !== usuario.id) {
      return;
    }
    const actualizado: IUserDto = { ...guardado, ...usuario, roles: guardado.roles };
    actualizarUsuarioGuardado(actualizado);
    this.sesion.establecer(actualizado);
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxDataGridModule,
    DxSelectBoxModule,
    DxTextBoxModule,
    GridSkeletonModule,
    EncabezadoPaginaModule,
    EstadoVacioModule,
    SalidaModule,
    SpotlightModule,
    UserAvatarModule,
    UsuarioPanelModule,
  ],
  declarations: [AdminUsersListComponent],
})
export class AdminUsersListModule { }
