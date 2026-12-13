using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CuentaClara.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class Apariencia : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AparienciaAcento",
                table: "Users",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "AparienciaAltoContraste",
                table: "Users",
                type: "bit",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AparienciaModo",
                table: "Users",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Acento",
                table: "Clientes",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AparienciaAcento",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "AparienciaAltoContraste",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "AparienciaModo",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Acento",
                table: "Clientes");
        }
    }
}
