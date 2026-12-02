# Frontend V1 con la API existente

El campo visible Canal sigue enviándose como `fuente`. Las estadísticas, los clics en tablas y los clics de QR se muestran solo a Premium. El frontend no consulta estadísticas por fuente para Free. Esta restricción debe reforzarse en el backend cuando se actualice la API.

El administrador abre el cambio de plan en un modal, selecciona un plan y confirma. La operación usa el endpoint PUT existente y solo actualiza la tabla después de la respuesta del servidor.

## Edición local

Swagger no ofrece PUT/PATCH de enlaces ni campañas. V1 permite editar la presentación del enlace (nombre y canal) para Free y Premium. Las campañas siguen siendo Premium y permiten editar localmente nombre, descripción y fechas. Estas ediciones se identifican como locales y se conservan en el almacenamiento de este navegador por ID de usuario. No cambian la base de datos, la redirección, el alias, la expiración ni el Excel. No se sincronizan con otros dispositivos. Borrar los datos del navegador las elimina. La API no documenta diferencias de campos editables por plan, por lo que no se inventan permisos adicionales.

Las asignaciones de etiquetas y campaña sí se envían a los endpoints existentes. Después del éxito se guarda una referencia local para las columnas de Mis enlaces. Sin una consulta de relaciones en la API no se pueden recuperar asignaciones anteriores o realizadas desde otro navegador. Por ello la tabla muestra «Sin datos locales», nunca afirma que un enlace no tenga asignaciones. Estas referencias pueden quedar desactualizadas si otra sesión cambia la asignación.

## Prueba manual

1. En Free, abre Mis enlaces, crea un enlace y comprueba el label Canal. Edita nombre/canal y confirma Guardar en este navegador. Actualiza la página y verifica que se conserva, sin cambiar la URL corta.
2. En Free, abre directamente `/dashboard/estadisticas`. Debe aparecer el bloqueo Premium, sin gráficos ni solicitudes de estadísticas por fuente.
3. En Premium, crea una campaña, edita su presentación y recarga. Asigna campaña y etiquetas a un enlace y comprueba las columnas de Mis enlaces.
4. Con otra cuenta en el mismo navegador, comprueba que no aparecen las ediciones de la cuenta anterior.
5. Como ADMIN, pulsa Cambiar plan. Comprueba el modal, cancela y vuelve a abrirlo. Confirma un cambio y verifica que solo se aplica tras la respuesta de la API. Si falla, el modal conserva el formulario y muestra el error para reintentar.

No se modificó el backend ni se implementaron endpoints ficticios.
