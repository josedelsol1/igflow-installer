# Conectar Firestore e Instagram

## Firestore

1. Crea o elige un proyecto dedicado desde [Firebase Console](https://console.firebase.google.com/). En **Firestore Database**, crea la base de datos predeterminada en modo de producción. Las instalaciones de IGFLOW leen y guardan cuentas, flujos, eventos y conversaciones en ese proyecto.
2. En Google Cloud IAM crea una cuenta de servicio dedicada al servidor y asígnale acceso de datos de Cloud Firestore, como **Cloud Datastore User** (`roles/datastore.user`) en el proyecto dedicado. Usa una credencial para el editor y otra para el servicio cuando se administren por separado. Sigue la política de tu organización para crear y custodiar el JSON. Consulta [Configuración de Firebase Admin](https://firebase.google.com/docs/admin/setup/) e [IAM de Firestore](https://firebase.google.com/docs/firestore/security/iam).
3. Para un proyecto nuevo y exclusivo de IGFLOW, revisa `igflow/firestore.rules` y usa esas reglas en la pestaña **Reglas** de Firestore. Las reglas niegan el acceso a clientes directos. El editor y servidor usan Firebase Admin, cuyo acceso lo controla IAM. Conserva las reglas existentes si otras aplicaciones utilizan el proyecto.
4. Introduce las credenciales según el itinerario elegido. Desde la app de escritorio, guarda una cuenta de prueba y verifica que la cuenta y el flujo aparezcan en ese Firestore. Una respuesta local de `/health` acredita que el proceso arrancó. Para verificar permisos de base de datos, comprueba además que el editor puede guardar y volver a leer un flujo.

## Instagram y webhook

1. Desde [Meta for Developers](https://developers.facebook.com/), prepara una app del titular, añade el producto Instagram y elige **Instagram API with Instagram Login**. Conecta una cuenta profesional Business o Creator que el titular pueda probar. Para DMs, revisa `instagram_business_basic` e `instagram_business_manage_messages` en la app y en el token. Usa roles de prueba durante el desarrollo y completa los requisitos de acceso y revisión de Meta antes de ampliar el uso a cuentas externas.
2. Obtén el **Instagram User ID** de la cuenta conectada y su token desde el flujo de Instagram Login. Guarda ambos en la fila de cuenta del editor. Para almacenar App Secret y Verify Token, usa la app en modo local o `private/server.env` en modo servidor. Crea un Verify Token aleatorio con un generador local y copia el mismo valor en el panel de Meta y en IGFLOW.
3. Cuando el receptor esté activo, ejecuta el verificador de la sección siguiente. En el panel de Meta, configura **Callback URL** con la URL HTTPS completa y **Verify Token** con el valor anterior. Suscribe `messages` en la app y confirma también la suscripción de la cuenta profesional. Si realizas esa suscripción mediante Graph API, usa `POST /<IG_USER_ID>/subscribed_apps` con `subscribed_fields=messages`, la versión elegida y el token de la cuenta introducido por el titular mediante un cliente privado. Comprueba el resultado en el panel o mediante el GET correspondiente. [Documentación de webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram/) · [Permisos de Instagram Login](https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/)
4. Confirma en Meta que el callback quedó verificado. Si estás reemplazando un callback activo, conserva la configuración previa hasta tener probada la nueva, porque el cambio afecta los eventos dirigidos a esa app de Meta.

## Prueba del webhook sin enviar mensajes

Desde la carpeta `igflow/` y, para la variante local, desde el host que ejecuta IGFLOW:

```sh
node --env-file=private/server.env scripts/check-webhook.mjs http://127.0.0.1:3737
node --env-file=private/server.env scripts/check-webhook.mjs https://igflow.example.com
```

El segundo comando se ejecuta solo con el dominio confirmado del usuario. Si usas la app de escritorio y todavía no tienes `private/server.env`, crea un archivo privado a partir de `server.env.example` solo para la comprobación, usando los mismos valores de Meta. El verificador muestra solo estados. Debe comprobar desafío correcto, rechazo sin token, rechazo sin firma y aceptación de un evento firmado vacío. La prueba de salud se ejecuta en loopback. Evita guardar cadenas de consulta del challenge en logs del proxy porque incluyen el Verify Token.

## Prueba real con un flujo

1. Abre **Flujos → Nuevo flujo**. Elige un disparador de palabra clave en DM y una palabra exclusiva de la prueba, por ejemplo `igflow-prueba`.
2. Conecta **Disparador → Mensaje → Fin**. Usa un texto inequívoco, por ejemplo `IGFLOW conectado`. Guarda el flujo y pulsa **Activar**. Usa una cuenta de prueba y desactiva cualquier flujo o regla que se superponga con esa palabra.
3. Tras autorizar el envío, la persona envía la palabra desde otra cuenta habilitada para la prueba. Comprueba exactamente una respuesta con el texto del flujo. Verifica también la entrada en **Bandeja** o en Firestore. En servidor puedes revisar `docker compose logs --tail=50 igflow` o `journalctl -u igflow -n 50 --no-pager`.
4. Reinicia el mismo receptor, vuelve a comprobar salud y usa un DM nuevo. Confirma que los flujos siguen disponibles y que se recibe una respuesta por la prueba. Deja anotado el estado de la activación y el responsable de la cuenta. Una prueba de webhook vacío solo verifica transporte y firma. El resultado de DM requiere una cuenta real autorizada.

## Prueba de comentario con palabra clave → DM privado

1. En Meta, comprueba que el token de la cuenta tenga los permisos para mensajería y comentarios de Instagram Login, incluido `instagram_business_manage_comments`. Agrega `comments` en el webhook de la app y en la suscripción de la cuenta profesional. Si también instalaste DMs entrantes, conserva `messages` al actualizar los campos. [Webhooks de Instagram](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram/)
2. En el editor abre **Reglas → Nueva regla → Comentario en post**. Introduce una palabra como `INFO`. En **Media ID**, coloca el ID numérico de la publicación de prueba para acotar la regla. El campo vacío abarca todas las publicaciones. Consigue el ID desde la lista de publicaciones de la cuenta mediante Graph API y verifica su permalink con el titular.
3. Selecciona **Responder con texto**, escribe el DM, revisa la regla y marca **Activa** cuando el titular confirme. Guarda y vuelve a cargar las reglas. Deja el receptor activo y comprueba que comparte el mismo Firestore.
4. Pide a la persona que pruebe desde otra cuenta habilitada. Escribe `INFO` como comentario nuevo en la publicación de prueba y comprueba que el autor reciba **un mensaje privado**. Para verificar el filtro, usa después un comentario nuevo con otra palabra en ese mismo post y comprueba que la regla no se dispare. Los comentarios de la propia cuenta no activan la regla.
5. Si el comentario llega pero falla el envío, revisa la autorización de envío privado de Meta, la publicación seleccionada y la vigencia del token. La respuesta privada usa el ID del comentario como destinatario. Revisa las solicitudes de mensajes en la cuenta receptora cuando corresponda.
