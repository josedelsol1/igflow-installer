// src/main/runtime.ts
import type { Server } from 'http';
import type { Firestore } from 'firebase-admin/firestore';
import type { AppConfig } from './config/config-store';
import { startWebhookServer } from './server/webhook-server';
import { createConfiguredAutomation, type RuntimeHooks } from './automation-runtime';

export type { RuntimeHooks } from './automation-runtime';
export type Runtime = { server: Server };

/**
 * Arma el automation con sus deps resueltas contra `db`/`config` y levanta el webhook server.
 * `host` = '127.0.0.1' para Electron (default), '0.0.0.0' para el headless en Docker.
 */
export async function createRuntime(
  config: AppConfig,
  db: Firestore | null,
  hooks: RuntimeHooks,
  host?: string
): Promise<Runtime> {
  const { automation } = createConfiguredAutomation(config, db, hooks);
  const server = await startWebhookServer(
    {
      getVerifyToken: () => config.metaVerifyToken,
      getAppSecret: () => config.metaAppSecret,
      onEvent: (event) => automation.handleEvent(event),
      onRejected: (reason) =>
        hooks.emitLog({
          at: new Date().toISOString(),
          kind: 'error',
          summary: `Request rechazado: ${reason}`
        })
    },
    config.serverPort,
    host
  );
  return { server };
}
