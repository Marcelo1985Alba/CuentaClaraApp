using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Domain.Consultas;
using CuentaClara.Domain.Entities.Registro;

namespace CuentaClara.Application.DTOs.Registro
{
    /// <summary>
    /// Query de GET /api/Registro (SPEC 09, R2). desde y hasta van como yyyy-MM-dd, son inclusivos y se toman
    /// en la hora del servidor (Argentina: WEBSITE_TIME_ZONE en Azure).
    /// </summary>
    public class ConsultaRegistro : ConsultaPagina
    {
        public const string OrdenPorDefecto = "-fecha";

        public static readonly IReadOnlyDictionary<string, CampoOrdenRegistro> CamposOrden =
            new Dictionary<string, CampoOrdenRegistro>(StringComparer.OrdinalIgnoreCase)
            {
                ["fecha"] = CampoOrdenRegistro.Fecha,
            };

        public DateOnly? Desde { get; set; }
        public DateOnly? Hasta { get; set; }
        public Guid? Cliente { get; set; }
        public TipoAccion? Accion { get; set; }

        public CriterioPagina<CampoOrdenRegistro> Criterio() => Criterio(CamposOrden, OrdenPorDefecto);

        public FiltroRegistro Filtro()
        {
            if (Desde > Hasta)
                throw new ArgumentException("desde no puede ser posterior a hasta.");
            if (Accion is { } accion && !Enum.IsDefined(accion))
                throw new ArgumentException("La acción no es válida.");

            return new FiltroRegistro
            {
                DesdeUtc = Desde is { } desde ? AUtc(desde) : null,
                HastaUtc = Hasta is { } hasta ? AUtc(hasta.AddDays(1)) : null,
                ClienteId = Cliente,
                Accion = Accion,
                Busqueda = BusquedaNormalizada()
            };
        }

        /// <summary>Las 00:00 de ese día en la hora del servidor, en UTC.</summary>
        private static DateTime AUtc(DateOnly fecha) =>
            TimeZoneInfo.ConvertTimeToUtc(fecha.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified), TimeZoneInfo.Local);
    }
}
