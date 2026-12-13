import { IConsultaPagina } from '../pagina';
import { IApariencia, IdAcento } from '../../apariencia/apariencia';

export interface IUserDto {
  id: string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  imageUrl: string | null;
  /**
   * Roles del usuario (SPEC 06, R1): los trae el login, GET /api/Users/me, el listado y el detalle. Ausente en una
   * sesión guardada antes del SPEC 06: el guard por rol espera a /me antes de decidir.
   */
  roles?: string[];
  /**
   * Cliente (empresa) del usuario (SPEC 09, A6): `null` en los administradores. Ausente en una sesión guardada antes
   * del SPEC 09 (se completa con /me).
   */
  clienteId?: string | null;
  clienteNombre?: string | null;
  /**
   * Color del cliente del usuario (SPEC 12, E3): el acento por defecto de sus usuarios. `null` sin color o sin cliente.
   */
  clienteAcento?: IdAcento | null;
  /**
   * Apariencia guardada en la cuenta (SPEC 12, P3): `null` si nunca guardó una. Ausente en una sesión guardada antes
   * del SPEC 12 o en una respuesta que no la trae: entonces no se reconcilia nada.
   */
  apariencia?: IApariencia | null;
}

/**
 * Filtro de rol del listado de usuarios (SPEC 07, B5): `Admin`, `Cliente`, otro nombre de rol o `sin-rol`
 * (usuarios sin ningún rol). Sin valor, todos.
 */
export const ROL_FILTRO_SIN_ROL = 'sin-rol';

/** Filtro de cliente del listado de usuarios (SPEC 09, A6): `sin-cliente` son los administradores. */
export const CLIENTE_FILTRO_SIN_CLIENTE = 'sin-cliente';

/**
 * Query de GET /api/Users (SPEC 07, B1 y B5; SPEC 09, A6). `orden`: `nombre` (por defecto), `usuario` o `email`, con
 * `-` para descendente. `cliente`: el id de un cliente o `sin-cliente`.
 */
export interface IConsultaUsuarios extends IConsultaPagina {
  rol?: string;
  cliente?: string;
}

/** Alta de un usuario por un administrador (POST /api/Users/register, SPEC 07, B6). */
export interface ICreateUserDto {
  userName: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  /** Opcional: '' si no se completa. */
  phoneNumber: string;
  imageUrl: string | null;
  /** Nombres de roles existentes (un rol inexistente responde 400). */
  roles: string[];
  /** Cliente del usuario (SPEC 09, A6): `null` con el rol Admin; obligatorio sin él. */
  clienteId: string | null;
}

/**
 * Edición de un usuario (PUT /api/Users/{id}). El nombre de usuario no se cambia. `roles` son los que tiene que
 * quedar teniendo (una lista vacía le quita todos).
 */
export interface IUpdateUserDto {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  roles: string[];
  imageUrl: string | null;
  /** Cómo queda el cliente del usuario (SPEC 09, A6): el panel lo manda siempre; `null` es "sin cliente". */
  clienteId: string | null;
}

/**
 * Lo que el usuario edita de su cuenta (PUT /api/Users/me, SPEC 11 M3): nombre y apellido obligatorios; teléfono e
 * imagen opcionales. Usuario, email, roles y cliente los cambia solo el administrador.
 */
export interface IActualizarPerfilDto {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  imageUrl: string | null;
}

/** Usuario de un rol, para los avatares apilados de la tarjeta de Roles (hasta 5 por rol). */
export interface IUsuarioMiniatura {
  id: string;
  /** "Nombre Apellido". */
  nombre: string;
  imageUrl: string | null;
}

/** Rol con su resumen (GET /api/Roles, SPEC 07, B8). */
export interface IRolResumen {
  id: string;
  name: string;
  description: string;
  cantidadUsuarios: number;
  /** Hasta 5, por nombre y apellido. */
  usuarios: IUsuarioMiniatura[];
  /** `Admin` y `Cliente`: no se pueden borrar ni renombrar. */
  delSistema: boolean;
}

export interface ILoginDto {
  userName: string;
  password: string;
}
