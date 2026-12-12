namespace CuentaClara.Application.Comun
{
    /// <summary>Mensajes de la API de notificaciones, anuncios y push (SPEC 11, N3 y E4). El front muestra los suyos traducidos.</summary>
    public static class MensajesNotificaciones
    {
        public const string SkipNegativo = "skip no puede ser negativo.";
        public const string TakeFueraDeRango = "take tiene que estar entre 1 y 50.";
        public const string NotificacionNoEncontrada = "Notificación no encontrada.";

        public const string TituloObligatorio = "Escribí el título del anuncio.";
        public const string TituloLargo = "El título del anuncio admite hasta 80 caracteres.";
        public const string MensajeObligatorio = "Escribí el mensaje del anuncio.";
        public const string MensajeLargo = "El mensaje del anuncio admite hasta 500 caracteres.";
        public const string AnuncioLargo = "El anuncio es demasiado largo. Acortá el título o el mensaje.";
        public const string ClienteSuspendido = "El cliente está suspendido.";

        public const string ClaveCambiadaNoSeSilencia = "El aviso de contraseña cambiada no se puede silenciar.";
        public const string TipoNoValido = "Uno de los tipos de notificación no es válido.";

        public const string PushApagado = "Las notificaciones push no están configuradas en el servidor.";
        public const string EndpointNoValido = "El endpoint de la suscripción tiene que ser una URL https:// de hasta 2048 caracteres.";
        public const string ClavesNoValidas = "Faltan las claves de la suscripción (p256dh y auth) o no son válidas.";
        public const string IdiomaNoValido = "El idioma de la suscripción tiene que ser es, en o pt.";
        public const string SuscripcionNoGuardada = "No se pudo guardar la suscripción. Probá de nuevo.";
        public const string SuscripcionNoEncontrada = "No se encontró esa suscripción en tu cuenta.";
        public const string PruebaNoEnviada = "No se pudo enviar la notificación de prueba.";
    }
}
