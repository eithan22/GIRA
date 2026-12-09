# Analítica e IA y Dashboard Gerencial

**Estado de referencia del código y los cambios locales:** 30 de noviembre de 2026.

## 1. Objetivo y alcance

El módulo permite consultar la afluencia real, pronosticar demanda por fecha y
franja, revisar indicadores operativos y apoyar decisiones mediante
recomendaciones. Consume información de Reservas y Visitas, Inventario,
Personal y Configuración; no reemplaza la responsabilidad de esos módulos.
La implementación actual corresponde a un único restaurante.

La referencia funcional es la épica GI-8 y sus historias. Durante el trabajo
se consultó el SRS; sus archivos y referencias presentan diferencias de versión,
por lo que el equipo debe confirmar cuál es la versión oficial para la entrega.

## 2. Implementación realizada

### 2.1 Estructura e integración

- Se organizaron entidades de Analítica en Domain; contratos, DTO, manejadores
  y casos de uso en Application; repositorios, SQL Server, ML.NET y procesos de
  fondo en Infrastructure; y controladores en API.
- Se registraron las dependencias y políticas de autorización existentes. El
  frontend consume los endpoints mediante el servicio de Analítica.
- Se añadieron migraciones de historial, integridad, predicciones, generaciones,
  recomendaciones, entrenamiento y fuentes de indicadores.

Ubicaciones principales: [entidades](../GIRA.Domain/Entities/Analitica),
[servicios](../GIRA.Application/Services/Analitica),
[repositorios](../GIRA.Infrastructure/Persistence/Repositories/Analitica),
[controladores](../GIRA.Api/Controllers/Analitica) y
[dashboard](../Gira.frontend/src/analitica).

### 2.2 Historial de afluencia

- `VisitaCompletadaEvent` registra personas realmente atendidas, tanto de
  reservas como de visitas sin reserva. Una reserva confirmada no acredita
  asistencia.
- `ReservaNoAsistidaEvent` registra el no-show por separado, sin sumarlo a
  los comensales atendidos.
- El historial se agrupa por fecha y franja. Un índice por origen y referencia
  evita duplicados; un evento repetido con contenido contradictorio se rechaza.
- Los datos inválidos y errores de persistencia se registran sin propagarse al
  productor ni impedir que se ejecuten los siguientes handlers. La operación
  de origen puede completarse aunque el historial no se haya guardado; requiere
  revisión y conciliación. MediatR en memoria **no garantiza entrega durable
  ni recuperación automática después de una caída**.
- La ausencia de eventos no se interpreta automáticamente como un día con
  cero asistentes. Un administrador puede recuperar manualmente un intervalo
  de reservas completadas, no asistidas y visitas sin reserva no eliminadas.
  Se usan las personas reales de las visitas y las personas reservadas en las
  no asistencias. Verificar el origen de los datos y respaldar antes de ejecutar.
  La recuperación no borra ni modifica datos de Reservas, no genera eventos
  para otros módulos y no vuelve a generar predicciones pasadas. Las referencias
  existentes se comprueban sin duplicarlas; si hay datos inválidos o
  contradicciones, se informa el error. El proceso puede haber guardado parte
  de los registros y se puede reintentar tras corregir el problema.

Código: [manejador de eventos](../GIRA.Application/EventHandlers/Analitica/AfluenciaPorReservasHandler.cs)
y [repositorio de afluencia](../GIRA.Infrastructure/Persistence/Repositories/Analitica/RegistroAfluenciaRepository.cs).

### 2.3 Entrenamiento y predicciones

- Se implementó SSA con ML.NET por franja, con horizonte de hasta 14 días e
  intervalos de confianza del 95 %.
- El entrenamiento requiere 30 fechas observadas consecutivas por franja:
  16 para entrenar y 14 para validar. Se calculan MAE y RMSE; el candidato se
  activa cuando su MAE es igual o mejor que la referencia vigente. El historial
  más corto puede reducir la precisión y requiere validación con datos reales.
- Los trabajos se solicitan desde la API, se procesan en segundo
  plano y conservan estado, resultados y errores. El procesador está habilitado
  en la configuración base, pero **el entrenamiento se solicita bajo demanda**;
  no existe un programador diario de entrenamiento.
