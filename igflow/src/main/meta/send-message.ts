import type { Recipient } from '../rules/engine';

export type SendResult = { ok: true; messageId: string | null } | { ok: false; error: string };

export type GraphApiOptions = { graphBaseUrl: string; accessToken: string };

export async function sendTextMessage(
  opts: GraphApiOptions,
  recipient: Recipient,
  text: string
): Promise<SendResult> {
  try {
    const res = await fetch(`${opts.graphBaseUrl}/me/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.accessToken}`
      },
      body: JSON.stringify({ recipient, message: { text } })
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `Graph API ${res.status}: ${body}` };
    }
    let messageId: string | null = null;
    try {
      const body = (await res.json()) as { message_id?: string };
      messageId = body.message_id ?? null;
    } catch {
      messageId = null;
    }
    return { ok: true, messageId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
