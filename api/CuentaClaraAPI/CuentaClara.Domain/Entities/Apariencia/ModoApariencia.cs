namespace CuentaClara.Domain.Entities.Apariencia
{
    /// <summary>
    /// Modo de la apariencia que eligió el usuario (SPEC 12, P1). Se guarda como texto. Sistema sigue a
    /// prefers-color-scheme en el navegador.
    /// </summary>
    public enum ModoApariencia
    {
        Claro,
        Oscuro,
        Sistema
    }
}