- Los modelos, sus versiones y métricas se guardan en SQL Server. La
  reactivación manual de una versión anterior exige motivo y queda auditada.
- La generación diaria de predicciones está desactivada en la configuración
  base. Al habilitarla se comprueba cada cinco minutos después del cierre,
  mientras la API permanece activa. La generación integrada requiere publicar
  los resultados a los consumidores; véase la configuración de la sección 4.
  Usa SSA si hay un modelo activo y observaciones posteriores continuas.
- Si no puede usar SSA, utiliza el promedio de fechas observadas del mismo día
  de la semana y franja dentro de los últimos 28 días, con baja confianza.
  Cuando no hay observaciones comparables no inventa un pronóstico. Si no
  obtiene ningún resultado, no marca la generación diaria como completada y
  vuelve a intentar en el siguiente ciclo.
- Se conservan predicciones anteriores y se identifica la vigente. Solo se
  prepara la publicación para fechas con predicción de todas las franjas
  activas: Inventario suma las franjas para obtener el total diario. Las
  fechas incompletas quedan en Analítica y se registra una advertencia; esto
  aún no satisface la publicación de todas las predicciones prevista en el SRS.

#### Contrato para Inventario y Personal

`PrediccionAfluenciaGeneradaEvent` mantiene `Desde`, `Hasta` y `Predicciones`.
Analítica agrega al final los siguientes campos:

- `EventoId`: GUID persistido de la publicación de un día; permanece igual
  al reintentar esa publicación. Es el identificador para deduplicar eventos.
- `VersionContrato`: `1`; identifica la estructura del evento, no el modelo.
- `RestauranteId`: GUID real configurado en `Analitica:RestauranteId`.
- `OcurridoEnUtc`: fecha y hora UTC de la generación persistida.
- `TipoEvento`: `PrediccionAfluenciaGeneradaEvent`.

Cada elemento de `Predicciones` añade `PrediccionId` y `VersionModelo`: son el
ID persistido y la versión real de esa fecha y franja. Un mismo evento puede
contener versiones de modelo diferentes. No confundir el ID del evento con los
IDs de sus predicciones.

Los campos nuevos son opcionales en los constructores para mantener el código
existente compatible; los eventos antiguos o construidos sin ellos contienen
`null`. Los consumidores que los necesiten deben validar su presencia, versión
y restaurante antes de actuar. Los eventos producidos por Analítica incluyen
los metadatos; DEV ya no incluye el consumidor de Personal para generar
sugerencias de turnos a partir de ellos.
El restaurante es único y se configura externamente, no se inventa ni se valida
contra un catálogo de restaurantes. El equipo debe mantener el mismo ID para
las publicaciones pendientes, incluidos los reintentos.

Código: [entrenamiento](../GIRA.Application/Services/Analitica/EntrenamientoModeloService.cs),
[generación](../GIRA.Application/Services/Analitica/GeneracionPrediccionService.cs)
y [modelo SSA](../GIRA.Infrastructure/Services/Analitica/ModeloSsaService.cs).

### 2.4 Indicadores y fuentes

Los indicadores usan el período consultado, salvo las alertas abiertas, que
reflejan el estado actual. Si faltan fuentes fiables o un denominador es cero,
el resultado puede ser `null`; el dashboard muestra ese estado en lugar de
inventar un valor.

| Indicador | Fuente y cálculo implementado |
|---|---|
| Reservas | Cantidad de reservas cuya fecha de servicio actual cae en el período, en todos sus estados. No cuenta personas ni visitas sin reserva. |
| Ocupación | Comensales del período / capacidad estimada con la configuración actual × 100. |
| No asistieron | Cantidad de reservas con estado actual `NoAsistio` y fecha de servicio dentro del período. |
| Cancelación | Cantidad de reservas con estado actual `Cancelada` y fecha de servicio dentro del período. |
| Sin reserva | Suma de personas atendidas en las visitas sin reserva registradas por fecha de visita. |
| Precisión del modelo | MAE: promedio de la diferencia absoluta entre predicción y asistencia real por fecha y franja; se usa el pronóstico más reciente generado antes del inicio local del día. Un MAE menor indica menor error. |
| Alertas abiertas | Conteo actual de alertas abiertas de Inventario. |
| Horas por comensal (solo API) | Horas de turnos cerrados, descontadas las pausas / comensales atendidos. |

