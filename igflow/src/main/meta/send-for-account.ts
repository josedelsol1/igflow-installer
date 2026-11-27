// src/main/meta/send-for-account.ts
import { resolveAccount, type AppConfig, type IgAccount } from '../config/config-store';
import { sendTextMessage, type SendResult } from './send-message';
import { sendWhatsAppText } from './send-whatsapp';
import type { Recipient } from '../rules/engine';

export function sendForAccount(
  accounts: IgAccount[],
  config: AppConfig,
  igAccountId: string,
  recipient: Recipient,
  text: string
): Promise<SendResult> {
  const acct = resolveAccount(accounts, igAccountId);
  if (!acct) {
    return Promise.resolve({ ok: false as const, error: `Cuenta ${igAccountId} no configurada` });
  }
  if (acct.channel === 'whatsapp') {
    if (!('id' in recipient)) {
      return Promise.resolve({
        ok: false as const,
        error: 'private reply no soportado en WhatsApp'
      });
    }
    return sendWhatsAppText(
      {
        waGraphBaseUrl: config.waGraphBaseUrl,
        accessToken: acct.accessToken,
        phoneNumberId: acct.igAccountId
      },
      recipient.id,
      text
    );
  }
  return sendTextMessage(
    { graphBaseUrl: config.metaGraphBaseUrl, accessToken: acct.accessToken },
    recipient,
    text
  );
}
