using System.Globalization;
using CuentaClara.Application.Interfaces;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>Base de los lectores de planilla (.xlsx y .csv con las mismas columnas, formatos.md 1.8).</summary>
    public abstract class LectorPlanillaBase : ILectorLiquidacion
    {
        private static readonly FormatoArchivo[] FormatosPlanilla = { FormatoArchivo.Xlsx, FormatoArchivo.Csv };

        public abstract Procesadora Procesadora { get; }

        public IReadOnlyCollection<FormatoArchivo> Formatos => FormatosPlanilla;

        /// <summary>Cultura de los importes escritos como texto (formatos.md 1.4).</summary>
        protected abstract CulturaImporte Cultura { get; }

        public LiquidacionLeida Leer(byte[] contenido, FormatoArchivo formato)
        {
            if (!FormatosPlanilla.Contains(formato))
                throw NoParece();

            Planilla planilla;
            try
            {
                planilla = Planilla.Leer(contenido, formato);
            }
            catch (Exception ex)
            {
                // Un .xlsx dañado, un .csv ilegible o un archivo que no es planilla.
                throw new LecturaLiquidacionException(MensajesLiquidacion.NoPareceLiquidacion(Procesadora), ex);
            }

            var leida = LeerPlanilla(planilla);
            leida.Procesadora = Procesadora;
            leida.Formato = formato;
            return leida;
        }

        /// <summary>Arma la liquidación a partir de las filas. Lanza <see cref="LecturaLiquidacionException"/> si no la reconoce.</summary>
        protected abstract LiquidacionLeida LeerPlanilla(Planilla planilla);

        protected LecturaLiquidacionException NoParece(string? detalle = null) =>
            new(MensajesLiquidacion.NoPareceLiquidacion(Procesadora, detalle));

        protected LecturaLiquidacionException VariasLiquidaciones() =>
            new(MensajesLiquidacion.VariasLiquidaciones(Procesadora));

        /// <summary>Si falta una columna obligatoria: "no parece una liquidación de..." con "Falta la columna "X"."</summary>
        protected void RequerirColumnas(Planilla planilla, params string[] columnas)
        {
            foreach (var columna in columnas)
            {
                if (!planilla.TieneColumna(columna))
                    throw NoParece($"Falta la columna \"{columna}\".");
            }
        }

        /// <summary>Texto de la celda con Trim(), o null si está vacía o la columna no existe.</summary>
        protected static string? Texto(Planilla planilla, FilaPlanilla fila, string columna) =>
            fila[planilla.Columna(columna)].ComoTexto();

        /// <summary>Importe de la celda: numérica tal cual o texto con la cultura del formato. Null si está vacía.</summary>
        protected decimal? Importe(Planilla planilla, FilaPlanilla fila, string columna)
        {
            var celda = fila[planilla.Columna(columna)];
            if (celda.Vacia)
                return null;
            if (celda.Numero is { } numero)
                return ImporteParser.Redondear((decimal)numero);
            if (celda.Texto is { } texto && ImporteParser.TryParse(texto, Cultura, out var importe))
                return importe;

            throw NoParece($"Importe inválido en la fila {fila.Numero}, columna \"{columna}\".");
        }

        /// <summary>Importe de una columna opcional: 0 si la columna no está o la celda está vacía.</summary>
        protected decimal ImporteOCero(Planilla planilla, FilaPlanilla fila, string columna) =>
            planilla.TieneColumna(columna) ? Importe(planilla, fila, columna) ?? 0m : 0m;

        /// <summary>Fecha dd/MM/yyyy (texto) o fecha nativa del .xlsx. Null si la celda está vacía.</summary>
        protected DateOnly? Fecha(Planilla planilla, FilaPlanilla fila, string columna)
        {
            var celda = fila[planilla.Columna(columna)];
            if (celda.Vacia)
                return null;
            if (celda.Fecha is { } fecha)
                return DateOnly.FromDateTime(fecha);
            if (celda.Numero is { } serial && serial is > 0 and < 2958466)
                return DateOnly.FromDateTime(DateTime.FromOADate(serial));
            if (celda.Texto is { } texto
                && DateOnly.TryParseExact(texto.Trim(), "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var valor))
                return valor;

            throw NoParece($"Fecha inválida en la fila {fila.Numero}, columna \"{columna}\".");
        }

        /// <summary>Compara textos de cabecera (números de liquidación o de comercio) con Trim() y sin distinguir mayúsculas.</summary>
        protected static bool MismoTexto(string? a, string? b) =>
            string.Equals(a?.Trim().ToUpperInvariant(), b?.Trim().ToUpperInvariant(), StringComparison.Ordinal);

        /// <summary>NumeroLiquidacion de un formato que no lo trae: "yyyyMMdd-comercio" o "yyyyMMdd" (formatos.md 1.7).</summary>
        internal static string NumeroPorFecha(DateOnly fecha, string? comercio) =>
            fecha.ToString("yyyyMMdd", CultureInfo.InvariantCulture)
            + (string.IsNullOrWhiteSpace(comercio) ? "" : "-" + comercio.Trim().ToUpperInvariant());
    }
}
