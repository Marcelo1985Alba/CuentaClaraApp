namespace CuentaClara.Domain.Entities
{
    /// <summary>
    /// Nombres de los roles de la app (SPEC 06). Son los que usa [Authorize(Roles = ...)]
    /// y los que crea SembradorRoles al arrancar la API.
    /// </summary>
    public static class NombresRoles
    {
        /// <summary>Administra usuarios, roles y el plan de cuentas, y borra liquidaciones.</summary>
        public const string Admin = "Admin";

        /// <summary>Importa, revisa y descarga liquidaciones. Un usuario sin rol se trata igual.</summary>
        public const string Cliente = "Cliente";
    }
}
