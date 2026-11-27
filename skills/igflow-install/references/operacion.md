# Operación y diagnóstico

## Comprobar y recuperar

| Síntoma | Comprobación y recuperación |
| --- | --- |
| La app no arranca | Confirma sesión gráfica, arquitectura, Node y pnpm. Ejecuta la compilación y revisa el primer error. En servidor, ejecuta el chequeo de salud y revisa el estado del proceso. |
| El proceso informa variables obligatorias | Revisa los nombres de `server.env.example` y confirma que el usuario guardó los valores en el archivo privado. Verifica que el servicio carga ese archivo y puede leer la credencial de Google. |
| El callback no verifica | Comprueba DNS, TLS, la ruta exacta `/api/meta/webhook`, que hay un receptor y que el Verify Token coincide. Un challenge con token erróneo devuelve 403. |
| Meta recibe 401 | Revisa que el App Secret corresponde a esa app y que el proxy conserva cuerpo y encabezado de firma. |
| Webhook válido sin DM | Confirma permisos, suscripción de app y cuenta, cuenta emisora permitida, token vigente y que Meta apunta a la instalación que probaste. |
| Hay DM entrante sin respuesta | Comprueba disparador, flujo activo, conversación en modo bot y el ID de la cuenta. Revisa acceso de Firestore, credenciales y versión de Graph. Verifica el camino con texto fijo antes de usar un nodo de IA. |
| Hay dos respuestas | Comprueba que hay un receptor activo, un único flujo o regla para la palabra y una sola suscripción aplicable. Conserva identificadores de prueba redactados para investigar. Ejecuta una instancia del receptor por callback para esta edición. |
| Docker reinicia el proceso | Comprueba `docker compose ps`, UID/GID, archivos montados y `docker compose logs --tail=50 igflow`. Un puerto local ocupado se puede cambiar con `IGFLOW_HTTP_PORT`. |

## Pausar y reanudar

Para pausar respuestas a DMs de una conversación, abre **Bandeja** y pásala a atención humana. Las respuestas privadas a comentarios se controlan desde **Reglas**. Para pausarlas, desactiva la regla correspondiente. Para pausar un flujo, desactívalo en **Flujos**. Para un cierre total, detén el receptor desde **Configuración**, con `docker compose stop igflow` o con `sudo systemctl stop igflow`. Meta puede reintentar eventos después de una caída. Antes de reactivar, revisa el estado de la suscripción y usa una cuenta de prueba para comprobar el resultado.

Para reanudar usa **Iniciar servidor**, `docker compose start igflow` o `sudo systemctl start igflow`, según la instalación. Comprueba salud y realiza un DM nuevo tras confirmar que la cuenta puede recibirlo.

## Respaldar, actualizar y volver a una versión anterior

1. Registra el tag instalado y la configuración de proxy. Conserva una copia privada y cifrada de la configuración y protege sus permisos. Para conversaciones y flujos, prepara un respaldo de Firestore según los mecanismos y el plan de Google del titular. Comprueba que puedes recuperar el respaldo en un entorno de prueba antes de depender de él. [Respaldos de Firestore](https://firebase.google.com/docs/firestore/backups)
2. Descarga el nuevo paquete y verifica el SHA-256 según [Inicio](inicio.md). Extrae en una carpeta nueva, lee las notas y conserva la carpeta previa. Mantén las credenciales fuera del paquete.
3. En una ventana autorizada, detén el receptor anterior, actualiza la ruta de trabajo del servicio o reconstruye Compose con la configuración privada del usuario. Mantén un solo proceso que atienda el callback. Comprueba salud, firma y DM. Si falla, detén el nuevo servicio, vuelve a la carpeta anterior y verifica de nuevo antes de reactivar.
4. Para rotar un token de Instagram, actualiza la cuenta desde el editor y vuelve a verificar con un mensaje. Para rotar el secreto o el Verify Token, coordina el cambio con Meta y reinicia el receptor donde se guarda el secreto.

La base de datos contiene datos de conversaciones y credenciales de las cuentas conectadas. Mantén los accesos al mínimo, documenta la retención del proyecto y elimina los datos de prueba cuando ya no se necesiten. Evita compartir logs sin revisar su contenido.
