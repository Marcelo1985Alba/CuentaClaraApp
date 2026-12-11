using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Registro;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>Registro de acciones (SPEC 09, R2). Solo Admin y solo lectura.</summary>
    [ApiController]
    [Route("api/[controller]")]
    [ModeloInvalidoComoApiResult]
    public class RegistroController : ControllerBase
    {
        private readonly IRegistroService _registroService;

        public RegistroController(IRegistroService registroService)
        {
            _registroService = registroService;
        }

        /// <summary>
        /// Acciones paginadas: skip, take, orden (fecha o -fecha, por defecto -fecha), desde y hasta (yyyy-MM-dd,
        /// inclusivos), cliente (id), accion y busqueda (usuario o detalle). Responde { items, total }.
        /// </summary>
        [HttpGet]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Listar([FromQuery] ConsultaRegistro consulta)
        {
            var pagina = await _registroService.ListarAsync(consulta);
            return this.OkResult(pagina, "Registro obtenido correctamente.");
        }
    }
}
