import {
  Component, ElementRef, EventEmitter, Input, NgModule, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DxButtonModule } from 'devextreme-angular/ui/button';
import { DxPopupModule } from 'devextreme-angular/ui/popup';
import { DxSelectBoxModule } from 'devextreme-angular/ui/select-box';
import { DxTextAreaModule } from 'devextreme-angular/ui/text-area';
import { DxTextBoxModule } from 'devextreme-angular/ui/text-box';
import { DxValidatorModule } from 'devextreme-angular/ui/validator';
import { DxValidationGroupComponent, DxValidationGroupModule } from 'devextreme-angular/ui/validation-group';
import DataSource from 'devextreme/data/data_source';
import { ClientesService } from 'src/app/core/clientes/clientes.service';
import { ClienteSeleccionadoService } from 'src/app/core/clientes/cliente-seleccionado.service';
import { OpcionCliente, crearFuenteClientes, textoOpcionCliente } from 'src/app/core/clientes/fuente-clientes';
import { NotificacionesService } from 'src/app/core/notificaciones/notificaciones.service';
import { LARGO_MENSAJE_ANUNCIO, LARGO_TITULO_ANUNCIO } from 'src/app/core/notificaciones/notificaciones.models';
import { avisar } from 'src/app/core/avisos/avisos';
import { confirmar } from 'src/app/core/avisos/confirmar';
import { cerrarConEscape } from 'src/app/core/avisos/cerrar-con-escape';
import { mantenerDescripcion } from 'src/app/core/avisos/descripcion-campo';
import { mensajeError } from 'src/app/core/avisos/mensaje-error';
import { BotonEstadoModule, EstadoBoton } from '../../utils/boton-estado/boton-estado.component';
import { AlertaModule } from 'src/app/components/utils/alerta/alerta.component';
import { enfocarPrimerInvalido } from 'src/app/core/avisos/validacion';

/** Clase del wrapper del popup (estilos en theme/styles/_notificaciones.scss y selector de los e2e). */
export const CLASE_ANUNCIO_POPUP = 'cc-anuncio-popup';

/** Valor de "Todos los clientes activos" en "Para" (el select no muestra un texto para `null`). */
export const PARA_TODOS = 'todos';

let siguienteId = 0;

/**
 * Enviar un anuncio (SPEC 11, F4): lo abre "Enviar anuncio" del encabezado de Clientes (solo Admin).
 *
 * - "Para": "Todos los clientes activos" o un cliente activo (búsqueda remota). Arranca en el cliente elegido en el
 *   selector del toolbar, o en todos.
 * - "Título" (hasta 80) y "Mensaje" (`dx-text-area` hasta 500, con contador). El anuncio no se traduce y se muestra
 *   como texto plano.
 * - Pie `[Cancelar] [Enviar]` con `cc-boton-estado`. Con "Todos los clientes activos" pide confirmar antes de enviar.
 * - Al terminar avisa a cuántos usuarios llegó y se cierra cuando el botón vuelve a `inicial`. Los errores de la API
 *   (cliente suspendido, inexistente o datos inválidos) van en el popup con `role="alert"`.
 * - `cerrado` avisa que el popup terminó de ocultarse: quien lo abrió devuelve el foco.
 */
@Component({
  selector: 'anuncio-popup',
  templateUrl: './anuncio-popup.component.html',
})
export class AnuncioPopupComponent implements OnChanges, OnDestroy {
  @ViewChild(DxValidationGroupComponent) grupo?: DxValidationGroupComponent;

  @ViewChild('formulario') formulario?: ElementRef<HTMLElement>;

  @Input() visible = false;

  @Output() visibleChange = new EventEmitter<boolean>();

  @Output() cerrado = new EventEmitter<void>();

  readonly claseWrapper = CLASE_ANUNCIO_POPUP;

  readonly largoTitulo = LARGO_TITULO_ANUNCIO;

  readonly largoMensaje = LARGO_MENSAJE_ANUNCIO;

  readonly idContador = `cc-anuncio-contador-${siguienteId++}`;

  readonly idContadorTitulo = `cc-anuncio-contador-titulo-${siguienteId++}`;

  readonly textos = {
    titulo: $localize`Enviar anuncio`,
    enviar: $localize`Enviar`,
    enviando: $localize`Enviando…`,
    todos: $localize`Todos los clientes activos`,
    sinClientes: $localize`Ningún cliente activo coincide.`,
  };

  readonly textoOpcion = textoOpcionCliente;

  readonly fuente: DataSource<OpcionCliente, string>;

  para = PARA_TODOS;

  titulo = '';

  mensaje = '';

  estado: EstadoBoton = 'inicial';

  error: string | null = null;

  /** Cambia para volver a crear el formulario (editores y validación limpios) en cada apertura. */
  claveFormulario = 0;

  /** El cliente elegido en el toolbar se resuelve sin pedirlo. */
  private readonly conocidos = new Map<string, OpcionCliente>();

  /** Cuántos clientes activos hay, según la última lista de "Para" sin búsqueda (`null` si todavía no se cargó). */
  private totalActivos: number | null = null;

  /** Lo que se deshace al ocultarse el popup: el listener de Esc (S11-02) y los contadores en `aria-describedby`. */
  private limpiezas: Array<() => void> = [];

