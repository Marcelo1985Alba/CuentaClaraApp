namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Archivo original de la liquidación (1:1). Va en una tabla aparte para no cargar el blob en las listas.</summary>
    public class LiquidacionArchivo
    {
        public Guid LiquidacionId { get; set; }
        public byte[] Contenido { get; set; } = null!;
        public string ContentType { get; set; } = null!;
    }
}
