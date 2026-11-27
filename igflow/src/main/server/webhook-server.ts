// src/main/server/webhook-server.ts
import express from 'express';
import type { Server } from 'http';
import { parseAnyWebhookPayload } from '../meta/parse-any';
import type { NormalizedEvent } from '../meta/parse-webhook';
import { verifyMetaSignature } from '../meta/verify-signature';

export type WebhookHandlers = {
  getVerifyToken: () => string;
  getAppSecret: () => string;
  onEvent: (event: NormalizedEvent, rawBody: string) => void | Promise<void>;
  onRejected?: (
    reason: 'challenge_failed' | 'invalid_signature' | 'invalid_json' | 'handler_error'
  ) => void;
};

export function createWebhookApp(handlers: WebhookHandlers): express.Express {
  const app = express();
  // raw body: la firma HMAC se calcula sobre los bytes exactos que envía Meta
  app.use('/api/meta/webhook', express.raw({ type: '*/*' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', uptime: process.uptime() });
  });

  app.get('/api/meta/webhook', (req, res) => {
    const challenge = req.query['hub.challenge'];
    const verifyToken = handlers.getVerifyToken();
    const isValid =
      Boolean(verifyToken) &&
      req.query['hub.mode'] === 'subscribe' &&
      req.query['hub.verify_token'] === verifyToken &&
      typeof challenge === 'string';
    if (!isValid) {
      handlers.onRejected?.('challenge_failed');
      res.status(403).send('Forbidden');
      return;
    }
    res.status(200).send(challenge);
  });

  app.post('/api/meta/webhook', (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const signature = req.header('x-hub-signature-256') ?? null;
    if (!verifyMetaSignature(rawBody, signature, handlers.getAppSecret())) {
      handlers.onRejected?.('invalid_signature');
      res.status(401).send('Invalid signature');
      return;
    }
    // Responder 200 de inmediato: si acumulamos errores, Meta pausa la suscripción.
    res.status(200).send('EVENT_RECEIVED');

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      handlers.onRejected?.('invalid_json');
      return;
    }
    // capturar errores (sync y async): una unhandled rejection o un throw
    // puede matar el proceso main de Electron o abortar el resto del batch
    const reportHandlerError = () => handlers.onRejected?.('handler_error');
    for (const event of parseAnyWebhookPayload(payload)) {
      try {
        Promise.resolve(handlers.onEvent(event, rawBody)).catch(reportHandlerError);
      } catch {
        reportHandlerError();
      }
    }
  });

  return app;
}

export function startWebhookServer(
  handlers: WebhookHandlers,
  port: number,
  host: string = '127.0.0.1'
): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createWebhookApp(handlers).listen(port, host);
    server.once('listening', () => resolve(server));
    server.once('error', reject);
  });
}