Los demás indicadores que usan comensales atendidos siguen contando personas de
visitas completadas, con o sin reserva. El total de reservas se consulta por
separado; si falla, las demás casillas conservan sus propios resultados.
Si se modifica la fecha de una reserva, se cuenta en su fecha de servicio actual.
La tasa no-show de la API de KPI y las reglas de recomendaciones conservan su
cálculo anterior; la tarjeta muestra únicamente el conteo de reservas no asistidas.
La tarjeta «Sin reserva» consulta directamente las visitas de Reservas, no la
proyección de afluencia. Por eso puede diferir de ocupación si faltan eventos
en Analítica. La proporción de la API general conserva su cálculo anterior.

También se presenta el promedio de asistencia por día de semana y franja,
usando fechas observadas. Las franjas se muestran con sus nombres actuales.

La capacidad estimada usa la suma de capacidades de mesas activas en zonas
activas, multiplicada por el número de franjas activas y los días abiertos del
período según la configuración actual. No requiere capturas diarias. Es una
estimación: los cambios de mesas, franjas, horarios o cierres pueden modificar
la tasa de períodos pasados. Si la capacidad es cero, la tasa no está disponible.
La respuesta de KPI incluye `capacidadEstimada`, el denominador usado para la
tasa. La ventana de ocupación compara los comensales registrados con esa
capacidad y muestra la fórmula; la diferencia no garantiza lugares libres.
Si el porcentaje supera el 100 %, muestra la fórmula sin un gráfico de partes.
La tarjeta de cancelación consulta y cuenta por separado las reservas con estado
actual `Cancelada`, por fecha de servicio. No cuenta personas ni calcula un
porcentaje. La API general conserva la tasa anterior basada en fecha de creación.
En el entorno local, el 2 de diciembre se instalaron los cambios de ocupación
y cancelación en `GIRA.Application.dll` de la API anterior (`65e0e47` con el
cálculo de ocupación ya operativo). Se verificó un respaldo SQL antes del reinicio y
se conservaron los binarios anteriores en el estado de sesión. El respaldo
SQL está en el mismo almacenamiento del servidor, no es una copia externa.
Una recompilación de Release puede sustituir el binario instalado; no desplegar
la versión nueva ni sus migraciones sin revisar su impacto y autorización.
Este cambio no instala la adaptación pendiente de publicación de predicciones.
Los campos de merma y costo por comensal se conservan en la respuesta de la API por
compatibilidad, pero no se muestran en el dashboard porque no se usan costos reales.

Inventario registra costos en los movimientos. Para insumos perecederos se
valora el consumo por lote FEFO y costo promedio ponderado; una entrada sin
costo explícito usa el costo de referencia del insumo. Movimientos o lotes
antiguos sin costo no se reconstruyen y pueden dejar el indicador no disponible.
Las horas usan turnos cerrados cuyo inicio pertenece al período, no una
distribución de un turno entre varias fechas.

Código: [cálculo de KPI](../GIRA.Application/Services/Analitica/KpisService.cs),
[fuentes SQL](../GIRA.Infrastructure/Persistence/Repositories/Analitica/KpisRepository.cs),
[capacidad actual](../GIRA.Infrastructure/Persistence/Repositories/Analitica/CapacidadOperativaRepository.cs)
y [movimientos de inventario](../GIRA.Application/Services/Inventario/MovimientoInventarioService.cs).

### 2.5 Recomendaciones

Se generan desde la información disponible y se actualizan al iniciar la API y
cada cinco minutos. Las reglas configuradas son:

- Demanda prevista al menos 30 % superior al promedio observado del mismo día y
  franja durante los últimos 28 días.
- No-show de los últimos siete días superior al 15 %.
- Más de dos alertas del mismo insumo en el mes calendario.
- Aviso cuando una predicción tiene baja confianza.

