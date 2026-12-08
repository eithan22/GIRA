# CLAUDE.md — GIRA

Fuente de verdad del proyecto para cualquier sesión de Claude Code. Léelo antes de tocar código.

## 1. Proyecto
- **Nombre:** GIRA (Gestión Inteligente de Restaurantes Automatizada).
- **Contexto:** proyecto final de ITLA, Idea N.º 26. Equipo de 6 personas.
- **Backend:** ASP.NET Core Web API (.NET), Clean Architecture, SQL Server, EF Core, ML.NET. MediatR 12.5.0 está instalado en GIRA.Application y en uso para eventos entre módulos; no subir a una versión mayor (13) sin acordarlo antes.
- **Frontend:** El frontend React vive en la carpeta Gira.frontend/ de este repositorio (no en un repo separado). No tocar el frontend desde el trabajo de backend sin coordinar.
- **Documento de requisitos:** SRS GIRA v1.1 (6 módulos, 75 requisitos MoSCoW: 53 Debe, 17 Debería, 5 Podría).

## 2. Estructura de la solución
```
GIRA (solución)
├── GIRA.Api              → Controllers, Program.cs, middlewares, configuración
├── GIRA.Domain           → entidades, enums, eventos de dominio, interfaces; sin dependencias externas
├── GIRA.Application      → casos de uso, DTOs, validadores FluentValidation, interfaces, eventos entre módulos (MediatR 12.5.0)
└── GIRA.Infrastructure   → GiraDbContext, configuraciones EF, migraciones, repositorios, servicios externos
```
> Nota: `GIRA.slnx` agrupa estos proyectos en carpetas virtuales `GIRA-API`, `GIRA-CORE/GIRA-Domain`, `GIRA-CORE/GIRA-Application`, `GIRA-Infrastructure`. Esas carpetas **no existen físicamente en disco**; son solo organización visual de la solución en Visual Studio.

**Dependencias permitidas:** API → Infrastructure → Application → Domain. Domain no depende de nada.
Dentro de cada capa, el código se organiza por módulo (carpeta por módulo).

Convención acordada por módulo: repositorio por agregado (interfaz en Application/Interfaces/Repository/<Modulo>, implementación en Infrastructure/Repositories/<Modulo>), servicios por módulo (interfaz en Application/Interfaces/Services/<Modulo>), y registro de DI con un método `Add<Modulo>()` en Services/<Modulo>/<Modulo>ServiceExtensions.cs.

Recomendado, no acordado ni obligatorio: cuando un módulo tenga varias subáreas claramente separables, organizar los servicios por subárea dentro de esas mismas carpetas (interfaz en Application/Interfaces/Services/<Modulo>/<Subarea>, implementación en Application/Services/<Modulo>/<Subarea>), con un `Add<Subarea>Service()` por subárea llamado desde `Add<Modulo>()`. Es la plantilla que dejó Seguridad, no una regla del equipo. Los repositorios siguen siempre la regla del módulo (<Modulo>), nunca se subdividen por subárea. Si el nombre de una subcarpeta de subárea choca con una clase estática de constantes que el archivo use (caso real: la subcarpeta `Roles` contra `GIRA.Domain.Constants.Roles`), usar un alias en ese archivo (`using RolesConst = GIRA.Domain.Constants.Roles;`); nunca renombrar la subcarpeta.

**Seguridad es una excepción documentada a esa convención:** sus servicios viven directamente en GIRA.Infrastructure/Services/Seguridad, no en Application/Services/Seguridad, porque dependen de ASP.NET Core Identity (`UserManager`, `SignInManager`) y de GiraDbContext, ambos exclusivos de Infrastructure. Los contratos (interfaces, DTOs, validadores) sí viven en Application, como en cualquier otro módulo. El registro de DI de Seguridad sigue la convención: `AddSeguridad()` en Infrastructure/Services/Seguridad/SeguridadServiceExtensions.cs, que delega en `AddUsuarioService()` y `AddRolService()`.

Seguridad es, además, la **plantilla de organización por subárea** (Auth, Usuarios, Roles, Accesos); se aconseja imitarla cuando otro módulo tenga varias subáreas claramente separables, pero no es obligatoria:
- `Application/Interfaces/Services/Seguridad/{Auth,Usuarios,Roles,Accesos}` y `Application/Validations/Seguridad/{Auth,Usuarios,Accesos}`.
- `Infrastructure/Services/Seguridad/{Auth,Usuarios,Roles,Accesos}`, con `SeguridadServiceExtensions.cs` y `MensajesSeguridad.cs` en la raíz del módulo (compartidos entre subáreas, no pertenecen a una sola).
- `Infrastructure/Identity` solo tiene `Usuario`, `Rol` e `IdentityErrorDescriberEspanol` — lo que Identity exige directamente. `JwtSettings` y `TiposClaim` viven en `Infrastructure/Services/Seguridad/Auth` porque son responsabilidad de tokens/claims, no del modelo de usuario.
- `Api/Common/Seguridad` tiene `AutenticacionJwtExtensions` y `LimiteLoginExtensions` (configuración propia de Seguridad). `ClaimsPrincipalExtensions.ObtenerUsuarioId` se queda en `Api/Common` porque es transversal a todos los módulos.
- `UsuarioService` no se dividió en varias clases: no hay lógica pura que lo justifique sin tocar `UsuariosController`/`MeController` y sus tests. Solo se extrajo `GeneradorPasswordTemporal` (sin estado, sin dependencias de Identity), declarado `public` porque GIRA.Infrastructure no tiene `InternalsVisibleTo` hacia GIRA.Tests.

