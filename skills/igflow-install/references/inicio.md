# Preparación de la instalación

## Detectar el destino

- Confirma si la terminal que ejecuta la IA es el propio equipo del usuario o un entorno remoto. Para instalar en un servidor, usa el acceso autorizado por el usuario o entrega un paso concreto para que lo ejecute allí.
- Comprueba `uname -s`, `uname -m`, `node -v` y `pnpm -v`. Para escritorio se preparó macOS arm64. La ruta de servidor se documenta para Linux con Docker Compose v2 y un proxy HTTPS, con ejecución directa en Node como alternativa.
- Usa Node.js 24 y pnpm 10. El paquete se preparó con Node 24.13.1 y pnpm 10.33.2. En Docker, el Dockerfile selecciona esas versiones.
- Para una prueba real, el usuario necesita control sobre una cuenta profesional de Instagram, su app de Meta y un proyecto de Google Cloud/Firebase con Firestore. En modo servidor, también necesita DNS y HTTPS bajo su control.

## Obtener IGFLOW

Si el directorio abierto contiene `igflow/package.json`, `igflow/compose.yaml` y esta skill, ya tienes el paquete. Confirma su versión bajo el repositorio o release del que salió. Cuando solo esté instalada la skill, localiza la última versión publicada o la solicitada por el usuario.

```sh
gh release list --repo josedelsol1/igflow-installer
```

En los pasos siguientes reemplaza `TAG` por el tag exacto que elegiste y descarga en una carpeta nueva con permisos del usuario.

```sh
gh release download TAG --repo josedelsol1/igflow-installer \
  --pattern 'igflow-installer-*.zip' --pattern SHA256SUMS
shasum -a 256 -c SHA256SUMS
unzip -q "igflow-installer-TAG.zip"
cd igflow-installer/igflow
```

En Linux puedes usar `sha256sum -c SHA256SUMS`. En caso de fallo en la suma, descarga nuevamente ambos archivos del mismo release. Si vuelve a fallar, detén esa instalación e indica el error concreto. El botón de descarga de código de GitHub también sirve para un checkout manual, pero el paquete de release trae su suma publicada junto al ZIP.

## Inventario privado

Confirma la disponibilidad de los insumos sin pedir sus valores:

- ID de la cuenta profesional de Instagram y token de acceso para Instagram Login.
- App Secret de Meta, que firma los POST, y Verify Token propio, que verifica el desafío GET.
- ID del proyecto Firestore y las credenciales de una cuenta de servicio con acceso a la base de datos dedicada.
- Si el flujo usa un nodo IA, clave del proveedor elegido. Un flujo de texto fijo funciona sin ella.
