# Release

## Generar el .dmg

```
CSC_IDENTITY_AUTO_DISCOVERY=false pnpm build:mac
```

El resultado queda en `dist/igflow-electron-<version>.dmg`.

## Sobre la build

- Es una build **arm64 (Apple Silicon)**, **sin firmar ni notarizar** (no hay
  cuenta de desarrollador Apple para este proyecto de uso personal).
- La primera vez que se abra en un Mac, Gatekeeper la bloqueará como "app de
  desarrollador no identificado". Para abrirla: click derecho sobre
  `IGFLOW Community.app` → **Abrir** → confirmar en el diálogo. Solo hace falta la
  primera vez.

## Credenciales por cuenta

Las credenciales de Instagram (nombre, IG Account ID, access token, system
prompt de IA) ya no son campos únicos de la app: se cargan y editan en la
pestaña **Configuración**, sección "Cuentas de Instagram", una fila por
cuenta. El resto de la configuración (Meta App Secret, Verify Token, Graph
API Base URL, Firebase, OpenAI, puerto) sigue siendo compartida a nivel app.
