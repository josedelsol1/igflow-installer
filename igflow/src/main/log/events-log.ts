import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { NormalizedEvent } from '../meta/parse-webhook';

export async function logEventToFirestore(
  db: Firestore,
  event: NormalizedEvent,
  extra?: { action?: string; error?: string }
): Promise<void> {
  await db
    .collection('events_log')
    .add({ ...event, ...extra, receivedAt: FieldValue.serverTimestamp() });
}
