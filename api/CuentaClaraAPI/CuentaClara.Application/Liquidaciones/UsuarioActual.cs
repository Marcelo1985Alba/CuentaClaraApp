namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Quién sube la liquidación: el id de Users (claim NameIdentifier) y "Nombre Apellido".</summary>
    public sealed record UsuarioActual(string? Id, string Nombre);
}
