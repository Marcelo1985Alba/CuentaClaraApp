import { IConsultaPagina } from '../models/pagina';

/** Acciones del registro (SPEC 09, R1). Viajan como string (JsonStringEnumConverter). */
export type TipoAccion =
  | 'ClienteCreado'
  | 'ClienteEditado'
  | 'ClienteSuspendido'
  | 'ClienteReactivado'
  | 'ClienteBorrado'
  | 'UsuarioCreado'
  | 'UsuarioEditado'
  | 'UsuarioBorrado'
  | 'ClaveCambiada'
  | 'ClaveRestablecida'
  | 'LiquidacionGuardada'
  | 'ConceptoRecategorizado'
  | 'LiquidacionBorrada'
  | 'CuentaContableEditada'
  | 'ArchivoDescargado';

/** Fila de `GET /api/Registro` (SPEC 09, R2). */
export interface IRegistroAccion {
  id: number;
  fechaUtc: string;
  /** "Nombre Apellido (usuario)" al momento de la acción. */
  usuarioNombre: string;
  porAdmin: boolean;
  /** Cliente afectado; `null` en las acciones de administradores o del plan modelo. */
  clienteId: string | null;
  clienteNombre: string | null;
  accion: TipoAccion;
  entidadId: string | null;
  /** Texto corto en español, sin contraseñas. */
  detalle: string;
}

/**
 * Query de `GET /api/Registro`. `desde` / `hasta` en `yyyy-MM-dd`, inclusivos; `orden`: `fecha` o `-fecha` (por
 * defecto `-fecha`); `busqueda` sobre el usuario y el detalle.
 */
export interface IConsultaRegistro extends IConsultaPagina {
  desde?: string;
  hasta?: string;
  cliente?: string;
  accion?: TipoAccion;
}

/** Grupo de la acción, para el color del chip: `cliente`, `usuario`, `clave`, `liquidacion` o `plan`. */
export type GrupoAccion = 'cliente' | 'usuario' | 'clave' | 'liquidacion' | 'plan';

interface InfoAccion {
  valor: TipoAccion;
  etiqueta: string;
  grupo: GrupoAccion;
}

/** Las 15 acciones en el orden del filtro, con su nombre visible. */
export const ACCIONES: readonly InfoAccion[] = [
  { valor: 'ClienteCreado', etiqueta: $localize`Cliente creado`, grupo: 'cliente' },
  { valor: 'ClienteEditado', etiqueta: $localize`Cliente editado`, grupo: 'cliente' },
  { valor: 'ClienteSuspendido', etiqueta: $localize`Cliente suspendido`, grupo: 'cliente' },
  { valor: 'ClienteReactivado', etiqueta: $localize`Cliente reactivado`, grupo: 'cliente' },
  { valor: 'ClienteBorrado', etiqueta: $localize`Cliente borrado`, grupo: 'cliente' },
  { valor: 'UsuarioCreado', etiqueta: $localize`Usuario creado`, grupo: 'usuario' },
  { valor: 'UsuarioEditado', etiqueta: $localize`Usuario editado`, grupo: 'usuario' },
  { valor: 'UsuarioBorrado', etiqueta: $localize`Usuario borrado`, grupo: 'usuario' },
  { valor: 'ClaveCambiada', etiqueta: $localize`Contraseña cambiada`, grupo: 'clave' },
  { valor: 'ClaveRestablecida', etiqueta: $localize`Contraseña restablecida`, grupo: 'clave' },
  { valor: 'LiquidacionGuardada', etiqueta: $localize`Liquidación guardada`, grupo: 'liquidacion' },
  { valor: 'ConceptoRecategorizado', etiqueta: $localize`Concepto recategorizado`, grupo: 'liquidacion' },
  { valor: 'LiquidacionBorrada', etiqueta: $localize`Liquidación borrada`, grupo: 'liquidacion' },
  { valor: 'CuentaContableEditada', etiqueta: $localize`Cuenta contable editada`, grupo: 'plan' },
  { valor: 'ArchivoDescargado', etiqueta: $localize`Archivo descargado`, grupo: 'liquidacion' },
];

export function esTipoAccion(valor: unknown): valor is TipoAccion {
  return ACCIONES.some((a) => a.valor === valor);
}

/** Nombre visible de una acción; una desconocida (API más nueva) se muestra tal cual. */
export function etiquetaAccion(accion: string | null | undefined): string {
  return ACCIONES.find((a) => a.valor === accion)?.etiqueta ?? accion ?? '';
}

export function grupoAccion(accion: string | null | undefined): GrupoAccion | null {
  return ACCIONES.find((a) => a.valor === accion)?.grupo ?? null;
}
