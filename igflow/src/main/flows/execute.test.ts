import { describe, expect, it } from 'vitest';
import { compileFlow } from './compile';
import { resumeFlow, startFlow } from './execute';
import type { Flow, FlowGraphEdge, FlowGraphNode } from './types';

const node = (over: Partial<FlowGraphNode> = {}): FlowGraphNode => ({
  id: 'n',
  type: 'message',
  position: { x: 0, y: 0 },
  data: {},
  ...over
});

const edge = (over: Partial<FlowGraphEdge> = {}): FlowGraphEdge => ({
  id: 'e',
  source: 's',
  target: 't',
  ...over
});

const buildFlow = (nodes: FlowGraphNode[], edges: FlowGraphEdge[]): Flow => ({
  id: 'f1',
  igAccountId: '178414',
  name: 'test',
  active: true,
  graph: { nodes, edges }
});

describe('startFlow', () => {
  it('message auto-avanza y acumula sends hasta una question', () => {
    const compiled = compileFlow(
      buildFlow(
        [
          node({ id: 't', type: 'trigger' }),
          node({ id: 'm1', type: 'message', data: { text: 'hola' } }),
          node({ id: 'q1', type: 'question', data: { text: '¿ok?', options: ['sí', 'no'] } })
        ],
        [
          edge({ id: 'e1', source: 't', target: 'm1' }),
          edge({ id: 'e2', source: 'm1', target: 'q1' })
        ]
      )
    );

    const result = startFlow(compiled);
    expect(result.actions).toEqual([
      { type: 'send', text: 'hola' },
      { type: 'send', text: '¿ok?' }
    ]);
    expect(result.waitAtNodeId).toBe('q1');
    expect(result.ended).toBe(false);
  });

  it('cadena message→message→question junta 2 sends y espera en la question', () => {
    const compiled = compileFlow(
      buildFlow(
        [
          node({ id: 't', type: 'trigger' }),
          node({ id: 'm1', type: 'message', data: { text: 'uno' } }),
          node({ id: 'm2', type: 'message', data: { text: 'dos' } }),
          node({ id: 'q1', type: 'question', data: { text: 'pregunta', options: ['a'] } })
        ],
        [
          edge({ id: 'e1', source: 't', target: 'm1' }),
          edge({ id: 'e2', source: 'm1', target: 'm2' }),
          edge({ id: 'e3', source: 'm2', target: 'q1' })
        ]
      )
    );

    const result = startFlow(compiled);
    expect(result.actions).toEqual([
      { type: 'send', text: 'uno' },
      { type: 'send', text: 'dos' },
      { type: 'send', text: 'pregunta' }
    ]);
    expect(result.waitAtNodeId).toBe('q1');
    expect(result.ended).toBe(false);
  });

  it('nodo ai: action enter_ai + ended', () => {
    const compiled = compileFlow(
      buildFlow(
        [node({ id: 't', type: 'trigger' }), node({ id: 'a1', type: 'ai' })],
        [edge({ id: 'e1', source: 't', target: 'a1' })]
      )
    );

    const result = startFlow(compiled);
    expect(result.actions).toEqual([{ type: 'enter_ai' }]);
    expect(result.waitAtNodeId).toBeNull();
    expect(result.ended).toBe(true);
  });

  it('handoff: action handoff + ended', () => {
    const compiled = compileFlow(
      buildFlow(
        [node({ id: 't', type: 'trigger' }), node({ id: 'h1', type: 'handoff' })],
        [edge({ id: 'e1', source: 't', target: 'h1' })]
      )
    );

    const result = startFlow(compiled);
    expect(result.actions).toEqual([{ type: 'handoff' }]);
    expect(result.ended).toBe(true);
  });

  it('end: ended sin acciones', () => {
    const compiled = compileFlow(
      buildFlow(
        [node({ id: 't', type: 'trigger' }), node({ id: 'e1', type: 'end' })],
        [edge({ id: 'e1', source: 't', target: 'e1' })]
      )
    );

    const result = startFlow(compiled);
    expect(result.actions).toEqual([]);
    expect(result.ended).toBe(true);
    expect(result.waitAtNodeId).toBeNull();
  });

  it('message sin arista de salida: ended', () => {
    const compiled = compileFlow(
      buildFlow(
        [
          node({ id: 't', type: 'trigger' }),
          node({ id: 'm1', type: 'message', data: { text: 'último' } })
        ],
        [edge({ id: 'e1', source: 't', target: 'm1' })]
      )
    );

    const result = startFlow(compiled);
    expect(result.actions).toEqual([{ type: 'send', text: 'último' }]);
    expect(result.ended).toBe(true);
    expect(result.waitAtNodeId).toBeNull();
  });

  it('ciclo (message que vuelve a sí mismo): corta por visitados sin loop infinito', () => {
    const compiled = compileFlow(
      buildFlow(
        [
          node({ id: 't', type: 'trigger' }),
          node({ id: 'm1', type: 'message', data: { text: 'uno' } }),
          node({ id: 'm2', type: 'message', data: { text: 'dos' } })
        ],
        [
          edge({ id: 'e1', source: 't', target: 'm1' }),
          edge({ id: 'e2', source: 'm1', target: 'm2' }),
          edge({ id: 'e3', source: 'm2', target: 'm1' })
        ]
      )
    );

    const result = startFlow(compiled);
    expect(result.ended).toBe(true);
    expect(result.actions).toEqual([
      { type: 'send', text: 'uno' },
      { type: 'send', text: 'dos' }
    ]);
  });

  it('flujo sin entryNodeId (sin trigger): ended sin acciones', () => {
    const compiled = compileFlow(buildFlow([node({ id: 'm1', type: 'message' })], []));
    const result = startFlow(compiled);
    expect(result.actions).toEqual([]);
    expect(result.ended).toBe(true);
  });
});

