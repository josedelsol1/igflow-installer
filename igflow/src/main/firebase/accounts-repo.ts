import type { Firestore } from 'firebase-admin/firestore';
import type { IgAccount } from '../config/config-store';

export async function loadAccounts(db: Firestore): Promise<IgAccount[]> {
  const snap = await db.collection('accounts').get();
  return snap.docs.map((d) => d.data() as IgAccount);
}

export async function saveAccount(db: Firestore, account: IgAccount): Promise<void> {
  await db.collection('accounts').doc(account.igAccountId).set(account);
}

export async function deleteAccount(db: Firestore, igAccountId: string): Promise<void> {
  await db.collection('accounts').doc(igAccountId).delete();
}

// --- cache con TTL, loader inyectable para test ---
type CacheState = { at: number; value: IgAccount[] } | null;
let cache: CacheState = null;

export function _resetAccountsCache(): void {
  cache = null;
}

export async function getAccountsCached(
  db: Firestore,
  ttlMs = 30_000,
  now: () => number = Date.now,
  loader: (db: Firestore) => Promise<IgAccount[]> = loadAccounts
): Promise<IgAccount[]> {
  const t = now();
  if (cache && t - cache.at < ttlMs) return cache.value;
  const value = await loader(db);
  cache = { at: t, value };
  return value;
}
