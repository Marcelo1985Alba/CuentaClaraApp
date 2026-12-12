import { nombreProcesadora } from '../liquidaciones/categorias';
import { Procesadora } from '../liquidaciones/liquidaciones.models';
import { FORMATO_FECHA, parseFechaHoraUtc } from '../liquidaciones/liquidaciones.formato';
import { INotificacion, TipoNotificacion } from './notificaciones.models';

/**
 * Textos de las notificaciones (SPEC 11, F3). El front arma el texto desde `tipo` y `datos`, así se ve en los 3 idiomas.
 * Los pendientes van en singular y en plural. Un anuncio no se traduce: es el título y el mensaje que escribió el
 * administrador (texto plano; el template lo interpola, nunca como HTML).
 *
 * Las palabras son las mismas que las de `TextosPush` de la API (push en el idioma de la suscripción).
 */

/** Nombre del tipo: el título de su push (y la casilla de Mi cuenta). El de `Anuncio` es genérico. */
export function nombreTipoNotificacion(tipo: TipoNotificacion): string {
  switch (tipo) {
    case 'LiquidacionNueva':
      return $localize`Liquidación nueva`;
    case 'ConceptosSinClasificar':
      return $localize`Conceptos sin clasificar`;
    case 'LiquidacionBorrada':
      return $localize`Liquidación borrada`;
    case 'ClienteReactivado':
      return $localize`Cuenta reactivada`;
    case 'ClaveCambiada':
      return $localize`Contraseña cambiada`;
    case 'Anuncio':
      return $localize`Anuncios`;
    default:
      return tipo;
  }
}

/** Ícono de DevExtreme de cada tipo (panel de la campana y casillas de Mi cuenta). */
export function iconoTipoNotificacion(tipo: TipoNotificacion): string {
  switch (tipo) {
    case 'LiquidacionNueva':
      return 'upload';
    case 'ConceptosSinClasificar':
      return 'warning';
    case 'LiquidacionBorrada':
      return 'trash';
    case 'ClienteReactivado':
      return 'home';
    case 'ClaveCambiada':
      return 'key';
    default:
      return 'message';
  }
}

function procesadoraDe(n: INotificacion): string {
  return nombreProcesadora((n.datos?.procesadora ?? null) as Procesadora | null);
}

function pendientesDe(n: INotificacion): number {
  const valor = Number(n.datos?.pendientes ?? 0);
  return Number.isFinite(valor) && valor > 0 ? Math.round(valor) : 0;
}

/** "Tiene 1 concepto sin clasificar." / "Tiene {n} conceptos sin clasificar." (vacío sin pendientes). */
function frasePendientes(pendientes: number): string {
  if (pendientes === 1) {
    return $localize`Tiene 1 concepto sin clasificar.`;
  }
  return pendientes > 1 ? $localize`Tiene ${pendientes}:pendientes: conceptos sin clasificar.` : '';
}

/**
 * Texto de una notificación en el idioma de la app. Para un anuncio es el mensaje (el título va aparte, con
 * `tituloNotificacion`).
 *
 * El número de liquidación lleva guiones que no cortan (U+2011) y un espacio que no corta antes (U+00A0): "N.º
 * 0001-48213" no se parte en el guion ni deja "N.º" solo al final de un renglón (en los 3 idiomas).
 */
export function textoNotificacion(n: INotificacion): string {
  const numero = String(n.datos?.numero ?? '').replace(/-/g, '\u2011');
  const texto = textoConNumero(n, numero);
  return numero ? texto.replace(` ${numero}`, `\u00a0${numero}`) : texto;
}

function textoConNumero(n: INotificacion, numero: string): string {
  const datos = n.datos ?? {};
  const procesadora = procesadoraDe(n);
  const cliente = datos.cliente ?? '';
  switch (n.tipo) {
    case 'LiquidacionNueva': {
      const autor = datos.autor ?? '';
      const texto = $localize`${autor}:autor: importó la liquidación N.º ${numero}:numero: de ${procesadora}:procesadora:.`;
      const pendientes = frasePendientes(pendientesDe(n));
      return pendientes ? `${texto} ${pendientes}` : texto;
    }
    case 'ConceptosSinClasificar': {
      const pendientes = pendientesDe(n);
      return pendientes === 1
        ? $localize`${cliente}:cliente:: la liquidación N.º ${numero}:numero: de ${procesadora}:procesadora: tiene 1 concepto sin clasificar.`
        : $localize`${cliente}:cliente:: la liquidación N.º ${numero}:numero: de ${procesadora}:procesadora: tiene ${pendientes}:pendientes: conceptos sin clasificar.`;
    }
    case 'LiquidacionBorrada':
      return $localize`CuentaClara borró la liquidación N.º ${numero}:numero: de ${procesadora}:procesadora:.`;
    case 'ClienteReactivado':
      return $localize`La cuenta de ${cliente}:cliente: volvió a estar activa.`;
    case 'ClaveCambiada':
      return $localize`Se cambió la contraseña de tu cuenta. Si no fuiste vos, avisá a CuentaClara.`;
    case 'Anuncio':
      return datos.mensaje ?? '';
    default:
      return '';
  }
}

/** Título de un anuncio (en semibold arriba del mensaje); `null` para el resto de los tipos. */
export function tituloNotificacion(n: INotificacion): string | null {
  return n.tipo === 'Anuncio' ? (n.datos?.titulo ?? '') : null;
}

const MINUTO = 60;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

let relativo: Intl.RelativeTimeFormat | null = null;

/**
 * Cuándo llegó, relativo a `ahora` ("hace 5 minutos", "ayer") con `Intl.RelativeTimeFormat` en el idioma de la app.
 * Desde 7 días, la fecha (`dd/mm/aaaa`, como `formatFecha`).
 */
export function tiempoRelativo(fechaUtc: string, ahora: Date = new Date()): string {
  const fecha = parseFechaHoraUtc(fechaUtc);
  if (!fecha) {
    return '';
  }
  const segundos = Math.max(0, Math.round((ahora.getTime() - fecha.getTime()) / 1000));
  if (segundos >= 7 * DIA) {
    return FORMATO_FECHA.formatter(fecha);
  }
  relativo ??= new Intl.RelativeTimeFormat($localize.locale || 'es', { numeric: 'auto' });
  if (segundos < MINUTO) {
    return relativo.format(0, 'second');
  }
  if (segundos < HORA) {
    return relativo.format(-Math.floor(segundos / MINUTO), 'minute');
  }
  if (segundos < DIA) {
    return relativo.format(-Math.floor(segundos / HORA), 'hour');
  }
  return relativo.format(-Math.floor(segundos / DIA), 'day');
}