Los umbrales son configurables. Las recomendaciones se guardan, se consultan y
pueden marcarse como vistas o descartadas. Al generar una nueva se publica
`RecomendacionGeneradaEvent`; un fallo de entrenamiento publica
`EntrenamientoModeloFallidoEvent`. Esos eventos son puntos de integración,
**no notificaciones entregadas**.

Código: [reglas](../GIRA.Application/Services/Analitica/ReglasRecomendaciones.cs)
y [servicio](../GIRA.Application/Services/Analitica/RecomendacionesService.cs).

### 2.6 Dashboard y experiencia de uso

- Dashboard protegido para Gerente y Administrador, disponible en
  `/analitica/dashboard` y `/gerencia/dashboard`.
- Tarjetas de indicadores, panel semanal de asistencia por día y franja,
  alertas actuales, recomendaciones y modelos. Los días cerrados se gestionan
  desde Configuración de reservas.
- La tarjeta «Reservas» cuenta todas las reservas por fecha de servicio.
  «No asistieron» y «Cancelación» cuentan las reservas con el estado actual
  correspondiente, sin porcentajes; sus consultas y errores son independientes.
- «Sin reserva» suma personas atendidas registradas en visitas sin reserva;
  su consulta y errores son independientes. No cuenta grupos ni porcentajes.
- La tarjeta de ocupación abre una ventana con el cálculo y, si corresponde,
  un gráfico circular.
- El período principal actualiza los indicadores; la fecha de
  predicción se inicializa con el final del período aplicado. Después se puede
  consultar otra fecha y filtrar por franja.
- «Afluencia real» tiene una fecha propia, inicialmente hoy: al elegir un día
  presenta su semana de lunes a domingo. El calendario permite navegar meses y
  marca fechas con registros; las flechas de semana cambian el día elegido.
  Los días futuros no se consultan como observaciones. La tabla distingue cero
  registrado de ausencia de datos y conserva turnos inactivos presentes en el
  historial; si el turno ya no está disponible, se identifica por su ID. Los
  totales, el porcentaje del día y la gráfica de líneas por turno utilizan
  únicamente registros disponibles; si el total semanal es cero no se calcula
  el porcentaje. La gráfica destaca todos los turnos con el mayor valor del día
  y no une puntos separados por un turno sin registros.
  El bloque «Datos relevantes» muestra las reservas asistidas (completadas),
  las reservas no asistidas y los comensales asistidos sin reserva del día
  elegido, sumando todas sus franjas. Las reservas no equivalen a personas.
  Las consultas del calendario y de la semana tienen carga, errores y reintento
  propios. La tabla muestra valores reales registrados, no promedios de varias
  semanas. La API sigue calculando el promedio, pero no se presenta en el panel.
- La comparación de predicción y asistencia se relaciona por fecha y franja;
  indica versión, confianza, límites y fecha de generación cuando existen.
  Los totales comparan únicamente turnos con afluencia real registrada; los
  demás se indican como pendientes y no se convierten en ceros.
- La sección «¿Cuánta gente esperábamos y cuánta vino?» permite seleccionar
  día y turno independientemente de que exista una predicción. Consulta las
  franjas operativas y las páginas de la agenda filtradas por fecha y estado
  Confirmada, y suma sus personas por turno. El total refleja el estado actual,
  no las confirmaciones que existían en una fecha pasada; cambia al cambiar el
  estado de una reserva. No es asistencia ni se suma a la predicción. La agenda
  devuelve datos de clientes al navegador autorizado, pero el dashboard solo
  conserva los totales y no muestra ni registra esos datos personales. Si la
  paginación presenta inconsistencias detectables o la consulta falla se muestra
  un error, no un total parcial. La agenda paginada no ofrece una instantánea
  transaccional: cambios simultáneos pueden no detectarse.
  La sección consulta predicciones ya guardadas. Si no existen, muestra las
  reservas confirmadas y la asistencia registrada por separado; no crea
  predicciones desde el botón de consulta. La comparación
  presenta barras por turno y la diferencia entre asistencia y estimación con
  etiquetas «más», «menos» o «Igual», además de los totales comparables y la
  suma de predicciones disponibles aun cuando la asistencia esté pendiente.
- Se diferencian carga, error, ausencia de datos y baja confianza; se ofrece
  reintento.
