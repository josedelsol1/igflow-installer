// src/main/meta/send-whatsapp.ts
import type { SendResult } from './send-message';

export type WhatsAppSendOptions = {
  waGraphBaseUrl: string;
  accessToken: string;
  phoneNumberId: string;
};

export async function sendWhatsAppText(
  opts: WhatsAppSendOptions,
  to: string,
  text: string
): Promise<SendResult> {
  try {
    const res = await fetch(`${opts.waGraphBaseUrl}/${opts.phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.accessToken}`
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: text }
      })
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `WhatsApp API ${res.status}: ${body}` };
    }
    let messageId: string | null = null;
    try {
      const json = (await res.json()) as { messages?: Array<{ id?: string }> };
      messageId = json.messages?.[0]?.id ?? null;
    } catch {
      messageId = null;
    }
    return { ok: true, messageId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
