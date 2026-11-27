// Uso: META_APP_SECRET=xxx node scripts/simulate-webhook.mjs [--type dm|comment|story] [--channel instagram|whatsapp] [--mid <id>] [--old] "texto"
// Opcional: WEBHOOK_URL (default http://localhost:3737/api/meta/webhook)
import { createHmac } from 'node:crypto';

const secret = process.env.META_APP_SECRET;
if (!secret) {
  console.error('Falta META_APP_SECRET (usa el mismo App Secret guardado en la app).');
  process.exit(1);
}
const url = process.env.WEBHOOK_URL ?? 'http://localhost:3737/api/meta/webhook';

// --- parseo simple de flags ---
const args = process.argv.slice(2);
let type = 'dm';
let channel = 'instagram';
let mid = null;
let old = false;
const positional = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--type') {
    type = args[++i];
  } else if (a === '--channel') {
    channel = args[++i];
  } else if (a === '--mid') {
    mid = args[++i];
  } else if (a === '--old') {
    old = true;
  } else {
    positional.push(a);
  }
}
const text = positional.length > 0 ? positional.join(' ') : 'hola desde simulate-webhook';

if (!['instagram', 'whatsapp'].includes(channel)) {
  console.error(`--channel inválido: ${channel} (usa instagram o whatsapp)`);
  process.exit(1);
}

if (!['dm', 'comment', 'story'].includes(type)) {
  console.error(`--type inválido: ${type} (usa dm, comment o story)`);
  process.exit(1);
}

const now = Date.now();
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const eventTimestamp = old ? now - TWO_DAYS_MS : now;

let body;
if (channel === 'whatsapp') {
  if (type !== 'dm') {
    console.warn(
      `--type ${type} se ignora con --channel whatsapp (WhatsApp no tiene comentarios/stories).`
    );
  }
  const eventTimestampSeconds = Math.floor(eventTimestamp / 1000);
  body = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'sim-waba',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '10000000000', phone_number_id: 'sim-pn' },
              contacts: [{ profile: { name: 'sim-wa-sender' }, wa_id: 'sim-wa-sender' }],
              messages: [
                {
                  from: 'sim-wa-sender',
                  id: mid ?? `sim-wamid-${now}`,
                  timestamp: String(eventTimestampSeconds),
                  type: 'text',
                  text: { body: text }
                }
              ]
            }
          }
        ]
      }
    ]
  });
} else if (type === 'comment') {
  body = JSON.stringify({
    object: 'instagram',
    entry: [
      {
        id: 'sim-account',
        time: Math.floor(eventTimestamp / 1000),
        changes: [
          {
            field: 'comments',
            value: {
              id: mid ?? `sim-c-${now}`,
              from: { id: 'sim-commenter', username: 'sim-commenter' },
              text,
              media: { id: 'sim-media', media_product_type: 'FEED' }
            }
          }
        ]
      }
    ]
  });
} else {
  // dm y story son ambos eventos de mensajería
  const message = { mid: mid ?? `sim-${now}`, text };
  if (type === 'story') {
    message.reply_to = { story: { id: 'sim-story' } };
  }
  body = JSON.stringify({
    object: 'instagram',
    entry: [
      {
        id: 'sim-account',
        time: Math.floor(now / 1000),
        messaging: [
          {
            sender: { id: 'sim-sender' },
            recipient: { id: 'sim-recipient' },
            timestamp: eventTimestamp,
            message
          }
        ]
      }
    ]
  });
}

const signature = 'sha256=' + createHmac('sha256', secret).update(body, 'utf8').digest('hex');
const res = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-hub-signature-256': signature },
  body
});
console.log(`${res.status} ${await res.text()}`);
