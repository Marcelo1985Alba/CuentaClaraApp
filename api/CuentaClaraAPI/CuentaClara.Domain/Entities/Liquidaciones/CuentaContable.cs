namespace CuentaClara.Domain.Entities.Liquidaciones
{
    /// <summary>Cuenta contable asignada a una categoría (plan de cuentas). Solo Admin la edita.</summary>
    public class CuentaContable
    {
        /// <summary>Clave primaria.</summary>
        public CategoriaConcepto Categoria { get; set; }

        public string Codigo { get; set; } = "";
        public string Nombre { get; set; } = null!;
    }
}
