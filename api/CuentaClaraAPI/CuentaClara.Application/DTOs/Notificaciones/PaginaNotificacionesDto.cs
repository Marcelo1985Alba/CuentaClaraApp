namespace CuentaClara.Application.DTOs.Notificaciones
{
    /// <summary>Respuesta de GET /api/Notificaciones (SPEC 11, N3): una página, el total y cuántas no leyó el usuario.</summary>
    public class PaginaNotificacionesDto
    {
        public IReadOnlyList<NotificacionDto> Items { get; init; } = [];
        public int Total { get; init; }
        public int NoLeidas { get; init; }
    }

    /// <summary>Query de GET /api/Notificaciones: skip (≥ 0) y take (1 a 50, 20 por defecto). No acepta orden.</summary>
    public class ConsultaNotificaciones
    {
        public const int TakeMaximo = 50;
        public const int TakePorDefecto = 20;

        public int Skip { get; set; }
        public int Take { get; set; } = TakePorDefecto;
    }

    /// <summary>Respuesta de GET /api/Notificaciones/no-leidas.</summary>
    public sealed record NoLeidasDto(int Cantidad);

    /// <summary>Respuesta de POST /api/Notificaciones/leidas.</summary>
    public sealed record MarcadasDto(int Marcadas);

    /// <summary>Body de POST /api/Notificaciones/anuncios. ClienteId null: todos los clientes activos.</summary>
    public class NuevoAnuncioDto
    {
        public string? Titulo { get; set; }
        public string? Mensaje { get; set; }
        public Guid? ClienteId { get; set; }
    }

    /// <summary>Respuesta de POST /api/Notificaciones/anuncios.</summary>
    public sealed record AnuncioEnviadoDto(int Destinatarios);
}
