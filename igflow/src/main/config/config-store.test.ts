// src/main/config/config-store.test.ts
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfigStore, DEFAULT_CONFIG, resolveAccount, type IgAccount } from './config-store';

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'igflow-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('ConfigStore', () => {
  it('devuelve defaults si el archivo no existe', () => {
    const store = new ConfigStore(join(dir, 'config.json'));
    expect(store.load()).toEqual(DEFAULT_CONFIG);
  });

  it('persiste y recarga la config', () => {
    const store = new ConfigStore(join(dir, 'config.json'));
    const config = { ...DEFAULT_CONFIG, metaAppSecret: 's3cr3t', serverPort: 4000 };
    store.save(config);
    expect(new ConfigStore(join(dir, 'config.json')).load()).toEqual(config);
  });

  it('completa con defaults campos faltantes en archivos antiguos', () => {
    const store = new ConfigStore(join(dir, 'config.json'));
    store.save({ ...DEFAULT_CONFIG, metaVerifyToken: 'tok' });
    // simula archivo viejo sin serverPort
    const raw = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
    delete raw.serverPort;
    writeFileSync(join(dir, 'config.json'), JSON.stringify(raw));
    expect(store.load().serverPort).toBe(DEFAULT_CONFIG.serverPort);
    expect(store.load().metaVerifyToken).toBe('tok');
  });

  it('crea el directorio si no existe', () => {
    const store = new ConfigStore(join(dir, 'sub', 'config.json'));
    store.save(DEFAULT_CONFIG);
    expect(store.load()).toEqual(DEFAULT_CONFIG);
  });
});

describe('resolveAccount', () => {
  const account: IgAccount = {
    igAccountId: '178414',
    name: 'IG',
    accessToken: 'tok',
    systemPrompt: ''
  };

  it('devuelve la cuenta cuando igAccountId matchea', () => {
    expect(resolveAccount([account], '178414')).toEqual(account);
  });

  it('devuelve null si no hay match', () => {
    expect(resolveAccount([account], 'nope')).toBeNull();
  });

  it('devuelve null con lista vacía', () => {
    expect(resolveAccount([], '178414')).toBeNull();
  });
});
