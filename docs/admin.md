# Panel de administración de CLINK

Rama local: `feature/admin`. Incluye las mejoras locales anteriores de reactividad y reglas de planes. No modifica el backend ni se ha subido a GitHub.

## Entrar al panel

1. Iniciar PostgreSQL y CLINK-API con una cuenta existente, activa y con rol ADMIN.
2. En el frontend ejecutar `npm start` y abrir `http://localhost:4200/login`.
3. Iniciar sesión con esa cuenta. La respuesta del login dirige ADMIN a `/admin` y CLIENTE a `/dashboard`.
4. Un administrador también puede entrar a su espacio personal y volver con el enlace Administración del menú.

Las cuentas Demo Free y Demo Premium documentadas en este repositorio tienen rol CLIENTE y no obtienen acceso administrativo por cambiar de plan. Esta implementación no crea cuentas ADMIN ni cambia roles de usuarios. El aprovisionamiento inicial de una cuenta ADMIN debe realizarlo el responsable del backend o la base de datos.

## Funciones

- Resumen de usuarios registrados, cuentas activas, clientes Premium y administradores.
- Búsqueda por nombre, correo o identificador; filtros por plan y estado; paginación local de diez filas.
- Cambio de plan Free/Premium mediante formulario reactivo y confirmación que identifica la cuenta y el plan de destino.
- Activación/desactivación de cuentas con confirmación. La pantalla no ofrece desactivar la propia cuenta desde la sesión actual.
- Actualización de filas y métricas con la respuesta confirmada por la API, sin aplicar cambios optimistas.
- Carga, cuenta vacía, búsqueda sin resultados, errores y reintento. Una actualización fallida conserva la última lista disponible, excepto ante rechazo de autorización.
- Menú móvil y tabla con desplazamiento horizontal.

La actualización del listado es manual y las operaciones confirmadas actualizan las señales inmediatamente. No se aplica reintento automático a la activación/desactivación: el endpoint alterna el estado y repetirlo sin una nueva decisión podría revertir la acción.

## Endpoints utilizados

| Operación | Petición |
|---|---|
| Listar usuarios | `GET /api/v1/admin/usuarios` |
| Cambiar plan | `PUT /api/v1/admin/usuarios/{id}/plan` con `{ "planId": ... }` |
| Alternar estado de cuenta | `PUT /api/v1/admin/usuarios/{id}/estado` |

El backend ya registra auditoría de los cambios de plan y estado. No existe una consulta de auditoría para presentarla en esta pantalla. Tampoco se agregan endpoints ficticios para eliminar usuarios, editar roles o consultar planes.

## Identificadores de los planes

La API actual recibe `planId`, pero no expone un catálogo de planes. El archivo `src/app/features/admin/admin-plan.config.ts` contiene la configuración inicial: id 1 para Plan Gratuito e id 2 para Plan Premium, basada en la base local preparada para CLINK. Si otro entorno utiliza identificadores distintos, actualizar ese archivo antes de utilizar el cambio de plan. No se debe deducir el identificador a partir del nombre o del límite.

## Acceso y sesión

`adminGuard` comprueba que exista sesión, identificador y un rol ADMIN en los datos del JWT con fecha de expiración vigente. Leer esos datos solamente orienta la navegación: el frontend no verifica criptográficamente la firma y no constituye la autorización definitiva. Spring Security debe seguir protegiendo `/api/v1/admin/**` y comprobando la identidad real.

Un CLIENTE que intenta abrir `/admin` es dirigido al dashboard. Una sesión ausente, ilegible o vencida se dirige al login. Las rutas privadas se renderizan en el navegador porque la sesión se almacena en `localStorage`.

Las peticiones administrativas marcan un contexto para gestionar un 403 sin cerrar automáticamente una sesión que puede seguir siendo válida para el espacio personal. Ante ese rechazo se vacía la lista administrativa y se muestra Acceso no autorizado. Un 401 sigue eliminando token e identificador y dirigiendo al login. Las otras peticiones conservan su comportamiento anterior para 403.

Los botones se bloquean durante confirmaciones y escrituras para evitar acciones simultáneas. Una consulta de listado anterior se cancela antes de escribir, de forma que una respuesta antigua no sobrescriba un cambio confirmado. Las suscripciones se limpian al salir de la pantalla.

## Alcance del conteo y pendientes del servidor

El campo `recursosUsados` del endpoint administrativo actual cuenta enlaces no eliminados, no el cupo mixto de enlaces activos y QR independientes. Por eso la tabla lo identifica como Enlaces y no presenta ese número como el consumo mixto del dashboard personal.

El endpoint de estado alterna el valor actual; no acepta un estado deseado ni una versión del registro. El frontend evita duplicados dentro de esta sesión, pero cambios concurrentes desde otros administradores necesitan un contrato de concurrencia en el servidor para una garantía completa.

Bloquear la desactivación propia en la pantalla no agrega esa regla al backend. El cierre de sesión local tampoco revoca un JWT ya emitido. La administración usa los endpoints existentes y no corrige las reglas del servidor enumeradas en [reglas de planes](reglas-planes.md).

## Archivos principales

| Archivo | Responsabilidad |
|---|---|
| `admin.component.ts` | Estado de la vista, búsqueda, filtros, paginación, formulario y confirmaciones |
| `admin.component.html` | Estructura, indicadores, tabla y estados visuales |
| `admin.component.scss` | Estilos encapsulados y adaptación a móvil |
| `admin.service.ts` | Peticiones administrativas, lista compartida y resultados confirmados |
| `admin-plan.config.ts` | Relación de planes e identificadores del entorno |
| `admin.guard.ts` | Control de navegación según sesión y rol |
| `admin.spec.ts` | Pruebas de acceso, API, formularios y acciones |

## Verificación

La batería completa del frontend tiene 72 pruebas aprobadas. Las 25 nuevas comprueban roles, redirección de login, sesión vencida o inválida, peticiones, ausencia de actualización optimista, cancelación de consultas antiguas, errores, bloqueo de acciones duplicadas, propia cuenta y comportamiento de pantalla.

La compilación de producción finaliza correctamente. Hay advertencias de presupuesto por el paquete inicial y algunos archivos SCSS; no son errores de compilación.

Chrome con API simulada comprueba acceso directo, login ADMIN/CLIENTE, búsqueda, filtros, paginación, confirmar/cancelar cambios, fallos y reintentos, activación, rechazo 403, logout y móvil de 390 px. Las capturas contienen datos ficticios exclusivos de la prueba. No se han modificado usuarios reales ni se afirma haber probado los cambios administrativos contra PostgreSQL.
