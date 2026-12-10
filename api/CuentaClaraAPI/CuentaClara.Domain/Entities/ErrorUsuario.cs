namespace CuentaClara.Domain.Entities
{
    /// <summary>
    /// Error al crear o actualizar un usuario (SPEC 07, B6): el código y la descripción de Identity
    /// (en español, con DescriptorErroresIdentity), sin depender de Identity en Domain.
    /// </summary>
    public sealed record ErrorUsuario(string Codigo, string Descripcion)
    {
        /// <summary>Códigos de Identity de usuario o email repetido: el servicio los responde con 409.</summary>
        public bool EsRepetido => Codigo is "DuplicateUserName" or "DuplicateEmail";
    }
}
