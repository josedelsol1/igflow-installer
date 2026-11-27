// src/main/server/webhook-server.test.ts
import { createHmac } from 'crypto';
import type { Server } from 'http';
import { AddressInfo } from 'net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedEvent } from '../meta/parse-webhook';
import { startWebhookServer, type WebhookHandlers } from './webhook-server';

const SECRET = 'test-secret';
const VERIFY_TOKEN = 'verify-me';

let server: Server;
let baseUrl: string;
let received: NormalizedEvent[];
let rejected: string[];

const handlers: WebhookHandlers = {
  getVerifyToken: () => VERIFY_TOKEN,
  getAppSecret: () => SECRET,
  onEvent: (event) => {
    received.push(event);
  },
  onRejected: (reason) => {
    rejected.push(reason);
  }
};

beforeEach(async () => {
  received = [];
  rejected = [];
  server = await startWebhookServer(handlers, 0);
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => new Promise<void>((done) => server.close(() => done())));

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

describe('GET /health', () => {
  it('responde 200 con status ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(typeof body.uptime).toBe('number');
  });
});

describe('GET /api/meta/webhook (challenge)', () => {
  it('responde el challenge con token correcto', async () => {
    const res = await fetch(
      `${baseUrl}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=12345`
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('12345');
  });

  it('403 con token incorrecto', async () => {
    const res = await fetch(
      `${baseUrl}/api/meta/webhook?hub.mode=subscribe&hub.verify_token=malo&hub.challenge=12345`
    );
    expect(res.status).toBe(403);
    expect(rejected).toContain('challenge_failed');
  });
});

describe('POST /api/meta/webhook', () => {
  it('401 con firma inválida y no despacha eventos', async () => {
    const body = JSON.stringify(messagePayload);
    const res = await fetch(`${baseUrl}/api/meta/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=mala' },
      body
    });
    expect(res.status).toBe(401);
    expect(received).toEqual([]);
    expect(rejected).toContain('invalid_signature');
  });

  it('200 con firma válida y despacha el evento normalizado', async () => {
    const body = JSON.stringify(messagePayload);
    const res = await fetch(`${baseUrl}/api/meta/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(body) },
      body
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('EVENT_RECEIVED');
    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(received[0]).toMatchObject({ type: 'message', senderId: '1111', text: 'hola' });
  });

  it('200 con firma válida y payload de WhatsApp: despacha el evento con channel whatsapp', async () => {
    const waPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba-999',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'pn-123' },
                contacts: [{ profile: { name: 'Cliente X' }, wa_id: '56922222222' }],
                messages: [
                  {
                    from: '56922222222',
                    id: 'wamid.abc',
                    timestamp: '1720000000',
                    type: 'text',
                    text: { body: 'hola wsp' }
                  }
                ]
              }
            }
          ]
        }
      ]
    };
    const body = JSON.stringify(waPayload);
    const res = await fetch(`${baseUrl}/api/meta/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(body) },
      body
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('EVENT_RECEIVED');
    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(received[0]).toMatchObject({
      type: 'message',
      channel: 'whatsapp',
      igAccountId: 'pn-123',
      senderId: '56922222222',
      text: 'hola wsp'
    });
  });

  it('firma válida con JSON corrupto: 200 (Meta no debe reintentar) y onRejected', async () => {
    const body = '{corrupto';
    const res = await fetch(`${baseUrl}/api/meta/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(body) },
      body
    });
    expect(res.status).toBe(200);
    await vi.waitFor(() => expect(rejected).toContain('invalid_json'));
    expect(received).toEqual([]);
  });

  it('onEvent que rechaza: 200, sin unhandled rejection y onRejected(handler_error)', async () => {
    const localRejected: string[] = [];
    const failingHandlers: WebhookHandlers = {
      getVerifyToken: () => VERIFY_TOKEN,
      getAppSecret: () => SECRET,
      onEvent: vi.fn().mockRejectedValue(new Error('boom')),
      onRejected: (reason) => {
        localRejected.push(reason);
      }
    };
    const localServer = await startWebhookServer(failingHandlers, 0);
    const localBaseUrl = `http://127.0.0.1:${(localServer.address() as AddressInfo).port}`;
    const unhandled: unknown[] = [];
    const onUnhandled = (err: unknown) => {
      unhandled.push(err);
    };
    process.on('unhandledRejection', onUnhandled);
    try {
      const body = JSON.stringify(messagePayload);
      const res = await fetch(`${localBaseUrl}/api/meta/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(body) },
        body
      });
      expect(res.status).toBe(200);
      await vi.waitFor(() => expect(localRejected).toContain('handler_error'));
      // dar un tick extra para que aflore cualquier unhandled rejection pendiente
      await new Promise((r) => setImmediate(r));
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
      await new Promise<void>((done) => localServer.close(() => done()));
    }
  });

  it('onEvent con throw síncrono: 200, onRejected(handler_error) y no aborta el batch', async () => {
    const twoMessagesPayload = {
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
            },
            {
              sender: { id: '3333' },
              recipient: { id: '2222' },
              timestamp: 2,
              message: { mid: 'm2', text: 'chao' }
            }
          ]
        }
      ]
    };
    const localRejected: string[] = [];
    const onEvent = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('boom sync');
      })
      .mockResolvedValue(undefined);
    const failingHandlers: WebhookHandlers = {
      getVerifyToken: () => VERIFY_TOKEN,
      getAppSecret: () => SECRET,
      onEvent,
      onRejected: (reason) => {
        localRejected.push(reason);
      }
    };
    const localServer = await startWebhookServer(failingHandlers, 0);
    const localBaseUrl = `http://127.0.0.1:${(localServer.address() as AddressInfo).port}`;
    try {
      const body = JSON.stringify(twoMessagesPayload);
      const res = await fetch(`${localBaseUrl}/api/meta/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(body) },
        body
      });
      expect(res.status).toBe(200);
      await vi.waitFor(() => expect(localRejected).toContain('handler_error'));
      // el throw en el primer evento no debe abortar el despacho del segundo
      await vi.waitFor(() => expect(onEvent).toHaveBeenCalledTimes(2));
    } finally {
      await new Promise<void>((done) => localServer.close(() => done()));
    }
  });
});
