using CuentaClara.API.Models;
using CuentaClara.Application.Comun;
using Microsoft.AspNetCore.Mvc;

namespace CuentaClara.API.Extensions
{
    public static class ControllerBaseExtensions
    {
        public static ActionResult ApiResponse(this ControllerBase controller, ApiResult result)
        {
            if (result.Success)
            {
                return controller.Ok(result);
            }

            // Errores comunes
            if (result.Message?.Contains("no encontrado", StringComparison.OrdinalIgnoreCase) == true ||
                result.Message?.Contains("not found", StringComparison.OrdinalIgnoreCase) == true)
            {
                return controller.NotFound(result);
            }

            if (result.Message?.Contains("no autorizado", StringComparison.OrdinalIgnoreCase) == true ||
                result.Message?.Contains("unauthorized", StringComparison.OrdinalIgnoreCase) == true)
            {
                return controller.Unauthorized(result);
            }

            // Por defecto, devolvemos BadRequest
            return controller.BadRequest(result);
        }

        public static ActionResult ApiResponse<T>(this ControllerBase controller, ApiResult<T> result)
        {
            if (result.Success)
            {
                if (result.Data == null)
                {
                    return controller.NoContent();
                }
                return controller.Ok(result);
            }

            // Errores comunes
            if (result.Message?.Contains("no encontrado", StringComparison.OrdinalIgnoreCase) == true ||
                result.Message?.Contains("not found", StringComparison.OrdinalIgnoreCase) == true)
            {
                return controller.NotFound(result);
            }

            if (result.Message?.Contains("no autorizado", StringComparison.OrdinalIgnoreCase) == true ||
                result.Message?.Contains("unauthorized", StringComparison.OrdinalIgnoreCase) == true)
            {
                return controller.Unauthorized(result);
            }

            // Por defecto, devolvemos BadRequest
            return controller.BadRequest(result);
        }

        // Métodos de ayuda para casos comunes
        public static ActionResult OkResult(this ControllerBase controller, string message = "Operación exitosa")
        {
            return controller.Ok(ApiResult.Ok(message));
        }

        public static ActionResult OkResult<T>(this ControllerBase controller, T data, string message = "Operación exitosa")
        {
            return controller.Ok(ApiResult<T>.Ok(data, message));
        }

        public static ActionResult CreatedResult<T>(this ControllerBase controller, string actionName, object routeValues, T data)
        {
            var result = ApiResult<T>.Ok(data, "Recurso creado exitosamente");
            return controller.CreatedAtAction(actionName, new { id = routeValues }, result.Data);
        }

        public static ActionResult BadRequestResult(this ControllerBase controller, string error)
        {
            return controller.BadRequest(ApiResult.Fail(error));
        }

        public static ActionResult BadRequestResult(this ControllerBase controller, List<string> errors)
        {
            return controller.BadRequest(ApiResult.Fail(errors));
        }

        /// <summary>400 con el mensaje y la lista de errores (por ejemplo, los de Identity en español).</summary>
        public static ActionResult BadRequestResult(this ControllerBase controller, string mensaje, IEnumerable<string> errores)
        {
            return controller.BadRequest(new ApiResult(false, mensaje) { Errors = errores.ToList() });
        }

        /// <summary>
        /// Error de negocio de un servicio según su TipoError: NoEncontrado → 404, Conflicto → 409 (con data null)
        /// y el resto → 400 (con errores, si hay).
        /// </summary>
        public static ActionResult ErrorResult(
            this ControllerBase controller, TipoError tipo, string? mensaje, IEnumerable<string>? errores = null)
        {
            var texto = mensaje ?? "No se pudo completar la operación.";
            var lista = errores?.ToList() ?? new List<string>();
            return tipo switch
            {
                TipoError.NoEncontrado => controller.NotFoundResult(texto),
                TipoError.Conflicto => controller.ConflictResult<object?>(null, texto),
                _ => lista.Count > 0 ? controller.BadRequestResult(texto, lista) : controller.BadRequestResult(texto)
            };
        }

        public static ActionResult NotFoundResult(this ControllerBase controller, string message = "Recurso no encontrado")
        {
            return controller.NotFound(ApiResult.Fail(message));
        }

        public static ActionResult UnauthorizedResult(this ControllerBase controller, string message = "No autorizado")
        {
            return controller.Unauthorized(ApiResult.Fail(message));
        }

        /// <summary>403 con el mensaje y un código en errors (por ejemplo "cliente-suspendido", SPEC 09, A4).</summary>
        public static ActionResult ForbiddenResult(this ControllerBase controller, string mensaje, string codigo)
        {
            return controller.StatusCode(StatusCodes.Status403Forbidden, new ApiResult(false, mensaje) { Errors = [codigo] });
        }

        /// <summary>409 con success = false, el mensaje y datos (por ejemplo { liquidacionId }).</summary>
        public static ActionResult ConflictResult<T>(this ControllerBase controller, T data, string mensaje)
        {
            return controller.Conflict(ApiResult<T>.Fail(data, mensaje));
        }
    }
}
