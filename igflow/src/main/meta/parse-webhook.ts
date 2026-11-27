// src/lib/meta/parse-webhook.ts

export type MessageEvent = {
  type: 'message';
  channel: 'instagram' | 'whatsapp';
  igAccountId: string;
  senderId: string;
  recipientId: string;
  messageId: string;
  text: string | null;
  isEcho: boolean;
  timestamp: number;
  replyToStoryId: string | null;
  senderName?: string;
};

export type CommentEvent = {
  type: 'comment';
  igAccountId: string;
  commentId: string;
  mediaId: string;
  fromId: string;
  fromUsername: string;
  text: string;
  timestamp: number; // entry.time * 1000 (entry.time viene en segundos)
};

export type UnknownEvent = {
  type: 'unknown';
  igAccountId: string;
};

export type NormalizedEvent = MessageEvent | CommentEvent | UnknownEvent;

type RawMessaging = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    reply_to?: { story?: { id?: string } };
  };
};

type RawChange = {
  field?: string;
  value?: {
    id?: string;
    from?: { id?: string; username?: string };
    text?: string;
    media?: { id?: string };
  };
};

type RawEntry = {
  id?: string;
  time?: number;
  messaging?: RawMessaging[];
  changes?: RawChange[];
};

export function parseWebhookPayload(payload: unknown): NormalizedEvent[] {
  const entries = (payload as { entry?: RawEntry[] })?.entry;
  if (!Array.isArray(entries)) return [];

  const events: NormalizedEvent[] = [];
  for (const entry of entries) {
    const igAccountId = entry.id ?? '';
    const messaging = entry.messaging;
    const changes = entry.changes;

    if (Array.isArray(messaging)) {
      for (const item of messaging) {
        if (!item.message) {
          events.push({ type: 'unknown', igAccountId });
          continue;
        }
        events.push({
          type: 'message',
          channel: 'instagram',
          igAccountId,
          senderId: item.sender?.id ?? '',
          recipientId: item.recipient?.id ?? '',
          messageId: item.message.mid ?? '',
          text: item.message.text ?? null,
          isEcho: item.message.is_echo === true,
          timestamp: item.timestamp ?? 0,
          replyToStoryId: item.message.reply_to?.story?.id ?? null
        });
      }
      continue;
    }

    if (Array.isArray(changes)) {
      for (const change of changes) {
        if (change.field === 'comments' && change.value?.id) {
          events.push({
            type: 'comment',
            igAccountId,
            commentId: change.value.id,
            mediaId: change.value.media?.id ?? '',
            fromId: change.value.from?.id ?? '',
            fromUsername: change.value.from?.username ?? '',
            text: change.value.text ?? '',
            timestamp: (entry.time ?? 0) * 1000
          });
        } else {
          events.push({ type: 'unknown', igAccountId });
        }
      }
      continue;
    }

    events.push({ type: 'unknown', igAccountId });
  }
  return events;
}
