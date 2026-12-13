import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subscription, finalize } from 'rxjs';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxTextAreaModule } from 'devextreme-angular/ui/text-area';
import { DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import { AnalyticsService } from 'src/app/core/analytics/analytics.service';
import { avisar } from 'src/app/core/avisos/avisos';
import { confirmar, escaparHtml } from 'src/app/core/avisos/confirmar';
import {
  ICliente, IClienteResumen, IGuardarCliente, cuitValido, formatoCuit,
} from 'src/app/core/clientes/cliente';
import { ClientesService } from 'src/app/core/clientes/clientes.service';
import { IApiResponseData } from 'src/app/core/models/response/response';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { formatFechaHora } from 'src/app/core/liquidaciones/liquidaciones.formato';
import { BotonEstadoModule, EstadoBoton } from '../../utils/boton-estado/boton-estado.component';
import { OpcionAcentoNula, SelectorAcentoModule } from '../../utils/selector-acento/selector-acento.component';
import { claveAcento, nombreAcento } from 'src/app/core/apariencia/acentos';
import { IdAcento } from 'src/app/core/apariencia/apariencia';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { enfocarPrimerInvalido } from 'src/app/core/avisos/validacion';

export type ModoClientePanel = 'ver' | 'editar' | 'alta';

/** Lo que la lista necesita después de guardar: el cliente como quedó y si es nuevo. */
export interface ClienteGuardado {
  cliente: ICliente;
  creado: boolean;
}

interface FormularioCliente {
  nombre: string;
  cuit: string;
  emailContacto: string;
  notas: string;
  /** Color (SPEC 12, I3): `null` es "Sin color". */
  acento: IdAcento | null;
}

type AccionCliente = 'alta' | 'editar' | 'suspender' | 'reactivar' | 'borrar' | 'detalle';

/** Límites de la API (SPEC 09, A5). */
export const LARGO_MINIMO_NOMBRE_CLIENTE = 2;
export const LARGO_NOMBRE_CLIENTE = 200;
export const LARGO_NOTAS_CLIENTE = 1000;
export const LARGO_EMAIL_CLIENTE = 256;

/** El resumen como detalle (sin notas ni fecha de suspensión) mientras llega el detalle. */
function comoDetalle(cliente: IClienteResumen | ICliente): ICliente {
  return { notas: null, fechaSuspensionUtc: null, ...cliente };
}

/**
 * Panel de cliente (SPEC 09, F1). Se abre al costado de la grilla de Clientes con Morph desde la fila o desde
 * "Agregar cliente", como el panel de usuario (mismos estilos `.cc-usuario-panel`, en theme/styles/_admin.scss).
 *
 * - `ver`: estado, CUIT, email, usuarios, liquidaciones, última carga, alta y notas (el detalle se pide al abrir), y
 *   las acciones "Agregar usuario", "Ver usuarios", "Ver registro" y "Operar como este cliente" (las resuelve la
 *   página). Al pie, "Editar", "Suspender" / "Reactivar" y "Borrar" (solo sin usuarios ni liquidaciones).
 * - `editar` y `alta`: nombre (obligatorio, 2 a 200), CUIT (opcional, con el dígito verificador), email de contacto y
 *   notas (hasta 1000). Los errores de la API van dentro del panel con `role="alert"`.
 */
@Component({
  selector: 'cliente-panel',
  templateUrl: './cliente-panel.component.html',
})
export class ClientePanelComponent implements OnChanges, OnDestroy {
  @ViewChild(DxValidationGroupComponent) grupo?: DxValidationGroupComponent;

  @ViewChild('titulo') titulo?: ElementRef<HTMLElement>;

  @Input() abierto = false;

  @Input() modo: ModoClientePanel = 'ver';

  /** El cliente de la fila (en `alta`, se ignora). */
  @Input() cliente: IClienteResumen | null = null;

  @Output() abiertoChange = new EventEmitter<boolean>();

  @Output() modoChange = new EventEmitter<ModoClientePanel>();

  /** Alta, edición, suspensión o reactivación. */
  @Output() guardado = new EventEmitter<ClienteGuardado>();

  @Output() borrado = new EventEmitter<IClienteResumen>();

  @Output() agregarUsuario = new EventEmitter<IClienteResumen>();

  @Output() verUsuarios = new EventEmitter<IClienteResumen>();

  @Output() verRegistro = new EventEmitter<IClienteResumen>();

  @Output() operar = new EventEmitter<IClienteResumen>();

  readonly largoNombre = LARGO_NOMBRE_CLIENTE;

  readonly largoMinimoNombre = LARGO_MINIMO_NOMBRE_CLIENTE;

  readonly largoNotas = LARGO_NOTAS_CLIENTE;

  readonly largoEmail = LARGO_EMAIL_CLIENTE;

  readonly textos = {
    cerrar: $localize`Cerrar el panel`,
    nuevo: $localize`Nuevo cliente`,
    editar: $localize`Editar cliente`,
    ver: $localize`Cliente`,
    crear: $localize`Crear cliente`,
    guardar: $localize`Guardar`,
    activo: $localize`Activo`,
    suspendido: $localize`Suspendido`,
    sinCargas: $localize`Sin cargas todavía`,
    sinColor: $localize`Sin color`,
    noBorrar: $localize`Solo se puede borrar un cliente sin usuarios ni liquidaciones. Suspendelo en lugar de borrarlo.`,
  };

  readonly textosAccion = {
    suspender: $localize`Suspender`,
    reactivar: $localize`Reactivar`,
    suspendiendo: $localize`Suspendiendo…`,
    reactivando: $localize`Reactivando…`,
  };

  formulario: FormularioCliente = ClientePanelComponent.formularioVacio();

  /** Detalle del cliente (con notas y fecha de suspensión); mientras llega, el resumen de la fila. */
  detalle: ICliente | null = null;

  cargandoDetalle = false;

  estadoGuardar: EstadoBoton = 'inicial';

  /** Botones con estado (SPEC 13, B2): "Borrar cliente" y "Suspender" / "Reactivar". */
  estadoBorrar: EstadoBoton = 'inicial';

  estadoActivar: EstadoBoton = 'inicial';

  /** Lo que hace el botón de estado: mientras muestra el éxito conserva el texto de lo que hizo. */
  private accionHecha: 'suspender' | 'reactivar' | null = null;

  /** El cliente borrado mientras "Borrar cliente" muestra el éxito: se avisa a la página al terminar. */
  private borradoPendiente: IClienteResumen | null = null;

  /** Mensajes de error del último intento, en líneas. */
  error: string[] | null = null;

  /** Cambia para volver a crear el formulario (editores y validación limpios). */
  claveFormulario = 0;

  private pedidoDetalle?: Subscription;

  private enfoque = 0;

  /** Sube con cada formulario nuevo: la respuesta de un guardado anterior ya no toca el panel. */
  private versionGuardado = 0;

  constructor(private clientes: ClientesService, private analytics: AnalyticsService) { }

  get ocupado(): boolean {
    return this.estadoGuardar !== 'inicial' || this.estadoBorrar !== 'inicial' || this.estadoActivar !== 'inicial';
  }

  /** "Suspender" o "Reactivar", según el cliente (o lo que se hizo, mientras el botón muestra el éxito). */
  get accionActivar(): 'suspender' | 'reactivar' {
    if (this.estadoActivar !== 'inicial' && this.accionHecha) {
      return this.accionHecha;
    }
    return this.activo ? 'suspender' : 'reactivar';
  }

  get textoModo(): string {
    if (this.modo === 'alta') {
      return this.textos.nuevo;
    }
    return this.modo === 'editar' ? this.textos.editar : this.textos.ver;
  }

  get tituloPanel(): string {
    return this.modo === 'alta' ? this.textos.nuevo : (this.detalle?.nombre ?? this.cliente?.nombre ?? '');
  }

  /** Borrar solo sin usuarios ni liquidaciones (la API responde 409 si no). */
  get puedeBorrar(): boolean {
    const c = this.detalle ?? this.cliente;
    return !!c && c.cantidadUsuarios === 0 && c.cantidadLiquidaciones === 0;
  }

  get activo(): boolean {
    return (this.detalle ?? this.cliente)?.activo !== false;
  }

  private static formularioVacio(): FormularioCliente {
    return { nombre: '', cuit: '', emailContacto: '', notas: '', acento: null };
  }

  /** La opción "Sin color" del campo Color. */
  get opcionSinColor(): OpcionAcentoNula {
    return { nombre: this.textos.sinColor, muestra: null };
  }

  nombreColor(acento: IdAcento | null | undefined): string {
    return acento ? nombreAcento(acento) : this.textos.sinColor;
  }

  muestraColor(acento: IdAcento): string {
    return `var(--cc-muestra-${claveAcento(acento)})`;
  }

  /** CUIT opcional: vacío vale; con valor, 11 dígitos y el verificador. */
  validarCuit = (e: { value?: string }): boolean => !(e.value ?? '').trim() || cuitValido(e.value);

  ngOnChanges(changes: SimpleChanges): void {
    const abriendo = !!changes['abierto'] && this.abierto && !changes['abierto'].previousValue;
    // Si desde afuera cambian el modo o el cliente mientras guarda o muestra el éxito (se toca otra fila, por ejemplo),
    // el botón con estado desaparece sin volver a `inicial` y el panel quedaría ocupado: ese guardado se da por cerrado.
    // La página que actualiza `cliente` con la respuesta del guardado no cuenta (es el mismo cliente).
    const otroCliente = !!changes['cliente'] && !!this.cliente && this.cliente.id !== this.detalle?.id;
    if (this.estadoGuardar !== 'inicial' && (!!changes['modo'] || otroCliente)) {
      this.estadoGuardar = 'inicial';
    }
    // Lo mismo con borrar, suspender y reactivar (SPEC 13, B2).
    if (!!changes['modo'] || otroCliente || abriendo) {
      this.estadoActivar = 'inicial';
      if (this.estadoBorrar !== 'inicial') {
        this.terminarBorrado();
      }
    }
    if (abriendo || ((changes['modo'] || changes['cliente']) && this.estadoGuardar === 'inicial')) {
      this.preparar(abriendo || !!changes['cliente']);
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
    this.pedidoDetalle?.unsubscribe();
  }

  cuit(valor: string | null | undefined): string {
    return formatoCuit(valor);
  }

  fechaHora(valor: string | null | undefined): string {
    return formatFechaHora(valor);
  }

  cerrar(): void {
    if (!this.abierto) {
      return;
    }
    this.abierto = false;
    this.abiertoChange.emit(false);
  }

  alEscape(event: Event): void {
    event.stopPropagation();
    this.cerrar();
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

  /** El CUIT se muestra con guiones al salir del campo (la API acepta los dos formatos). */
  alSalirCuit(): void {
    const digitos = (this.formulario.cuit ?? '').replace(/\D/g, '');
    if (digitos.length === 11) {
      this.formulario.cuit = formatoCuit(digitos);
    }
  }

  emitir(salida: EventEmitter<IClienteResumen>): void {
    const cliente = this.detalle ?? this.cliente;
    if (cliente && !this.ocupado) {
      salida.emit(cliente);
    }
  }

  guardar(): void {
    if (this.ocupado || this.modo === 'ver') {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      this.analytics.trackValidation('cliente', resultado.brokenRules);
      // El foco va al primer campo inválido (SPEC 13, M4).
      enfocarPrimerInvalido(resultado);
      return;
    }
    const f = this.formulario;
    const datos: IGuardarCliente = {
      nombre: f.nombre.trim(),
      cuit: f.cuit?.trim() ? f.cuit.trim() : null,
      emailContacto: f.emailContacto?.trim() ? f.emailContacto.trim() : null,
      notas: f.notas?.trim() ? f.notas.trim() : null,
      acento: f.acento ?? null,
    };
    const alta = this.modo === 'alta';
    const id = this.cliente?.id;
    if (!alta && !id) {
      return;
    }
    this.error = null;
    this.estadoGuardar = 'cargando';
    const version = this.versionGuardado;
    const pedido: Observable<IApiResponseData<ICliente>> = alta ? this.clientes.crear(datos) : this.clientes.actualizar(id!, datos);
    pedido.subscribe({
      next: (respuesta) => {
        if (version !== this.versionGuardado) {
          // El panel ya muestra otra cosa: solo se avisa a la página para que actualice la lista.
          if (respuesta?.data) {
            this.guardado.emit({ cliente: respuesta.data, creado: alta });
          }
          return;
        }
        const anterior = this.detalle ?? (this.cliente ? comoDetalle(this.cliente) : null);
        const cliente: ICliente = respuesta?.data ?? {
          ...(anterior ?? {
            id: '', activo: true, fechaAltaUtc: new Date().toISOString(), cantidadUsuarios: 0, cantidadLiquidaciones: 0,
            ultimaCargaUtc: null, fechaSuspensionUtc: null,
          }),
          ...datos,
        } as ICliente;
        this.detalle = cliente;
        this.estadoGuardar = 'exito';
        this.guardado.emit({ cliente, creado: alta });
      },
      error: (error) => {
        const mensajes = this.mensajesError(error, alta ? 'alta' : 'editar');
        if (version !== this.versionGuardado) {
          avisar({ titulo: $localize`No se pudo guardar el cliente.`, detalle: mensajes.join(' ') }, 'error');
          return;
        }
        this.estadoGuardar = 'inicial';
        this.error = mensajes;
      },
    });
  }

  /** El botón volvió a `inicial` después del éxito: el panel pasa a ver el cliente guardado. */
  alTerminarGuardado(estado: EstadoBoton): void {
    this.estadoGuardar = estado;
    if (estado === 'inicial') {
      this.cambiarModo('ver');
    }
  }

  async suspenderOReactivar(): Promise<void> {
    const cliente = this.detalle ?? this.cliente;
    if (!cliente?.id || this.ocupado) {
      return;
    }
    const suspender = cliente.activo !== false;
    const nombre = escaparHtml(cliente.nombre);
    const confirmado = await confirmar({
      titulo: suspender ? $localize`Suspender cliente` : $localize`Reactivar cliente`,
      mensaje: suspender ? $localize`¿Suspender a ${nombre}:nombre:?` : $localize`¿Reactivar a ${nombre}:nombre:?`,
      consecuencia: suspender
        ? $localize`Sus usuarios no van a poder entrar hasta que lo reactives. Sus datos no se tocan.`
        : $localize`Sus usuarios van a poder volver a entrar.`,
      accion: suspender ? $localize`Suspender` : $localize`Reactivar`,
      tono: suspender ? 'atencion' : 'neutro',
    });
    if (!confirmado) {
      return;
    }
    this.accionHecha = suspender ? 'suspender' : 'reactivar';
    this.estadoActivar = 'cargando';
    this.error = null;
    (suspender ? this.clientes.suspender(cliente.id) : this.clientes.reactivar(cliente.id)).subscribe({
      next: (respuesta) => {
        const actualizado: ICliente = respuesta?.data ?? {
          ...comoDetalle(cliente),
          activo: !suspender,
          fechaSuspensionUtc: suspender ? new Date().toISOString() : null,
        };
        const vigente = (this.detalle ?? this.cliente)?.id === cliente.id;
        if (vigente) {
          this.detalle = actualizado;
          this.estadoActivar = 'exito';
        }
        this.guardado.emit({ cliente: actualizado, creado: false });
        avisar(
          suspender
            ? { titulo: $localize`Cliente suspendido.`, detalle: $localize`Sus usuarios ya no pueden entrar.` }
            : $localize`Cliente reactivado.`,
          suspender ? 'aviso' : 'exito',
        );
      },
      error: (error) => {
        if ((this.detalle ?? this.cliente)?.id === cliente.id) {
          this.estadoActivar = 'inicial';
          this.error = this.mensajesError(error, suspender ? 'suspender' : 'reactivar');
        }
      },
    });
  }

  async borrar(): Promise<void> {
    const cliente = this.detalle ?? this.cliente;
    if (!cliente?.id || !this.puedeBorrar || this.ocupado) {
      return;
    }
    const nombre = escaparHtml(cliente.nombre);
    const confirmado = await confirmar({
      titulo: $localize`Borrar cliente`,
      mensaje: $localize`¿Borrar a ${nombre}:nombre:?`,
      consecuencia: $localize`También se borra su plan de cuentas. Esta acción no se puede deshacer.`,
      accion: $localize`Borrar`,
      tono: 'peligro',
      escribir: cliente.nombre,
    });
    if (!confirmado) {
      return;
    }
    this.estadoBorrar = 'cargando';
    this.error = null;
    this.clientes.borrar(cliente.id).subscribe({
      next: () => {
        if ((this.detalle ?? this.cliente)?.id !== cliente.id) {
          this.borrado.emit(cliente);
          return;
        }
        // El check se ve 1,2 s y recién ahí el panel se cierra (alTerminarBorrado), como cambiar-clave-popup.
        this.borradoPendiente = cliente;
        this.estadoBorrar = 'exito';
      },
      error: (error) => {
        if ((this.detalle ?? this.cliente)?.id === cliente.id) {
          this.estadoBorrar = 'inicial';
          this.error = this.mensajesError(error, 'borrar');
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
    const cliente = this.borradoPendiente;
    this.borradoPendiente = null;
    if (cliente) {
      this.borrado.emit(cliente);
    }
  }

  /**
   * Los textos que el front ya conoce van traducidos; el resto es el mensaje de la API (en español) o, sin mensaje,
   * uno genérico por acción.
   */
  private mensajesError(error: unknown, accion: AccionCliente): string[] {
    const generico = {
      alta: $localize`No se pudo crear el cliente.`,
      editar: $localize`No se pudieron guardar los cambios.`,
      suspender: $localize`No se pudo suspender el cliente.`,
      reactivar: $localize`No se pudo reactivar el cliente.`,
      borrar: $localize`No se pudo borrar el cliente.`,
      detalle: $localize`No se pudo cargar el detalle del cliente.`,
    }[accion];
    if (!(error instanceof HttpErrorResponse)) {
      return [generico];
    }
    const cuerpo = error.error as { message?: unknown; errors?: unknown } | null;
    const mensaje = typeof cuerpo?.message === 'string' ? cuerpo.message.trim() : '';
    const errores = Array.isArray(cuerpo?.errors)
      ? cuerpo.errors.filter((e): e is string => typeof e === 'string' && !!e.trim())
      : [];
    const conocidos: Record<string, string> = {
      'Ya existe un cliente con ese nombre.': $localize`Ya existe un cliente con ese nombre.`,
      'Ya existe un cliente con ese CUIT.': $localize`Ya existe un cliente con ese CUIT.`,
      'El CUIT no es válido.': $localize`El CUIT no es válido.`,
      'El cliente tiene usuarios o liquidaciones. Suspendelo en lugar de borrarlo.':
        $localize`El cliente tiene usuarios o liquidaciones. Suspendelo en lugar de borrarlo.`,
    };
    if (error.status === 409 || error.status === 400) {
      if (mensaje && conocidos[mensaje]) {
        return [conocidos[mensaje]];
      }
      if (error.status === 400 && errores.length) {
        return errores.map((e) => conocidos[e] ?? e);
      }
      return [mensaje || (mensajeApi(error) ?? generico)];
    }
    if (error.status === 404) {
      return [$localize`El cliente ya no existe. Actualizá la lista.`];
    }
    if (error.status === 0) {
      return [$localize`No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.`];
    }
    if (error.status >= 500) {
      return [$localize`El servidor tuvo un problema. Intentá de nuevo en unos minutos.`];
    }
    return [mensajeApi(error) ?? generico];
  }

  private cambiarModo(modo: ModoClientePanel): void {
    if (this.modo === modo) {
      return;
    }
    this.modo = modo;
    this.modoChange.emit(modo);
    this.preparar(false);
    this.enfocarInicio();
  }

  /** Formulario limpio y, si hace falta, el detalle del cliente (notas y fecha de suspensión). */
  private preparar(pedirDetalle: boolean): void {
    this.versionGuardado += 1;
    this.error = null;
    this.estadoGuardar = 'inicial';
    this.claveFormulario += 1;
    if (this.modo === 'alta' || !this.cliente) {
      this.pedidoDetalle?.unsubscribe();
      this.detalle = null;
      this.cargandoDetalle = false;
      this.formulario = ClientePanelComponent.formularioVacio();
      return;
    }
    if (pedirDetalle || this.detalle?.id !== this.cliente.id) {
      this.detalle = comoDetalle(this.cliente);
      this.pedirDetalle(this.cliente.id);
    }
    const c = this.detalle ?? comoDetalle(this.cliente);
    this.formulario = {
      nombre: c.nombre ?? '',
      cuit: c.cuit ? formatoCuit(c.cuit) : '',
      emailContacto: c.emailContacto ?? '',
      notas: c.notas ?? '',
      acento: c.acento ?? null,
    };
  }

  private pedirDetalle(id: string): void {
    this.pedidoDetalle?.unsubscribe();
    this.cargandoDetalle = true;
    this.pedidoDetalle = this.clientes.obtener(id)
      .pipe(finalize(() => this.cargandoDetalle = false))
      .subscribe({
        next: (respuesta) => {
          if (!respuesta?.data || this.cliente?.id !== id) {
            return;
          }
          this.detalle = { ...comoDetalle(this.cliente), ...respuesta.data };
          // Si ya se estaba editando, las notas llegan al formulario (sin pisar lo que se haya escrito).
          if (this.modo === 'editar' && !this.formulario.notas && this.detalle.notas) {
            this.formulario.notas = this.detalle.notas;
          }
        },
        error: (error) => {
          if (this.cliente?.id === id && this.modo === 'ver') {
            this.error = this.mensajesError(error, 'detalle');
          }
        },
      });
  }

  /** En editar y alta, el primer campo; en ver, el título (así Esc y Tab siguen en el panel). */
  private enfocarInicio(): void {
    window.clearTimeout(this.enfoque);
    this.enfoque = window.setTimeout(() => {
      if (!this.abierto) {
        return;
      }
      const panel = this.titulo?.nativeElement.closest('.cc-usuario-panel');
      const primerCampo = this.modo !== 'ver'
        ? panel?.querySelector<HTMLInputElement>('.cc-cliente-form .dx-texteditor-input:not([readonly])')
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
    DxTextAreaModule,
    DxTextBoxModule,
    DxValidatorModule,
    DxValidationGroupModule,
    BotonEstadoModule,
    SelectorAcentoModule,
  ],
  declarations: [ClientePanelComponent],
  exports: [ClientePanelComponent],
})
export class ClientePanelModule { }
