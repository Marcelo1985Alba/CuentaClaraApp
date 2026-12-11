namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>
    /// Plan de cuentas modelo (SPEC 09, A7): un cliente nuevo recibe una copia. Los cambios no tocan a los
    /// clientes existentes. Lo edita el Admin con "Todos los clientes" elegido.
    /// </summary>
    public class CuentaContableModelo
    {
        /// <summary>Clave primaria.</summary>
        public CategoriaConcepto Categoria { get; set; }

        public string Codigo { get; set; } = "";
        public string Nombre { get; set; } = null!;
    }
}
