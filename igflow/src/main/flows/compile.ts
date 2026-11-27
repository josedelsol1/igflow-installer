import { normalizeText } from '../rules/engine';
import type { MessageEvent } from '../meta/parse-webhook';
import type { Flow, FlowGraphNode } from './types';

export type CompiledFlow = {
  entryNodeId: string | null; // primer nodo después del trigger (o null si el flujo es inválido)
  triggerNode: FlowGraphNode | null;
  nodesById: Record<string, FlowGraphNode>;
  edgesFrom: Record<string, Array<{ to: string; option?: string }>>;
};

export function compileFlow(flow: Flow): CompiledFlow {
  const nodesById: Record<string, FlowGraphNode> = {};
  for (const n of flow.graph.nodes) nodesById[n.id] = n;

  const edgesFrom: Record<string, Array<{ to: string; option?: string }>> = {};
  for (const e of flow.graph.edges) {
    (edgesFrom[e.source] ??= []).push({ to: e.target, option: e.data?.option });
  }

  const triggerNode = flow.graph.nodes.find((n) => n.type === 'trigger') ?? null;
  const entryNodeId = triggerNode ? (edgesFrom[triggerNode.id]?.[0]?.to ?? null) : null;

  return { entryNodeId, triggerNode, nodesById, edgesFrom };
}

/** Primer flujo activo cuyo trigger matchea el evento (solo message dm/story). null si ninguno. */
export function findMatchingFlow(flows: Flow[], event: MessageEvent): Flow | null {
  const kind = event.replyToStoryId ? 'story_reply' : 'dm_keyword';
  const text = normalizeText(event.text ?? '');
  for (const flow of flows) {
    if (!flow.active) continue;
    const trigger = flow.graph.nodes.find((n) => n.type === 'trigger')?.data.trigger;
    if (!trigger || trigger.kind !== kind) continue;
    const kws = trigger.keywords ?? [];
    if (
      kws.length === 0 ||
      kws.some((k) => normalizeText(k).length > 0 && text.includes(normalizeText(k)))
    ) {
      return flow;
    }
  }
  return null;
}
