using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Role;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>
    /// Roles. Todas las acciones exigen Admin (SPEC 06, B3). El atributo va en cada acción,
    /// como en UsersController, para que una acción nueva sin rol no herede Admin de la clase.
    /// Admin y Cliente son roles del sistema: no se borran ni se renombran (SPEC 07, B9).
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [ModeloInvalidoComoApiResult]
    public class RolesController : ControllerBase
    {
        private readonly IRoleService _rolService;
        public RolesController(IRoleService rolService)
        {
            _rolService = rolService;
        }

        /// <summary>Los roles con cantidadUsuarios, hasta 5 usuarios y delSistema (SPEC 07, B8).</summary>
        [HttpGet]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> GetAll()
        {
            var result = await _rolService.ListarResumenAsync();
            return this.OkResult(result.Roles, "Roles obtenidos correctamente");
        }

        [HttpGet("{id}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> GetById(string id)
        {
            var result = await _rolService.GetByIdAsync(id);
            if (!result.Success) return this.NotFoundResult(result.ErrorMessage!);
            return this.OkResult(result.Role);
        }

        /// <summary>Alta: 201 con el rol. Un nombre repetido responde 409 "Ya existe un rol con ese nombre.".</summary>
        [HttpPost]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Create(RoleDto role)
        {
            var result = await _rolService.CreateAsync(role);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage);
            return this.CreatedResult(nameof(GetById), result.Role!.Id!, result.Role);
        }

        /// <summary>Edición: 200 con el rol. 404 si no existe; 409 al renombrar Admin o Cliente, o con un nombre repetido.</summary>
        [HttpPut("{id}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Update(string id, RoleDto role)
        {
            var result = await _rolService.UpdateAsync(id, role);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage);
            return this.OkResult(result.Role, "Rol actualizado correctamente");
        }

        /// <summary>Borrado (SPEC 07, B9): 204; 404 si no existe; 409 en Admin, en Cliente o si el rol tiene usuarios.</summary>
        [HttpDelete("{id}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Delete(string id)
        {
            var result = await _rolService.DeleteAsync(id);
            if (!result.Success) return this.ErrorResult(result.Error, result.ErrorMessage);
            return NoContent();
        }
    }
}
