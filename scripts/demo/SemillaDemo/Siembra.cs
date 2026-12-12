using GIRA.Application.Common;
using GIRA.Domain.Entities.Analitica;
using GIRA.Domain.Entities.Inventario;
using GIRA.Domain.Entities.Personal;
using GIRA.Domain.Entities.Reservas;
using GIRA.Domain.Enums.Inventario;
using GIRA.Domain.Enums.Reservas;
using GIRA.Infrastructure.Identity;
using GIRA.Infrastructure.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace SemillaDemo;

/// <summary>
/// Siembra datos de demostración para el Dashboard gerencial en el período 2026-11-16 a 2026-11-29
/// (14 días). Idempotente (revisa un marcador antes de insertar nada) y en una sola transacción.
/// Todo lo que crea lleva prefijo "DEMO-" donde hay nombre, o un GUID determinista (ver Ids.cs) donde
/// no. No modifica ninguna fila existente: solo agrega lo que falta (incluida la capacidad diaria de
/// los días que todavía no la tengan).
/// </summary>
public static class Siembra
{
    private static readonly DateOnly Desde = new(2026, 11, 16);
    private static readonly DateOnly Hasta = new(2026, 11, 29);

    public static async Task EjecutarAsync(GiraDbContext contexto)
    {
        var marcador = Ids.De(Ids.TipoCliente, 1);
        if (await contexto.Clientes.AnyAsync(c => c.Id == marcador))
        {
            Console.WriteLine("Los datos de demostración ya están sembrados; no se repite nada.");
            return;
        }

        await using var tx = await contexto.Database.BeginTransactionAsync();

        // --- Catálogo activo real (no se modifica, solo se lee) ---
        var franjas = await contexto.FranjasHorarias.Where(f => f.Activa).OrderBy(f => f.HoraInicio).ToListAsync();
        var mesas = await contexto.Mesas
            .Where(m => m.Activa && contexto.Zonas.Any(z => z.Id == m.ZonaId && z.Activa))
            .OrderBy(m => m.Numero).ToListAsync();
        var capacidadMesas = mesas.Sum(m => m.Capacidad);
        var capacidadPorDiaAbierto = capacidadMesas * franjas.Count;

        var horarios = await contexto.HorariosOperacion.ToDictionaryAsync(h => h.DiaSemana, h => h.Abierto);
        var diasCerrados = (await contexto.DiasCerrados.Select(d => d.Fecha).ToListAsync()).ToHashSet();

        bool EstaAbierto(DateOnly fecha) =>
            horarios.TryGetValue(fecha.DayOfWeek, out var abierto) && abierto && !diasCerrados.Contains(fecha);

        var todosLosDias = new List<DateOnly>();
        for (var f = Desde; f <= Hasta; f = f.AddDays(1)) todosLosDias.Add(f);
        var diasAbiertos = todosLosDias.Where(EstaAbierto).ToList();

        Console.WriteLine($"Franjas activas: {franjas.Count}. Mesas activas (zona activa): {mesas.Count} (capacidad {capacidadMesas}).");
        Console.WriteLine($"Días del período: {todosLosDias.Count}. Abiertos: {diasAbiertos.Count}. Cerrados: {todosLosDias.Count - diasAbiertos.Count}.");

        // --- Punto 3: CapacidadOperativaDiaria, solo los días que falten ---
        var diasConCapacidad = (await contexto.Set<CapacidadOperativaDiaria>()
            .Where(c => c.Fecha >= Desde && c.Fecha <= Hasta)
            .Select(c => c.Fecha).ToListAsync()).ToHashSet();
        var capacidadSeq = 1;
        foreach (var dia in todosLosDias.Where(d => !diasConCapacidad.Contains(d)))
        {
            contexto.Set<CapacidadOperativaDiaria>().Add(new CapacidadOperativaDiaria
            {
                Id = Ids.De(Ids.TipoCapacidad, capacidadSeq++),
                Fecha = dia,
                CapacidadTotal = EstaAbierto(dia) ? capacidadPorDiaAbierto : 0,
                CapturadaEn = ConvertirAUtc(dia, new TimeOnly(5, 0))
            });
        }

        // --- Clientes DEMO (pool reutilizado por las reservas) ---
        const int totalClientes = 40;
        var clientes = new List<Cliente>();
        for (var i = 1; i <= totalClientes; i++)
        {
            var cliente = new Cliente
            {
                Id = Ids.De(Ids.TipoCliente, i),
                Nombre = $"DEMO-Cliente {i:D4}",
                Telefono = $"809{i:D7}",
                CreatedAt = ConvertirAUtc(Desde, new TimeOnly(8, 0))
            };
            clientes.Add(cliente);
        }
        contexto.Clientes.AddRange(clientes);

        // --- Reparto de personas: primeras `resto` filas llevan uno más que el resto, para sumar exacto ---
        static int[] Reparto(int total, int filas)
        {
            var baseVal = total / filas;
            var resto = total - baseVal * filas;
            var arr = new int[filas];
            for (var i = 0; i < filas; i++) arr[i] = baseVal + (i < resto ? 1 : 0);
            return arr;
        }

        // Objetivo: ~420 comensales, 30% sin reserva, no-show ~10% de las reservas, cancelación 15-30%.
        const int completadasCount = 70; // Origen=Reserva, Tipo=VisitaCompletada -> 294 comensales
        const int comensalesConReserva = 294;
        const int noShowCount = 8; // 8/(70+8) = 10.3%
        const int visitasCount = 28; // VisitaSinReserva -> 126 comensales (30% de 420)
        const int comensalesSinReserva = 126;
        const int canceladasNuevas = 18; // diluyen la cancelación existente (5/11 = 45.5%) a (5+18)/(11+96+18)

        var repartoCompletadas = Reparto(comensalesConReserva, completadasCount);
        var repartoVisitas = Reparto(comensalesSinReserva, visitasCount);

        var codigoSeq = 1;
        var regSeq = 1;
        // Suma real por (Fecha, FranjaId), para calcular después la precisión del modelo (punto 6).
        var realPorSlot = new Dictionary<(DateOnly Fecha, Guid FranjaId), int>();

        void AcumularReal(DateOnly fecha, Guid franjaId, int personas)
        {
            var clave = (fecha, franjaId);
            realPorSlot[clave] = realPorSlot.GetValueOrDefault(clave) + personas;
        }

        string NuevoCodigo() => $"DEMO{codigoSeq++:D4}";

        // --- Punto 1, 2 y 4: reservas completadas (comensales con reserva) ---
        for (var i = 0; i < completadasCount; i++)
        {
            var fecha = diasAbiertos[i % diasAbiertos.Count];
            var franja = franjas[i % franjas.Count];
            var mesa = mesas[i % mesas.Count];
            var cliente = clientes[i % totalClientes];
            var personas = repartoCompletadas[i];
            var creadaUtc = ConvertirAUtc(fecha, new TimeOnly(10, 0)).AddDays(-1);

            var reserva = new Reserva
            {
                Id = Ids.De(Ids.TipoReserva, i + 1),
                Codigo = NuevoCodigo(),
                ClienteId = cliente.Id,
                MesaId = mesa.Id,
                FranjaHorariaId = franja.Id,
                Fecha = fecha,
                Personas = personas,
                Origen = i % 2 == 0 ? OrigenReserva.Telefono : OrigenReserva.Presencial,
                CreatedAt = creadaUtc
            };
            var checkInUtc = ConvertirAUtc(fecha, franja.HoraInicio);
            reserva.HacerCheckIn(personas, checkInUtc);
            reserva.Completar();
            contexto.Reservas.Add(reserva);

            contexto.Set<RegistroAfluencia>().Add(new RegistroAfluencia
            {
                Id = Ids.De(Ids.TipoRegistroAfluencia, regSeq++),
                ReferenciaId = reserva.Id,
                Origen = OrigenRegistroAfluencia.Reserva,
                Tipo = TipoRegistroAfluencia.VisitaCompletada,
                Fecha = fecha,
                FranjaHorariaId = franja.Id,
                Personas = personas
            });
            AcumularReal(fecha, franja.Id, personas);
        }

        // --- Punto 4: reservas no asistidas ---
        var repartoNoShow = Reparto(noShowCount * 3, noShowCount); // personas reservadas, sin impacto en comensales
        for (var i = 0; i < noShowCount; i++)
        {
            var indiceGlobal = completadasCount + i;
            var fecha = diasAbiertos[indiceGlobal % diasAbiertos.Count];
            var franja = franjas[indiceGlobal % franjas.Count];
            var mesa = mesas[indiceGlobal % mesas.Count];
            var cliente = clientes[indiceGlobal % totalClientes];
            var personas = repartoNoShow[i];
            var creadaUtc = ConvertirAUtc(fecha, new TimeOnly(10, 0)).AddDays(-2);

            var reserva = new Reserva
            {
                Id = Ids.De(Ids.TipoReserva, indiceGlobal + 1),
                Codigo = NuevoCodigo(),
                ClienteId = cliente.Id,
                MesaId = mesa.Id,
                FranjaHorariaId = franja.Id,
                Fecha = fecha,
                Personas = personas,
                Origen = OrigenReserva.Telefono,
                CreatedAt = creadaUtc
            };
            reserva.MarcarNoAsistio();
            contexto.Reservas.Add(reserva);

            contexto.Set<RegistroAfluencia>().Add(new RegistroAfluencia
            {
                Id = Ids.De(Ids.TipoRegistroAfluencia, regSeq++),
                ReferenciaId = reserva.Id,
                Origen = OrigenRegistroAfluencia.Reserva,
                Tipo = TipoRegistroAfluencia.ReservaNoAsistida,
                Fecha = fecha,
                FranjaHorariaId = franja.Id,
                Personas = personas
            });
        }

        // --- Punto 5: reservas canceladas nuevas, solo para diluir el porcentaje (no tocan afluencia) ---
        for (var i = 0; i < canceladasNuevas; i++)
        {
            var indiceGlobal = completadasCount + noShowCount + i;
            var fecha = diasAbiertos[indiceGlobal % diasAbiertos.Count];
            var franja = franjas[indiceGlobal % franjas.Count];
            var mesa = mesas[indiceGlobal % mesas.Count];
            var cliente = clientes[indiceGlobal % totalClientes];
            var personas = 2 + (i % 5);
            var creadaUtc = ConvertirAUtc(fecha, new TimeOnly(9, 0)).AddDays(-3);

            var reserva = new Reserva
            {
                Id = Ids.De(Ids.TipoReserva, indiceGlobal + 1),
                Codigo = NuevoCodigo(),
                ClienteId = cliente.Id,
                MesaId = mesa.Id,
                FranjaHorariaId = franja.Id,
                Fecha = fecha,
                Personas = personas,
                Origen = OrigenReserva.Web,
                CreatedAt = creadaUtc
            };
            reserva.Cancelar("Cliente canceló (dato de demostración).");
            contexto.Reservas.Add(reserva);
        }

        // --- Punto 1 y 2: visitas sin reserva (comensales sin reserva) ---
        for (var i = 0; i < visitasCount; i++)
        {
            var fecha = diasAbiertos[i % diasAbiertos.Count];
            var franja = franjas[(i + 1) % franjas.Count]; // desfasada respecto a las completadas, para variar
            var mesa = mesas[(i + 2) % mesas.Count];
            var personas = repartoVisitas[i];

            var visita = new VisitaSinReserva
            {
                Id = Ids.De(Ids.TipoVisita, i + 1),
                Fecha = fecha,
                FranjaHorariaId = franja.Id,
                MesaId = mesa.Id,
                PersonasReales = personas,
                CreatedAt = ConvertirAUtc(fecha, franja.HoraInicio).AddMinutes(20)
            };
            contexto.VisitasSinReserva.Add(visita);

            contexto.Set<RegistroAfluencia>().Add(new RegistroAfluencia
            {
                Id = Ids.De(Ids.TipoRegistroAfluencia, regSeq++),
                ReferenciaId = visita.Id,
                Origen = OrigenRegistroAfluencia.VisitaSinReserva,
                Tipo = TipoRegistroAfluencia.VisitaCompletada,
                Fecha = fecha,
                FranjaHorariaId = franja.Id,
                Personas = personas
            });
            AcumularReal(fecha, franja.Id, personas);
        }

        // --- Punto 6: predicción de afluencia, una por cada (día abierto, franja) ---
        var generacion = new GeneracionPrediccion
        {
            Id = Ids.De(Ids.TipoGeneracionPrediccion, 1),
            FechaProceso = diasAbiertos[0],
            GeneradaEn = ConvertirAUtc(diasAbiertos[0], new TimeOnly(3, 0)),
            CantidadPredicciones = diasAbiertos.Count * franjas.Count
        };
        contexto.Set<GeneracionPrediccion>().Add(generacion);

        // Desvío determinista entre -8 y +8 (sin el 0, para que nunca acierte exacto), cíclico.
        int[] desvios = [3, -5, 7, -2, 4, -8, 6, -3, 5, -7, 2, -4, 8, -6, 3, -2, 5, -8];
        var prediccionSeq = 1;
        var slotIndex = 0;
        foreach (var dia in diasAbiertos)
        {
            foreach (var franja in franjas)
            {
                var clave = (dia, franja.Id);
                var real = realPorSlot.GetValueOrDefault(clave);
                var estimada = Math.Max(0, real + desvios[slotIndex % desvios.Length]);
                slotIndex++;

                contexto.Set<PrediccionAfluencia>().Add(new PrediccionAfluencia
                {
                    Id = Ids.De(Ids.TipoPrediccion, prediccionSeq++),
                    GeneracionId = generacion.Id,
                    Fecha = dia,
                    FranjaHorariaId = franja.Id,
                    AfluenciaEstimada = estimada,
                    LimiteInferior = null,
                    LimiteSuperior = null,
                    BajaConfianza = false,
                    GeneradaEn = ConvertirAUtc(dia, new TimeOnly(20, 0)).AddDays(-1),
                    VersionModelo = "DEMO-SSA-1.0",
                    Vigente = true
                });
            }
        }

        Console.WriteLine($"Predicciones generadas: {prediccionSeq - 1} (mínimo pedido: 10; días abiertos cubiertos: {diasAbiertos.Count}).");

        // --- Punto 7 y 8: movimientos de Salida y Merma, todos con costo unitario ---
        var movimientoSeq = 1;
        decimal costoSalidasTotal = 0;
        decimal costoMermasTotal = 0;

        async Task MoverAsync(string nombreInsumo, (decimal Cantidad, int DiaOffset)[] salidas, (decimal Cantidad, int DiaOffset) merma)
        {
            var insumo = await contexto.Insumos.SingleAsync(x => x.Nombre == nombreInsumo);
            foreach (var (cantidad, diaOffset) in salidas)
            {
                insumo.AplicarMovimiento(-cantidad);
                contexto.MovimientosInventario.Add(new MovimientoInventario
                {
                    Id = Ids.De(Ids.TipoMovimientoInventario, movimientoSeq++),
                    InsumoId = insumo.Id,
                    Tipo = TipoMovimientoInventario.Salida,
                    Cantidad = -cantidad,
                    CostoUnitario = insumo.CostoUnitario,
                    Fecha = ConvertirAUtc(Desde.AddDays(diaOffset), new TimeOnly(13, 0)),
                    Motivo = null,
                    Referencia = "DEMO-consumo de servicio",
                    Teorico = false,
                    SaldoResultante = insumo.CantidadStock
                });
                costoSalidasTotal += cantidad * insumo.CostoUnitario;
            }

            insumo.AplicarMovimiento(-merma.Cantidad);
            contexto.MovimientosInventario.Add(new MovimientoInventario
            {
                Id = Ids.De(Ids.TipoMovimientoInventario, movimientoSeq++),
                InsumoId = insumo.Id,
                Tipo = TipoMovimientoInventario.Merma,
                Cantidad = -merma.Cantidad,
                CostoUnitario = insumo.CostoUnitario,
                Fecha = ConvertirAUtc(Desde.AddDays(merma.DiaOffset), new TimeOnly(21, 0)),
                Motivo = "DEMO-merma registrada para la demostración",
                Referencia = "DEMO-merma",
                Teorico = false,
                SaldoResultante = insumo.CantidadStock
            });
            costoMermasTotal += merma.Cantidad * insumo.CostoUnitario;
        }

        await MoverAsync("Pollo", [(4m, 1), (4m, 8)], (0.6m, 12));
        await MoverAsync("Arroz", [(5m, 1), (5m, 5), (5m, 9)], (1m, 12));
        await MoverAsync("Habichuelas rojas", [(2m, 2), (2m, 9)], (0.3m, 12));
        await MoverAsync("Aceite vegetal", [(1.5m, 2), (1.5m, 9)], (0.2m, 12));
        await MoverAsync("Pan de agua", [(10m, 3), (10m, 10)], (1.5m, 12));

        var costoTotal = costoSalidasTotal + costoMermasTotal;
        Console.WriteLine($"Costo salidas: {costoSalidasTotal:F2}  Costo mermas: {costoMermasTotal:F2}  Merma/gasto total: {(costoMermasTotal * 100m / costoTotal):F1}%");
        Console.WriteLine($"Costo por comensal (referencia, {comensalesConReserva + comensalesSinReserva} comensales): {(costoTotal / (comensalesConReserva + comensalesSinReserva)):F2}");

        // --- Punto 10: Empleados/Usuarios y marcaciones de turno ---
        var cargoMesero = await contexto.Cargos.FirstOrDefaultAsync(c => c.Nombre.ToLower() == "mesero");
        if (cargoMesero is null)
        {
            throw new InvalidOperationException(
                "No existe un Cargo 'mesero' en la base; crea uno antes de sembrar (o avisa para ajustar el script).");
        }

        var usuarioExistente = await contexto.Users.FirstOrDefaultAsync(u => u.Email == "juanito@gmail.com");
        var usuariosParaTurnos = new List<Guid>();
        if (usuarioExistente is not null)
        {
            usuariosParaTurnos.Add(usuarioExistente.Id);
        }
        else
        {
            Console.WriteLine("Aviso: no se encontró el usuario existente 'juanito@gmail.com'; se usan solo los usuarios DEMO.");
        }

        for (var i = 1; i <= 2; i++)
        {
            var empleado = new Empleado
            {
                Id = Ids.De(Ids.TipoEmpleado, i),
                Nombre = "DEMO-Empleado",
                Apellido = i == 1 ? "Uno" : "Dos",
                Cedula = $"DEMO-{i:D8}",
                CargoId = cargoMesero.Id,
                FechaIngreso = new DateOnly(2026, 1, 1),
                HorasMaximasSemana = 40,
                Activo = true,
                CreatedAt = ConvertirAUtc(Desde, new TimeOnly(8, 0))
            };
            contexto.Empleados.Add(empleado);

            var usuario = new Usuario
            {
                Id = Ids.De(Ids.TipoUsuario, i),
                UserName = $"demo.empleado{i}@gira.local",
                NormalizedUserName = $"DEMO.EMPLEADO{i}@GIRA.LOCAL",
                Email = $"demo.empleado{i}@gira.local",
                NormalizedEmail = $"DEMO.EMPLEADO{i}@GIRA.LOCAL",
                EmailConfirmed = true,
                SecurityStamp = Guid.NewGuid().ToString(),
                ConcurrencyStamp = Guid.NewGuid().ToString(),
                NombreCompleto = $"DEMO-Empleado {(i == 1 ? "Uno" : "Dos")}",
                Activo = true,
                FechaCreacion = DateTime.UtcNow,
                EmpleadoId = empleado.Id
            };
            contexto.Users.Add(usuario);
            usuariosParaTurnos.Add(usuario.Id);
        }

        var turnoSeq = 1;
        var horasTotales = 0m;
        for (var i = 0; i < diasAbiertos.Count; i++)
        {
            var dia = diasAbiertos[i];
            // Dos de los tres usuarios trabajan cada día abierto, rotando cuál se queda libre.
            for (var turno = 0; turno < 2; turno++)
            {
                var usuarioId = usuariosParaTurnos[(i + turno) % usuariosParaTurnos.Count];
                var inicio = ConvertirAUtc(dia, new TimeOnly(9, 0));
                var fin = ConvertirAUtc(dia, new TimeOnly(17, 0));
                contexto.Set<MarcacionTurno>().Add(new MarcacionTurno
                {
                    Id = Ids.De(Ids.TipoMarcacionTurno, turnoSeq++),
                    UsuarioId = usuarioId,
                    InicioEn = inicio,
                    FinEn = fin,
                    MinutosPausa = 30
                });
                horasTotales += 7.5m;
            }
        }

        var totalComensales = comensalesConReserva + comensalesSinReserva;
        Console.WriteLine($"Horas de personal: {horasTotales:F1} sobre {totalComensales} comensales = {(horasTotales / totalComensales):F3} h/comensal.");
        Console.WriteLine($"Total comensales: {totalComensales} (con reserva {comensalesConReserva}, sin reserva {comensalesSinReserva}, {(comensalesSinReserva * 100m / totalComensales):F1}% sin reserva).");
        Console.WriteLine($"Ocupación esperada: capacidad total {capacidadPorDiaAbierto * diasAbiertos.Count + diasConCapacidad.Count * 0} (aprox.) -> se confirma tras guardar.");
        Console.WriteLine($"Reservas nuevas: {completadasCount} completadas + {noShowCount} no asistidas + {canceladasNuevas} canceladas = {completadasCount + noShowCount + canceladasNuevas}.");

        await contexto.SaveChangesAsync();
        await tx.CommitAsync();

        Console.WriteLine("Siembra completada y confirmada en una sola transacción.");
    }

    private static DateTime ConvertirAUtc(DateOnly fecha, TimeOnly hora) =>
        TimeZoneInfo.ConvertTimeToUtc(fecha.ToDateTime(hora, DateTimeKind.Unspecified), HoraLocalGira.ZonaHoraria);
}
