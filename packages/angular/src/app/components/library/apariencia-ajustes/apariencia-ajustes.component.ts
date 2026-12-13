import {
  Component, NgModule, OnDestroy, OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { AparienciaService } from 'src/app/core/apariencia/apariencia.service';
import {
  APARIENCIA_POR_DEFECTO, AparienciaResuelta, IApariencia, IdAcento, ModoApariencia,
} from 'src/app/core/apariencia/apariencia';
import { ACENTO_PREDETERMINADO, nombreAcento } from 'src/app/core/apariencia/acentos';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { esAdmin } from 'src/app/core/auth/roles';
import { IUserDto } from 'src/app/core/models/user/user-dto';
import { OpcionAcentoNula, SelectorAcentoModule } from '../../utils/selector-acento/selector-acento.component';

type ValorContraste = 'sistema' | 'si' | 'no';

interface OpcionModo {
  id: ModoApariencia;
  nombre: string;
  miniatura: 'claro' | 'oscuro' | 'sistema';
}

/**
 * Sección "Apariencia" de Mi cuenta (SPEC 12, I2): modo, alto contraste y color de acento. Cada cambio se aplica y se
 * guarda solo (P6), sin botón "Guardar" ni aviso de éxito.
 *
 * - Modo: 3 tarjetas con una miniatura del tema hecha con CSS.
 * - Alto contraste: "Según el sistema", "Activado" y "Desactivado".
 * Los tres grupos son radios nativos (decisión del spec): las flechas eligen, como en cualquier grupo de radios (el
 * `dx-radio-group` solo movía el foco y elegía con Espacio), y no pierden el foco como un widget deshabilitado.
 * - Acento: `cc-selector-acento`. La primera opción es la predeterminada o el color de la empresa del usuario.
 * Estilos en theme/styles/_apariencia.scss.
 */
@Component({
  selector: 'cc-apariencia-ajustes',
  templateUrl: './apariencia-ajustes.component.html',
})
export class AparienciaAjustesComponent implements OnInit, OnDestroy {
  readonly modos: readonly OpcionModo[] = [
    { id: 'Claro', nombre: $localize`Claro`, miniatura: 'claro' },
    { id: 'Oscuro', nombre: $localize`Oscuro`, miniatura: 'oscuro' },
    { id: 'Sistema', nombre: $localize`Según el sistema`, miniatura: 'sistema' },
  ];

  readonly opcionesContraste: { id: ValorContraste; texto: string }[] = [
    { id: 'sistema', texto: $localize`Según el sistema` },
    { id: 'si', texto: $localize`Activado` },
    { id: 'no', texto: $localize`Desactivado` },
  ];

  preferencias: IApariencia = APARIENCIA_POR_DEFECTO;

  resuelta: AparienciaResuelta | null = null;

  admin = false;

  opcionNula: OpcionAcentoNula = { nombre: '', muestra: ACENTO_PREDETERMINADO };

  private readonly subs = new Subscription();

  constructor(
    private apariencia: AparienciaService,
    private sesion: SesionService,
  ) { }

  get contraste(): ValorContraste {
    const valor = this.preferencias.altoContraste;
    if (valor === null) {
      return 'sistema';
    }
    return valor ? 'si' : 'no';
  }

  ngOnInit(): void {
    this.subs.add(this.apariencia.preferencias$.subscribe((preferencias) => {
      this.preferencias = preferencias;
    }));
    this.subs.add(this.apariencia.resuelta$.subscribe((resuelta) => {
      this.resuelta = resuelta;
    }));
    this.subs.add(this.sesion.usuario$.subscribe((usuario) => {
      this.admin = esAdmin(usuario);
      this.opcionNula = this.armarOpcionNula(usuario);
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  elegirModo(modo: ModoApariencia): void {
    this.apariencia.cambiar({ modo });
  }

  elegirContraste(valor: ValorContraste): void {
    this.apariencia.cambiar({ altoContraste: valor === 'sistema' ? null : valor === 'si' });
  }

  elegirAcento(acento: IdAcento | null): void {
    this.apariencia.cambiar({ acento });
  }

  /** "Predeterminado (Esmeralda)" o, para el usuario de un cliente con color, "El de tu empresa (Azul)". */
  private armarOpcionNula(usuario: IUserDto | null): OpcionAcentoNula {
    const deEmpresa = !esAdmin(usuario) ? usuario?.clienteAcento ?? null : null;
    if (deEmpresa) {
      return { nombre: $localize`El de tu empresa (${nombreAcento(deEmpresa)}:color:)`, muestra: deEmpresa };
    }
    return {
      nombre: $localize`Predeterminado (${nombreAcento(ACENTO_PREDETERMINADO)}:color:)`,
      muestra: ACENTO_PREDETERMINADO,
    };
  }
}

@NgModule({
  imports: [CommonModule, SelectorAcentoModule],
  declarations: [AparienciaAjustesComponent],
  exports: [AparienciaAjustesComponent],
})
export class AparienciaAjustesModule { }
