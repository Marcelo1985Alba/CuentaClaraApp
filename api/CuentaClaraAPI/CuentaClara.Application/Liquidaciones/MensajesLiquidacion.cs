using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Mensajes de error de lectura de docs/liquidaciones/formatos.md (1.11). Van al ApiResult con un 400.</summary>
    public static class MensajesLiquidacion
    {
        public const string FormatoNoAdmitido = "Formato no admitido. Los formatos aceptados son .pdf, .xlsx y .csv.";
        public const string ArchivoDemasiadoGrande = "El archivo supera el máximo de 10 MB.";
        public const string PdfSinTexto = "El PDF no tiene texto legible (puede ser un escaneo). Descargá la liquidación en PDF original o en planilla.";
        public const string Duplicada = "La liquidación ya fue importada.";

        /// <summary>"El archivo no parece una liquidación de &lt;Procesadora&gt;.", con un detalle opcional.</summary>
        public static string NoPareceLiquidacion(Procesadora procesadora, string? detalle = null) =>
            $"El archivo no parece una liquidación de {Procesadoras.Nombre(procesadora)}."
            + (string.IsNullOrWhiteSpace(detalle) ? "" : " " + detalle);

        public static string VariasLiquidaciones(Procesadora procesadora) =>
            $"El archivo contiene más de una liquidación de {Procesadoras.Nombre(procesadora)}. Subí una liquidación por archivo.";
    }
}
