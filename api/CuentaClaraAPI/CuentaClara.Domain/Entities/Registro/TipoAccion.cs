namespace CuentaClara.Domain.Entities.Registro
{
    /// <summary>Acciones del registro (SPEC 09, R1). Se guardan como texto.</summary>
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
    }
}
