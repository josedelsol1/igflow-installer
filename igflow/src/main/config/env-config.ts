// src/main/config/env-config.ts
import { DEFAULT_CONFIG, type AppConfig, type IgAccount } from './config-store';

export function loadConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    metaAppSecret: env.META_APP_SECRET ?? '',
    metaVerifyToken: env.META_VERIFY_TOKEN ?? '',
    metaGraphBaseUrl: env.META_GRAPH_BASE_URL ?? DEFAULT_CONFIG.metaGraphBaseUrl,
    waGraphBaseUrl: env.WA_GRAPH_BASE_URL ?? DEFAULT_CONFIG.waGraphBaseUrl,
    accounts: parseAccounts(env.IGFLOW_ACCOUNTS),
    firebaseProjectId: env.FIREBASE_PROJECT_ID ?? '',
    firebaseClientEmail: env.FIREBASE_CLIENT_EMAIL ?? '',
    firebasePrivateKey: env.FIREBASE_PRIVATE_KEY ?? '',
    serverPort: env.PORT ? Number(env.PORT) : DEFAULT_CONFIG.serverPort,
    openaiApiKey: env.OPENAI_API_KEY ?? '',
    aiModel: env.AI_MODEL ?? DEFAULT_CONFIG.aiModel,
    aiSystemPrompt: env.AI_SYSTEM_PROMPT ?? DEFAULT_CONFIG.aiSystemPrompt,
    aiProvider:
      env.AI_PROVIDER === 'openai' || env.AI_PROVIDER === 'groq'
        ? env.AI_PROVIDER
        : DEFAULT_CONFIG.aiProvider,
    groqApiKey: env.GROQ_API_KEY ?? '',
    groqModel: env.GROQ_MODEL ?? DEFAULT_CONFIG.groqModel
  };
}

function parseAccounts(raw?: string): IgAccount[] {
  if (!raw || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('IGFLOW_ACCOUNTS no es JSON válido');
  }
  if (!Array.isArray(parsed)) throw new Error('IGFLOW_ACCOUNTS debe ser un array JSON');
  return parsed.map((a, i) => {
    const o = (a ?? {}) as Record<string, unknown>;
    if (typeof o.igAccountId !== 'string' || !o.igAccountId)
      throw new Error(`IGFLOW_ACCOUNTS[${i}].igAccountId faltante`);
    if (typeof o.accessToken !== 'string' || !o.accessToken)
      throw new Error(`IGFLOW_ACCOUNTS[${i}].accessToken faltante`);
    if (o.channel !== undefined && o.channel !== 'instagram' && o.channel !== 'whatsapp')
      throw new Error(`IGFLOW_ACCOUNTS[${i}].channel inválido`);
    return {
      igAccountId: o.igAccountId,
      name: typeof o.name === 'string' && o.name ? o.name : o.igAccountId,
      accessToken: o.accessToken,
      systemPrompt: typeof o.systemPrompt === 'string' ? o.systemPrompt : '',
      ...(o.channel !== undefined ? { channel: o.channel } : {})
    };
  });
}
