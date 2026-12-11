namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>
    /// Cuenta contable asignada a una categoría en el plan de cuentas de un cliente (SPEC 09, A7). La editan los
    /// usuarios del cliente y el Admin. Clave (ClienteId, Categoria).
    /// </summary>
    public class CuentaContable
    {
        public Guid ClienteId { get; set; }

        public CategoriaConcepto Categoria { get; set; }

        public string Codigo { get; set; } = "";
        public string Nombre { get; set; } = null!;
    }
}
