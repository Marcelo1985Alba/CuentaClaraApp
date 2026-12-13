import {
  AfterViewInit, Component, ElementRef, NgModule, OnDestroy, OnInit, QueryList, ViewChild, ViewChildren,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { DxButtonModule, DxButtonTypes } from 'devextreme-angular/ui/button';
import { RolesService } from './roles.service';
import { IRolResumen, IUserDto, IUsuarioMiniatura } from 'src/app/core/models/user/user-dto';
import { miniaturaComoUsuario } from 'src/app/core/models/user/usuarios';
import { avisar } from 'src/app/core/avisos/avisos';
import { confirmar, escaparHtml } from 'src/app/core/avisos/confirmar';
import { destacarFilaGuardada } from 'src/app/core/liquidaciones/filas';
import { mensajeApi } from 'src/app/core/liquidaciones/liquidaciones.service';
import { MorphService } from 'src/app/core/motion/morph.service';
import { Cascada } from 'src/app/core/motion/cascada';
import { SalidaModule } from 'src/app/core/motion/salida.directive';
import { animarSalida } from 'src/app/core/motion/salida';
import { SpotlightModule } from 'src/app/core/motion/spotlight.directive';
import { EncabezadoPaginaModule } from 'src/app/components/utils/encabezado-pagina/encabezado-pagina.component';
import { EstadoVacioModule } from 'src/app/components/utils/estado-vacio/estado-vacio.component';
import { UserAvatarModule } from 'src/app/components/library/user-avatar/user-avatar.component';
import {
  CLASE_ROL_POPUP, RolGuardado, RolPopupComponent, RolPopupModule,
} from 'src/app/components/library/rol-popup/rol-popup.component';
import { avisoDeError } from 'src/app/core/avisos/mensaje-error';
import { BotonEstadoModule, EstadoBoton } from 'src/app/components/utils/boton-estado/boton-estado.component';

/** Avatares apilados por tarjeta (la API trae hasta 5). */
const AVATARES_MAXIMO = 5;

/**
 * Roles (SPEC 07, R1): una tarjeta `cc-rol-tarjeta` por rol con su descripción, la insignia "Del sistema" (Admin y
 * Cliente), la cantidad de usuarios con hasta 5 avatares apilados y "+N", "Ver usuarios"
 * (`#/admin-users-list?rol=<nombre>`), "Editar" y "Borrar".
 *
 * - "Borrar" se deshabilita, con su motivo visible, en los roles del sistema y en los que tienen usuarios. Si se
 *   puede: `confirmar()`, DELETE, la tarjeta sale (cc-sale), se recarga la lista y se avisa "Rol borrado.".
 * - Alta y edición en `rol-popup`, abierto con Morph desde la tarjeta (clic o Enter) o desde "Agregar rol". Al
 *   guardar: aviso, recarga y destello en la tarjeta. El foco vuelve a quien abrió el popup.
 * Estilos en theme/styles/_admin.scss.
 */
@Component({
  selector: 'app-admin-roles-list',
  templateUrl: './admin-roles-list.component.html',
  styleUrl: './admin-roles-list.component.scss'
})
export class AdminRolesListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild(RolPopupComponent, { static: true }) popup!: RolPopupComponent;

  @ViewChildren('tarjeta', { read: ElementRef }) tarjetasRef?: QueryList<ElementRef<HTMLElement>>;

  readonly textos = {
    actualizar: $localize`Actualizar`,
    cargando: $localize`Cargando…`,
    lista: $localize`Roles`,
    sinDescripcion: $localize`Sin descripción.`,
    delSistema: $localize`Es un rol del sistema: no se puede borrar.`,
    conUsuarios: $localize`Para borrarlo, quitáselo antes a sus usuarios.`,
  };

  readonly esqueleto = Array.from({ length: 4 });

  /** Cascada de las tarjetas: primera carga y "Actualizar" (SPEC 07, C6). */
  readonly cascada = new Cascada();

  roles: IRolResumen[] = [];

  cargando = true;

  /** Error de carga (C3): `null` sin error; si no, el mensaje de la API ('' si no vino ninguno). */
  error: string | null = null;

  popupVisible = false;

  /** El rol del popup; `null` en el alta. */
  rolEditado: IRolResumen | null = null;

  borrandoId: string | null = null;

  /** "Borrar" con estado (SPEC 13, B2): el de la tarjeta `borrandoId`. */
  estadoBorrar: EstadoBoton = 'inicial';

  /** La tarjeta borrada mientras su botón muestra el éxito: sale de la lista al terminar. */
  private borradoPendiente: { rol: IRolResumen; tarjeta: HTMLElement } | null = null;

  private pedido?: Subscription;

  private suscripcion?: Subscription;

  private turno = 0;

  /** Tarjetas que ya pasaron por la cascada. */
  private tarjetasVistas = new WeakSet<HTMLElement>();

  /** Quien abrió el popup: recibe el foco al cerrarlo. */
  private disparador: HTMLElement | null = null;

  /** Rol recién guardado: su tarjeta destella cuando el popup se cierra y la lista ya llegó. */
  private destacarId: string | null = null;

  constructor(private rolesService: RolesService, private morph: MorphService) { }

  get estado(): 'vacio' | null {
    return !this.cargando && this.error === null && !this.roles.length ? 'vacio' : null;
  }

  ngOnInit(): void {
    this.cargar();
  }

  ngAfterViewInit(): void {
    this.suscripcion = this.tarjetasRef?.changes.subscribe(() => this.prepararCascada());
  }

  ngOnDestroy(): void {
    this.pedido?.unsubscribe();
    this.suscripcion?.unsubscribe();
  }

  porId(_indice: number, rol: IRolResumen): string {
    return rol.id;
  }

  miniatura(usuario: IUsuarioMiniatura): IUserDto {
    return miniaturaComoUsuario(usuario);
  }

  /** Usuarios que no entran en los avatares ("+N"). */
  restantes(rol: IRolResumen): number {
    return Math.max(0, rol.cantidadUsuarios - Math.min(rol.usuarios.length, AVATARES_MAXIMO));
  }

  puedeBorrar(rol: IRolResumen): boolean {
    return !rol.delSistema && rol.cantidadUsuarios === 0;
  }

  motivoNoBorrar(rol: IRolResumen): string {
    return rol.delSistema ? this.textos.delSistema : this.textos.conUsuarios;
  }

  /**
   * Carga la lista. Desde cero (primera vez, "Actualizar" o "Reintentar"): skeleton y cascada. En silencio (después
   * de guardar o borrar): las tarjetas que siguen se conservan (trackBy) y no animan.
   */
  cargar(silencioso = false): void {
    this.pedido?.unsubscribe();
    const turno = ++this.turno;
    if (!silencioso) {
      this.cascada.armar();
      this.tarjetasVistas = new WeakSet<HTMLElement>();
      this.cargando = true;
      this.error = null;
    }
    this.pedido = this.rolesService.listar().subscribe({
      next: (roles) => {
        if (turno !== this.turno) {
          return;
        }
        this.roles = roles;
        this.cargando = false;
        this.error = null;
        this.destacarPendiente();
      },
      error: (error: unknown) => {
        if (turno !== this.turno) {
          return;
        }
        this.cargando = false;
        if (silencioso) {
          avisar(avisoDeError($localize`No se pudo actualizar la lista de roles.`, error), 'error');
        } else {
          // El 401 lo resuelve el interceptor (vuelve al login); el resto es un estado con "Reintentar" (C3).
          this.error = mensajeApi(error) ?? '';
        }
      },
    });
  }

  // Morph (C7): el botón se transforma en el popup "Nuevo rol".
  agregar(e: DxButtonTypes.ClickEvent): void {
    this.abrirPopup(null, e.element as HTMLElement, e.element as HTMLElement);
  }

  editar(rol: IRolResumen, tarjeta: HTMLElement, e: DxButtonTypes.ClickEvent): void {
    this.abrirPopup(rol, tarjeta, e.element as HTMLElement);
  }

  /** Clic en la tarjeta (fuera de sus botones y del enlace): editar. */
  alClicTarjeta(rol: IRolResumen, evento: MouseEvent): void {
    if ((evento.target as Element | null)?.closest('a, button, .dx-button')) {
      return;
    }
    const tarjeta = evento.currentTarget as HTMLElement;
    this.abrirPopup(rol, tarjeta, tarjeta);
  }

  /** Enter sobre la tarjeta (no sobre sus botones) abre el popup, como el clic. */
  alEnterTarjeta(rol: IRolResumen, evento: Event): void {
    if (evento.target !== evento.currentTarget) {
      return;
    }
    evento.preventDefault();
    const tarjeta = evento.currentTarget as HTMLElement;
    this.abrirPopup(rol, tarjeta, tarjeta);
  }

  async borrar(rol: IRolResumen, tarjeta: HTMLElement): Promise<void> {
    if (!this.puedeBorrar(rol) || this.borrandoId) {
      return;
    }
    const nombre = escaparHtml(rol.name);
    const confirmado = await confirmar({
      titulo: $localize`Borrar rol`,
      mensaje: $localize`¿Borrar el rol ${nombre}:nombre:?`,
      consecuencia: $localize`Esta acción no se puede deshacer.`,
      accion: $localize`Borrar`,
      tono: 'peligro',
    });
    if (!confirmado) {
      return;
    }
    this.borrandoId = rol.id;
    this.estadoBorrar = 'cargando';
    this.rolesService.borrar(rol.id).subscribe({
      next: () => {
        // El check se ve 1,2 s y recién ahí la tarjeta sale (alTerminarBorrado).
        this.borradoPendiente = { rol, tarjeta };
        this.estadoBorrar = 'exito';
        avisar($localize`Rol borrado.`, 'exito');
      },
      error: (error: unknown) => {
        this.borrandoId = null;
        this.estadoBorrar = 'inicial';
        avisar(avisoDeError($localize`No se pudo borrar el rol.`, error), 'error');
      },
    });
  }

  async alTerminarBorrado(estado: EstadoBoton): Promise<void> {
    this.estadoBorrar = estado;
    const pendiente = this.borradoPendiente;
    if (estado !== 'inicial' || !pendiente) {
      return;
    }
    this.borradoPendiente = null;
    const { rol, tarjeta } = pendiente;
    await animarSalida(tarjeta);
    const indice = this.roles.findIndex((r) => r.id === rol.id);
    this.roles = this.roles.filter((r) => r.id !== rol.id);
    this.borrandoId = null;
    this.cargar(true);
    this.enfocarTarjeta(indice);
  }

  /** Creado o guardado: aviso y recarga; la tarjeta destella al cerrarse el popup (C9). */
  alGuardarRol({ rol, creado }: RolGuardado): void {
    avisar(creado ? $localize`Rol creado.` : $localize`Rol actualizado.`, 'exito');
    this.destacarId = rol.id || null;
    if (!this.destacarId) {
      // Sin id en la respuesta: se busca por nombre cuando llegue la lista.
      this.destacarId = `nombre:${rol.name}`;
    }
    this.cargar(true);
  }

  alCerrarPopup(): void {
    const disparador = this.disparador;
    this.disparador = null;
    this.destacarPendiente();
    window.setTimeout(() => {
      if (disparador?.isConnected) {
        disparador.focus({ preventScroll: true });
        return;
      }
      const id = this.rolEditado?.id;
      const tarjeta = id ? this.tarjetaDe(id) : null;
      (tarjeta ?? document.querySelector<HTMLElement>('.cc-roles-agregar'))?.focus({ preventScroll: true });
    });
  }

  private abrirPopup(rol: IRolResumen | null, origen: HTMLElement | null, disparador: HTMLElement | null): void {
    this.disparador = disparador;
    this.destacarId = null;
    this.morph.toPopup(origen, this.popup?.popup?.instance, () => {
      this.rolEditado = rol;
      this.popupVisible = true;
    }, CLASE_ROL_POPUP);
  }

  /** Destella la tarjeta del rol guardado cuando ya no hay popup encima y la lista nueva está pintada. */
  private destacarPendiente(): void {
    const pendiente = this.destacarId;
    if (!pendiente || this.popupVisible || this.cargando) {
      return;
    }
    window.setTimeout(() => {
      const id = pendiente.startsWith('nombre:')
        ? this.roles.find((r) => r.name === pendiente.slice('nombre:'.length))?.id
        : pendiente;
      const tarjeta = id ? this.tarjetaDe(id) : null;
      if (tarjeta && this.destacarId === pendiente) {
        this.destacarId = null;
        destacarFilaGuardada([tarjeta]);
      }
    });
  }

  private tarjetaDe(id: string): HTMLElement | null {
    return this.tarjetasRef?.find((ref) => ref.nativeElement.dataset['rolId'] === id)?.nativeElement ?? null;
  }

  private enfocarTarjeta(indice: number): void {
    window.setTimeout(() => {
      const tarjetas = this.tarjetasRef?.toArray() ?? [];
      const destino = tarjetas[Math.min(Math.max(indice, 0), tarjetas.length - 1)]?.nativeElement
        ?? document.querySelector<HTMLElement>('.cc-roles-agregar');
      destino?.focus({ preventScroll: true });
    });
  }

  private prepararCascada(): void {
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
}

@NgModule({
  imports: [
    CommonModule,
    RouterModule,
    BotonEstadoModule,
    DxButtonModule,
    EncabezadoPaginaModule,
    EstadoVacioModule,
    SalidaModule,
    SpotlightModule,
    UserAvatarModule,
    RolPopupModule,
  ],
  declarations: [AdminRolesListComponent],
})
export class AdminRolesListModule { }
