using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>
    /// Liquidación de Payway en .xlsx o .csv (formatos.md 3.2, Supuesto sin muestra real): una fila por concepto,
    /// con la cabecera repetida en cada fila e importes en formato argentino.
    /// </summary>
    public class PaywayPlanillaLector : LectorPlanillaBase
    {
        private const string FechaDePago = "Fecha de pago";
        private const string NumeroDeLiquidacion = "N° de liquidación";
        private const string NumeroDeEstablecimiento = "N° de establecimiento";
        private const string PeriodoDesde = "Período desde";
        private const string PeriodoHasta = "Período hasta";
        private const string TotalBruto = "Total bruto";
        private const string NetoACobrar = "Neto a cobrar";
        private const string FechaDePresentacion = "Fecha de presentación";
        private const string Cupon = "Cupón";
        private const string Concepto = "Concepto";
        private const string ImporteColumna = "Importe";

        public override Procesadora Procesadora => Procesadora.Payway;

        protected override CulturaImporte Cultura => CulturaImporte.Argentina;

        protected override LiquidacionLeida LeerPlanilla(Planilla planilla)
        {
            RequerirColumnas(planilla, FechaDePago, NumeroDeLiquidacion, NumeroDeEstablecimiento, NetoACobrar, Concepto, ImporteColumna);
            if (planilla.Filas.Count == 0)
                throw NoParece("No tiene filas de datos.");

            // La cabecera sale de la primera fila de datos.
            var primera = planilla.Filas[0];
            var numero = Texto(planilla, primera, NumeroDeLiquidacion)
                ?? throw NoParece($"Falta el valor de la columna \"{NumeroDeLiquidacion}\" en la fila {primera.Numero}.");
            var fechaPago = Fecha(planilla, primera, FechaDePago)
                ?? throw NoParece($"Falta el valor de la columna \"{FechaDePago}\" en la fila {primera.Numero}.");
            var establecimiento = Texto(planilla, primera, NumeroDeEstablecimiento);
            var desde = Fecha(planilla, primera, PeriodoDesde);
            var hasta = Fecha(planilla, primera, PeriodoHasta);
            var bruto = Importe(planilla, primera, TotalBruto);
            var neto = Importe(planilla, primera, NetoACobrar)
                ?? throw NoParece($"Falta el valor de la columna \"{NetoACobrar}\" en la fila {primera.Numero}.");

            var conceptos = new List<ConceptoLeido>();
            foreach (var fila in planilla.Filas)
            {
                if (!MismoTexto(Texto(planilla, fila, NumeroDeLiquidacion), numero))
                    throw VariasLiquidaciones();

                if (Fecha(planilla, fila, FechaDePago) != fechaPago
                    || !MismoTexto(Texto(planilla, fila, NumeroDeEstablecimiento), establecimiento)
                    || Fecha(planilla, fila, PeriodoDesde) != desde
                    || Fecha(planilla, fila, PeriodoHasta) != hasta
                    || Importe(planilla, fila, TotalBruto) != bruto
                    || Importe(planilla, fila, NetoACobrar) != neto)
                    throw NoParece($"La cabecera de la fila {fila.Numero} no coincide con la de la primera fila.");

                var importe = Importe(planilla, fila, ImporteColumna);
                if (importe is null or 0m)
                    continue;

                conceptos.Add(new ConceptoLeido
                {
                    Fecha = Fecha(planilla, fila, FechaDePresentacion),
                    ConceptoOriginal = Texto(planilla, fila, Concepto) ?? "Concepto sin descripción",
                    Referencia = Texto(planilla, fila, Cupon),
                    Importe = importe.Value
                });
            }

            if (conceptos.Count == 0)
                throw NoParece("No tiene conceptos con importe.");

            return new LiquidacionLeida
            {
                NumeroLiquidacion = numero.ToUpperInvariant(),
                FechaLiquidacion = fechaPago,
                PeriodoDesde = desde,
                PeriodoHasta = hasta,
                NumeroComercio = establecimiento?.ToUpperInvariant(),
                ImporteBruto = bruto,
                ImporteNeto = neto,
                Conceptos = conceptos
            };
        }
    }
}
