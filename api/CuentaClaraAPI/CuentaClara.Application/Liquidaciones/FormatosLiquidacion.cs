using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Formatos aceptados (formatos.md 1.1): el formato sale de la extensión, sin distinguir mayúsculas.</summary>
    public static class FormatosLiquidacion
    {
        /// <summary>Tamaño máximo de un archivo de liquidación: 10 MB.</summary>
        public const long TamanoMaximoBytes = 10 * 1024 * 1024;

        public const string ContentTypePdf = "application/pdf";
        public const string ContentTypeXlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        public const string ContentTypeCsv = "text/csv";

        /// <summary>Formato según la extensión del nombre de archivo, o null si no es .pdf, .xlsx ni .csv.</summary>
        public static FormatoArchivo? DesdeNombreArchivo(string? nombreArchivo)
        {
            var extension = Path.GetExtension(nombreArchivo ?? "").ToLowerInvariant();
            return extension switch
            {
                ".pdf" => FormatoArchivo.Pdf,
                ".xlsx" => FormatoArchivo.Xlsx,
                ".csv" => FormatoArchivo.Csv,
                _ => null
            };
        }

        public static string ContentType(FormatoArchivo formato) => formato switch
        {
            FormatoArchivo.Pdf => ContentTypePdf,
            FormatoArchivo.Xlsx => ContentTypeXlsx,
            FormatoArchivo.Csv => ContentTypeCsv,
            _ => "application/octet-stream"
        };

        public static string Extension(FormatoArchivo formato) => formato switch
        {
            FormatoArchivo.Pdf => ".pdf",
            FormatoArchivo.Xlsx => ".xlsx",
            FormatoArchivo.Csv => ".csv",
            _ => ""
        };
    }
}
