namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Datos del 409: la liquidación que ya estaba guardada.</summary>
    public class LiquidacionDuplicadaDto
    {
        public Guid LiquidacionId { get; set; }
    }
}
