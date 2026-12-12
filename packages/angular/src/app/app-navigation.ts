import { esAdmin } from './core/auth/roles';
import { IUserDto } from './core/models/user/user-dto';

/**
 * Ítem del menú lateral (SPEC 06). La lista es plana para el dx-tree-view (keyExpr="id"): los títulos de sección
 * son ítems deshabilitados que no se pliegan y cada pantalla lleva su ícono, así en rail un clic navega directo.
 */
export interface ItemNavegacion {
  id: string;
  text: string;
  seccion?: boolean;
  icon?: string;
  path?: string;
  soloAdmin?: boolean;
  /**
   * Pantalla que no va en el menú lateral (SPEC 11, M1): se llega desde el menú de usuario. El toolbar igual muestra
   * su nombre, sin sección.
   */
  fueraDelMenu?: boolean;
}

/** Única fuente del menú y de la ubicación del toolbar. Solo pantallas que usan la API real (SPEC 06, N1). */
export const navigation: readonly ItemNavegacion[] = [
  { id: 'seccion-liquidaciones', text: $localize`Liquidaciones`, seccion: true },
  { id: 'liquidaciones-importar', text: $localize`Importar`, icon: 'upload', path: '/liquidaciones/importar' },
  { id: 'liquidaciones-historial', text: $localize`Historial`, icon: 'clock', path: '/liquidaciones/historial' },
  {
    id: 'liquidaciones-plan-cuentas', text: $localize`Plan de cuentas`, icon: 'detailslayout', path: '/liquidaciones/plan-cuentas',
  },
  { id: 'seccion-administracion', text: $localize`Administración`, seccion: true, soloAdmin: true },
  // Clientes primero y el registro al final (SPEC 09, F1 y R2).
  { id: 'admin-clientes', text: $localize`Clientes`, icon: 'home', path: '/admin-clientes', soloAdmin: true },
  { id: 'admin-roles', text: $localize`Roles`, icon: 'key', path: '/admin-role-list', soloAdmin: true },
  { id: 'admin-usuarios', text: $localize`Usuarios`, icon: 'group', path: '/admin-users-list', soloAdmin: true },
  {
    id: 'admin-registro', text: $localize`Registro de acciones`, icon: 'bulletlist', path: '/admin-registro', soloAdmin: true,
  },
  // Mi cuenta (SPEC 11, M1): para cualquier rol, desde el menú de usuario.
  { id: 'mi-cuenta', text: $localize`Mi cuenta`, icon: 'user', path: '/mi-cuenta', fueraDelMenu: true },
];

/** Pantalla inicial (SPEC 06, N4): destino del login, de la ruta vacía y del comodín. */
export const RUTA_INICIAL = '/liquidaciones/importar';

/**
 * Menú visible para el usuario (SPEC 06, N2): Admin ve todo; cualquier otro (Cliente o sin rol), lo que no es
 * soloAdmin. Quita las secciones que se quedan sin pantallas y devuelve copias (el dx-tree-view las modifica).
 */
export function navegacionPara(usuario: IUserDto | null): ItemNavegacion[] {
  const admin = esAdmin(usuario);
  const visibles = navigation.filter((item) => !item.fueraDelMenu && (admin || !item.soloAdmin));
  return visibles
    .filter((item, i) => !item.seccion || (visibles[i + 1] && !visibles[i + 1].seccion))
    .map((item) => ({ ...item }));
}

/** Sección y pantalla de una ruta, para la ubicación del toolbar. null si la ruta no está en el menú. */
export function ubicacion(path: string): { seccion: string; pantalla: string } | null {
  const limpio = path.split(/[?#;]/)[0];
  const indice = navigation.findIndex((item) => item.path === limpio);
  if (indice < 0) {
    return null;
  }
  if (navigation[indice].fueraDelMenu) {
    return { seccion: '', pantalla: navigation[indice].text };
  }
  const seccion = [...navigation.slice(0, indice)].reverse().find((item) => item.seccion);
  return { seccion: seccion?.text ?? '', pantalla: navigation[indice].text };
}

/** id del ítem del menú para una ruta (el dx-tree-view selecciona por id). */
export function idDeRuta(path: string): string | null {
  const limpio = path.split(/[?#;]/)[0];
  return navigation.find((item) => item.path === limpio)?.id ?? null;
}
