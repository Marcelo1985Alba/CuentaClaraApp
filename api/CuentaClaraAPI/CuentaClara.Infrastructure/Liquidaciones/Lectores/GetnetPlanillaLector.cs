using CuentaClara.Application.Liquidaciones;
using CuentaClara.Domain.Entities.Liquidaciones;

namespace CuentaClara.Infrastructure.Liquidaciones.Lectores
{
    /// <summary>
    /// "Resumen de liquidaciones" de Getnet en .xlsx o .csv (formatos.md 4.2, Supuesto sin muestra real): una fila por
    /// liquidación, con columnas de importe que se convierten en conceptos de categoría fija.
    /// </summary>
    public class GetnetPlanillaLector : LectorPlanillaBase
    {
        private const string FechaDePago = "Fecha de pago";
        private const string NumeroDeLiquidacion = "N° de liquidación";
        private const string Establecimiento = "Establecimiento";
        private const string PeriodoDesde = "Período desde";
        private const string PeriodoHasta = "Período hasta";
        private const string TotalBruto = "Total bruto";
        private const string Arancel = "Arancel";
        private const string DetalleOtrosConceptos = "Detalle otros conceptos";
        private const string ImporteOtrosConceptos = "Importe otros conceptos";
        private const string TotalNeto = "Total neto";

        /// <summary>Columnas 7 a 19, en orden: el nombre de la columna es el texto del concepto.</summary>
        private static readonly (string Columna, CategoriaConcepto Categoria)[] ColumnasDeConcepto =
        {
            (TotalBruto, CategoriaConcepto.VentasBrutas),
            ("Contracargos y devoluciones", CategoriaConcepto.DevolucionesContracargos),
            (Arancel, CategoriaConcepto.Arancel),
            ("CFT", CategoriaConcepto.CostoFinanciero),
            ("Anticipación", CategoriaConcepto.CostoFinanciero),
            ("Pago inmediato", CategoriaConcepto.CostoFinanciero),
            ("IVA de arancel", CategoriaConcepto.IvaCreditoFiscal),
            ("IVA de CFT", CategoriaConcepto.IvaCreditoFiscal),
            ("IVA de anticipación", CategoriaConcepto.IvaCreditoFiscal),
            ("IVA de pago inmediato", CategoriaConcepto.IvaCreditoFiscal),
            ("IIBB", CategoriaConcepto.RetencionIibb),
            ("Percepción IVA", CategoriaConcepto.PercepcionIva),
            ("Impuesto Ley 25.413", CategoriaConcepto.ImpuestoDebitosCreditos),
        };

        public override Procesadora Procesadora => Procesadora.Getnet;

        protected override CulturaImporte Cultura => CulturaImporte.Argentina;

        protected override LiquidacionLeida LeerPlanilla(Planilla planilla)
        {
            RequerirColumnas(planilla, FechaDePago, NumeroDeLiquidacion, Establecimiento, TotalBruto, Arancel, TotalNeto);
            if (planilla.Filas.Count == 0)
                throw NoParece("No tiene filas de datos.");

            var primera = planilla.Filas[0];
            var numero = Texto(planilla, primera, NumeroDeLiquidacion)
                ?? throw NoParece($"Falta el valor de la columna \"{NumeroDeLiquidacion}\" en la fila {primera.Numero}.");
            var fechaPago = Fecha(planilla, primera, FechaDePago)
                ?? throw NoParece($"Falta el valor de la columna \"{FechaDePago}\" en la fila {primera.Numero}.");
            var establecimiento = Texto(planilla, primera, Establecimiento);
            var desde = Fecha(planilla, primera, PeriodoDesde);
            var hasta = Fecha(planilla, primera, PeriodoHasta);

            var conceptos = new List<ConceptoLeido>();
            var bruto = 0m;
            var neto = 0m;
            foreach (var fila in planilla.Filas)
            {
                if (!MismoTexto(Texto(planilla, fila, NumeroDeLiquidacion), numero))
                    throw VariasLiquidaciones();

                if (Fecha(planilla, fila, FechaDePago) != fechaPago
                    || !MismoTexto(Texto(planilla, fila, Establecimiento), establecimiento)
                    || Fecha(planilla, fila, PeriodoDesde) != desde
                    || Fecha(planilla, fila, PeriodoHasta) != hasta)
                    throw NoParece($"La cabecera de la fila {fila.Numero} no coincide con la de la primera fila.");

                bruto += Importe(planilla, fila, TotalBruto) ?? 0m;
                neto += Importe(planilla, fila, TotalNeto)
                    ?? throw NoParece($"Falta el valor de la columna \"{TotalNeto}\" en la fila {fila.Numero}.");

                foreach (var (columna, categoria) in ColumnasDeConcepto)
                {
                    var importe = ImporteOCero(planilla, fila, columna);
                    if (importe != 0m)
                        conceptos.Add(new ConceptoLeido { ConceptoOriginal = columna, Importe = importe, CategoriaSugerida = categoria });
                }

                // Columna 21: el texto sale de la columna 20 y la categoría, de las reglas.
                var otros = ImporteOCero(planilla, fila, ImporteOtrosConceptos);
                if (otros != 0m)
                {
                    conceptos.Add(new ConceptoLeido
                    {
                        ConceptoOriginal = Texto(planilla, fila, DetalleOtrosConceptos) ?? "Otros conceptos",
                        Importe = otros
                    });
                }
            }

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
