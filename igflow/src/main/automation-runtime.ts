// src/main/automation-runtime.ts
// Construye el automation con sus deps resueltas contra `db`/`config`, sin levantar server ni
// importar Express: lo reusan Electron/headless (vía runtime.ts) y la Firebase Function.
import type { Firestore } from 'firebase-admin/firestore';
import { resolveAccount, type AppConfig, type IgAccount } from './config/config-store';
import { createAutomation } from './automation';
import { getAccountsCached } from './firebase/accounts-repo';
import { sendForAccount } from './meta/send-for-account';
import { logEventToFirestore } from './log/events-log';
import { createEngine } from './ai/engine-factory';
import { createAiResponder } from './ai/responder';
import {
  loadActiveRules,
  markProcessedInFirestore,
  upsertContactInFirestore,
  wasProcessedInFirestore
} from './firebase/rules-repo';
import {
  getConversationFlowStateInFirestore,
  getConversationStatusInFirestore,
  listMessagesInFirestore,
  recordMessageInFirestore,
  updateConversationInFirestore
} from './firebase/conversations-repo';
import { loadActiveFlows } from './firebase/flows-repo';
import type { LogEntry } from '../shared/log-entry';
import type { DataChangedScope } from '../shared/dtos';

export type RuntimeHooks = {
  emitLog: (entry: LogEntry) => void;
  broadcastDataChanged: (scope: DataChangedScope) => void;
};

export type ConfiguredAutomation = { automation: ReturnType<typeof createAutomation> };

/** Construye el automation (sin levantar server). Reusable por Electron/headless y por la Function. */
export function createConfiguredAutomation(
  config: AppConfig,
  db: Firestore | null,
  hooks: RuntimeHooks
): ConfiguredAutomation {
  // dedupe en memoria cuando no hay Firestore: se pierde al reiniciar el proceso (aceptado)
  const processedInMemory = new Set<string>();
  // Firestore como fuente de verdad de cuentas si hay al menos una; si no, cae a config.accounts
  // (compatibilidad: Electron/headless siguen andando igual hasta que se pueble Firestore).
  const accountsFor = async (): Promise<IgAccount[]> => {
    if (db) {
      const fs = await getAccountsCached(db);
      if (fs.length) return fs;
    }
    return config.accounts;
  };
  const automation = createAutomation({
    loadRules: (igAccountId) => (db ? loadActiveRules(db, igAccountId) : Promise.resolve([])),
    sendMessage: async (igAccountId, recipient, text) =>
      sendForAccount(await accountsFor(), config, igAccountId, recipient, text),
    persistEvent: async (event, extra) => {
      if (db) await logEventToFirestore(db, event, extra);
    },
    wasProcessed: (key) =>
      db ? wasProcessedInFirestore(db, key) : Promise.resolve(processedInMemory.has(key)),
    markProcessed: (key) => {
      if (db) return markProcessedInFirestore(db, key);
      processedInMemory.add(key);
      return Promise.resolve();
    },
    upsertContact: (contact) => (db ? upsertContactInFirestore(db, contact) : Promise.resolve()),
    getConversationStatus: (igAccountId, userId) =>
      db ? getConversationStatusInFirestore(db, igAccountId, userId) : Promise.resolve('bot'),
    recordMessage: async (msg) => {
      if (!db) return;
      await recordMessageInFirestore(db, msg);
      hooks.broadcastDataChanged('conversations');
    },
    loadHistory: (igAccountId, userId) =>
      db ? listMessagesInFirestore(db, `${igAccountId}_${userId}`) : Promise.resolve([]),
    aiReply: async (igAccountId, history) => {
      const acct = resolveAccount(await accountsFor(), igAccountId);
      const systemPrompt = acct?.systemPrompt?.trim() ? acct.systemPrompt : config.aiSystemPrompt;
      const engine = createEngine(config);
      return createAiResponder({ systemPrompt, engine })(history);
    },
    updateConversation: async (igAccountId, userId, patch) => {
      if (!db) return;
      await updateConversationInFirestore(db, `${igAccountId}_${userId}`, patch);
      hooks.broadcastDataChanged('conversations');
    },
    emitLog: hooks.emitLog,
    loadFlows: (igAccountId) => (db ? loadActiveFlows(db, igAccountId) : Promise.resolve([])),
    getFlowState: (igAccountId, userId) =>
      db
        ? getConversationFlowStateInFirestore(db, igAccountId, userId)
        : Promise.resolve({ activeFlowId: null, currentNodeId: null })
  });
  return { automation };
}
