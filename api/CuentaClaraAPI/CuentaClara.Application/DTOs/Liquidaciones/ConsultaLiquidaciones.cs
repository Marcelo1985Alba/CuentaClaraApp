using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Query de GET /api/Liquidaciones (SPEC 07, B2). desde y hasta van como yyyy-MM-dd y son inclusivos.</summary>
    public class ConsultaLiquidaciones : ConsultaPagina
    {
        public const string OrdenPorDefecto = "-fechaCarga";

        /// <summary>Lista blanca de orden: el nombre de la query y el campo del repositorio.</summary>
        public static readonly IReadOnlyDictionary<string, CampoOrdenLiquidaciones> CamposOrden =
            new Dictionary<string, CampoOrdenLiquidaciones>(StringComparer.OrdinalIgnoreCase)
            {
                ["fechaLiquidacion"] = CampoOrdenLiquidaciones.FechaLiquidacion,
                ["fechaCarga"] = CampoOrdenLiquidaciones.FechaCarga,
                ["procesadora"] = CampoOrdenLiquidaciones.Procesadora,
                ["numeroLiquidacion"] = CampoOrdenLiquidaciones.NumeroLiquidacion,
                ["importeBruto"] = CampoOrdenLiquidaciones.ImporteBruto,
                ["totalDeducciones"] = CampoOrdenLiquidaciones.TotalDeducciones,
                ["importeNeto"] = CampoOrdenLiquidaciones.ImporteNeto,
                ["sinClasificar"] = CampoOrdenLiquidaciones.SinClasificar,
                ["cliente"] = CampoOrdenLiquidaciones.Cliente,
            };

        public DateOnly? Desde { get; set; }
        public DateOnly? Hasta { get; set; }
        public Procesadora? Procesadora { get; set; }
        public bool ConPendientes { get; set; }

        /// <summary>Valida el paginado, el orden y el período. Lanza ArgumentException si algo no es válido.</summary>
        public CriterioPagina<CampoOrdenLiquidaciones> Criterio() => Criterio(CamposOrden, OrdenPorDefecto);

        /// <summary>busquedaIncluyeCliente: con "Todos los clientes" la búsqueda también mira el nombre del cliente (SPEC 09, A3).</summary>
        public FiltroLiquidaciones Filtro(bool busquedaIncluyeCliente = false)
        {
            ValidarPeriodo(Desde, Hasta, Procesadora);
            return new FiltroLiquidaciones
            {
                Desde = Desde,
                Hasta = Hasta,
                Procesadora = Procesadora,
                ConPendientes = ConPendientes,
                Busqueda = BusquedaNormalizada(),
                BusquedaIncluyeCliente = busquedaIncluyeCliente
            };
        }

        /// <summary>desde no puede ser posterior a hasta, y la procesadora tiene que existir.</summary>
        public static void ValidarPeriodo(DateOnly? desde, DateOnly? hasta, Procesadora? procesadora)
        {
            if (desde > hasta)
                throw new ArgumentException("desde no puede ser posterior a hasta.");
            if (procesadora is { } p && !Enum.IsDefined(p))
                throw new ArgumentException("Procesadora no válida. Las procesadoras aceptadas son MercadoPago, Payway y Getnet.");
        }
    }
}
