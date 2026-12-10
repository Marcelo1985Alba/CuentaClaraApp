namespace CuentaClara.Application.DTOs.Role
{
    /// <summary>Rol para el alta (POST), la edición (PUT) y el detalle (GET {id}).</summary>
    public class RoleDto
    {
        /// <summary>Opcional en el alta y en la edición (manda el de la ruta).</summary>
        public string? Id { get; set; }
        /// <summary>Opcional: vacía se guarda como "".</summary>
        public string? Description { get; set; }
        public string Name { get; set; } = null!;
    }
}
