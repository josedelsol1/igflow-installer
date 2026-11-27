import { type Firestore } from 'firebase-admin/firestore';
import type { Flow } from '../flows/types';

export async function loadActiveFlows(db: Firestore, igAccountId: string): Promise<Flow[]> {
  const snap = await db.collection('flows').where('active', '==', true).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Flow, 'id'>) }))
    .filter((f) => !f.igAccountId || f.igAccountId === igAccountId);
}
// Mismo criterio que rules-repo: filtrar igAccountId en memoria evita índice compuesto,
// y un flujo sin igAccountId aplica a todas las cuentas.

export async function listFlows(db: Firestore): Promise<Flow[]> {
  const snap = await db.collection('flows').get();
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Flow, 'id'>) }));
}

export async function saveFlow(
  db: Firestore,
  flow: Omit<Flow, 'id'> & { id?: string }
): Promise<{ id: string }> {
  const { id, ...data } = flow;
  if (id) {
    await db.collection('flows').doc(id).set(data);
    return { id };
  }
  const ref = await db.collection('flows').add(data);
  return { id: ref.id };
}

export async function deleteFlow(db: Firestore, id: string): Promise<void> {
  await db.collection('flows').doc(id).delete();
}