- El avance del modelo cuenta, por franja activa, los días con comensales de
  los 30 días anteriores a hoy, igual que la ventana del entrenamiento. El
  botón «Actualizar ahora» vuelve a consultar el avance y las versiones; no
  inicia un entrenamiento ni genera predicciones. La solicitud manual de
  entrenamiento, las métricas de modelos y el rollback no están disponibles en
  el dashboard.
- Se retiró «Ver detalles técnicos» de la interfaz, incluidas las acciones de
  entrenamiento manual y reactivación. Sus endpoints y servicios permanecen
  disponibles con los permisos correspondientes.
- Se ajustaron los estilos para escritorio y móvil y la navegación por teclado.
- Los feriados reutilizan la configuración de días cerrados existente.

Código: [dashboard](../Gira.frontend/src/analitica/Dashboard.jsx),
[afluencia real](../Gira.frontend/src/analitica/AfluenciaReal.jsx),
[predicciones](../Gira.frontend/src/analitica/Predicciones.jsx),
[modelos](../Gira.frontend/src/analitica/ModelosAnalitica.jsx) y
[calendario](../Gira.frontend/src/analitica/CalendarioFeriados.jsx).

### 2.7 Avance para Personal y Notificaciones

Se dejó una base de marcaciones para el usuario autenticado: consultar turno
abierto, marcar entrada y cerrar con minutos de pausa. La pantalla «Mi turno»
usa esos servicios y Analítica consume los turnos cerrados. Personal utiliza
horarios fijos; DEV retiró el planificador y las sugerencias basadas en
predicciones.

Notificaciones dispone de los eventos mencionados en la sección 2.5, pero
falta que su responsable implemente el consumidor y acuerde destinatarios,
persistencia, entrega, reintentos y monitoreo. No se añadió un módulo genérico
de modificaciones; el cambio de modelo ya tiene auditoría propia.

Código: [marcaciones API](../GIRA.Api/Controllers/Personal/MarcacionesController.cs),
[pantalla de marcaciones](../Gira.frontend/src/personal/Marcaciones.jsx) y
[eventos de Analítica](../GIRA.Application/Events/Analitica).

## 3. API y permisos

Las fechas de consulta son locales e inclusivas. Los ejemplos completos están
en [GIRA.Api.http](../GIRA.Api/GIRA.Api.http). Las operaciones requieren sesión
y política correspondiente.

| Operación | Ruta | Acceso |
|---|---|---|
| Consultar historial | `GET /api/analitica/historial?desde=&hasta=` | Gerente, Administrador |
| Recuperar historial manualmente | `POST /api/analitica/historial/recuperacion?desde=&hasta=` | Administrador |
| Consultar indicadores | `GET /api/analitica/kpis?desde=&hasta=` | Gerente, Administrador |
| Consultar predicciones | `GET /api/analitica/prediccion?desde=&hasta=&franjaId=` | Supervisor, Gerente, Administrador |
| Solicitar entrenamiento | `POST /api/analitica/modelos/entrenamientos` | Gerente, Administrador |
| Consultar trabajo | `GET /api/analitica/modelos/entrenamientos/{id}` | Gerente, Administrador |
| Listar modelos | `GET /api/analitica/modelos` | Gerente, Administrador |
| Reactivar modelo anterior | `POST /api/analitica/modelos/{modeloId}/activar` | Gerente, Administrador |
| Consultar recomendaciones | `GET /api/analitica/recomendaciones?estado=` | Gerente, Administrador |
| Cambiar recomendación | `PATCH /api/analitica/recomendaciones/{id}` | Gerente, Administrador |
| Consultar, crear o eliminar días cerrados | `GET`, `POST /api/feriados`; `DELETE /api/feriados/{id}` | Gerente, Administrador |
| Consultar turno, registrar entrada y salida | `GET /api/personal/marcaciones/actual`; `POST /api/personal/marcaciones/entrada` y `/salida` | Usuario autenticado con política de turnos propios |

La consulta de predicciones admite `franjaId` opcional y un rango de hasta
366 días. El entrenamiento devuelve `202 Accepted` y un identificador; se
consulta su resultado por separado. La activación requiere un motivo.

