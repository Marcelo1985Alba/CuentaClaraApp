using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CuentaClara.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TotalesLiquidacion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ConceptosSinClasificar",
                table: "Liquidaciones",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<decimal>(
                name: "TotalDeducciones",
                table: "Liquidaciones",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            // Completa las liquidaciones existentes desde sus conceptos (SPEC 07, B4), con la misma regla que
            // TotalesLiquidacion.Recalcular: deducciones = suma de lo que no es VentasBrutas; sin clasificar = cantidad
            // de SinClasificar. Las categorías se guardan como texto.
            migrationBuilder.Sql(@"
UPDATE l
SET TotalDeducciones = ISNULL((
        SELECT SUM(c.Importe)
        FROM LiquidacionConceptos c
        WHERE c.LiquidacionId = l.Id AND c.Categoria <> N'VentasBrutas'), 0),
    ConceptosSinClasificar = (
        SELECT COUNT(*)
        FROM LiquidacionConceptos c
        WHERE c.LiquidacionId = l.Id AND c.Categoria = N'SinClasificar')
FROM Liquidaciones l;");

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_ConceptosSinClasificar",
                table: "Liquidaciones",
                column: "ConceptosSinClasificar");

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_FechaCargaUtc",
                table: "Liquidaciones",
                column: "FechaCargaUtc");

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_FechaLiquidacion",
                table: "Liquidaciones",
                column: "FechaLiquidacion");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_ConceptosSinClasificar",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_FechaCargaUtc",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_FechaLiquidacion",
                table: "Liquidaciones");

            migrationBuilder.DropColumn(
                name: "ConceptosSinClasificar",
                table: "Liquidaciones");

            migrationBuilder.DropColumn(
                name: "TotalDeducciones",
                table: "Liquidaciones");
        }
    }
}
