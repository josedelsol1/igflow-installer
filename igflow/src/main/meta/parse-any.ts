// src/main/meta/parse-any.ts
import { parseWebhookPayload, type NormalizedEvent } from './parse-webhook';
import { parseWhatsAppPayload } from './parse-whatsapp';

export function parseAnyWebhookPayload(payload: unknown): NormalizedEvent[] {
  const object = (payload as { object?: string })?.object;
  if (object === 'whatsapp_business_account') return parseWhatsAppPayload(payload);
  return parseWebhookPayload(payload);
}
