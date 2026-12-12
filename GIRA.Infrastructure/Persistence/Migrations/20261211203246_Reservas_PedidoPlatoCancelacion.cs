using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GIRA.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Reservas_PedidoPlatoCancelacion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CanceladoPorId",
                schema: "reservas",
                table: "PedidoPlato",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "FechaCancelado",
                schema: "reservas",
                table: "PedidoPlato",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CanceladoPorId",
                schema: "reservas",
                table: "PedidoPlato");

            migrationBuilder.DropColumn(
                name: "FechaCancelado",
                schema: "reservas",
                table: "PedidoPlato");
        }
    }
}
