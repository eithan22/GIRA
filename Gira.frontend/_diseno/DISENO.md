# Diseño "D" de GIRA — guía para implementarlo en el frontend

Los archivos `*.dc.html` de esta carpeta son el diseño aprobado, uno por pantalla. Son prototipos HTML: sirven
para leer la **estructura, los textos y los estados** de cada pantalla. NO se copian tal cual: se reimplementan en
los componentes React reales, conservando la lógica, los hooks, los servicios, las rutas y la accesibilidad.
Dentro de cada archivo, el `<script type="text/x-dc">` trae datos de ejemplo y las "vistas" (estados) de la pantalla
(lista, vacío, cargando, error, ventanas abiertas, etc.): hay que cubrir cada uno de esos estados con los reales.

## Ya hecho en esta rama (no rehacer)
- `src/rediseno.css`: paleta, barra lateral, botones negros, tablas, etiquetas, ventanas centradas, campana, pestañas
  segmentadas, tamaños de texto. Todo va dentro de `.app-shell`. Úsalo y amplíalo; no crees otro archivo global.
- Agenda de reservas: dos columnas con `CalendarioAgenda.jsx` (ejemplo del nivel de cambio esperado).

## Reglas de diseño
- Colores: azul marino #0F172A (barra lateral, botones primarios, selección), fondo hueso #F6F5F1, tarjetas blancas con
  borde #E7E5DF y radio 14 px, texto #0F172A / #5A6275 / #8B93A5. Sin morado.
- Botones primarios negros (#0F172A, texto blanco); secundarios blancos con borde #DDDBD4; peligro: blanco con texto rojo.
- Ventanas (modales) centradas y flotantes, no paneles laterales. Acciones de fila: botones con icono (ver, editar,
  bloquear, resetear, etc.), con `title` y `aria-label`.
- Etiquetas de estado como "pastillas" con punto. Títulos de página en 30 px, extra-negrita, con eyebrow en mayúsculas.
- Texto mínimo 12 px (13–14 px en cuerpo). Foco visible negro.

## Mapa pantalla → ruta → archivo real
| Diseño | Ruta | Archivo real (src/) |
|---|---|---|
| Main (Login) | /login | security/pages/Login.jsx (+ clases login-* en styles.css) |
| MiReserva (cliente) | /mi-reserva | reservas/pages/MiReserva.jsx (+ reservas/styles/) |
| Inicio | /inicio | (Home en App.jsx) |
| Usuarios | /seguridad/usuarios | security/pages/Users.jsx |
| Usuario (nuevo/editar) | /seguridad/usuarios/nuevo, /:id/editar | security/pages/UserForm.jsx |
| UsuarioDetalle | /seguridad/usuarios/:id | security/pages/UserDetail.jsx |
| CambiarPassword | /perfil/cambiar-password | security/pages/ChangePassword.jsx |
| AccesoDenegado | /acceso-denegado | security/pages/AccessDenied.jsx |
| Agenda | /reservas/agenda | reservas/personal/pages/AgendaPersonal.jsx |
| Mapa | /reservas/mapa | reservas/personal/pages/MapaPersonal.jsx |
| Configuracion | /reservas/configuracion | reservas/personal/pages/ConfiguracionPersonal.jsx |
| Empleados | /personal/empleados | personal/pages/EmpleadosPage.jsx |
| Ausencias | /personal/ausencias | personal/pages/AusenciasPage.jsx |
| Cargos | /personal/cargos | personal/pages/CargosPage.jsx |
| EquipoEnVivo | /personal/equipo-en-vivo | personal/pages/EquipoEnVivoPage.jsx |
| Marcaciones | /personal/marcaciones | personal/Marcaciones.jsx |
| MisTurnos | /personal/mis-turnos | personal/pages/MisTurnosPage.jsx |
| MisAusencias | /personal/mis-ausencias | personal/pages/MisAusenciasPage.jsx |
| MiAtencion | /personal/mi-atencion | personal/pages/MiAtencionPage.jsx |
| Cocina | /personal/cocina | personal/pages/CocinaPage.jsx |
| TurnoRequerido | (bloqueo sin ponche) | security/components/AppLayout.jsx + security/turnoAbierto.js |
| Insumos | /inventario/insumos | inventario/pages/Insumos.jsx |
| Platos | /inventario/platos | inventario/pages/Platos.jsx |
| Movimientos | /inventario/movimientos | inventario/pages/Movimientos.jsx |
| Kardex | /inventario/kardex | inventario/pages/Kardex.jsx |
| Alertas | /inventario/alertas | inventario/pages/Alertas.jsx |
| Proyeccion | /inventario/proyeccion | inventario/pages/Proyeccion.jsx |
| Catalogos | /inventario/catalogos | inventario/pages/Catalogos.jsx |
| Dashboard | /analitica/dashboard | analitica/Dashboard.jsx |

## Pantallas sin sesión: Login y MiReserva (SÍ se implementan)
Estas dos NO están dentro de `.app-shell`, así que las reglas de `rediseno.css` no les llegan. Dales su propio ámbito:
- **Login** (`Main.dc.html`): reescribe `security/pages/Login.jsx` y sus estilos (`login-*` en `src/styles.css`, o un bloque
  nuevo con prefijo `.login-rd`). Mantén intacta la lógica de autenticación: llamadas a `authService`, manejo de JWT/refresh
  token, bloqueo por intentos, mensajes de error, "¿Olvidaste tu contraseña?" y el aviso de sesión cerrada.
- **MiReserva** (`MiReserva.dc.html`): reescribe `reservas/pages/MiReserva.jsx`. Sus estilos viven en `src/reservas/styles/`,
  que también usa **Reservar**: no cambies reglas compartidas; agrega clases nuevas con un prefijo propio
  (`.mi-reserva-rd`) para que Reservar quede exactamente igual. Conserva la búsqueda por código de reserva + teléfono, los
  estados, las acciones (modificar/cancelar), los textos de error y la accesibilidad. Los clientes no tienen cuenta.
- Para ambas, usa la misma paleta y tipografía del resto del diseño.

## Fuera de alcance (no tocar)
Reservar, Recuperar contraseña, las reglas compartidas de `src/reservas/styles/`, la lógica de autenticación/JWT/refresh token,
los servicios (`*Service.js`), los hooks, las rutas y los textos de error de la API. No agregar dependencias.

## Cómo trabajar
1. Una pantalla a la vez, en el orden de la tabla. Abre el `.dc.html` y el componente real; compara estructura,
   textos y estados; ajusta el JSX y el CSS (en `rediseno.css` o en el CSS del módulo, con prefijo `.app-shell`).
2. Conserva todo lo que el sistema real ya hace aunque el diseño no lo muestre (validaciones, mensajes, foco, aria).
3. Si el diseño muestra algo que el sistema no tiene (datos que la API no entrega), no lo inventes: déjalo fuera y
   anótalo en una lista al final.
4. Tras cada módulo: `npm test` (debe seguir pasando) y revisar en `npm run dev`.
5. No hagas commit ni push. Los cambios quedan en el árbol de trabajo.