  constructor(
    clientes: ClientesService,
    private seleccion: ClienteSeleccionadoService,
    private notificaciones: NotificacionesService,
  ) {
    this.fuente = crearFuenteClientes(clientes, {
      extras: [{ id: PARA_TODOS, nombre: this.textos.todos, especial: true }],
      conocidos: this.conocidos,
      estado: 'activo',
      alContar: (total) => {
        this.totalActivos = total;
      },
    });
  }

  get ocupado(): boolean {
    return this.estado !== 'inicial';
  }

  /** Ancho del popup: 520 px, o el ancho de la pantalla menos 32 px. */
  ancho = (): number => Math.min(520, window.innerWidth - 32);

  /** "120/500 caracteres": lo que lleva el campo y su máximo. */
  contador(texto: string | null | undefined, maximo: number): string {
    const largo = texto?.length ?? 0;
    return $localize`${largo}:largo:/${maximo}:maximo: caracteres`;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible && !changes['visible'].previousValue) {
      this.preparar();
    }
  }

  ngOnDestroy(): void {
    this.limpiar();
    this.fuente.dispose();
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
   * Al terminar de mostrarse: el foco va al título ("Para" ya viene elegido), Esc cierra desde cualquier campo y cada
   * campo queda descrito por su contador aunque la validación toque el `aria-describedby`.
   */
  alMostrar(): void {
    const formulario = this.formulario?.nativeElement;
    const titulo = formulario?.querySelector<HTMLInputElement>('.cc-anuncio-titulo .dx-texteditor-input');
    titulo?.focus();
    this.limpiar();
    this.limpiezas = [
      cerrarConEscape(formulario, () => this.cerrar(), () => !this.ocupado),
      mantenerDescripcion(titulo, this.idContadorTitulo),
      mantenerDescripcion(formulario?.querySelector('.cc-anuncio-texto .dx-texteditor-input'), this.idContador),
    ];
  }

  alOcultar(): void {
    this.limpiar();
    this.cerrado.emit();
  }

  /** El botón volvió a `inicial` después del éxito: se cierra el popup. */
  alTerminar(estado: EstadoBoton): void {
    this.estado = estado;
    if (estado === 'inicial' && this.visible && !this.error) {
      this.cerrar();
    }
  }

  async enviar(): Promise<void> {
    if (this.ocupado) {
      return;
    }
    const resultado = this.grupo?.instance.validate();
    if (resultado && !resultado.isValid) {
      // El foco va al primer campo inválido (SPEC 13, M4).
      enfocarPrimerInvalido(resultado);
      return;
    }
    const clienteId = this.para && this.para !== PARA_TODOS ? this.para : null;
    if (!clienteId && !(await confirmar({
      titulo: $localize`Enviar a todos los clientes`,
      mensaje: $localize`¿Enviar el anuncio a todos los clientes?`,
      consecuencia: this.mensajeTodos(),
      accion: $localize`Enviar`,
      tono: 'atencion',
    }))) {
      return;
    }
    this.error = null;
    this.estado = 'cargando';
    this.notificaciones.enviarAnuncio({ titulo: this.titulo.trim(), mensaje: this.mensaje.trim(), clienteId }).subscribe({
      next: (destinatarios) => {
        this.estado = 'exito';
        avisar(destinatarios === 1
          ? $localize`Anuncio enviado a 1 usuario.`
          : $localize`Anuncio enviado a ${destinatarios}:cantidad: usuarios.`, 'exito');
      },
      error: (error: unknown) => {
        this.estado = 'inicial';
        this.error = mensajeError(error, $localize`No se pudo enviar el anuncio.`);
      },
    });
  }

  /** La confirmación a "Todos los clientes activos" dice a cuántos clientes llega, si "Para" ya los contó. */
  private mensajeTodos(): string {
    const total = this.totalActivos;
    if (total === 1) {
      return $localize`El anuncio les llega a todos los usuarios del único cliente activo.`;
    }
    if (total !== null && total > 1) {
      const cantidad = new Intl.NumberFormat($localize.locale || 'es').format(total);
      return $localize`El anuncio les llega a todos los usuarios de los ${cantidad}:cantidad: clientes activos.`;
    }
    return $localize`El anuncio les llega a todos los usuarios de los clientes activos.`;
  }

  private preparar(): void {
    this.claveFormulario += 1;
    this.estado = 'inicial';
    this.error = null;
    this.titulo = '';
    this.mensaje = '';
    const elegido = this.seleccion.actual;
    if (elegido && !this.conocidos.has(elegido.id)) {
      this.conocidos.set(elegido.id, { id: elegido.id, nombre: elegido.nombre });
    }
    this.para = elegido?.id ?? PARA_TODOS;
    // La lista de "Para" se pide al abrir (la misma consulta que hace al desplegarse): así la confirmación a todos ya
    // sabe cuántos clientes activos hay. Si falla, la confirmación queda sin la cantidad.
    this.totalActivos = null;
    this.fuente.load();
  }

  private limpiar(): void {
    this.limpiezas.forEach((deshacer) => deshacer());
    this.limpiezas = [];
  }
}

@NgModule({
  imports: [
    AlertaModule,
    CommonModule,
    DxButtonModule,
    DxPopupModule,
    DxSelectBoxModule,
    DxTextAreaModule,
    DxTextBoxModule,
    DxValidatorModule,
    DxValidationGroupModule,
    BotonEstadoModule,
  ],
  declarations: [AnuncioPopupComponent],
  exports: [AnuncioPopupComponent],
})
export class AnuncioPopupModule { }
