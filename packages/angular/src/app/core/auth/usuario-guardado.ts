import { IUserDto } from '../models/user/user-dto';

// Usuario con sesión iniciada (SPEC 05, S1). Con "Recordarme" se guarda en localStorage; sin él, en
// sessionStorage, que el navegador borra al cerrarse junto con la cookie de sesión AuthToken.
// Todo acceso a currentUser pasa por acá para que los dos almacenamientos no se desincronicen.
export const CLAVE_USUARIO = 'currentUser';

function leerDe(almacenamiento: Storage): IUserDto | null {
  try {
    const json = almacenamiento.getItem(CLAVE_USUARIO);
    return json ? (JSON.parse(json) as IUserDto) : null;
  } catch {
    // Almacenamiento bloqueado o JSON inválido: se trata como sin sesión.
    return null;
  }
}

function borrarDe(almacenamiento: Storage): void {
  try {
    almacenamiento.removeItem(CLAVE_USUARIO);
  } catch {
    // Almacenamiento bloqueado: no hay nada que borrar.
  }
}

/** sessionStorage primero (sesión sin "Recordarme"), después localStorage. */
export function leerUsuarioGuardado(): IUserDto | null {
  return leerDe(sessionStorage) ?? leerDe(localStorage);
}

/** Escribe en el almacenamiento que corresponde y borra del otro. */
export function guardarUsuario(usuario: IUserDto, recordar: boolean): void {
  const destino = recordar ? localStorage : sessionStorage;
  borrarDe(recordar ? sessionStorage : localStorage);
  try {
    destino.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
  } catch {
    // Sin almacenamiento disponible la sesión dura lo que la pestaña: el guard pedirá login al recargar.
  }
}

/** Borra de los dos almacenamientos. */
export function borrarUsuarioGuardado(): void {
  borrarDe(sessionStorage);
  borrarDe(localStorage);
}
