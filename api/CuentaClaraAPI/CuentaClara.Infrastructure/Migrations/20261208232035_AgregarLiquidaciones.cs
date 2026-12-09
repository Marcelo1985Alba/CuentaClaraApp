using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace CuentaClara.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AgregarLiquidaciones : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CuentasContables",
                columns: table => new
                {
                    Categoria = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Codigo = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Nombre = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CuentasContables", x => x.Categoria);
                });

            migrationBuilder.CreateTable(
                name: "Liquidaciones",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Procesadora = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Formato = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    NumeroLiquidacion = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    FechaLiquidacion = table.Column<DateOnly>(type: "date", nullable: false),
                    PeriodoDesde = table.Column<DateOnly>(type: "date", nullable: true),
                    PeriodoHasta = table.Column<DateOnly>(type: "date", nullable: true),
                    NumeroComercio = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: true),
                    ImporteBruto = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    ImporteNeto = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    NombreArchivo = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: false),
                    HashSha256 = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    SubidoPorUserId = table.Column<string>(type: "nvarchar(450)", maxLength: 450, nullable: true),
                    SubidoPorNombre = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    FechaCargaUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Liquidaciones", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Liquidaciones_Users_SubidoPorUserId",
                        column: x => x.SubidoPorUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "LiquidacionArchivos",
                columns: table => new
                {
                    LiquidacionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Contenido = table.Column<byte[]>(type: "varbinary(max)", nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LiquidacionArchivos", x => x.LiquidacionId);
                    table.ForeignKey(
                        name: "FK_LiquidacionArchivos_Liquidaciones_LiquidacionId",
                        column: x => x.LiquidacionId,
                        principalTable: "Liquidaciones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LiquidacionConceptos",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LiquidacionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Orden = table.Column<int>(type: "int", nullable: false),
                    Fecha = table.Column<DateOnly>(type: "date", nullable: true),
                    ConceptoOriginal = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Referencia = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Importe = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    Categoria = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    ClasificadoManual = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LiquidacionConceptos", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LiquidacionConceptos_Liquidaciones_LiquidacionId",
                        column: x => x.LiquidacionId,
                        principalTable: "Liquidaciones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "CuentasContables",
                columns: new[] { "Categoria", "Codigo", "Nombre" },
                values: new object[,]
                {
                    { "Arancel", "", "Arancel / comisión" },
                    { "CostoFinanciero", "", "Costo financiero" },
                    { "DevolucionesContracargos", "", "Devoluciones y contracargos" },
                    { "ImpuestoDebitosCreditos", "", "Impuesto a los débitos y créditos" },
                    { "ImpuestoSellos", "", "Impuesto de sellos" },
                    { "IvaCreditoFiscal", "", "IVA crédito fiscal" },
                    { "OtrosCargos", "", "Otros cargos" },
                    { "PercepcionIibb", "", "Percepción de Ingresos Brutos" },
                    { "PercepcionIva", "", "Percepción de IVA" },
                    { "RetencionGanancias", "", "Retención de Ganancias" },
                    { "RetencionIibb", "", "Retención de Ingresos Brutos" },
                    { "RetencionIva", "", "Retención de IVA" },
                    { "VentasBrutas", "", "Ventas brutas" }
                });

            migrationBuilder.CreateIndex(
                name: "IX_LiquidacionConceptos_LiquidacionId_Orden",
                table: "LiquidacionConceptos",
                columns: new[] { "LiquidacionId", "Orden" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_HashSha256",
                table: "Liquidaciones",
                column: "HashSha256",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_Procesadora_NumeroLiquidacion",
                table: "Liquidaciones",
                columns: new[] { "Procesadora", "NumeroLiquidacion" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_SubidoPorUserId",
                table: "Liquidaciones",
                column: "SubidoPorUserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CuentasContables");

            migrationBuilder.DropTable(
                name: "LiquidacionArchivos");

            migrationBuilder.DropTable(
                name: "LiquidacionConceptos");

            migrationBuilder.DropTable(
                name: "Liquidaciones");
        }
    }
}
