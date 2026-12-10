namespace CuentaClara.Application.Comun
{
    /// <summary>Qué tipo de error de negocio devuelve un servicio, para que el controlador elija el código HTTP.</summary>
    public enum TipoError
    {
        /// <summary>Salió bien.</summary>
        Ninguno = 0,

        /// <summary>Datos no válidos: 400.</summary>
        Validacion,

        /// <summary>No existe: 404.</summary>
        NoEncontrado,

        /// <summary>Choca con el estado actual (repetido, protección de admin, rol del sistema): 409.</summary>
        Conflicto
    }
}
