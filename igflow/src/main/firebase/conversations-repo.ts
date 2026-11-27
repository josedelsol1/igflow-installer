import { type Firestore } from 'firebase-admin/firestore';
import type { ChatMessageDto, ConversationDto, LeadStatus } from '../../shared/dtos';
import type { RecordMessageInput } from '../automation';

const convId = (igAccountId: string, userId: string): string => `${igAccountId}_${userId}`;

export async function recordMessageInFirestore(
  db: Firestore,
  msg: RecordMessageInput
): Promise<void> {
  const id = convId(msg.igAccountId, msg.userId);
  const convRef = db.collection('conversations').doc(id);
  const existing = await convRef.get();
  await convRef.set(
    {
      igAccountId: msg.igAccountId,
      userId: msg.userId,
      ...(msg.username !== undefined ? { username: msg.username } : {}),
      lastMessageAt: msg.at,
      lastMessageText: msg.text,
      ...(existing.exists ? {} : { status: 'bot' as const })
    },
    { merge: true }
  );
  await convRef.collection('messages').doc(msg.mid).set({
    direction: msg.direction,
    text: msg.text,
    at: msg.at
  });
}

export async function getConversationStatusInFirestore(
  db: Firestore,
  igAccountId: string,
  userId: string
): Promise<'bot' | 'ai' | 'human'> {
  const snap = await db.collection('conversations').doc(convId(igAccountId, userId)).get();
  const data = snap.data();
  return data?.status === 'ai' ? 'ai' : data?.status === 'human' ? 'human' : 'bot';
}

export async function listConversationsInFirestore(db: Firestore): Promise<ConversationDto[]> {
  const snap = await db
    .collection('conversations')
    .orderBy('lastMessageAt', 'desc')
    .limit(50)
    .get();
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      igAccountId: data.igAccountId,
      userId: data.userId,
      username: data.username,
      lastMessageAt: data.lastMessageAt,
      lastMessageText: data.lastMessageText,
      status: data.status === 'ai' ? 'ai' : data.status === 'human' ? 'human' : 'bot',
      ...(data.lead !== undefined ? { lead: data.lead } : {})
    } satisfies ConversationDto;
  });
}

export async function listMessagesInFirestore(
  db: Firestore,
  conversationId: string
): Promise<ChatMessageDto[]> {
  const snap = await db
    .collection('conversations')
    .doc(conversationId)
    .collection('messages')
    .orderBy('at', 'asc')
    .limitToLast(100)
    .get();
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      direction: data.direction,
      text: data.text,
      at: data.at
    } satisfies ChatMessageDto;
  });
}

export async function updateConversationInFirestore(
  db: Firestore,
  conversationId: string,
  patch: {
    status?: 'bot' | 'ai' | 'human';
    lead?: LeadStatus;
    activeFlowId?: string | null;
    currentNodeId?: string | null;
  }
): Promise<void> {
  await db
    .collection('conversations')
    .doc(conversationId)
    .set({ ...patch, updatedAt: Date.now() }, { merge: true });
}

export async function getConversationFlowStateInFirestore(
  db: Firestore,
  igAccountId: string,
  userId: string
): Promise<{ activeFlowId: string | null; currentNodeId: string | null }> {
  const snap = await db.collection('conversations').doc(convId(igAccountId, userId)).get();
  const data = snap.data();
  return {
    activeFlowId: data?.activeFlowId ?? null,
    currentNodeId: data?.currentNodeId ?? null
  };
}
