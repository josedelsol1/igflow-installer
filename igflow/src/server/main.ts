// src/server/main.ts
// Entrypoint headless: arranca sin Electron para correr en un VPS (Docker + Caddy).
// Regla dura: este archivo NO puede importar `electron` ni `../main/index`.
import { loadConfigFromEnv } from '../main/config/env-config';
import { initFirestore } from '../main/firebase/admin';
import { createRuntime } from '../main/runtime';
import type { LogEntry } from '../shared/log-entry';

async function main(): Promise<void> {
  const config = loadConfigFromEnv();

  const missing: string[] = [];
  if (!config.metaAppSecret) missing.push('META_APP_SECRET');
  if (!config.metaVerifyToken) missing.push('META_VERIFY_TOKEN');
  if (config.accounts.length === 0 && !config.firebaseProjectId)
    missing.push('FIREBASE_PROJECT_ID o IGFLOW_ACCOUNTS');
  if (!Number.isInteger(config.serverPort) || config.serverPort < 1 || config.serverPort > 65535)
    missing.push('PORT válido (1–65535)');
  if (missing.length) {
    console.error('Faltan variables obligatorias: ' + missing.join(', '));
    process.exit(1);
  }

  const emitLog = (e: LogEntry): void =>
    console.log(`[${e.at}] ${e.kind}${e.kind === 'server' ? `: ${e.summary}` : ''}`);

  const db = await initFirestore(config, Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS));
  if (config.firebaseProjectId && !db) throw new Error('Faltan las credenciales de Firestore');
  if (!db)
    console.warn('AVISO: Firestore no configurado — eventos solo en consola, sin persistencia.');

  const host = process.env.HOST || '127.0.0.1';
  const { server } = await createRuntime(
    config,
    db,
    { emitLog, broadcastDataChanged: () => {} },
    host
  );
  emitLog({
    at: new Date().toISOString(),
    kind: 'server',
    summary: `igflow headless escuchando en ${host}:${config.serverPort}/api/meta/webhook`
  });

  const shutdown = (sig: string): void => {
    emitLog({ at: new Date().toISOString(), kind: 'server', summary: `Señal ${sig}: cerrando...` });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fallo al iniciar IGFLOW:', err instanceof Error ? err.name : 'Error');
  process.exit(1);
});