## 4. Configuración y operación

1. Preparar .NET, Node.js y SQL Server conforme al
   [README](../README.md), con conexión y credenciales fuera del repositorio.
2. Aplicar las migraciones de forma controlada. En Development, la API aplica
   migraciones al arrancar; no asumir ese comportamiento para producción.
3. Configurar horarios, cierres, zonas, mesas y franjas reales. Verificar los
   costos de entrada y que las visitas y marcaciones se registren al operar.
4. Iniciar la API y el frontend. La API debe permanecer activa para capturar
   procesar entrenamientos, generar predicciones y recomendaciones.
5. Solicitar entrenamiento cuando exista historial suficiente y consultar el
   resultado por franja. Para habilitar la generación integrada, configurar las
   claves indicadas abajo y revisar la ejecución después del cierre y los logs.

En [appsettings.json](../GIRA.Api/appsettings.json) la generación está
desactivada (`Analitica:Generacion:Habilitada=false`). Entrenamiento
y recomendaciones están habilitados. Las variables o archivos del entorno
pueden sobrescribir esos valores. Estar habilitado no garantiza que existan
observaciones, un modelo entrenado ni una ejecución exitosa.

| Proceso habilitado | Frecuencia | Efecto |
|---|---|---|
| Entrenamiento | Procesa solicitudes pendientes; espera 5 segundos cuando no hay trabajo | Guarda estados y resultados de entrenamientos solicitados. |
| Recomendaciones | Al iniciar y cada 5 minutos | Guarda o actualiza recomendaciones y publica eventos de las nuevas. |

Para habilitar la generación, coordinar con Inventario y Personal y configurar
`Analitica:RestauranteId` (o `Analitica__RestauranteId`) con el GUID real
acordado y `Analitica:Generacion:Habilitada=true`. La API rechaza un GUID
faltante, inválido o vacío, pero no comprueba su pertenencia a un restaurante.
La antigua opción `Analitica:Generacion:PublicacionHabilitada=false` se rechaza
al activar la generación; puede omitirse o ser `true`. Sin el identificador,
mantener la generación desactivada. No se ha configurado un identificador real.

Las predicciones y sus publicaciones completas se guardan en una transacción;
después se envían por MediatR. Las publicaciones anteriores no se reintentan
por defecto, incluso cuando se omite `PublicacionHabilitada`: esto cambia el
comportamiento anterior, para evitar reenviar datos sin revisión. Un envío nuevo
fallido queda pendiente y tampoco se reintenta automáticamente por defecto.
Solo tras revisar y autorizar **todas** las pendientes, configurar
`Analitica:Generacion:ReintentarPendientes=true`; con ello se reintentan también
en ciclos posteriores. Un reintento puede entregar eventos más de una vez si
un consumidor procesó el evento antes de un fallo.

El contrato existente utiliza GUID, mientras el SRS v1.2 indica claves `int`
salvo para Usuario y Rol. No se cambiaron los tipos: conciliar con el equipo
antes de modificar contratos o bases de datos. El consumidor de Inventario está
implementado; el de Personal no está presente en esta rama. Habilitar la
publicación, por sí solo, no restablece las sugerencias de Personal.

Para excluir hechos de prueba conocidos del entrenamiento y la generación,
configurar la lista `Analitica:Modelo:RegistrosAfluenciaExcluidos` con los
GUID de los registros de `analitica.RegistroAfluencia`, no de sus reservas.
En variables de entorno se usa, por ejemplo,
`Analitica__Modelo__RegistrosAfluenciaExcluidos__0=<GUID>`. Se filtran antes
de agrupar, sin borrar datos ni modificar Reservas o Inventario. Los registros
no identificados no se excluyen automáticamente. El historial y los KPI
generales siguen mostrándolos, incluido el avance del dashboard, por lo que
pueden diferir de los datos utilizados para el modelo. Si ya hay modelos SSA
activos, revisar su procedencia: la exclusión no elimina del modelo lo
aprendido antes de configurarla. Las predicciones ya guardadas no se recalculan
ni eliminan automáticamente.

