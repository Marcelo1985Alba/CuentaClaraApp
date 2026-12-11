using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Clientes;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>
    /// Clientes (SPEC 09, A4 y A5). Todas las acciones exigen Admin; el atributo va en cada acción, como en
    /// UsersController y RolesController.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [ModeloInvalidoComoApiResult]
    public class ClientesController : ControllerBase
    {
        private readonly IClienteService _clienteService;

        public ClientesController(IClienteService clienteService)
        {
            _clienteService = clienteService;
        }

        /// <summary>
        /// Clientes paginados (contrato del SPEC 07): skip, take, orden (nombre o alta, con "-" para descendente),
        /// busqueda (nombre, CUIT o email) y estado (activo o suspendido). Responde { items, total }.
        /// </summary>
        [HttpGet]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Listar([FromQuery] ConsultaClientes consulta)
        {
            var pagina = await _clienteService.ListarAsync(consulta);
            return this.OkResult(pagina, "Clientes obtenidos correctamente.");
        }

        [HttpGet("{id:guid}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Obtener(Guid id)
        {
            var resultado = await _clienteService.ObtenerAsync(id);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Cliente, "Cliente obtenido correctamente.");
        }

        /// <summary>Alta con una copia del plan de cuentas modelo. 400 si los datos no son válidos; 409 si el nombre o el CUIT ya existen.</summary>
        [HttpPost]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Crear([FromBody] GuardarClienteDto dto)
        {
            var resultado = await _clienteService.CrearAsync(dto);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Cliente, "Cliente creado correctamente.");
        }

        [HttpPut("{id:guid}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Actualizar(Guid id, [FromBody] GuardarClienteDto dto)
        {
            var resultado = await _clienteService.ActualizarAsync(id, dto);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Cliente, "Cliente actualizado correctamente.");
        }

        /// <summary>Sus usuarios dejan de entrar (las sesiones abiertas se cortan en el pedido siguiente). Los datos quedan.</summary>
        [HttpPut("{id:guid}/suspender")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Suspender(Guid id)
        {
            var resultado = await _clienteService.SuspenderAsync(id);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Cliente, "Cliente suspendido correctamente.");
        }

        [HttpPut("{id:guid}/reactivar")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Reactivar(Guid id)
        {
            var resultado = await _clienteService.ReactivarAsync(id);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult(resultado.Cliente, "Cliente reactivado correctamente.");
        }

        /// <summary>Solo sin usuarios ni liquidaciones (si no, 409: hay que suspenderlo). Borra su plan de cuentas.</summary>
        [HttpDelete("{id:guid}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Borrar(Guid id)
        {
            var resultado = await _clienteService.BorrarAsync(id);
            if (!resultado.Success) return this.ErrorResult(resultado.Error, resultado.ErrorMessage);

            return this.OkResult("Cliente borrado correctamente.");
        }
    }
}
