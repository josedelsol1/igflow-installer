import { describe, expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { _resetAccountsCache, getAccountsCached } from './accounts-repo';
import type { IgAccount } from '../config/config-store';

const fakeDb = {} as Firestore;

const account: IgAccount = {
  igAccountId: '178414',
  name: 'IG',
  accessToken: 'tok',
  systemPrompt: ''
};

describe('getAccountsCached', () => {
  it('primera llamada llama al loader; segunda dentro del TTL no vuelve a llamar', async () => {
    _resetAccountsCache();
    let calls = 0;
    const loader = async (): Promise<IgAccount[]> => {
      calls++;
      return [account];
    };
    const now = 1000;

    const first = await getAccountsCached(fakeDb, 30_000, () => now, loader);
    const second = await getAccountsCached(fakeDb, 30_000, () => now, loader);

    expect(first).toEqual([account]);
    expect(second).toEqual([account]);
    expect(calls).toBe(1);
  });

  it('pasado el TTL vuelve a llamar al loader', async () => {
    _resetAccountsCache();
    let calls = 0;
    const loader = async (): Promise<IgAccount[]> => {
      calls++;
      return [account];
    };
    let now = 1000;

    await getAccountsCached(fakeDb, 30_000, () => now, loader);
    now += 30_001;
    await getAccountsCached(fakeDb, 30_000, () => now, loader);

    expect(calls).toBe(2);
  });

  it('_resetAccountsCache() fuerza recarga dentro del TTL', async () => {
    _resetAccountsCache();
    let calls = 0;
    const loader = async (): Promise<IgAccount[]> => {
      calls++;
      return [account];
    };
    const now = 1000;

    await getAccountsCached(fakeDb, 30_000, () => now, loader);
    _resetAccountsCache();
    await getAccountsCached(fakeDb, 30_000, () => now, loader);

    expect(calls).toBe(2);
  });
});
