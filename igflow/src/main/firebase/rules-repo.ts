import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { ContactUpsert } from '../automation';
import type { Rule } from '../rules/engine';

export async function loadActiveRules(db: Firestore, igAccountId: string): Promise<Rule[]> {
  const snap = await db.collection('rules').where('active', '==', true).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Rule, 'id'>) }))
    .filter((r) => !r.igAccountId || r.igAccountId === igAccountId);
}
// Porqué filtrar en memoria y no where compuesto: evita exigir índice compuesto en Firestore
// para un volumen personal; y una regla sin igAccountId aplica a todas las cuentas.

export async function wasProcessedInFirestore(db: Firestore, key: string): Promise<boolean> {
  return (await db.collection('processed').doc(key).get()).exists;
}

export async function markProcessedInFirestore(db: Firestore, key: string): Promise<void> {
  await db.collection('processed').doc(key).set({ at: FieldValue.serverTimestamp() });
}

export async function upsertContactInFirestore(
  db: Firestore,
  contact: ContactUpsert
): Promise<void> {
  await db
    .collection('contacts')
    .doc(`${contact.igAccountId}_${contact.userId}`)
    .set(
      {
        igAccountId: contact.igAccountId,
        userId: contact.userId,
        ...(contact.username !== undefined ? { username: contact.username } : {}),
        lastIncomingAt: contact.lastIncomingAt,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
}
