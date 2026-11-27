/* eslint-disable @typescript-eslint/explicit-function-return-type -- This standalone script runs in Node.js without project dependencies. */
import { createHmac } from 'node:crypto';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3737');
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname);
if (
  (base.protocol !== 'https:' && !(local && base.protocol === 'http:')) ||
  base.username ||
  base.password ||
  base.pathname !== '/' ||
  base.search ||
  base.hash
) {
  console.error('Usa una URL base HTTPS, o HTTP local, sin ruta ni credenciales.');
  process.exit(1);
}

const secret = process.env.META_APP_SECRET;
const token = process.env.META_VERIFY_TOKEN;
if (!secret || !token) {
  console.error('Carga META_APP_SECRET y META_VERIFY_TOKEN desde el archivo privado.');
  process.exit(1);
}

const webhook = new URL('/api/meta/webhook', base);
const health = new URL('/health', base);
const request = (url, options) =>
  fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000), ...options });
let failed = false;

async function check(label, verify) {
  try {
    if (!(await verify())) throw new Error();
    console.log(`OK — ${label}`);
  } catch {
    failed = true;
    console.error(`FALLO — ${label}`);
  }
}

if (local) await check('salud local', async () => (await request(health)).status === 200);
await check('desafío verificado', async () => {
  webhook.search = new URLSearchParams({
    'hub.mode': 'subscribe',
    'hub.verify_token': token,
    'hub.challenge': 'igflow-check'
  });
  const response = await request(webhook);
  return response.status === 200 && (await response.text()) === 'igflow-check';
});
await check('desafío sin token rechazado', async () => {
  webhook.searchParams.delete('hub.verify_token');
  return (await request(webhook)).status === 403;
});
webhook.search = '';
const body = JSON.stringify({ object: 'instagram', entry: [] });
const post = (headers) =>
  request(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body
  });
await check('POST sin firma rechazado', async () => (await post({})).status === 401);
await check('evento vacío firmado aceptado', async () => {
  const signature = createHmac('sha256', secret).update(body).digest('hex');
  return (await post({ 'x-hub-signature-256': `sha256=${signature}` })).status === 200;
});
if (failed) process.exitCode = 1;
