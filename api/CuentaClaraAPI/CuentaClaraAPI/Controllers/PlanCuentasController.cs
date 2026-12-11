using CuentaClara.API.Extensions;
using CuentaClara.Application.DTOs.Liquidaciones;
using CuentaClara.Application.Interfaces;
using CuentaClara.Domain.Entities;
using CuentaClara.Domain.Entities.Liquidaciones;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Controllers
{
    /// <summary>
    /// Plan de cuentas de las categorías de liquidaciones (C4). SPEC 09, A7: cada usuario ve y edita el de su
    /// cliente; el Admin, el del cliente elegido o, con "Todos los clientes", el plan modelo.
    /// </summary>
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
                PuedeEditar = true,
                EsModelo = resultado.EsModelo,
                Cuentas = resultado.Cuentas
            };
            return this.OkResult(plan, "Plan de cuentas obtenido correctamente.");
        }

        [HttpPut("{categoria}")]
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
