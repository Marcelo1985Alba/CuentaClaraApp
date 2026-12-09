using System.Text.RegularExpressions;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>PDF de la liquidación de Payway (formatos.md 3.3, Supuesto sin muestra real).</summary>
    public class PaywayPdfLector : LectorPdfBase
    {
        private static readonly Regex NetoACobrar = Crear($@"^NETO A COBRAR: (?<v>{PatronImporte})$");

        public override Procesadora Procesadora => Procesadora.Payway;

        protected override string Identificacion => "PAYWAY";

        protected override string EtiquetaNeto => "NETO A COBRAR:";

        protected override string EtiquetaNetoVisible => "Neto a cobrar:";

        protected override Regex PatronNeto => NetoACobrar;

        protected override void CompletarCabecera(LiquidacionLeida leida, IReadOnlyList<string> lineasNormalizadas)
        {
            var numero = Buscar(lineasNormalizadas, NumeroDeLiquidacion) ?? throw NoParece("Falta la línea \"N° de liquidación:\".");
            var fecha = Buscar(lineasNormalizadas, FechaDePago) ?? throw NoParece("Falta la línea \"Fecha de pago:\".");

            leida.NumeroLiquidacion = numero.Groups["v"].Value.ToUpperInvariant();
            leida.FechaLiquidacion = FechaDeCabecera(fecha.Groups["v"].Value, "Fecha de pago:");
            leida.NumeroComercio = Buscar(lineasNormalizadas, NumeroDeEstablecimiento)?.Groups["v"].Value.ToUpperInvariant();
        }
    }
}
