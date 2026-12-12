namespace CuentaClara.Domain.Entities.Notificaciones
{
    /// <summary>
    /// Qué pasó (SPEC 11, N2). Se guarda como texto. El front arma el texto de la campana desde el tipo y los datos;
    /// el servidor solo arma el del push (TextosPush).
    /// </summary>
    public enum TipoNotificacion
    {
        /// <summary>Un compañero del cliente guardó una liquidación.</summary>
        LiquidacionNueva,

        /// <summary>Para los Admin: se guardó una liquidación con conceptos sin clasificar.</summary>
        ConceptosSinClasificar,

        /// <summary>Un Admin borró una liquidación del cliente.</summary>
        LiquidacionBorrada,

        /// <summary>El cliente volvió a estar activo.</summary>
        ClienteReactivado,

        /// <summary>Cambió la contraseña de la cuenta (el dueño o un Admin). Aviso de seguridad: no se silencia.</summary>
        ClaveCambiada,

        /// <summary>Anuncio que escribió un Admin. No se traduce.</summary>
        Anuncio,
    }
}
