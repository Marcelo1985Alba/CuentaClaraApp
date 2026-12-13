using System.Text.Json.Serialization;
using CuentaClara.Domain.Entities.Apariencia;

namespace CuentaClara.Application.DTOs
{
    /// <summary>
    /// Apariencia de la cuenta (SPEC 12, P1 y P3): body y respuesta de PUT /api/Users/me/apariencia, y
    /// UserDto.Apariencia. Los enums viajan como texto ("Sistema", "Violeta").
    /// </summary>
    public class AparienciaDto
    {
        /// <summary>
        /// Obligatorio en el PUT: sin "modo" (o con null o un texto que no es un modo) el body no se puede leer y la API
        /// responde 400 con el ApiResult de ModeloInvalidoComoApiResult.
        /// </summary>
        [JsonRequired]
        public ModoApariencia Modo { get; set; }

        /// <summary>Null: el predeterminado (el del cliente o esmeralda, P2).</summary>
        public Acento? Acento { get; set; }

        /// <summary>Null: según el sistema (prefers-contrast).</summary>
        public bool? AltoContraste { get; set; }
    }
}
