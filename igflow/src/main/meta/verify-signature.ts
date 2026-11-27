// src/lib/meta/verify-signature.ts
import { createHmac, timingSafeEqual } from 'crypto';

const PREFIX = 'sha256=';

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith(PREFIX)) return false;
  const received = signatureHeader.slice(PREFIX.length);
  const expected = createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  const receivedBuf = Buffer.from(received, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (receivedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(receivedBuf, expectedBuf);
}
