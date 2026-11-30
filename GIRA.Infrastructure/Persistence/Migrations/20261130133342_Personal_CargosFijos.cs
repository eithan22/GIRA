using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GIRA.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Deja los 4 cargos fijos (SRS 5.4, v1.7) en cualquier base y entorno: actualiza por nombre los que ya existan
    /// (rol de la cuenta, modo y cantidad), crea los que falten y quita el rol a los demás para que no se contraten.
    /// </summary>
    public partial class Personal_CargosFijos : Migration
    {
        private static readonly (string Nombre, string Rol, string Modo, int PorTurno, int Mesas)[] Fijos =
        [
            ("Gerente", "Gerente", "PorTurno", 1, 1),
            ("Supervisor", "Supervisor", "PorTurno", 1, 1),
            ("Mesero", "Mesero", "PorMesas", 0, 1),
            ("Cocinero", "Cocina", "PorTurno", 2, 1),
        ];

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            foreach (var (nombre, rol, modo, porTurno, mesas) in Fijos)
            {
                migrationBuilder.Sql($"""
                    UPDATE [personal].[Cargo]
                    SET [RolCuenta] = N'{rol}', [Modo] = N'{modo}', [CantidadPorTurno] = {porTurno}, [MesasPorEmpleado] = {mesas}
                    WHERE [Nombre] = N'{nombre}' AND [IsDeleted] = 0;

                    IF NOT EXISTS (SELECT 1 FROM [personal].[Cargo] WHERE [Nombre] = N'{nombre}' AND [IsDeleted] = 0)
                        INSERT INTO [personal].[Cargo] ([Id], [Nombre], [RolCuenta], [Modo], [CantidadPorTurno], [MesasPorEmpleado], [CreatedAt], [IsDeleted])
                        VALUES (NEWID(), N'{nombre}', N'{rol}', N'{modo}', {porTurno}, {mesas}, SYSUTCDATETIME(), 0);
                    """);
            }

            // Solo los cargos fijos dan cuenta; los demás se quedan para los empleados que ya los tienen.
            migrationBuilder.Sql("""
                UPDATE [personal].[Cargo] SET [RolCuenta] = NULL
                WHERE [Nombre] NOT IN (N'Gerente', N'Supervisor', N'Mesero', N'Cocinero');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Sin vuelta atrás: no se sabe qué valores tenían antes los cargos.
        }
    }
}
