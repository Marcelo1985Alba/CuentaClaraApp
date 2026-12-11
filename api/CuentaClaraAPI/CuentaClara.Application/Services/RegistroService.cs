using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.DTOs.Registro;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Interfaces;

namespace CuentaClara.Application.Services
{
    /// <summary>Lectura paginada del registro de acciones (SPEC 09, R2).</summary>
    public class RegistroService : IRegistroService
    {
        private readonly IRegistroAccionRepository _registro;

        public RegistroService(IRegistroAccionRepository registro)
        {
            _registro = registro;
        }

        public async Task<Pagina<RegistroAccionDto>> ListarAsync(ConsultaRegistro consulta)
        {
            ArgumentNullException.ThrowIfNull(consulta);

            // Lanzan ArgumentException (400) si el paginado, el orden o el período no son válidos.
            var criterio = consulta.Criterio();
            var (items, total) = await _registro.ListarAsync(consulta.Filtro(), criterio);
            return new Pagina<RegistroAccionDto>
            {
                Items = items.Select(r => new RegistroAccionDto
                {
                    Id = r.Id,
                    FechaUtc = DateTime.SpecifyKind(r.FechaUtc, DateTimeKind.Utc),
                    UsuarioNombre = r.UsuarioNombre,
                    PorAdmin = r.PorAdmin,
                    ClienteId = r.ClienteId,
                    ClienteNombre = r.ClienteNombre,
                    Accion = r.Accion,
                    EntidadId = r.EntidadId,
                    Detalle = r.Detalle
                }).ToList(),
                Total = total
            };
        }
    }
}
