using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Application.Liquidaciones
{
    /// <summary>Nombre visible de cada procesadora, para mensajes y para el Excel.</summary>
    public static class Procesadoras
    {
        public static string Nombre(Procesadora procesadora) => procesadora switch
        {
            Procesadora.MercadoPago => "Mercado Pago",
            Procesadora.Payway => "Payway",
            Procesadora.Getnet => "Getnet",
            _ => procesadora.ToString()
        };
    }
}
