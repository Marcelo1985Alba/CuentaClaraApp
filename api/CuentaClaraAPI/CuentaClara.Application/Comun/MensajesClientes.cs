using CuentaClara.Domain.Entities.Apariencia;

namespace CuentaClara.Application.Comun
{
    /// <summary>Mensajes y códigos de clientes, contexto y contraseñas (SPEC 09). El front muestra los suyos traducidos.</summary>
    public static class MensajesClientes
    {
        // Códigos que viajan en errors del ApiResult (A2 y A4).
        public const string CodigoClienteInexistente = "cliente-inexistente";
        public const string CodigoSinCliente = "sin-cliente";
        public const string CodigoClienteSuspendido = "cliente-suspendido";

        public const string ClienteNoEncontrado = "Cliente no encontrado.";
        public const string ClienteElegidoInexistente = "El cliente elegido no existe.";
        public const string SinCliente = "Tu usuario no tiene una empresa asignada. Comunicate con CuentaClara.";
        public const string ElegiClienteParaImportar = "Elegí un cliente antes de importar.";

        public const string NombreObligatorio = "Escribí el nombre del cliente.";
        public const string NombreLargo = "El nombre del cliente tiene que tener entre 2 y 200 caracteres.";
        public const string NombreRepetido = "Ya existe un cliente con ese nombre.";
        public const string CuitInvalido = "El CUIT no es válido.";
        public const string CuitRepetido = "Ya existe un cliente con ese CUIT.";
        public const string NombreOCuitRepetido = "Ya existe un cliente con ese nombre o CUIT.";
        public const string EmailInvalido = "El email de contacto no es válido.";
        public const string NotasLargas = "Las notas admiten hasta 1000 caracteres.";
        public const string ClienteConDatos = "El cliente tiene usuarios o liquidaciones. Suspendelo en lugar de borrarlo.";
        public const string ColorInvalido = "El color del cliente no es válido.";

        public const string AdminSinCliente = "Un administrador no pertenece a un cliente.";
        public const string ElegiClienteDelUsuario = "Elegí el cliente del usuario.";

        public const string ClaveActualIncorrecta = "La contraseña actual no es correcta.";
        public const string ClaveNuevaObligatoria = "Escribí la contraseña nueva.";
        public const string ClaveNoCambiada = "No se pudo cambiar la contraseña.";

        public static string Suspendido(string? nombre) =>
            $"La cuenta de {(string.IsNullOrWhiteSpace(nombre) ? "tu empresa" : nombre)} está suspendida. Comunicate con CuentaClara.";

        /// <summary>Nombre en español del color de un cliente (SPEC 12, A1), para el registro de acciones.</summary>
        public static string NombreColor(Acento? acento) => acento switch
        {
            null => "(sin color)",
            Acento.Esmeralda => "Esmeralda",
            Acento.Cian => "Cian",
            Acento.Azul => "Azul",
            Acento.Indigo => "Índigo",
            Acento.Violeta => "Violeta",
            Acento.Grafito => "Grafito",
            _ => acento.Value.ToString()
        };
    }
}
