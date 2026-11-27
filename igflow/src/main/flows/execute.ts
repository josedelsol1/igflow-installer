import { normalizeText } from '../rules/engine';
import type { CompiledFlow } from './compile';

export type FlowAction =
  { type: 'send'; text: string } | { type: 'enter_ai' } | { type: 'handoff' };

export type FlowStepResult = {
  actions: FlowAction[];
  waitAtNodeId: string | null; // nodo question donde quedar esperando, o null
  ended: boolean; // true si el flujo terminó (end/ai/handoff/sin salida)
};

const MAX_STEPS = 50;

/** Avanza desde startNodeId acumulando acciones hasta esperar (question) o terminar. */
function advanceFrom(flow: CompiledFlow, startNodeId: string | null): FlowStepResult {
  const actions: FlowAction[] = [];
  const visited = new Set<string>();
  let nodeId: string | null = startNodeId;

  for (let steps = 0; steps < MAX_STEPS; steps++) {
    if (!nodeId) return { actions, waitAtNodeId: null, ended: true };
    if (visited.has(nodeId)) return { actions, waitAtNodeId: null, ended: true };
    visited.add(nodeId);
    const node = flow.nodesById[nodeId];
    if (!node) return { actions, waitAtNodeId: null, ended: true };

    if (node.type === 'message') {
      if (node.data.text) actions.push({ type: 'send', text: node.data.text });
      nodeId = flow.edgesFrom[nodeId]?.[0]?.to ?? null;
      continue;
    }
    if (node.type === 'question') {
      if (node.data.text) actions.push({ type: 'send', text: node.data.text });
      return { actions, waitAtNodeId: nodeId, ended: false };
    }
    if (node.type === 'ai') {
      actions.push({ type: 'enter_ai' });
      return { actions, waitAtNodeId: null, ended: true };
    }
    if (node.type === 'handoff') {
      actions.push({ type: 'handoff' });
      return { actions, waitAtNodeId: null, ended: true };
    }
    // 'end' o 'trigger' inesperado o tipo desconocido → terminar
    return { actions, waitAtNodeId: null, ended: true };
  }
  return { actions, waitAtNodeId: null, ended: true };
}

/** Inicia el flujo desde su nodo de entrada. */
export function startFlow(flow: CompiledFlow): FlowStepResult {
  return advanceFrom(flow, flow.entryNodeId);
}

/** Reanuda en un nodo question con la respuesta del usuario. */
export function resumeFlow(
  flow: CompiledFlow,
  questionNodeId: string,
  incomingText: string
): FlowStepResult {
  const node = flow.nodesById[questionNodeId];
  if (!node || node.type !== 'question') {
    // estado inconsistente: reintentar como inicio limpio
    return { actions: [], waitAtNodeId: null, ended: true };
  }
  const text = normalizeText(incomingText);
  const edges = flow.edgesFrom[questionNodeId] ?? [];
  const match = edges.find(
    (e) => e.option && normalizeText(e.option).length > 0 && text.includes(normalizeText(e.option))
  );
  if (!match) {
    // sin opción válida → re-preguntar y seguir esperando
    const actions: FlowAction[] = node.data.text ? [{ type: 'send', text: node.data.text }] : [];
    return { actions, waitAtNodeId: questionNodeId, ended: false };
  }
  return advanceFrom(flow, match.to);
}