MediatR (paquete 12.5.0, instalado en GIRA.Application, registrado con `AddMediatR` en `DependencyInjection.cs`) se usa SOLO para eventos entre módulos (Application/Events/<Modulo> y Application/EventHandlers/<Modulo>), publicados tras SaveChanges. Reservas ya lo usa: `ReservaConfirmadaEvent`, `ReservaModificadaEvent`, `ReservaCanceladaEvent`, `ReservaNoAsistidaEvent` y `VisitaCompletadaEvent` se publican desde `ReservaService` vía `IPublisher`. Los demás módulos siguen con las carpetas en scaffold vacío (solo `.gitkeep`, no `TextFile1.txt`); tampoco hay ningún EventHandler todavía, ni para Reservas. No subir a MediatR 13 sin decidirlo antes.

## 3. Módulos y responsables
| Módulo | Responsable(s) |
|---|---|
| 1. Seguridad y Acceso (login/roles) | Todo el equipo (Sprint 0) |
| 2. Reservas | Eithan + Ismael |
| 3. Inventario | David + Luis Antonio Montero |
| 4. Analítica e IA | Isaac |
| 5. Personal y Turnos | Jean |
| 6. Configuración y Notificaciones | Por definir |

Transversales y frontend común: todo el equipo.

## 4. Base de datos (decisión importante)
- **Enfoque:** EF Core Code-First con migraciones versionadas en Git.
- Cada integrante tiene su **propia base de datos local**. No hay base compartida para desarrollo.
- Motor: **SQL Server 2022 en Docker** (`mcr.microsoft.com/mssql/server:2022-latest`). Docker se usa **solo** para la base de datos; la API y el frontend corren normal en la máquina.
- La base de datos **no se crea a mano**: EF Core la crea (`GIRA_DB`, esquemas y tablas) al aplicar migraciones. Solo hace falta tener el contenedor de SQL Server encendido.
- **Archivos en la raíz:** `docker-compose.yml`, `.env.example` (versionado, con contraseña de ejemplo) y `.env` (NUNCA se versiona, ya está en `.gitignore`). El volumen `gira-sqldata` conserva los datos.
- **Connection string** (nombre `GiraDb`):
  ```
  Server=localhost,1433;Database=GIRA_DB;User Id=sa;Password=<la de cada quien>;TrustServerCertificate=True
  ```
  Cada quien la guarda en **User Secrets** (clave `ConnectionStrings:GiraDb`); nunca en `appsettings` versionados.
  Orden de configuración: `appsettings.json` < `appsettings.Development.json` < User Secrets < variables de entorno.
  La app debe lanzar una excepción clara si falta `GiraDb`.
- Un solo `GiraDbContext` (hereda de `IdentityDbContext<Usuario, Rol, Guid>`) y una sola cadena de migraciones, en `GIRA.Infrastructure`. Configuración con Fluent API usando `IEntityTypeConfiguration` y `ApplyConfigurationsFromAssembly`.
- **Un esquema SQL por módulo:** `seguridad`, `reservas`, `inventario`, `personal`, `analitica`, `configuracion`.
- En Development, la API aplica migraciones al arrancar (`db.Database.Migrate()`) y ejecuta el seeder (roles y administrador inicial). Los datos iniciales se versionan en el seeder, nunca en la BD de cada quien.

### Comandos (siempre con proyectos explícitos)
```bash
dotnet ef migrations add <Modulo_Descripcion> --project GIRA.Infrastructure --startup-project GIRA.Api
dotnet ef database update --project GIRA.Infrastructure --startup-project GIRA.Api
dotnet ef migrations remove --project GIRA.Infrastructure --startup-project GIRA.Api
```

### Docker
```bash
docker compose up -d       # encender
docker compose stop        # apagar conservando datos
docker compose down        # quitar contenedor, conserva volumen
docker compose down -v     # BORRA todos los datos; solo para reiniciar de cero
```

### Reglas de migraciones en equipo
1. `git pull` ANTES de crear una migración.
2. Nombres con prefijo de módulo: `Seguridad_...`, `Reservas_...`, `Inventario_...`, `Personal_...`, `Analitica_...`, `Configuracion_...`.
3. NUNCA editar una migración ya fusionada en `master`; crear una nueva.
4. Conflicto en `GiraDbContextModelSnapshot.cs`: `migrations remove`, `git pull`, regenerar la migración.
5. Una migración por cambio lógico; revisar el código generado antes de hacer commit.

Una base en la nube se usará **solo** para la demo final, desplegando desde `master`. Nadie desarrolla contra ella.

