namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>
    /// La lanzan los lectores cuando el archivo no se puede leer como liquidación. El mensaje es el de
    /// <see cref="MensajesLiquidacion"/> y LiquidacionService lo devuelve como error (400), sin propagar la excepción.
    /// </summary>
    public class LecturaLiquidacionException : Exception
    {
        public LecturaLiquidacionException(string message) : base(message)
        {
        }

        public LecturaLiquidacionException(string message, Exception innerException) : base(message, innerException)
        {
        }
    }
}
