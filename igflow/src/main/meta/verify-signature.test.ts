// src/lib/meta/verify-signature.test.ts
import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';
import { verifyMetaSignature } from './verify-signature';

const SECRET = 'test-secret';
const BODY = '{"object":"instagram","entry":[]}';
const sign = (body: string, secret: string) =>
  'sha256=' + createHmac('sha256', secret).update(body, 'utf8').digest('hex');

describe('verifyMetaSignature', () => {
  it('acepta una firma válida', () => {
    expect(verifyMetaSignature(BODY, sign(BODY, SECRET), SECRET)).toBe(true);
  });

  it('rechaza firma calculada con otro secret', () => {
    expect(verifyMetaSignature(BODY, sign(BODY, 'otro'), SECRET)).toBe(false);
  });

  it('rechaza si el body fue alterado', () => {
    expect(verifyMetaSignature(BODY + 'x', sign(BODY, SECRET), SECRET)).toBe(false);
  });

  it('rechaza header null', () => {
    expect(verifyMetaSignature(BODY, null, SECRET)).toBe(false);
  });

  it('rechaza header sin prefijo sha256=', () => {
    const raw = createHmac('sha256', SECRET).update(BODY, 'utf8').digest('hex');
    expect(verifyMetaSignature(BODY, raw, SECRET)).toBe(false);
  });

  it('rechaza firma de largo incorrecto sin lanzar excepción', () => {
    expect(verifyMetaSignature(BODY, 'sha256=abc123', SECRET)).toBe(false);
  });
});