Tras integrar `origin/DEV` el 30 de noviembre de 2026, la API que seguía
ejecutándose en el entorno de trabajo correspondía a una compilación anterior.
Las migraciones de DEV no se aplicaron a la base actual; una elimina tablas de
planificación de Personal. Revisarlas y respaldar la base antes de cualquier
actualización autorizada. Este estado del entorno es una referencia de esa
fecha, no una garantía sobre ejecuciones posteriores.

## 5. Validaciones realizadas

- El 2 de diciembre de 2026 se ejecutaron **72 pruebas focalizadas** de
  generación, configuración, entrenamiento, historial e Inventario, sin la
  categoría de integración externa. Incluyen el envío a Inventario con base en
  memoria, la conservación de pendientes anteriores y el rechazo del modo sin
  publicación. No son una prueba de entrega en la base operativa.
- Posteriormente se adaptó la copia de fuentes de la API anterior, basada en
  `65e0e47`, con la misma corrección de publicación integrada. Pasaron **84
  pruebas focalizadas**, incluidas pruebas de Personal y un flujo en memoria
  desde una predicción completa hasta Inventario y una sugerencia de Personal.
  La copia sigue en el estado de sesión; no sustituye un despliegue mantenible
  ni se instaló en la API operativa.
- Ese mismo día una consulta de solo lectura a `GIRA_DB` encontró **0
  publicaciones pendientes** en ese momento. Otra comprobación identificó
  cuatro registros de prueba: tras excluirlos quedaban 0 comensales para el
  modelo y 0 modelos SSA activos. La exclusión todavía debe configurarse en el
  entorno operativo; estos resultados pueden cambiar con nuevos datos.
- La corrección está en las fuentes locales, no se instaló ni activó en la API
  operativa. No se reinició la API ni se aplicaron migraciones. El primer intento
  de compilar en Release falló porque procesos de la API bloqueaban archivos;
  las pruebas se completaron en una configuración de compilación separada.
- La ejecución de Analítica del 21 de noviembre incluyó **80 pruebas .NET**,
  entre ellas pruebas SQL específicas; todas pasaron.
- Se ejecutaron **9 pruebas de navegador** del dashboard con respuestas
  controladas; pasaron. Cubren filtros, comparación, estados, permisos,
  entrenamiento, feriados, teclado y adaptación.
- Una ejecución de integración aislada comprobó el flujo de entrenamiento SSA,
  predicción, recomendaciones, KPI y representación del dashboard con SQL
  Server y navegador. No equivale a una validación de operación real continua.
- En una validación anterior pasaron 207 pruebas unitarias frontend, lint y
  build. El build informó una advertencia de bundle JavaScript mayor a 500 kB.
- Tras el rediseño de «Predicción y afluencia real» pasaron 14 pruebas de
  integración del dashboard, 8 pruebas de datos, lint y build de frontend.
  Las capturas de los estados con y sin predicción utilizaron respuestas
  simuladas y no demuestran que existan predicciones guardadas.

### Demostración aislada del promedio básico

El 30 de noviembre de 2026 se calculó una vista previa con el historial
existente, que incluye visitas de prueba. Se ejecutó `PrediccionBase.Generar`
con los registros disponibles hasta esa fecha, sin esperar al cierre:

- La única observación comparable con comensales fue la cena del lunes 30 de
  noviembre, con 8 comensales y 4 reservas completadas.
- El cálculo estimó 8 comensales para la cena de los lunes 7 y 14 de diciembre,
  con baja confianza. No se comprobó si esos días eran operativos.
- En una vista temporal del dashboard se mostró el 7 de diciembre con
  asistencia real pendiente. La respuesta de predicción se sustituyó únicamente
  en esa vista; no se guardó ninguna predicción en la base de datos.

Esta demostración usa el **promedio básico, no SSA**. No ejecutó el flujo
completo de generación posterior al cierre ni valida la precisión del modelo.
En esa fecha SSA requería 56 días para entrenamiento y 14 para validación por
franja; posteriormente se redujo a 16 y 14 días, respectivamente. Los 14 días
de horizonte de predicción son una condición distinta.

Los comandos y requisitos de pruebas se encuentran en el
[README](../README.md). La prueba de navegador con respuestas controladas no
demuestra por sí sola el funcionamiento de la API o de SQL Server.

