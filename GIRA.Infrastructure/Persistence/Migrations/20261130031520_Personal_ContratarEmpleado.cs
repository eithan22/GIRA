using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GIRA.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Personal_ContratarEmpleado : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Los cargos y empleados que ya existen quedan con: un modo válido (PorTurno), 1 mesa por empleado y sin contactos.
            // No reciben horario (lo pone un Administrador al editarlos); si ya tenían cuenta, la conservan.
            migrationBuilder.AddColumn<string>(
                name: "Contactos",
                schema: "personal",
                table: "Empleado",
                type: "nvarchar(max)",
                nullable: true,
                defaultValue: "[]");

            migrationBuilder.AddColumn<string>(
                name: "DiaLibre",
                schema: "personal",
                table: "Empleado",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Grupo",
                schema: "personal",
                table: "Empleado",
                type: "nvarchar(1)",
                maxLength: 1,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Sueldo",
                schema: "personal",
                table: "Empleado",
                type: "decimal(12,2)",
                precision: 12,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "Turno",
                schema: "personal",
                table: "Empleado",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ZonaId",
                schema: "personal",
                table: "Empleado",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CantidadPorTurno",
                schema: "personal",
                table: "Cargo",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "MesasPorEmpleado",
                schema: "personal",
                table: "Cargo",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<string>(
                name: "Modo",
                schema: "personal",
                table: "Cargo",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "PorTurno");

            migrationBuilder.AddColumn<string>(
                name: "RolCuenta",
                schema: "personal",
                table: "Cargo",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Contactos",
                schema: "personal",
                table: "Empleado");

            migrationBuilder.DropColumn(
                name: "DiaLibre",
                schema: "personal",
                table: "Empleado");

            migrationBuilder.DropColumn(
                name: "Grupo",
                schema: "personal",
                table: "Empleado");

            migrationBuilder.DropColumn(
                name: "Sueldo",
                schema: "personal",
                table: "Empleado");

            migrationBuilder.DropColumn(
                name: "Turno",
                schema: "personal",
                table: "Empleado");

            migrationBuilder.DropColumn(
                name: "ZonaId",
                schema: "personal",
                table: "Empleado");

            migrationBuilder.DropColumn(
                name: "CantidadPorTurno",
                schema: "personal",
                table: "Cargo");

            migrationBuilder.DropColumn(
                name: "MesasPorEmpleado",
                schema: "personal",
                table: "Cargo");

            migrationBuilder.DropColumn(
                name: "Modo",
                schema: "personal",
                table: "Cargo");

            migrationBuilder.DropColumn(
                name: "RolCuenta",
                schema: "personal",
                table: "Cargo");
        }
    }
}