describe('resumeFlow', () => {
  const questionFlow = (): ReturnType<typeof compileFlow> =>
    compileFlow(
      buildFlow(
        [
          node({ id: 't', type: 'trigger' }),
          node({ id: 'q1', type: 'question', data: { text: '¿sí o no?', options: ['sí', 'no'] } }),
          node({ id: 'a-si', type: 'message', data: { text: 'elegiste sí' } }),
          node({ id: 'a-no', type: 'message', data: { text: 'elegiste no' } })
        ],
        [
          edge({ id: 'e1', source: 't', target: 'q1' }),
          edge({ id: 'e2', source: 'q1', target: 'a-si', data: { option: 'sí' } }),
          edge({ id: 'e3', source: 'q1', target: 'a-no', data: { option: 'no' } })
        ]
      )
    );

  it('opción matcheada avanza por la arista correcta', () => {
    const compiled = questionFlow();
    const result = resumeFlow(compiled, 'q1', 'creo que Sí');
    expect(result.actions).toEqual([{ type: 'send', text: 'elegiste sí' }]);
    expect(result.ended).toBe(true);
  });

  it('opción no matcheada (sin "sí" ni "no" en el texto): re-envía la pregunta y sigue esperando', () => {
    const compiled = questionFlow();
    const result = resumeFlow(compiled, 'q1', 'mmm tal vez');
    expect(result.actions).toEqual([{ type: 'send', text: '¿sí o no?' }]);
    expect(result.waitAtNodeId).toBe('q1');
    expect(result.ended).toBe(false);
  });

  it('resumeFlow en un nodo que no es question: ended true sin acciones', () => {
    const compiled = compileFlow(
      buildFlow(
        [node({ id: 't', type: 'trigger' }), node({ id: 'm1', type: 'message' })],
        [edge({ id: 'e1', source: 't', target: 'm1' })]
      )
    );
    const result = resumeFlow(compiled, 'm1', 'lo que sea');
    expect(result.actions).toEqual([]);
    expect(result.ended).toBe(true);
    expect(result.waitAtNodeId).toBeNull();
  });

  it('resumeFlow en un nodo que no existe: ended true sin acciones', () => {
    const compiled = questionFlow();
    const result = resumeFlow(compiled, 'no-existe', 'lo que sea');
    expect(result.actions).toEqual([]);
    expect(result.ended).toBe(true);
  });
});
