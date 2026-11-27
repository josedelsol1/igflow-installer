// src/main/meta/parse-whatsapp.ts
import type { MessageEvent, NormalizedEvent, UnknownEvent } from './parse-webhook';

type WaMessage = {
  from?: string;
  id?: string;
  timestamp?: string | number;
  type?: string;
  text?: { body?: string };
};

type WaValue = {
  metadata?: { phone_number_id?: string };
  contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
  messages?: WaMessage[];
  statuses?: unknown[];
};

type WaEntry = {
  id?: string; // WABA id — NO es el id de ruteo
  changes?: Array<{ field?: string; value?: WaValue }>;
};

export function parseWhatsAppPayload(payload: unknown): NormalizedEvent[] {
  const entries = (payload as { entry?: WaEntry[] })?.entry;
  if (!Array.isArray(entries)) return [];

  const events: NormalizedEvent[] = [];
  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id ?? '';
      if (change.field !== 'messages' || !value || !Array.isArray(value.messages)) {
        events.push({
          type: 'unknown',
          igAccountId: phoneNumberId || (entry.id ?? '')
        } as UnknownEvent);
        continue;
      }
      for (const msg of value.messages) {
        const senderName = value.contacts?.find((c) => c.wa_id === msg.from)?.profile?.name;
        const event: MessageEvent = {
          type: 'message',
          channel: 'whatsapp',
          igAccountId: phoneNumberId,
          senderId: msg.from ?? '',
          recipientId: phoneNumberId,
          messageId: msg.id ?? '',
          text: msg.text?.body ?? null,
          isEcho: false,
          timestamp: Number(msg.timestamp ?? 0) * 1000,
          replyToStoryId: null,
          ...(senderName ? { senderName } : {})
        };
        events.push(event);
      }
    }
  }
  return events;
}
