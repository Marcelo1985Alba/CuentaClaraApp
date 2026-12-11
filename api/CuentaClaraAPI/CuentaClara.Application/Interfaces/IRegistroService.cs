using CuentaClara.Application.DTOs.Comun;
using CuentaClara.Application.DTOs.Registro;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>Lectura del registro de acciones (SPEC 09, R2). Solo Admin.</summary>
    public interface IRegistroService
    {
        Task<Pagina<RegistroAccionDto>> ListarAsync(ConsultaRegistro consulta);
    }
}
