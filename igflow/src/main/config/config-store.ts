// src/main/config/config-store.ts
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';

export type IgAccount = {
  igAccountId: string;
  name: string; // etiqueta legible para la UI
  accessToken: string; // token de esa cuenta IG
  systemPrompt: string; // prompt de IA por cuenta; '' → usa aiSystemPrompt global
  channel?: 'instagram' | 'whatsapp'; // ausente = 'instagram'
};

export type AppConfig = {
  metaAppSecret: string;
  metaVerifyToken: string;
  metaGraphBaseUrl: string;
  waGraphBaseUrl: string;
  accounts: IgAccount[];
  firebaseProjectId: string;
  firebaseClientEmail: string;
  firebasePrivateKey: string;
  serverPort: number;
  openaiApiKey: string;
  aiModel: string;
  aiSystemPrompt: string;
  aiProvider: 'openai' | 'groq';
  groqApiKey: string;
  groqModel: string;
};

export const DEFAULT_CONFIG: AppConfig = {
  metaAppSecret: '',
  metaVerifyToken: '',
  metaGraphBaseUrl: 'https://graph.instagram.com/v23.0',
  waGraphBaseUrl: 'https://graph.facebook.com/v23.0',
  accounts: [],
  firebaseProjectId: '',
  firebaseClientEmail: '',
  firebasePrivateKey: '',
  serverPort: 3737,
  openaiApiKey: '',
  aiModel: 'gpt-4o-mini',
  aiSystemPrompt:
    'Eres el asistente de ventas de un negocio en Instagram. Responde en español, breve y cordial. Si el cliente quiere hablar con una persona, pide algo fuera de tu alcance, o muestra intención de compra concreta, deriva a un humano.',
  aiProvider: 'groq',
  groqApiKey: '',
  groqModel: 'llama-3.3-70b-versatile'
};

export function resolveAccount(accounts: IgAccount[], igAccountId: string): IgAccount | null {
  return accounts.find((a) => a.igAccountId === igAccountId) ?? null;
}

export class ConfigStore {
  constructor(private readonly filePath: string) {}

  load(): AppConfig {
    if (!existsSync(this.filePath)) return { ...DEFAULT_CONFIG };
    const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<AppConfig>;
    return { ...DEFAULT_CONFIG, ...raw };
  }

  save(config: AppConfig): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    if (existsSync(this.filePath) && process.platform !== 'win32') chmodSync(this.filePath, 0o600);
    writeFileSync(this.filePath, JSON.stringify(config, null, 2), {
      encoding: 'utf8',
      mode: 0o600
    });
  }
}
