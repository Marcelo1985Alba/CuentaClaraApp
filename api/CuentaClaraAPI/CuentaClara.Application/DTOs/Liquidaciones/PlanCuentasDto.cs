namespace CuentaClara.Application.DTOs.Liquidaciones
{
    /// <summary>Respuesta de GET /api/PlanCuentas.</summary>
    public class PlanCuentasDto
    {
        /// <summary>Todos los usuarios editan el plan de su cliente; el Admin, el del cliente elegido o el modelo (SPEC 09, A7).</summary>
        public bool PuedeEditar { get; set; }

        /// <summary>Es el plan modelo: el Admin con "Todos los clientes".</summary>
        public bool EsModelo { get; set; }
        public List<CuentaContableDto> Cuentas { get; set; } = new();
    }
}
