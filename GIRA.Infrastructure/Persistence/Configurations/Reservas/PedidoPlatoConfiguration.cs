using GIRA.Domain.Entities.Reservas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace GIRA.Infrastructure.Persistence.Configurations.Reservas;

/// <summary>Configuración Fluent API de <see cref="PedidoPlato"/> (Mi atención).</summary>
public class PedidoPlatoConfiguration : IEntityTypeConfiguration<PedidoPlato>
{
    /// <summary>Tabla en el esquema reservas, nombre del plato con tope y búsquedas por mesa, fecha y mesero.</summary>
    public void Configure(EntityTypeBuilder<PedidoPlato> builder)
    {
        builder.ToTable("PedidoPlato", "reservas");

        builder.Property(p => p.PlatoNombre)
            .HasMaxLength(120)
            .IsRequired();

        builder.Property(p => p.SolicitadoPor)
            .HasMaxLength(80)
            .IsRequired();

        builder.Property(p => p.Estado)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.HasIndex(p => new { p.Fecha, p.MesaId, p.UsuarioId, p.Estado });
        builder.Property(p => p.FechaCancelado);
        builder.Property(p => p.CanceladoPorId);
        builder.HasIndex(p => new { p.UsuarioId, p.Fecha });
    }
}
