import { firstValueFrom } from 'rxjs';
import CustomStore from 'devextreme/data/custom_store';
import DataSource from 'devextreme/data/data_source';
import type { LoadOptions } from 'devextreme/common/data';
import { EstadoCliente, IClienteResumen, nombreConEstado } from './cliente';
import { IdAcento } from '../apariencia/apariencia';
import { ClientesService } from './clientes.service';

/**
 * Opción de una lista de clientes (selector del toolbar, filtros y campo "Cliente" del panel de usuario). `especial`
 * marca las opciones que no son un cliente ("Todos los clientes", "Administradores (sin cliente)").
 */
export interface OpcionCliente {
  id: string;
  nombre: string;
  activo?: boolean;
  especial?: boolean;
  /** Color del cliente (SPEC 12, I3): el punto de la opción. */
  acento?: IdAcento | null;
}

/** Cuántos clientes trae cada búsqueda (SPEC 09, F2: `take=20&orden=nombre`). */
export const CLIENTES_POR_BUSQUEDA = 20;

export interface OpcionesFuenteClientes {
  /** Opciones fijas que van primero (filtradas por la búsqueda como el resto). */
  extras?: OpcionCliente[];
  /**
   * Clientes ya conocidos (por ejemplo, el del usuario que se edita o el elegido en el selector): `byKey` los resuelve
   * sin pedirlos. Con un `Map`, quien crea la fuente puede sumar otros después; la fuente suma los que carga.
   */
  conocidos?: OpcionCliente[] | Map<string, OpcionCliente>;
  /** Solo los clientes en ese estado (por ejemplo, los activos para un anuncio, SPEC 11 F4). Sin valor, todos. */
  estado?: EstadoCliente;
  /** Se llama con el `total` de cada carga sin búsqueda (cuántos clientes hay en ese estado). */
  alContar?: (total: number) => void;
  /** Se llama con los clientes de cada carga (el selector actualiza el nombre y el color del cliente elegido). */
  alCargar?: (lista: OpcionCliente[]) => void;
}

function opcionDe(cliente: Pick<IClienteResumen, 'id' | 'nombre' | 'activo' | 'acento'>): OpcionCliente {
  return { id: cliente.id, nombre: cliente.nombre, activo: cliente.activo, acento: cliente.acento ?? null };
}

/** Texto de la opción: los suspendidos dicen "(suspendido)". */
export function textoOpcionCliente(opcion: OpcionCliente | null | undefined): string {
  if (!opcion) {
    return '';
  }
  return opcion.especial ? opcion.nombre : nombreConEstado({ nombre: opcion.nombre, activo: opcion.activo !== false });
}

/**
 * Lista remota de clientes para un `dx-select-box` con búsqueda (SPEC 09, F2 y F3): cada búsqueda pide
 * `GET /api/Clientes?busqueda=...&take=20&orden=nombre` (sin paginado local). Si la API falla, quedan las opciones
 * fijas. La fuente se libera con `dispose()` al destruir la pantalla.
 */
export function crearFuenteClientes(clientes: ClientesService, opciones: OpcionesFuenteClientes = {}): DataSource<OpcionCliente, string> {
  const extras = opciones.extras ?? [];
  const conocidos = opciones.conocidos instanceof Map
    ? opciones.conocidos
    : new Map<string, OpcionCliente>((opciones.conocidos ?? []).map((c) => [c.id, c]));
  const coincide = (opcion: OpcionCliente, busqueda: string) => opcion.nombre.toLocaleLowerCase().includes(busqueda.toLocaleLowerCase());
  return new DataSource<OpcionCliente, string>({
    paginate: false,
    store: new CustomStore<OpcionCliente, string>({
      key: 'id',
      load: async (carga: LoadOptions<OpcionCliente>) => {
        const busqueda = typeof carga.searchValue === 'string' ? carga.searchValue.trim() : '';
        const fijas = busqueda ? extras.filter((e) => coincide(e, busqueda)) : extras;
        try {
          const pagina = await firstValueFrom(clientes.listar({
            skip: 0, take: CLIENTES_POR_BUSQUEDA, orden: 'nombre', busqueda, estado: opciones.estado,
          }));
          const lista = pagina.items.map(opcionDe);
          lista.forEach((c) => conocidos.set(c.id, c));
          if (!busqueda) {
            opciones.alContar?.(pagina.total);
          }
          opciones.alCargar?.(lista);
          return [...fijas, ...lista];
        } catch {
          return fijas;
        }
      },
      byKey: async (id: string) => {
        const fija = extras.find((e) => e.id === id) ?? conocidos.get(id);
        if (fija) {
          return fija;
        }
        try {
          const respuesta = await firstValueFrom(clientes.obtener(id));
          const cliente = respuesta?.data ? opcionDe(respuesta.data) : null;
          if (cliente) {
            conocidos.set(cliente.id, cliente);
          }
          return cliente as OpcionCliente;
        } catch {
          return null as unknown as OpcionCliente;
        }
      },
    }),
  });
}
