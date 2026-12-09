using CuentaClara.API.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CuentaClara.API.Extensions
{
    /// <summary>
    /// Responde los errores de binding (por ejemplo, una categoría que no existe en el body) con el contrato
    /// ApiResult { success: false, message, errors } en lugar del ProblemDetails de [ApiController].
    /// Corre antes que el filtro automático de [ApiController] (Order -2000).
    /// </summary>
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public sealed class ModeloInvalidoComoApiResultAttribute : ActionFilterAttribute
    {
        public ModeloInvalidoComoApiResultAttribute()
        {
            Order = -3000;
        }

        public override void OnActionExecuting(ActionExecutingContext context)
        {
            if (context.ModelState.IsValid)
                return;

            var errores = context.ModelState
                .Where(e => e.Value?.Errors.Count > 0)
                .Select(e => string.IsNullOrEmpty(e.Key) ? "Datos no válidos." : $"El campo \"{e.Key}\" no es válido.")
                .Distinct()
                .ToList();

            context.Result = new BadRequestObjectResult(new ApiResult(false, "Los datos enviados no son válidos.")
            {
                Errors = errores
            });
        }
    }
}
