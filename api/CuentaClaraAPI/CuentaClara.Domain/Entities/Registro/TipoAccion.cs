namespace CuentaClara.Domain.Entities.Registro
{
    /// <summary>Acciones del registro (SPEC 09, R1; SPEC 11 suma AnuncioEnviado y PerfilEditado). Se guardan como texto.</summary>
    public enum TipoAccion
    {
        ClienteCreado,
        ClienteEditado,
        ClienteSuspendido,
        ClienteReactivado,
        ClienteBorrado,
        UsuarioCreado,
        UsuarioEditado,
        UsuarioBorrado,
        ClaveCambiada,
        ClaveRestablecida,
        LiquidacionGuardada,
        ConceptoRecategorizado,
        LiquidacionBorrada,
        CuentaContableEditada,
        ArchivoDescargado,

        // SPEC 11: anuncios del Admin (N3) y Mi cuenta (M3).
        AnuncioEnviado,
        PerfilEditado,
    }
}