## 5. Seguridad
- ASP.NET Core Identity + JWT: access token de 30 min; refresh token de 7 días con rotación, guardado hasheado.
- Los claims del token usan nombres cortos (`sub`, `email`, `name`, `role`), definidos en `TiposClaim`. El usuario autenticado se obtiene con `User.FindFirst(TiposClaim.UsuarioId)`.
- `ITokenService` emite los tokens y calcula el hash SHA-256 del refresh token; reutilizarlo en vez de generar tokens por otro lado.
- Roles: Administrador, Gerente, Supervisor, Mesero, Cocina, Empleado. Autorizar con políticas (constantes en `Politicas`), nunca con nombres de rol sueltos.
- **Empleado** es el rol por defecto de Personal: todo empleado de Personal tiene cuenta de GIRA; un cargo sin rol asignado (`Cargo.RolCuenta` nulo) da el rol Empleado. Sirve para ponchar y ver sus turnos y ausencias. Ya no existe la opción "sin cuenta" ni "contratar fuera de plataforma".
- Bloqueo: 5 intentos fallidos, 15 minutos. Contraseña: mínimo 8, mayúscula, minúscula, dígito y símbolo.
- Los clientes NO tienen cuenta: usan código de reserva + teléfono.

## 6. Convenciones de código
- C# con comentarios XML en clases y métodos públicos; nombres de dominio en español (`Reserva`, `Mesa`, `Empleado`), nombres técnicos en inglés cuando sean estándar.
- Todas las entidades heredan de `BaseEntity` (Id Guid, auditoría, soft delete, RowVersion).
- Casos de uso en servicios por módulo (y por subárea cuando el módulo la tenga), con FluentValidation invocado desde el servicio. Errores con `ProblemDetails`. NO usar Commands/Queries de MediatR. Convención de repositorio, servicio y registro de DI por módulo (y la excepción de Seguridad): ver sección 2.
- MediatR (12.5.0, instalado) se usa para eventos entre módulos (`INotification`), publicados tras `SaveChanges`, nunca antes. Reservas ya tiene eventos reales en Application/Events/Reservas (ver sección 2); los demás módulos siguen con las carpetas en scaffold. Los handlers deben ser cortos y no fallar en silencio (hoy no existe ningún EventHandler todavía, ni para Reservas). Prohibido que un módulo use directamente las entidades internas de otro; la comunicación entre módulos es por eventos.
- Mapeo manual o con Mapperly. No usar AutoMapper (licencia comercial).
- Logging con Serilog. Notificaciones en tiempo real con SignalR. Rate limiting en login.
- **Reservas:** estados `Confirmada → EnCurso → Completada`, `Cancelada`, `NoAsistio`; transiciones como métodos de la entidad `Reserva`; índice único filtrado en `(MesaId, Fecha, FranjaHorariaId)` contra doble reserva.
- **Analítica:** ML.NET (SSA) entrenado en `BackgroundService`; datos sintéticos para el arranque en frío.

## 7. Flujo de trabajo del equipo
- **Git:** ramas `feature/<modulo>-<descripcion>` (o `GI-<ticket>-<descripcion>`), Pull Request hacia `DEV` o la rama del módulo correspondiente (p. ej. `Modulo-Seguridad`), sin push directo a esas ramas ni a `master`. El frontend React vive en la carpeta Gira.frontend/ de este repositorio.
- **Jira:** proyecto GI (https://eithanread1.atlassian.net). Épicas por módulo; el módulo Usuarios y Roles ya tiene historias GI-94 a GI-102 y sus subtareas. Mencionar la clave de Jira en commits y PRs.

## 8. Cómo levantar el entorno (onboarding)
1. Instalar Docker Desktop.
2. Clonar el repositorio.
3. Copiar `.env.example` a `.env` y definir tu propia contraseña (`SA_PASSWORD`).
4. `docker compose up -d`.
5. Configurar User Secrets en `GIRA.Api` (la API no arranca si falta alguno):
   - `ConnectionStrings:GiraDb`: la cadena de conexión de la sección 4.
   - `Seed:AdminEmail` y `Seed:AdminPassword`: el administrador inicial que crea el seeder.
   - `Jwt:Key`: clave para firmar los tokens, de al menos 32 caracteres.
   ```bash
   dotnet user-secrets set "Jwt:Key" "<clave-larga-y-aleatoria>" --project GIRA.Api
   ```
6. Ejecutar la API (aplica migraciones y seeder automáticamente).
7. Verificar con Swagger.

## 9. Problemas frecuentes
- **Puerto 1433 ocupado:** cambiar el mapeo a `1434:1433` en `docker-compose.yml` y ajustar la connection string.
- **El contenedor se apaga solo:** la contraseña SA no cumple la complejidad (mínimo 8 caracteres, 3 de 4 tipos: mayúscula, minúscula, dígito, símbolo).
- **Login failed:** la contraseña de User Secrets no coincide con la de `.env`.
- **Mac con Apple Silicon:** usar `platform: linux/amd64` en `docker-compose.yml` y activar Rosetta en Docker Desktop.

## 10. Pendientes
- Responsable de Configuración y Notificaciones.
- Verificar el límite de horas semanales (RN-PER-04) contra el Código de Trabajo dominicano.
