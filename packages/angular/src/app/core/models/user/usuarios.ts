import { ROL_ADMIN, ROL_CLIENTE } from '../../auth/roles';
import { IPagina } from '../pagina';
import { IRolResumen, IUserDto, IUsuarioMiniatura } from './user-dto';

/**
 * Ayudas de Administración (SPEC 07, U1, U2 y R1): nombres visibles, roles y normalización de las respuestas de
 * GET /api/Users y GET /api/Roles.
 */

/** Nombre visible de un rol: los del sistema traducidos y el resto tal como se llaman. */
export function etiquetaRol(nombre: string): string {
  if (nombre === ROL_ADMIN) {
    return $localize`Administrador`;
  }
  if (nombre === ROL_CLIENTE) {
    return $localize`Cliente`;
  }
  return nombre;
}

/** `Admin` y `Cliente`: no se borran ni se renombran (NombresRoles, [Authorize(Roles = ...)] y SembradorRoles). */
export function esRolDelSistema(nombre: string | null | undefined): boolean {
  return nombre === ROL_ADMIN || nombre === ROL_CLIENTE;
}

/** "Nombre Apellido", o el nombre de usuario si no tiene ninguno de los dos. */
export function nombreCompleto(usuario: Pick<IUserDto, 'firstName' | 'lastName' | 'userName'> | null | undefined): string {
  const nombre = [usuario?.firstName, usuario?.lastName].map((parte) => parte?.trim()).filter(Boolean).join(' ');
  return nombre || usuario?.userName || '';
}

/** Un usuario de la tarjeta de rol como `IUserDto`, para `user-avatar` (foto o iniciales). */
export function miniaturaComoUsuario(miniatura: IUsuarioMiniatura): IUserDto {
  const [nombre = '', ...resto] = (miniatura.nombre ?? '').trim().split(/\s+/);
  return {
    id: miniatura.id,
    userName: miniatura.nombre ?? '',
    email: '',
    firstName: nombre,
    lastName: resto.join(' '),
    phoneNumber: '',
    imageUrl: miniatura.imageUrl ?? null,
  };
}

/**
 * La página de usuarios de la respuesta. Tolera el contrato anterior al SPEC 07 (un array con todos), para que
 * una API vieja o un mock sin `total` no rompa la pantalla.
 */
export function paginaUsuarios(data: IPagina<IUserDto> | IUserDto[] | null | undefined): IPagina<IUserDto> {
  if (Array.isArray(data)) {
    return { items: data, total: data.length };
  }
  const items = Array.isArray(data?.items) ? data.items : [];
  return { items, total: typeof data?.total === 'number' ? data.total : items.length };
}

/** Completa un rol de GET /api/Roles: tolera la respuesta anterior al SPEC 07 (`RoleDto`, sin resumen). */
export function rolResumen(rol: Partial<IRolResumen> & { id: string; name: string }): IRolResumen {
  const usuarios = Array.isArray(rol.usuarios) ? rol.usuarios : [];
  return {
    id: rol.id,
    name: rol.name,
    description: rol.description ?? '',
    cantidadUsuarios: typeof rol.cantidadUsuarios === 'number' ? rol.cantidadUsuarios : usuarios.length,
    usuarios,
    delSistema: typeof rol.delSistema === 'boolean' ? rol.delSistema : esRolDelSistema(rol.name),
  };
}
