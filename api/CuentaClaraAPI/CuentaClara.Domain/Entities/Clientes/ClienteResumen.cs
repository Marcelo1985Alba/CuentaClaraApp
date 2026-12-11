namespace CuentaClara.Domain.Entities.Clientes
{
    /// <summary>Cliente con sus conteos, para la lista y el detalle (SPEC 09, A5). Los conteos salen de la misma consulta.</summary>
    public class ClienteResumen
    {
        public Cliente Cliente { get; set; } = null!;
        public int CantidadUsuarios { get; set; }
        public int CantidadLiquidaciones { get; set; }
        public DateTime? UltimaCargaUtc { get; set; }
    }
}
