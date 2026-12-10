using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Respuesta de GET /api/Liquidaciones/resumen (SPEC 07, B3): los KPIs de Historial del período y la procesadora.</summary>
    public class ResumenLiquidacionesDto
    {
        public int Cantidad { get; init; }
        public decimal ImporteNeto { get; init; }

        /// <summary>Liquidaciones con ConceptosSinClasificar &gt; 0.</summary>
        public int ConPendientes { get; init; }

        /// <summary>Las 3 procesadoras, en el orden del enum, con 0 si no hay liquidaciones.</summary>
        public List<ResumenProcesadoraDto> PorProcesadora { get; init; } = [];

        /// <summary>Meses continuos (con 0 si no hay datos), a lo sumo 12, del más viejo al más nuevo.</summary>
        public List<ResumenMesDto> PorMes { get; init; } = [];
    }

    public record ResumenProcesadoraDto(Procesadora Procesadora, int Cantidad, decimal ImporteNeto);

    /// <param name="Mes">"yyyy-MM".</param>
    public record ResumenMesDto(string Mes, decimal ImporteNeto);
}
