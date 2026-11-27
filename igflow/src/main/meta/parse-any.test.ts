// src/main/meta/parse-any.test.ts
import { describe, expect, it } from 'vitest';
import { parseAnyWebhookPayload } from './parse-any';

describe('parseAnyWebhookPayload', () => {
  it('object whatsapp_business_account despacha al parser de WhatsApp', () => {
    const events = parseAnyWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba-999',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'pn-123' },
                messages: [
                  {
                    from: '5691',
                    id: 'wamid.1',
                    timestamp: '1720000000',
                    type: 'text',
                    text: { body: 'hola' }
                  }
                ]
              }
            }
          ]
        }
      ]
    });
    expect(events).toEqual([
      expect.objectContaining({ type: 'message', channel: 'whatsapp', igAccountId: 'pn-123' })
    ]);
  });

  it('object instagram despacha al parser de Instagram', () => {
    const events = parseAnyWebhookPayload({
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
    });
    expect(events).toEqual([
      expect.objectContaining({ type: 'message', channel: 'instagram', igAccountId: '178414' })
    ]);
  });

  it('object ausente despacha al parser de Instagram', () => {
    const events = parseAnyWebhookPayload({
      entry: [{ id: '178414', time: 1 }]
    });
    expect(events).toEqual([{ type: 'unknown', igAccountId: '178414' }]);
  });
});
