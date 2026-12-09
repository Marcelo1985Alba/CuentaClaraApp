import { IUserDto } from '../models/user/user-dto';

// Roles de CuentaClara (SPEC 06). La API siembra los dos al arrancar (SembradorRoles) y valida
// Administración con [Authorize(Roles = "Admin")]: en el front los roles solo deciden qué se muestra.
export const ROL_ADMIN = 'Admin';
export const ROL_CLIENTE = 'Cliente';

/** Un usuario sin el rol Admin (Cliente o sin rol) se trata como Cliente. */
export function esAdmin(usuario: IUserDto | null | undefined): boolean {
  return !!usuario?.roles?.includes(ROL_ADMIN);
}

/** Nombre visible del rol del usuario, para el menú de usuario. */
export function nombreRol(usuario: IUserDto | null | undefined): string {
  return esAdmin(usuario) ? $localize`Administrador` : $localize`Cliente`;
}
