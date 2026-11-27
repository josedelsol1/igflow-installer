import { describe, expect, it } from 'vitest';
import { compileFlow, findMatchingFlow } from './compile';
import type { Flow, FlowGraphNode } from './types';
import type { MessageEvent } from '../meta/parse-webhook';

const node = (over: Partial<FlowGraphNode> = {}): FlowGraphNode => ({
  id: 'n1',
  type: 'message',
  position: { x: 0, y: 0 },
  data: {},
  ...over
});

const flow = (over: Partial<Flow> = {}): Flow => ({
  id: 'f1',
  igAccountId: '178414',
  name: 'Flujo de prueba',
  active: true,
  graph: { nodes: [], edges: [] },
  ...over
});

const dm = (over: Partial<MessageEvent> = {}): MessageEvent => ({
  type: 'message',
  channel: 'instagram',
  igAccountId: '178414',
  senderId: '1111',
  recipientId: '2222',
  messageId: 'm1',
  text: 'hola',
  isEcho: false,
  timestamp: 1,
  replyToStoryId: null,
  ...over
});

describe('compileFlow', () => {
  it('arma nodesById y edgesFrom correctos', () => {
    const trigger = node({ id: 't1', type: 'trigger', data: {} });
    const msg1 = node({ id: 'm1', type: 'message', data: { text: 'hola' } });
    const compiled = compileFlow(
      flow({
        graph: {
          nodes: [trigger, msg1],
          edges: [{ id: 'e1', source: 't1', target: 'm1' }]
        }
      })
    );

    expect(compiled.nodesById['t1']).toBe(trigger);
    expect(compiled.nodesById['m1']).toBe(msg1);
    expect(compiled.edgesFrom['t1']).toEqual([{ to: 'm1', option: undefined }]);
  });

  it('entryNodeId = nodo tras el trigger', () => {
    const compiled = compileFlow(
      flow({
        graph: {
          nodes: [node({ id: 't1', type: 'trigger' }), node({ id: 'm1', type: 'message' })],
          edges: [{ id: 'e1', source: 't1', target: 'm1' }]
        }
      })
    );
    expect(compiled.entryNodeId).toBe('m1');
    expect(compiled.triggerNode?.id).toBe('t1');
  });

  it('flujo sin trigger: entryNodeId null y triggerNode null', () => {
    const compiled = compileFlow(
      flow({
        graph: {
          nodes: [node({ id: 'm1', type: 'message' })],
          edges: []
        }
      })
    );
    expect(compiled.entryNodeId).toBeNull();
    expect(compiled.triggerNode).toBeNull();
  });

  it('trigger sin arista de salida: entryNodeId null', () => {
    const compiled = compileFlow(
      flow({
        graph: {
          nodes: [node({ id: 't1', type: 'trigger' })],
          edges: []
        }
      })
    );
    expect(compiled.entryNodeId).toBeNull();
  });

  it('edges con option se preservan', () => {
    const compiled = compileFlow(
      flow({
        graph: {
          nodes: [
            node({ id: 'q1', type: 'question' }),
            node({ id: 'a1', type: 'message' }),
            node({ id: 'a2', type: 'message' })
          ],
          edges: [
            { id: 'e1', source: 'q1', target: 'a1', data: { option: 'Sí' } },
            { id: 'e2', source: 'q1', target: 'a2', data: { option: 'No' } }
          ]
        }
      })
    );
    expect(compiled.edgesFrom['q1']).toEqual([
      { to: 'a1', option: 'Sí' },
      { to: 'a2', option: 'No' }
    ]);
  });
});

describe('findMatchingFlow', () => {
  const triggerNode = (kind: 'dm_keyword' | 'story_reply', keywords: string[]): FlowGraphNode =>
    node({ id: 't1', type: 'trigger', data: { trigger: { kind, keywords } } });

  it('matchea por kind + keyword', () => {
    const f = flow({
      graph: { nodes: [triggerNode('dm_keyword', ['hola'])], edges: [] }
    });
    expect(findMatchingFlow([f], dm({ text: 'HOLA a todos' }))).toBe(f);
  });

  it('keywords vacías matchean cualquier texto', () => {
    const f = flow({ graph: { nodes: [triggerNode('dm_keyword', [])], edges: [] } });
    expect(findMatchingFlow([f], dm({ text: 'lo que sea' }))).toBe(f);
  });

  it('flujo inactivo se ignora', () => {
    const f = flow({
      active: false,
      graph: { nodes: [triggerNode('dm_keyword', [])], edges: [] }
    });
    expect(findMatchingFlow([f], dm({ text: 'hola' }))).toBeNull();
  });

  it('story_reply solo matchea eventos con replyToStoryId', () => {
    const f = flow({ graph: { nodes: [triggerNode('story_reply', [])], edges: [] } });
    expect(findMatchingFlow([f], dm({ replyToStoryId: 'story-1', text: 'x' }))).toBe(f);
    expect(findMatchingFlow([f], dm({ replyToStoryId: null, text: 'x' }))).toBeNull();
  });

  it('dm_keyword no matchea un story_reply', () => {
    const f = flow({ graph: { nodes: [triggerNode('dm_keyword', [])], edges: [] } });
    expect(findMatchingFlow([f], dm({ replyToStoryId: 'story-1', text: 'x' }))).toBeNull();
  });

  it('sin match devuelve null', () => {
    const f = flow({ graph: { nodes: [triggerNode('dm_keyword', ['nomatch'])], edges: [] } });
    expect(findMatchingFlow([f], dm({ text: 'hola' }))).toBeNull();
  });

  it('flujo sin nodo trigger se ignora', () => {
    const f = flow({ graph: { nodes: [node({ id: 'm1', type: 'message' })], edges: [] } });
    expect(findMatchingFlow([f], dm({ text: 'hola' }))).toBeNull();
  });
});
