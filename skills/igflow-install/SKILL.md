---
name: igflow-install
description: Instala, configura y verifica IGFLOW para automatizar DMs de una cuenta propia de Instagram. Úsala al instalar IGFLOW en macOS Apple Silicon o Linux, conectar Meta y Firestore, probar flujos y reglas de comentario a DM y operar una instalación existente.
---

# Instalar IGFLOW

1. Consulta [Inicio](references/inicio.md). Detecta sistema, arquitectura y si el usuario quiere escritorio o servidor 24/7. Localiza el paquete o descarga una versión publicada y verifica su SHA-256. Trabaja en el equipo objetivo o guía al usuario si tu terminal no tiene ese acceso.
2. Ejecuta [Escritorio](references/escritorio.md) o [Servidor](references/servidor.md). Para servidor, prepara también el editor en una estación gráfica. Configura una única instancia receptora por callback.
3. Sigue [Instagram, Firestore y prueba final](references/meta.md). Solicita las acciones del titular en su consola cuando hagan falta. El titular introduce las claves directamente en la aplicación o los archivos privados. Evita mostrar valores, cuerpos de DMs y archivos de credenciales en el chat, la terminal compartida y el sistema de control de versiones.
4. Verifica los resultados. Para cambiar DNS, abrir el callback o habilitar respuestas, asegúrate de que el usuario autorizó el dominio, la cuenta y el alcance que vas a configurar. Sigue [Operación y diagnóstico](references/operacion.md) para actualizar o recuperar la instalación.

El resultado final debe indicar la versión usada, el modo, el estado del servicio, si se comprobó el webhook y si hubo exactamente una respuesta a un DM real o a un comentario de prueba, según el objetivo del usuario. Si Meta o Firestore requieren una acción pendiente, identifica el paso y muestra por separado las comprobaciones ya hechas. Usa el chequeo de evento vacío para probar sin enviar mensajes.
