# Instalación en servidor Linux

## Preparar el entorno

Usa una cuenta de servicio del sistema dedicada o una cuenta de despliegue controlada por el dueño. Confirma que el servidor llega a Meta y Google. Verifica `docker compose version` en la ruta Docker y comprueba qué proceso usa los puertos 80, 443 y el puerto local elegido. Si ya existe proxy, añade una ruta al proxy existente.

Desde `igflow/`, prepara el directorio privado respetando cualquier configuración que ya exista:

```sh
umask 077
mkdir -p private
chmod 700 private
test -e private/server.env || cp server.env.example private/server.env
chmod 600 private/server.env
```

El usuario edita `private/server.env` con su App Secret, Verify Token y Firebase Project ID. Guarda la credencial JSON de la cuenta de servicio en `private/firebase.json`, con permisos `600` y propiedad del usuario que despliega. Usa una ruta absoluta con `GOOGLE_APPLICATION_CREDENTIALS` para ejecución nativa. Conserva los archivos privados fuera de Git, de los ZIP y de las carpetas de sincronización pública.

La cuenta de Instagram y los flujos se editan desde la app de escritorio con el mismo Firestore. Una clave de IA es opcional. Usa un proyecto dedicado y una cuenta de servicio con acceso de lectura y escritura de datos de Firestore para ese proyecto.

## Docker Compose

```sh
export IGFLOW_UID="$(id -u)" IGFLOW_GID="$(id -g)"
docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:3737/health
```

El contenedor escucha internamente en 3737 y Docker publica ese puerto en loopback. Para usar otro puerto en el host, exporta `IGFLOW_HTTP_PORT` y cambia el destino del proxy y del verificador. Ajusta los permisos en el host si el contenedor no puede leer los archivos privados. El usuario del contenedor se configura con su UID/GID. Usa un usuario sin privilegios de root para ejecutar IGFLOW.

## Node.js en Linux

```sh
pnpm install --frozen-lockfile --ignore-scripts
export GOOGLE_APPLICATION_CREDENTIALS="$PWD/private/firebase.json"
node --env-file=private/server.env --import tsx src/server/main.ts
```

Para mantenerlo en ejecución usa una unidad systemd. Sustituye las rutas y usuario por valores verificados. Mantén los archivos privados propiedad del usuario del servicio. Usa una ruta absoluta al binario Node del host.

```ini
[Unit]
Description=IGFLOW
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=igflow
WorkingDirectory=/opt/igflow
Environment=GOOGLE_APPLICATION_CREDENTIALS=/opt/igflow/private/firebase.json
ExecStart=/usr/bin/node --env-file=/opt/igflow/private/server.env --import tsx /opt/igflow/src/server/main.ts
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

Tras guardar la unidad en `/etc/systemd/system/igflow.service`, usa `sudo systemctl daemon-reload`, `sudo systemctl enable --now igflow` y `systemctl status igflow`. Comprueba la salud local con curl.

## Proxy HTTPS

Ejemplo de bloque Caddy. Cambia el dominio y el puerto por los confirmados para el servidor. Configura un registro DNS hacia el servidor y permite los puertos necesarios para emitir y servir TLS en el proxy. Valida el archivo con `caddy validate --config /etc/caddy/Caddyfile` antes de recargarlo. Conserva los sitios existentes.

```caddyfile
igflow.example.com {
    reverse_proxy /api/meta/webhook 127.0.0.1:3737
    respond 404
}
```

Entrega a Meta la URL `https://igflow.example.com/api/meta/webhook`. Continúa con [la configuración y la prueba real](meta.md).
