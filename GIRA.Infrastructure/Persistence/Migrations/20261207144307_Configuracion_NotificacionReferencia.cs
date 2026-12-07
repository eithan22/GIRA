using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GIRA.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Configuracion_NotificacionReferencia : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ReferenciaId",
                schema: "configuracion",
                table: "Notificacion",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notificacion_ReferenciaId",
                schema: "configuracion",
                table: "Notificacion",
                column: "ReferenciaId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notificacion_ReferenciaId",
                schema: "configuracion",
                table: "Notificacion");

            migrationBuilder.DropColumn(
                name: "ReferenciaId",
                schema: "configuracion",
                table: "Notificacion");
        }
    }
}
