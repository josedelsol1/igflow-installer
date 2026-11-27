// src/main/server/webhook-request-handler.ts
// Handler agnóstico de framework: usado tanto por el server Express (dev/headless) adaptando
// req/res, como directamente por la Firebase Function. Diferencia clave vs. el Express actual:
// en modo serverless hay que procesar ANTES de responder (la función se congela al responder).
import { verifyMetaSignature } from '../meta/verify-signature';
import { parseAnyWebhookPayload } from '../meta/parse-any';
import type { AppConfig } from '../config/config-store';
import type { NormalizedEvent } from '../meta/parse-webhook';

export type MinimalReq = {
  method: string;
  rawBody?: Buffer | string;
  query: Record<string, unknown>;
  header: (name: string) => string | undefined;
};

export type MinimalRes = {
  status: (code: number) => MinimalRes;
  send: (body: string) => void;
};

export type WebhookHandlerDeps = {
  config: Pick<AppConfig, 'metaVerifyToken' | 'metaAppSecret'>;
  handleEvent: (event: NormalizedEvent) => Promise<void>;
  onLog?: (msg: string) => void;
};

/** Handler agnóstico de framework, modo serverless: procesa ANTES de responder. */
export async function handleWebhookRequest(
  req: MinimalReq,
  res: MinimalRes,
  deps: WebhookHandlerDeps
): Promise<void> {
  if (req.method === 'GET') {
    const challenge = req.query['hub.challenge'];
    const ok =
      req.query['hub.mode'] === 'subscribe' &&
      req.query['hub.verify_token'] === deps.config.metaVerifyToken &&
      typeof challenge === 'string';
    if (!ok) {
      res.status(403).send('Forbidden');
      return;
    }
    res.status(200).send(challenge);
    return;
  }

  const raw = Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : (req.rawBody ?? '');
  if (
    !verifyMetaSignature(raw, req.header('x-hub-signature-256') ?? null, deps.config.metaAppSecret)
  ) {
    res.status(401).send('Invalid signature');
    return;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    res.status(200).send('EVENT_RECEIVED');
    return;
  }

  for (const event of parseAnyWebhookPayload(payload)) {
    try {
      await deps.handleEvent(event);
    } catch (err) {
      deps.onLog?.(`handler_error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  res.status(200).send('EVENT_RECEIVED');
}
