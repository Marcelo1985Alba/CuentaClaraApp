using CuentaClara.Application.Comun;
using CuentaClara.Application.DTOs.Clientes;
using CuentaClara.Application.DTOs.Comun;

namespace CuentaClara.Application.Interfaces
{
    /// <summary>Administración de clientes (SPEC 09, A4 y A5). Solo Admin (lo controla el controlador).</summary>
    public interface IClienteService
    {
        Task<Pagina<ClienteResumenDto>> ListarAsync(ConsultaClientes consulta);

        Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> ObtenerAsync(Guid id);

        Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> CrearAsync(GuardarClienteDto dto);

        Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> ActualizarAsync(Guid id, GuardarClienteDto dto);

        Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> SuspenderAsync(Guid id);

        Task<(bool Success, ClienteDto? Cliente, TipoError Error, string? ErrorMessage)> ReactivarAsync(Guid id);

        Task<(bool Success, TipoError Error, string? ErrorMessage)> BorrarAsync(Guid id);
    }
}
