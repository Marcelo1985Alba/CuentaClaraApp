using System.Text.RegularExpressions;
using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>
    /// PDF del resumen de liquidaciones de Getnet (formatos.md 4.3, Supuesto sin muestra real). Los conceptos no tienen
    /// fecha y se clasifican por reglas; la línea de neto es "Total neto:".
    /// </summary>
    public class GetnetPdfLector : LectorPdfBase
    {
        private static readonly Regex TotalNeto = Crear($@"^TOTAL NETO: (?<v>{PatronImporte})$");

        public override Procesadora Procesadora => Procesadora.Getnet;

        protected override string Identificacion => "GETNET";

        protected override string EtiquetaNeto => "TOTAL NETO:";

        protected override string EtiquetaNetoVisible => "Total neto:";

        protected override Regex PatronNeto => TotalNeto;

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
