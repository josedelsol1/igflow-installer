// src/main/config/env-config.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './config-store';
import { loadConfigFromEnv } from './env-config';

describe('loadConfigFromEnv', () => {
  it('env vacío devuelve defaults y accounts vacío', () => {
    const config = loadConfigFromEnv({});
    expect(config.accounts).toEqual([]);
    expect(config.metaGraphBaseUrl).toBe(DEFAULT_CONFIG.metaGraphBaseUrl);
    expect(config.aiModel).toBe(DEFAULT_CONFIG.aiModel);
    expect(config.serverPort).toBe(DEFAULT_CONFIG.serverPort);
    expect(config.aiSystemPrompt).toBe(DEFAULT_CONFIG.aiSystemPrompt);
  });

  it('parsea IGFLOW_ACCOUNTS con una cuenta mínima', () => {
    const config = loadConfigFromEnv({
      IGFLOW_ACCOUNTS: '[{"igAccountId":"1","accessToken":"t"}]'
    });
    expect(config.accounts).toHaveLength(1);
    expect(config.accounts[0]).toEqual({
      igAccountId: '1',
      name: '1',
      accessToken: 't',
      systemPrompt: ''
    });
  });

  it('IGFLOW_ACCOUNTS no-JSON lanza error de JSON inválido', () => {
    expect(() => loadConfigFromEnv({ IGFLOW_ACCOUNTS: 'no-json' })).toThrow(/JSON válido/);
  });

  it('IGFLOW_ACCOUNTS no-array lanza error de array', () => {
    expect(() => loadConfigFromEnv({ IGFLOW_ACCOUNTS: '{}' })).toThrow(/array JSON/);
  });

  it('IGFLOW_ACCOUNTS sin igAccountId lanza error', () => {
    expect(() => loadConfigFromEnv({ IGFLOW_ACCOUNTS: '[{"name":"x"}]' })).toThrow(
      /igAccountId faltante/
    );
  });

  it('PORT define serverPort', () => {
    const config = loadConfigFromEnv({ PORT: '4000' });
    expect(config.serverPort).toBe(4000);
  });

  it('WA_GRAPH_BASE_URL seteado se respeta', () => {
    const config = loadConfigFromEnv({ WA_GRAPH_BASE_URL: 'https://graph.facebook.com/v99.0' });
    expect(config.waGraphBaseUrl).toBe('https://graph.facebook.com/v99.0');
  });

  it('WA_GRAPH_BASE_URL ausente usa default graph.facebook.com/v23.0', () => {
    const config = loadConfigFromEnv({});
    expect(config.waGraphBaseUrl).toBe(DEFAULT_CONFIG.waGraphBaseUrl);
    expect(config.waGraphBaseUrl).toBe('https://graph.facebook.com/v23.0');
  });

  it('cuenta con channel "whatsapp" se parsea', () => {
    const config = loadConfigFromEnv({
      IGFLOW_ACCOUNTS: '[{"igAccountId":"pn-123","accessToken":"t","channel":"whatsapp"}]'
    });
    expect(config.accounts[0]).toEqual({
      igAccountId: 'pn-123',
      name: 'pn-123',
      accessToken: 't',
      systemPrompt: '',
      channel: 'whatsapp'
    });
  });

  it('cuenta con channel inválido lanza error', () => {
    expect(() =>
      loadConfigFromEnv({
        IGFLOW_ACCOUNTS: '[{"igAccountId":"1","accessToken":"t","channel":"telegram"}]'
      })
    ).toThrow(/channel inválido/);
  });

  it('AI_PROVIDER=groq se respeta', () => {
    const config = loadConfigFromEnv({ AI_PROVIDER: 'groq' });
    expect(config.aiProvider).toBe('groq');
  });

  it('AI_PROVIDER=openai se respeta', () => {
    const config = loadConfigFromEnv({ AI_PROVIDER: 'openai' });
    expect(config.aiProvider).toBe('openai');
  });

  it('AI_PROVIDER inválido usa default groq', () => {
    const config = loadConfigFromEnv({ AI_PROVIDER: 'basura' });
    expect(config.aiProvider).toBe(DEFAULT_CONFIG.aiProvider);
    expect(config.aiProvider).toBe('groq');
  });

  it('AI_PROVIDER ausente usa default groq', () => {
    const config = loadConfigFromEnv({});
    expect(config.aiProvider).toBe('groq');
  });

  it('GROQ_API_KEY/GROQ_MODEL seteados se respetan', () => {
    const config = loadConfigFromEnv({ GROQ_API_KEY: 'gsk_x', GROQ_MODEL: 'llama-3.1-8b-instant' });
    expect(config.groqApiKey).toBe('gsk_x');
    expect(config.groqModel).toBe('llama-3.1-8b-instant');
  });

  it('GROQ_API_KEY/GROQ_MODEL ausentes usan default', () => {
    const config = loadConfigFromEnv({});
    expect(config.groqApiKey).toBe('');
    expect(config.groqModel).toBe(DEFAULT_CONFIG.groqModel);
  });
});