## 6. Pendientes para completar y entregar

| Prioridad | Pendiente | Responsable o dependencia |
|---|---|---|
| Alta | Confirmar el SRS oficial y conciliar sus criterios con GI-8 y las ocho historias. Aclarar las referencias a varios restaurantes frente al alcance actual de un único restaurante. | Equipo funcional y arquitectura |
| Alta | Validar con datos operativos reales el registro de visitas y no-shows, cancelaciones, costos, capacidad actual y marcaciones; comprobar los indicadores con sus responsables. | Reservas, Inventario, Personal y gerencia |
| Alta | Validar con Inventario antes de habilitar la generación. Mantener la API activa antes de la apertura y después del cierre para comprobar la captura y la generación en condiciones reales; monitorear errores y definir alertas operativas. | Inventario, infraestructura y Analítica |
| Alta | Acordar el identificador real del restaurante y conciliar los GUID actuales con las claves del SRS antes de cambiar el contrato. | Arquitectura, Inventario y Personal |
| Alta | Definir un contrato seguro para publicar predicciones de fechas incompletas sin reducir indebidamente el total diario de Inventario, y recuperar el consumidor de Personal conforme al alcance acordado. | Analítica, Inventario y Personal |
| Alta | Revisar con el responsable de Inventario los cambios locales de costo en movimientos y lotes y las migraciones relacionadas antes de desplegarlos. | Inventario |
| Alta | Integrar Notificaciones con los eventos de recomendaciones y fallos de entrenamiento; definir entrega y reintentos. | Responsable de Notificaciones, GI-93 |
| Alta | Diseñar y acordar entrega durable o conciliación para eventos de afluencia perdidos; MediatR en memoria no recupera eventos tras una caída. | Reservas, Analítica e infraestructura |
| Alta | Ampliar e integrar Personal/Turnos según el alcance aprobado; conservar el contrato de horas reales o adaptar la consulta de Analítica de forma coordinada. | Responsable de Personal, GI-92 |
| Alta | Revisar credenciales de desarrollo expuestas durante una demostración anterior y rotarlas si siguen vigentes; no incluirlas en documentación ni código. | Responsable del entorno |
| Media | Verificar concurrencia, publicación de predicciones y reconciliación de recomendaciones antes de ejecutar varias instancias de la API. | Analítica e infraestructura |
| Media | Acordar si se requiere programar entrenamientos recurrentes: hoy se solicitan bajo demanda. Definir monitoreo y procedimiento de reintento autorizado. | Gerencia y Analítica |
| Media | Definir cómo señalar en el dashboard recomendaciones desactualizadas cuando falla su actualización. | Analítica y frontend |
| Media | Verificar el rendimiento y la precisión con volumen, infraestructura y datos reales; acordar métricas operativas y umbrales de alerta o rollback si se requieren. | QA e infraestructura |
| Media | Resolver o conciliar los criterios pendientes de las historias y subtareas de Jira; registrar la evidencia antes de cerrarlas. | Responsable de Jira y QA |

Las pruebas de navegador del dashboard usan Playwright como dependencia de
desarrollo; el equipo debe tenerla en cuenta al preparar el entorno de pruebas.

Los datos históricos previos sin eventos, snapshots, costos o marcaciones
fiables no se recuperan automáticamente. Incorporarlos requiere acordar una
fuente verificable y un procedimiento de conciliación o migración; hasta
entonces algunos indicadores y modelos pueden permanecer no disponibles.

## 7. Estado de Jira consultado

Tras la actualización del 21 de noviembre de 2026, GI-8 y las historias GI-9,
GI-18, GI-28, GI-39, GI-50, GI-60, GI-71 y GI-80 figuran **Por hacer**.
Sus 75 subtareas suman **53 Listo** y **22 Por hacer**.

Las historias permanecen abiertas porque tienen criterios o verificaciones
pendientes, aunque contengan trabajo implementado. En Jira se explican las
reaperturas y los criterios que requieren conciliación, como el alcance de un
solo restaurante y la programación del entrenamiento. El estado refleja la
evidencia revisada del árbol local, no un despliegue en producción.
