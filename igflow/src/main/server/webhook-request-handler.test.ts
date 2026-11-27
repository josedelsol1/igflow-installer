// src/main/server/webhook-request-handler.test.ts
import { createHmac } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import type { NormalizedEvent } from '../meta/parse-webhook';
import {
  handleWebhookRequest,
  type MinimalReq,
  type MinimalRes,
  type WebhookHandlerDeps
} from './webhook-request-handler';

const SECRET = 'test-secret';
const VERIFY_TOKEN = 'verify-me';

const sign = (body: string) =>
  'sha256=' + createHmac('sha256', SECRET).update(body, 'utf8').digest('hex');

const messagePayload = {
  object: 'instagram',
  entry: [
    {
      id: '178414',
      time: 1,
      messaging: [
        {
          sender: { id: '1111' },
          recipient: { id: '2222' },
          timestamp: 1,
          message: { mid: 'm1', text: 'hola' }
        }
      ]
    }
  ]
};

function fakeRes(): MinimalRes & { statusCode: number | null; body: string | null } {
  const res: MinimalRes & { statusCode: number | null; body: string | null } = {
    statusCode: null,
    body: null,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    send(body: string) {
      res.body = body;
    }
  };
  return res;
}

function baseDeps(handleEvent: WebhookHandlerDeps['handleEvent']): WebhookHandlerDeps {
  return {
    config: { metaVerifyToken: VERIFY_TOKEN, metaAppSecret: SECRET },
    handleEvent,
    onLog: vi.fn()
  };
}

describe('handleWebhookRequest — GET (challenge)', () => {
  it('responde 200 con el challenge cuando el verify_token es correcto', async () => {
    const req: MinimalReq = {
      method: 'GET',
      query: {
        'hub.mode': 'subscribe',
        'hub.verify_token': VERIFY_TOKEN,
        'hub.challenge': '12345'
      },
      header: () => undefined
    };
    const res = fakeRes();
    const handleEvent = vi.fn();
    await handleWebhookRequest(req, res, baseDeps(handleEvent));
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('12345');
    expect(handleEvent).not.toHaveBeenCalled();
  });

  it('responde 403 cuando el verify_token es incorrecto', async () => {
    const req: MinimalReq = {
      method: 'GET',
      query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'malo', 'hub.challenge': '12345' },
      header: () => undefined
    };
    const res = fakeRes();
    const handleEvent = vi.fn();
    await handleWebhookRequest(req, res, baseDeps(handleEvent));
    expect(res.statusCode).toBe(403);
    expect(res.body).toBe('Forbidden');
    expect(handleEvent).not.toHaveBeenCalled();
  });
});

describe('handleWebhookRequest — POST', () => {
  it('401 con firma inválida y no llama handleEvent', async () => {
    const body = JSON.stringify(messagePayload);
    const req: MinimalReq = {
      method: 'POST',
      rawBody: Buffer.from(body, 'utf8'),
      query: {},
      header: (name) => (name === 'x-hub-signature-256' ? 'sha256=mala' : undefined)
    };
    const res = fakeRes();
    const handleEvent = vi.fn();
    await handleWebhookRequest(req, res, baseDeps(handleEvent));
    expect(res.statusCode).toBe(401);
    expect(res.body).toBe('Invalid signature');
    expect(handleEvent).not.toHaveBeenCalled();
  });

  it('200 con firma válida y despacha el evento normalizado a handleEvent (espera antes de responder)', async () => {
    const body = JSON.stringify(messagePayload);
    const req: MinimalReq = {
      method: 'POST',
      rawBody: Buffer.from(body, 'utf8'),
      query: {},
      header: (name) => (name === 'x-hub-signature-256' ? sign(body) : undefined)
    };
    const res = fakeRes();
    const received: NormalizedEvent[] = [];
    const handleEvent = vi.fn(async (event: NormalizedEvent) => {
      received.push(event);
    });
    await handleWebhookRequest(req, res, baseDeps(handleEvent));
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('EVENT_RECEIVED');
    expect(handleEvent).toHaveBeenCalledTimes(1);
    expect(received[0]).toMatchObject({ type: 'message', senderId: '1111', text: 'hola' });
  });

  it('firma válida con JSON corrupto: 200 sin llamar handleEvent', async () => {
    const body = '{corrupto';
    const req: MinimalReq = {
      method: 'POST',
      rawBody: Buffer.from(body, 'utf8'),
      query: {},
      header: (name) => (name === 'x-hub-signature-256' ? sign(body) : undefined)
    };
    const res = fakeRes();
    const handleEvent = vi.fn();
    await handleWebhookRequest(req, res, baseDeps(handleEvent));
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('EVENT_RECEIVED');
    expect(handleEvent).not.toHaveBeenCalled();
  });

  it('si handleEvent lanza: igual responde 200 (el error se loguea)', async () => {
    const body = JSON.stringify(messagePayload);
    const req: MinimalReq = {
      method: 'POST',
      rawBody: Buffer.from(body, 'utf8'),
      query: {},
      header: (name) => (name === 'x-hub-signature-256' ? sign(body) : undefined)
    };
    const res = fakeRes();
    const handleEvent = vi.fn().mockRejectedValue(new Error('boom'));
    const onLog = vi.fn();
    await handleWebhookRequest(req, res, {
      config: { metaVerifyToken: VERIFY_TOKEN, metaAppSecret: SECRET },
      handleEvent,
      onLog
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('EVENT_RECEIVED');
    expect(handleEvent).toHaveBeenCalledTimes(1);
    expect(onLog).toHaveBeenCalledWith(expect.stringContaining('handler_error'));
  });
});
