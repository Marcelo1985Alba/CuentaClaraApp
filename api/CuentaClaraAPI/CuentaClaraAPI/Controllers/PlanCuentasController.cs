using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Liquidaciones;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>Plan de cuentas de las categorías de liquidaciones (C4). Todos lo ven; solo Admin lo edita.</summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    [ModeloInvalidoComoApiResult]
    public class PlanCuentasController : ControllerBase
    {
        private readonly IPlanCuentasService _planCuentasService;

        public PlanCuentasController(IPlanCuentasService planCuentasService)
        {
            _planCuentasService = planCuentasService;
        }

        [HttpGet]
        public async Task<IActionResult> Listar()
        {
            var resultado = await _planCuentasService.ListarAsync();
            var plan = new PlanCuentasDto
            {
                PuedeEditar = User.IsInRole(NombresRoles.Admin),
                Cuentas = resultado.Cuentas
            };
            return this.OkResult(plan, "Plan de cuentas obtenido correctamente.");
        }

        [HttpPut("{categoria}")]
        [Authorize(Roles = NombresRoles.Admin)]
        public async Task<IActionResult> Actualizar(string categoria, [FromBody] ActualizarCuentaContableDto dto)
        {
            if (string.IsNullOrWhiteSpace(categoria)
                || categoria.Trim().All(char.IsDigit)
                || !Enum.TryParse<CategoriaConcepto>(categoria.Trim(), ignoreCase: true, out var categoriaElegida)
                || !Enum.IsDefined(categoriaElegida))
                return this.NotFoundResult("Cuenta contable no encontrada.");

            var resultado = await _planCuentasService.ActualizarAsync(categoriaElegida, dto);
            if (resultado.NoEncontrado)
                return this.NotFoundResult(resultado.ErrorMessage!);
            if (!resultado.Success)
                return this.BadRequestResult(resultado.ErrorMessage!);

            return this.OkResult(resultado.Cuenta, "Cuenta contable actualizada correctamente.");
        }
    }
}
