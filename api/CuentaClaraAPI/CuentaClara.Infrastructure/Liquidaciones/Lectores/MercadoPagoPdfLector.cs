using System.Text.RegularExpressions;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>
    /// PDF de Mercado Pago (formatos.md 2.3, Supuesto sin muestra real). No trae número de liquidación:
    /// se arma como en la planilla, "yyyyMMdd-comercio". Una línea "N° de liquidación:" se ignora.
    /// </summary>
    public class MercadoPagoPdfLector : LectorPdfBase
    {
        private static readonly Regex NetoACobrar = Crear($@"^NETO A COBRAR: (?<v>{PatronImporte})$");

        public override Procesadora Procesadora => Procesadora.MercadoPago;

        protected override string Identificacion => "MERCADO PAGO";

        protected override string EtiquetaNeto => "NETO A COBRAR:";

        protected override string EtiquetaNetoVisible => "Neto a cobrar:";

        protected override Regex PatronNeto => NetoACobrar;

        protected override void CompletarCabecera(LiquidacionLeida leida, IReadOnlyList<string> lineasNormalizadas)
        {
            var fecha = Buscar(lineasNormalizadas, FechaDePago) ?? throw NoParece("Falta la línea \"Fecha de pago:\".");
            leida.FechaLiquidacion = FechaDeCabecera(fecha.Groups["v"].Value, "Fecha de pago:");

            leida.NumeroComercio = Buscar(lineasNormalizadas, NumeroDeComercio)?.Groups["v"].Value.ToUpperInvariant();
            leida.NumeroLiquidacion = LectorPlanillaBase.NumeroPorFecha(leida.FechaLiquidacion, leida.NumeroComercio);
        }
    }
}
