namespace CuentaClara.Domain.Entities
{
    /// <summary>Campos por los que se puede ordenar la lista de usuarios (lista blanca de ConsultaUsuarios, SPEC 07, B5).</summary>
    public enum CampoOrdenUsuarios
    {
        /// <summary>Nombre y apellido.</summary>
        Nombre,

        /// <summary>Nombre de usuario.</summary>
        Usuario,

        Email
    }
}
