# Reglas de planes: alcance del frontend

Rama local: `feature/reglas-planes`, basada en la mejora de actualización automática de `feature/dashboard-reactivo`. Por indicación del usuario se modifica únicamente el frontend y no se sube nada a GitHub.

## Identidad y cupo

`DashboardService.esPremium` consulta `perfil.planNombre === 'Plan Premium'`. No se agrega un rol PREMIUM: ambos planes mantienen el rol CLIENTE. El rol ADMIN es independiente del plan.

El consumo se calcula con los datos cargados, sin usar `recursosUsados`, porque el perfil actual del servidor cuenta enlaces con una regla distinta. Se suman únicamente enlaces con estado efectivo ACTIVO y QR de tipo INDEPENDIENTE activos. No cuentan enlaces vencidos, inactivos o eliminados, ni QR inactivos o de tipo ENLACE. La hora utilizada para evaluar el vencimiento se actualiza en cada consulta del dashboard.

Free tiene un máximo de diez, respetando un límite menor si lo devuelve el perfil. Al alcanzar el límite se bloquea crear enlaces y QR y se muestra el mensaje para liberar cupo. Premium no tiene límite funcional en el cliente: muestra «Sin límite funcional» y no se bloquea por el valor numérico devuelto por el servidor. El backend todavía puede rechazar operaciones por sus reglas actuales; el frontend presenta ese error y no inventa una confirmación de éxito.

## Funciones disponibles

| Función | Free | Premium |
|---|---|---|
| Crear enlace con alias | Sí, sujeto al cupo | Sí, sin tope funcional del cliente |
| QR independiente externo | Sí, consume cupo | Sí |
| QR de enlace propio activo | Bloqueado con mensaje Premium | Crear seleccionando un enlace propio activo |
| Etiquetas | Menú bloqueado y acceso directo sin peticiones | Crear, listar y asignar a enlaces |
| Campañas | Menú bloqueado y acceso directo sin peticiones | Crear, listar y asignar a enlaces |
| Exportar Excel | Botón oculto y servicio bloqueado | Descarga autenticada del reporte |
| Eliminar enlace | Sí | Sí |
| Estadísticas | Sí | Sí |
| Activar/desactivar enlaces | No se muestra un control | Pendiente: no existe endpoint local para hacerlo |

Las rutas `/dashboard/etiquetas` y `/dashboard/campanas` verifican el plan antes de cargar datos. Los métodos del servicio verifican de nuevo el plan al suscribirse: no basta con ocultar botones. Si el perfil pasa a Free durante la navegación, se oculta la lista Premium y se cancela su consulta. El mensaje para mejorar el plan informa que se debe solicitar el cambio al administrador; no simula compras ni cambia el plan desde el navegador.

Las rutas privadas `/dashboard` y `/dashboard/**` se renderizan en el cliente. La sesión se obtiene de `localStorage`, al que no accede el servidor; resolver estas rutas en el navegador evita perder la dirección de una sección al entrar directamente o recargarla. Las otras rutas conservan su configuración de prerender.

El formulario QR distingue URL externa y enlace propio. El tipo ENLACE solo está disponible en Premium y requiere un enlace propio activo. El cliente evita enviar como QR independiente una URL que coincide con un enlace propio conocido, incluso si se agregan parámetros o una barra final. Esto no sustituye la validación del backend ni permite detectar todos los enlaces desconocidos del servidor.

Las campañas validan que la fecha final no sea anterior a la inicial. Las asignaciones de etiquetas y campañas se realizan con los ids seleccionados entre los recursos listados y los enlaces propios activos. La pantalla confirma la respuesta de la API; los endpoints actuales no proporcionan un listado de todas las asociaciones por enlace.

## Pendientes del backend que no se modificaron

1. **Cupo mixto:** la creación de enlaces cuenta registros no eliminados; debe usar la regla de activos no vencidos más QR independientes activos. La creación de QR también requiere alinear su conteo. El límite debe aplicarse en el servidor y no solo en esta interfaz.
2. **Premium sin límite:** el servidor sigue comparando con `limiteRecursos`; el cliente no elimina esa restricción del servidor.
3. **Expiración:** el backend asigna dos meses a todos los enlaces. Debe diferenciar Free de Premium y admitir la programación si se implementa ese contrato. El formulario no envía fechas que la API ignora; la tabla sigue mostrando la fecha real recibida y el estado efectivo de vencimiento.
4. **Activar/desactivar:** el controlador local no expone esta operación. No se agregó un toggle que solo cambie la apariencia o envíe una ruta inexistente.
5. **Permisos Premium:** el backend local restringe la creación de etiquetas/campañas, pero sus métodos de listado y asignación no aplican el mismo control de plan. Deben reforzarse; el control del frontend no protege la API contra clientes externos.
6. **Administración:** no se incorpora un dashboard ADMIN en este cambio. El cambio de plan continúa siendo una operación administrativa del backend.
7. **Autenticación y redirecciones:** no se cambian JWT, BCrypt, correo único, registro Free ni rutas públicas. La API debe conservar sus validaciones y configurar sus URLs públicas para el entorno donde se use.

## Verificación

Las pruebas cubren la mezcla de activos/inactivos/vencidos, QR independientes/de enlace, límite diez, Premium sin tope del cliente, creación QR, bloqueo de servicios Premium en Free, entrada directa a rutas, cambio de plan, exportación binaria y presentación de expiración. Se mantiene la batería de actualización automática y formularios.

Las pruebas de navegador utilizan una API simulada en un contexto aislado. No crean recursos en PostgreSQL ni demuestran que los pendientes del servidor estén resueltos. La integración real debe probarse con la API y la base del equipo encendidas.

Resultado: 47 pruebas unitarias aprobadas. En Chrome se comprobaron cupo Free, bloqueo Premium y acceso directo, eliminación que libera cupo, creación QR externo/propio, exportación, creación/asignación de etiquetas y campañas, validación de fechas, móvil de 390 px y cambio de Premium a Free. No se produjeron errores de JavaScript en esa prueba.
