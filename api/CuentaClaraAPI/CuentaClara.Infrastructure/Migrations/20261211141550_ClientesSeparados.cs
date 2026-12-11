using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CuentaClara.Infrastructure.Migrations
{
    /// <summary>
    /// SPEC 09: clientes con datos separados. Escrita a mano (sobre lo que generó EF) para conservar los datos:
    /// <list type="number">
    /// <item>Crea Clientes y, si hay liquidaciones o usuarios sin el rol Admin, el cliente "Cliente de pruebas"
    /// (Id fijo), al que pasan esos usuarios y todas las liquidaciones.</item>
    /// <item>Crea el plan modelo (CuentasContablesModelo) con el seed y le copia los códigos y nombres que tenía
    /// CuentasContables.</item>
    /// <item>CuentasContables pasa a ser por cliente: las filas actuales quedan como el plan de "Cliente de pruebas"
    /// o, si no se creó, se borran.</item>
    /// <item>Los índices únicos de Liquidaciones pasan a ser por cliente, y se crea RegistroAcciones.</item>
    /// </list>
    /// </summary>
    public partial class ClientesSeparados : Migration
    {
        /// <summary>Id fijo de "Cliente de pruebas", el cliente de los datos que había antes del SPEC 09.</summary>
        public const string IdClientePruebas = "5f0c6a2e-2b9e-4c1a-9d3e-0c11e9000009";

        // Hay algo que asignar a un cliente: liquidaciones o usuarios sin el rol Admin (los roles reales están en AspNetRoles).
        private const string HayDatosSinCliente = @"
EXISTS (SELECT 1 FROM [Liquidaciones])
OR EXISTS (
    SELECT 1 FROM [Users] u
    WHERE NOT EXISTS (
        SELECT 1 FROM [UserRoles] ur
        INNER JOIN [AspNetRoles] r ON r.[Id] = ur.[RoleId]
        WHERE ur.[UserId] = u.[Id] AND r.[NormalizedName] = N'ADMIN'))";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1. Clientes y "Cliente de pruebas" para los datos que ya existen.
            migrationBuilder.CreateTable(
                name: "Clientes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Nombre = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Cuit = table.Column<string>(type: "varchar(11)", unicode: false, maxLength: 11, nullable: true),
                    EmailContacto = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    Notas = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Activo = table.Column<bool>(type: "bit", nullable: false),
                    FechaAltaUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    FechaSuspensionUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Clientes", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Clientes_Cuit",
                table: "Clientes",
                column: "Cuit",
                unique: true,
                filter: "[Cuit] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Clientes_Nombre",
                table: "Clientes",
                column: "Nombre",
                unique: true);

            migrationBuilder.Sql($@"
IF {HayDatosSinCliente}
    INSERT INTO [Clientes] ([Id], [Nombre], [Cuit], [EmailContacto], [Notas], [Activo], [FechaAltaUtc], [FechaSuspensionUtc])
    VALUES ('{IdClientePruebas}', N'Cliente de pruebas', NULL, NULL,
            N'Creado por la migración del SPEC 09 con los usuarios y las liquidaciones que había antes.', 1, SYSUTCDATETIME(), NULL);");

            // 2. Plan modelo: el seed y, encima, lo que tenía el plan único.
            migrationBuilder.CreateTable(
                name: "CuentasContablesModelo",
                columns: table => new
                {
                    Categoria = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Codigo = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Nombre = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CuentasContablesModelo", x => x.Categoria);
                });

            migrationBuilder.InsertData(
                table: "CuentasContablesModelo",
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

            migrationBuilder.Sql(@"
UPDATE m SET m.[Codigo] = c.[Codigo], m.[Nombre] = c.[Nombre]
FROM [CuentasContablesModelo] m
INNER JOIN [CuentasContables] c ON c.[Categoria] = m.[Categoria];");

            // 3. Usuarios: los que no son Admin pasan a "Cliente de pruebas".
            migrationBuilder.AddColumn<Guid>(
                name: "ClienteId",
                table: "Users",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.Sql($@"
UPDATE u SET u.[ClienteId] = '{IdClientePruebas}'
FROM [Users] u
WHERE EXISTS (SELECT 1 FROM [Clientes] WHERE [Id] = '{IdClientePruebas}')
  AND NOT EXISTS (
      SELECT 1 FROM [UserRoles] ur
      INNER JOIN [AspNetRoles] r ON r.[Id] = ur.[RoleId]
      WHERE ur.[UserId] = u.[Id] AND r.[NormalizedName] = N'ADMIN');");

            migrationBuilder.CreateIndex(
                name: "IX_Users_ClienteId",
                table: "Users",
                column: "ClienteId");

            migrationBuilder.AddForeignKey(
                name: "FK_Users_Clientes_ClienteId",
                table: "Users",
                column: "ClienteId",
                principalTable: "Clientes",
                principalColumn: "Id");

            // 4. Liquidaciones: todas a "Cliente de pruebas" (si hay alguna, el cliente existe) e índices por cliente.
            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_HashSha256",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_Procesadora_NumeroLiquidacion",
                table: "Liquidaciones");

            migrationBuilder.AddColumn<Guid>(
                name: "ClienteId",
                table: "Liquidaciones",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.Sql($"UPDATE [Liquidaciones] SET [ClienteId] = '{IdClientePruebas}';");

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_ClienteId_FechaCargaUtc",
                table: "Liquidaciones",
                columns: new[] { "ClienteId", "FechaCargaUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_ClienteId_FechaLiquidacion",
                table: "Liquidaciones",
                columns: new[] { "ClienteId", "FechaLiquidacion" });

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_ClienteId_HashSha256",
                table: "Liquidaciones",
                columns: new[] { "ClienteId", "HashSha256" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Liquidaciones_ClienteId_Procesadora_NumeroLiquidacion",
                table: "Liquidaciones",
                columns: new[] { "ClienteId", "Procesadora", "NumeroLiquidacion" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Liquidaciones_Clientes_ClienteId",
                table: "Liquidaciones",
                column: "ClienteId",
                principalTable: "Clientes",
                principalColumn: "Id");

            // 5. Plan de cuentas por cliente: las filas actuales son el plan de "Cliente de pruebas" (o se borran).
            migrationBuilder.DropPrimaryKey(
                name: "PK_CuentasContables",
                table: "CuentasContables");

            migrationBuilder.AddColumn<Guid>(
                name: "ClienteId",
                table: "CuentasContables",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.Sql($@"
IF EXISTS (SELECT 1 FROM [Clientes] WHERE [Id] = '{IdClientePruebas}')
    UPDATE [CuentasContables] SET [ClienteId] = '{IdClientePruebas}';
ELSE
    DELETE FROM [CuentasContables];");

            migrationBuilder.AddPrimaryKey(
                name: "PK_CuentasContables",
                table: "CuentasContables",
                columns: new[] { "ClienteId", "Categoria" });

            migrationBuilder.AddForeignKey(
                name: "FK_CuentasContables_Clientes_ClienteId",
                table: "CuentasContables",
                column: "ClienteId",
                principalTable: "Clientes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            // 6. Registro de acciones.
            migrationBuilder.CreateTable(
                name: "RegistroAcciones",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    FechaUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UsuarioId = table.Column<string>(type: "nvarchar(450)", maxLength: 450, nullable: true),
                    UsuarioNombre = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                    PorAdmin = table.Column<bool>(type: "bit", nullable: false),
                    ClienteId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ClienteNombre = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Accion = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    EntidadId = table.Column<string>(type: "nvarchar(450)", maxLength: 450, nullable: true),
                    Detalle = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RegistroAcciones", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RegistroAcciones_Users_UsuarioId",
                        column: x => x.UsuarioId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RegistroAcciones_ClienteId_FechaUtc",
                table: "RegistroAcciones",
                columns: new[] { "ClienteId", "FechaUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_RegistroAcciones_FechaUtc",
                table: "RegistroAcciones",
                column: "FechaUtc");

            migrationBuilder.CreateIndex(
                name: "IX_RegistroAcciones_UsuarioId",
                table: "RegistroAcciones",
                column: "UsuarioId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Vuelve a un plan único (el modelo) y a duplicados globales. Las liquidaciones repetidas entre
            // clientes impedirían recrear los índices únicos: en ese caso el Down falla y no cambia nada.
            migrationBuilder.DropTable(
                name: "RegistroAcciones");

            migrationBuilder.DropForeignKey(
                name: "FK_CuentasContables_Clientes_ClienteId",
                table: "CuentasContables");

            migrationBuilder.DropPrimaryKey(
                name: "PK_CuentasContables",
                table: "CuentasContables");

            migrationBuilder.Sql("DELETE FROM [CuentasContables];");

            migrationBuilder.DropColumn(
                name: "ClienteId",
                table: "CuentasContables");

            migrationBuilder.AddPrimaryKey(
                name: "PK_CuentasContables",
                table: "CuentasContables",
                column: "Categoria");

            migrationBuilder.Sql(@"
INSERT INTO [CuentasContables] ([Categoria], [Codigo], [Nombre])
SELECT [Categoria], [Codigo], [Nombre] FROM [CuentasContablesModelo];");

            migrationBuilder.DropTable(
                name: "CuentasContablesModelo");

            migrationBuilder.DropForeignKey(
                name: "FK_Liquidaciones_Clientes_ClienteId",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_ClienteId_FechaCargaUtc",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_ClienteId_FechaLiquidacion",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_ClienteId_HashSha256",
                table: "Liquidaciones");

            migrationBuilder.DropIndex(
                name: "IX_Liquidaciones_ClienteId_Procesadora_NumeroLiquidacion",
                table: "Liquidaciones");

            migrationBuilder.DropColumn(
                name: "ClienteId",
                table: "Liquidaciones");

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

            migrationBuilder.DropForeignKey(
                name: "FK_Users_Clientes_ClienteId",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Users_ClienteId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ClienteId",
                table: "Users");

            migrationBuilder.DropTable(
                name: "Clientes");
        }
    }
}
