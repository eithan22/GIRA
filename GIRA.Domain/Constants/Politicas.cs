namespace GIRA.Domain.Constants;

public static class Politicas
{
    // Seguridad
    /// <summary>Crear, editar, desactivar usuarios y asignar roles. Solo Administrador.</summary>
    public const string GestionarUsuarios = nameof(GestionarUsuarios);

    // Reservas
    /// <summary>Agenda del día, check-in y walk-ins.</summary>
    public const string OperarReservas = nameof(OperarReservas);
    /// <summary>Zonas, mesas y franjas horarias.</summary>
    public const string GestionarSalon = nameof(GestionarSalon);
    /// <summary>Registrar los platos que se llevan a cada mesa y confirmar su entrega (Mi atención): Mesero, Gerente y Administrador.</summary>
    public const string AtenderMesas = nameof(AtenderMesas);
    /// <summary>Ver los platos pendientes de cocina y marcarlos listos: Cocina, Gerente y Administrador.</summary>
    public const string AtenderCocina = nameof(AtenderCocina);

    // Inventario
    /// <summary>Consultar insumos y recetas.</summary>
    public const string ConsultarInventario = nameof(ConsultarInventario);
    /// <summary>Gestionar insumos, platos, recetas y proveedores.</summary>
    public const string GestionarInventario = nameof(GestionarInventario);
    /// <summary>Registrar entradas, mermas y ajustes.</summary>
    public const string RegistrarMovimientos = nameof(RegistrarMovimientos);
    /// <summary>Ver y atender alertas, kardex y proyección de consumo.</summary>
    public const string AtenderAlertasInventario = nameof(AtenderAlertasInventario);

    // Personal
    /// <summary>Gestionar empleados, cargos y ausencias.</summary>
    public const string GestionarPersonal = nameof(GestionarPersonal);
    /// <summary>Leer cargos y empleados (solo lectura): Administrador, Gerente y Supervisor. El Supervisor necesita la lista para planificar.</summary>
    public const string LeerPersonal = nameof(LeerPersonal);
    /// <summary>Modificar los datos y el horario de un empleado ya contratado: Administrador y Gerente.</summary>
    public const string ModificarEmpleados = nameof(ModificarEmpleados);
    /// <summary>Activar o desactivar un empleado ya contratado: solo el Administrador (SRS 5.4, v1.7).</summary>
    public const string EditarEmpleados = nameof(EditarEmpleados);
    /// <summary>Ver el horario propio y marcar entrada y salida (todo el personal, incluido Empleado).</summary>
    public const string ConsultarMisTurnos = nameof(ConsultarMisTurnos);
    /// <summary>Ver y pedir las ausencias propias: todo el personal excepto Empleado.</summary>
    public const string GestionarMisAusencias = nameof(GestionarMisAusencias);
    /// <summary>Ver en vivo qué empleados están trabajando y desde cuándo: solo el Administrador.</summary>
    public const string VerEquipoEnVivo = nameof(VerEquipoEnVivo);

    // Analítica
    /// <summary>Dashboard, KPIs, historial y recomendaciones.</summary>
    public const string VerDashboard = nameof(VerDashboard);
    /// <summary>Ver predicciones (el Supervisor solo tiene lectura).</summary>
    public const string VerPrediccion = nameof(VerPrediccion);
    /// <summary>Entrenar el modelo y ver sus métricas.</summary>
    public const string GestionarModelos = nameof(GestionarModelos);

    // Configuración
    /// <summary>Parámetros, horarios y días cerrados del restaurante.</summary>
    public const string GestionarConfiguracion = nameof(GestionarConfiguracion);
    /// <summary>Plantillas de correo. Solo Administrador.</summary>
    public const string GestionarPlantillasCorreo = nameof(GestionarPlantillasCorreo);
}
