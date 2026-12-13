import { IConsultaPagina } from '../models/pagina';
import { IdAcento, esAcento } from '../apariencia/apariencia';

/**
 * Clientes de CuentaClara (SPEC 09): cada cliente es una empresa con sus usuarios, sus liquidaciones y su plan de
 * cuentas. Modelos de `api/Clientes`, el cliente elegido por el administrador y las ayudas del CUIT.
 */

/** Fila de `GET /api/Clientes` (SPEC 09, A5). */
export interface IClienteResumen {
  id: string;
  nombre: string;
  /** 11 dígitos sin guiones, o `null`. En pantalla va como `NN-NNNNNNNN-N` (`formatoCuit`). */
  cuit: string | null;
  emailContacto: string | null;
  activo: boolean;
  fechaAltaUtc: string;
  cantidadUsuarios: number;
  cantidadLiquidaciones: number;
  ultimaCargaUtc: string | null;
  /** Color del cliente (SPEC 12, I3): el acento por defecto de sus usuarios. `null`: sin color. */
  acento?: IdAcento | null;
}

/** Detalle de `GET /api/Clientes/{id}`: el resumen más las notas y la fecha de suspensión. */
export interface ICliente extends IClienteResumen {
  notas: string | null;
  fechaSuspensionUtc: string | null;
}

/** Body de `POST /api/Clientes` y `PUT /api/Clientes/{id}`. El CUIT puede ir con guiones. */
export interface IGuardarCliente {
  nombre: string;
  cuit: string | null;
  emailContacto: string | null;
  notas: string | null;
  /** El PUT lo aplica siempre (como los demás campos): `null` borra el color. */
  acento: IdAcento | null;
}

/** `estado` del listado: sin valor, todos. */
export type EstadoCliente = 'activo' | 'suspendido';

/** Query de `GET /api/Clientes`. `orden`: `nombre` (por defecto) o `alta`, con `-` para descendente. */
export interface IConsultaClientes extends IConsultaPagina {
  estado?: EstadoCliente;
}

/**
 * Cliente elegido por el administrador en el selector (SPEC 09, F2). Se guarda en `localStorage['cc-admin-cliente']`;
 * sin clave es "Todos los clientes". El interceptor lo lee directo para mandar `X-Cliente-Id`.
 */
export interface IClienteElegido {
  id: string;
  nombre: string;
  /** Color del cliente (SPEC 12, I4): con uno, la app del administrador lo toma (P2). Ausente antes del SPEC 12. */
  acento?: IdAcento | null;
}

export const CLAVE_ADMIN_CLIENTE = 'cc-admin-cliente';

/** Encabezado con el que el administrador elige el cliente en cada pedido (la API lo ignora para el resto). */
export const ENCABEZADO_CLIENTE = 'X-Cliente-Id';

/** Códigos de `errors` de la API para el contexto del cliente (SPEC 09, A2). */
export const ERROR_CLIENTE_INEXISTENTE = 'cliente-inexistente';
export const ERROR_SIN_CLIENTE = 'sin-cliente';
export const ERROR_CLIENTE_SUSPENDIDO = 'cliente-suspendido';

export type MotivoSesionCortada = typeof ERROR_SIN_CLIENTE | typeof ERROR_CLIENTE_SUSPENDIDO;

/** El cliente elegido guardado, o `null` ("Todos los clientes", o un valor que no se puede leer). */
export function leerClienteElegido(): IClienteElegido | null {
  try {
    const json = localStorage.getItem(CLAVE_ADMIN_CLIENTE);
    if (!json) {
      return null;
    }
    const valor = JSON.parse(json) as Partial<IClienteElegido> | null;
    return valor && typeof valor.id === 'string' && valor.id
      ? {
        id: valor.id,
        nombre: typeof valor.nombre === 'string' ? valor.nombre : '',
        acento: esAcento(valor.acento) ? valor.acento : null,
      }
      : null;
  } catch {
    return null;
  }
}

/** Guarda la elección (`null` la borra: "Todos los clientes"). */
export function guardarClienteElegido(cliente: IClienteElegido | null): void {
  try {
    if (cliente) {
      localStorage.setItem(CLAVE_ADMIN_CLIENTE, JSON.stringify({ id: cliente.id, nombre: cliente.nombre, acento: cliente.acento ?? null }));
    } else {
      localStorage.removeItem(CLAVE_ADMIN_CLIENTE);
    }
  } catch {
    // Sin almacenamiento la elección vale para esta carga (el interceptor no podrá mandar el encabezado).
  }
}

/** Solo los dígitos. */
export function digitosCuit(cuit: string | null | undefined): string {
  return (cuit ?? '').replace(/\D/g, '');
}

/** `20123456786` → `20-12345678-6`. Cualquier otro valor queda como está. */
export function formatoCuit(cuit: string | null | undefined): string {
  const digitos = digitosCuit(cuit);
  return digitos.length === 11 ? `${digitos.slice(0, 2)}-${digitos.slice(2, 10)}-${digitos.slice(10)}` : (cuit ?? '');
}

const PESOS_CUIT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/**
 * CUIT válido: 11 dígitos (con o sin guiones en los lugares de siempre) y el dígito verificador de la AFIP. La API
 * hace la misma validación ("El CUIT no es válido."); acá solo adelanta el error.
 */
export function cuitValido(cuit: string | null | undefined): boolean {
  const texto = (cuit ?? '').trim();
  if (!/^\d{2}-?\d{8}-?\d$/.test(texto)) {
    return false;
  }
  const digitos = digitosCuit(texto).split('').map(Number);
  const suma = PESOS_CUIT.reduce((total, peso, i) => total + peso * digitos[i], 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 11 ? 0 : resto;
  return verificador !== 10 && verificador === digitos[10];
}

/** Nombre visible de un cliente en las listas: los suspendidos dicen "(suspendido)". */
export function nombreConEstado(cliente: Pick<IClienteResumen, 'nombre' | 'activo'> | null | undefined): string {
  if (!cliente) {
    return '';
  }
  return cliente.activo === false ? $localize`${cliente.nombre}:nombre: (suspendido)` : cliente.nombre;
}
