# Instalación local de IGFLOW

## Instalar y abrir

En `igflow/`, en un equipo macOS Apple Silicon con sesión gráfica:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

Debe abrirse IGFLOW con las pestañas Configuración, Reglas, Flujos, Bandeja y Logs. Mantén el proceso en el contexto de la sesión gráfica. Para compilar y ejecutar en modo desarrollo puedes usar `pnpm dev`. Si necesitas empaquetar para tu propio equipo, consulta `igflow/docs/RELEASE.md`.

## Configurar el editor

1. Abre **Configuración**. Introduce personalmente el **Meta App Secret**, el **Verify Token** y, si procede, el Graph API Base URL de Instagram Login. Usa la versión de Graph correspondiente a la app configurada.
2. Carga el **Firebase Project ID**, **Firebase Client Email** y **Firebase Private Key** de tu cuenta de servicio. Pega la clave PEM completa en la aplicación. Guarda los cambios. IGFLOW almacena la configuración localmente con acceso restringido al usuario en macOS. Usa una sesión dedicada y protege también sus respaldos.
3. Pulsa **Añadir cuenta**, introduce ID, nombre y token de tu propia cuenta profesional, y pulsa **Guardar** en su fila. Con Firestore configurado, verifica que la cuenta aparezca persistida.
4. En modo de escritorio pulsa **Iniciar servidor**. Verifica `curl -fsS http://127.0.0.1:3737/health`. Usa el puerto que muestre la app si se cambió. Si el objetivo es editar flujos para un servidor remoto, deja apagado el servidor de escritorio y comparte el mismo Firestore.
5. Para un DM real en modo local, publica solo la ruta `/api/meta/webhook` mediante un túnel HTTPS de confianza que apunte al puerto local. Configura en Meta la URL exacta del túnel más `/api/meta/webhook`. Conserva el túnel y la app en ejecución durante la prueba. Si el túnel cambia de URL, actualiza el callback.
6. Continúa con [la guía de Meta y la prueba real](meta.md). La app y el túnel deben estar abiertos para recibir DMs en modo local.
