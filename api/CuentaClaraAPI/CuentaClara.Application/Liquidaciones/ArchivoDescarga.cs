namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Un archivo para descargar: el Excel exportado, el original o un ejemplo.</summary>
    public sealed record ArchivoDescarga(byte[] Contenido, string ContentType, string NombreArchivo);
}
