# IGFLOW Installer

Instala IGFLOW con Codex o Claude Code, configura Instagram y comprueba tu primer flujo de mensajes. Este paquete comunitario incluye el código de IGFLOW, el editor visual, reglas de comentario a DM, un servidor para Linux y un manual que guía a la IA durante toda la instalación.

## Instalar con una IA

Comparte esta instrucción en Codex o Claude Code:

> Instala la skill `igflow-install` desde `josedelsol1/igflow-installer` y úsala para poner IGFLOW operativo en mi equipo o servidor. Guíame durante la conexión con Meta y verifica un DM real de prueba. Pídeme que cargue las credenciales en su destino, fuera del chat.

Con una versión de GitHub CLI que incluya `gh skill`, desde un repositorio de trabajo:

```sh
gh skill install josedelsol1/igflow-installer igflow-install --agent codex --scope project
# Para Claude Code
gh skill install josedelsol1/igflow-installer igflow-install --agent claude-code --scope project
```

Abre una sesión nueva en ese proyecto. En Codex invoca `$igflow-install`. En Claude Code invoca `/igflow-install`.

También puedes descargar el [ZIP de Releases](https://github.com/josedelsol1/igflow-installer/releases), comprobar su SHA-256, extraerlo y abrir la carpeta en la IA que uses. Pídele que lea `skills/igflow-install/SKILL.md` y ejecute el itinerario. El ZIP incluye los archivos para instalar desde código. La instalación descarga dependencias y, para el servidor en contenedor, la imagen base.

## Rutas de instalación

- **Escritorio en macOS Apple Silicon.** Instala y abre el editor desde código. Sirve para diseñar flujos y probarlos con una cuenta de Instagram propia.
- **Servidor Linux.** Ejecuta el mismo motor de flujos con Docker Compose o Node.js. El editor de escritorio y el servidor comparten un proyecto Firestore.
- **Requisitos de integración.** Una cuenta profesional de Instagram que controlas, una app de Meta y un proyecto Firebase con Cloud Firestore. La prueba con Meta requiere un callback HTTPS público. OpenAI y Groq son opcionales para flujos que usan IA.

La edición comunitaria se basa en `fase-7` e incluye el modo **comentario con palabra clave → DM privado** en **Reglas**. Usa su propio perfil local y un Firestore del titular. Lee [el manual de la skill](skills/igflow-install/SKILL.md) para ver los pasos, las pruebas y el mantenimiento.

Preparado para compartir en **Imperio Agéntico**.
