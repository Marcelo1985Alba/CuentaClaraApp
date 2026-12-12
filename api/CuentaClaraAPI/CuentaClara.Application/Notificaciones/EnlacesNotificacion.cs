namespace CuentaClara.Application.Notificaciones
{
    /// <summary>
    /// Enlaces de cada tipo de notificación (SPEC 11, tabla N2): rutas del front sin '#'. El front navega a ellas y
    /// el push las usa como "./#" + enlace.
    /// </summary>
    public static class EnlacesNotificacion
    {
        public const string Historial = "/liquidaciones/historial";
        public const string Importar = "/liquidaciones/importar";
        public const string MiCuenta = "/mi-cuenta";

        /// <summary>LiquidacionNueva: Historial con el panel de la liquidación.</summary>
        public static string Liquidacion(Guid liquidacionId) => $"{Historial}?id={liquidacionId}";

        /// <summary>ConceptosSinClasificar (Admin): además, el cliente que el selector tiene que elegir.</summary>
        public static string LiquidacionDeCliente(Guid liquidacionId, Guid clienteId) =>
            $"{Historial}?id={liquidacionId}&cliente={clienteId}";
    }
}
