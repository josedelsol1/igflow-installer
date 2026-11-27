import type { LogEntry } from '../shared/log-entry';
import type { ChatMessageDto, LeadStatus } from '../shared/dtos';
import type { NormalizedEvent } from './meta/parse-webhook';
import type { SendResult } from './meta/send-message';
import type { AiReplyResult } from './ai/responder';
import { findMatchingAction, type Recipient, type Rule } from './rules/engine';
import { compileFlow, findMatchingFlow } from './flows/compile';
import { resumeFlow, startFlow, type FlowStepResult } from './flows/execute';
import type { Flow } from './flows/types';

export type ContactUpsert = {
  igAccountId: string;
  userId: string;
  username?: string;
  lastIncomingAt: number;
};

export type RecordMessageInput = {
  igAccountId: string;
  userId: string;
  username?: string;
  direction: 'in' | 'out';
  text: string;
  mid: string;
  at: number;
};

export type AutomationDeps = {
  loadRules: (igAccountId: string) => Promise<Rule[]>;
  sendMessage: (igAccountId: string, recipient: Recipient, text: string) => Promise<SendResult>;
  persistEvent: (
    event: NormalizedEvent,
    extra?: { action?: string; error?: string }
  ) => Promise<void>;
  wasProcessed: (key: string) => Promise<boolean>;
  markProcessed: (key: string) => Promise<void>;
  upsertContact: (contact: ContactUpsert) => Promise<void>;
  getConversationStatus: (igAccountId: string, userId: string) => Promise<'bot' | 'ai' | 'human'>;
  recordMessage: (msg: RecordMessageInput) => Promise<void>;
  loadHistory: (igAccountId: string, userId: string) => Promise<ChatMessageDto[]>;
  aiReply: (igAccountId: string, history: ChatMessageDto[]) => Promise<AiReplyResult>;
  updateConversation: (
    igAccountId: string,
    userId: string,
    patch: {
      status?: 'bot' | 'ai' | 'human';
      lead?: LeadStatus;
      activeFlowId?: string | null;
      currentNodeId?: string | null;
    }
  ) => Promise<void>;
  emitLog: (entry: LogEntry) => void;
  loadFlows: (igAccountId: string) => Promise<Flow[]>;
  getFlowState: (
    igAccountId: string,
    userId: string
  ) => Promise<{ activeFlowId: string | null; currentNodeId: string | null }>;
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const log = (kind: LogEntry['kind'], summary: string, detail?: unknown): LogEntry => ({
  at: new Date().toISOString(),
  kind,
  summary,
  detail
});

const errMsg = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function eventKey(event: NormalizedEvent): string | null {
  if (event.type === 'message') return `msg:${event.messageId}`;
  if (event.type === 'comment') return `comment:${event.commentId}`;
  return null;
}

function webhookSummary(event: NormalizedEvent): string {
  if (event.type === 'message') {
    return `Mensaje de ${event.senderId}${event.isEcho ? ' (echo)' : ''}: ${event.text ?? '[sin texto]'}`;
  }
  if (event.type === 'comment') {
    return `Comentario de ${event.fromUsername}: ${event.text}`;
  }
  return 'Evento no-mensaje recibido';
}

export function createAutomation(deps: AutomationDeps) {
  async function runAiTurn(igAccountId: string, userId: string): Promise<void> {
    let history: ChatMessageDto[] = [];
    try {
      history = await deps.loadHistory(igAccountId, userId);
    } catch (err) {
      deps.emitLog(log('error', `No se pudo cargar el historial: ${errMsg(err)}`));
    }

    const result = await deps.aiReply(igAccountId, history);
    if (!result.ok) {
      deps.emitLog(log('error', `IA no respondió: ${result.error}`));
      return;
    }

    let send: SendResult;
    try {
      send = await deps.sendMessage(igAccountId, { id: userId }, result.reply);
    } catch (err) {
      deps.emitLog(log('error', `Falló envío IA a ${userId}: ${errMsg(err)}`));
      return;
    }

    if (send.ok) {
      try {
        await deps.recordMessage({
          igAccountId,
          userId,
          direction: 'out',
          text: result.reply,
          mid: send.messageId ?? `ai-${Date.now()}`,
          at: Date.now()
        });
      } catch (err) {
        deps.emitLog(log('error', `No se pudo registrar el mensaje: ${errMsg(err)}`));
      }
      deps.emitLog(
        log('ai_reply', `IA respondió a ${userId}${result.handoff ? ' (deriva a humano)' : ''}`)
      );
    } else {
      deps.emitLog(log('error', `Falló envío IA a ${userId}: ${send.error}`));
      return;
    }

    if (result.lead !== 'unknown') {
      try {
        await deps.updateConversation(igAccountId, userId, { lead: result.lead });
      } catch (err) {
        deps.emitLog(log('error', `No se pudo actualizar el lead: ${errMsg(err)}`));
      }
    }

    if (result.handoff) {
      try {
        await deps.updateConversation(igAccountId, userId, { status: 'human' });
      } catch (err) {
        deps.emitLog(log('error', `No se pudo derivar a humano: ${errMsg(err)}`));
      }
      deps.emitLog(log('handoff', `Derivada a humano: ${result.handoffReason || 's/ motivo'}`));
    }
  }

  async function runFlowStep(
    igAccountId: string,
    userId: string,
    result: FlowStepResult,
    flowId: string
  ): Promise<void> {
    let clearedByTerminal = false;
    for (let i = 0; i < result.actions.length; i++) {
      const action = result.actions[i];
      if (action.type === 'send') {
        try {
          const send = await deps.sendMessage(igAccountId, { id: userId }, action.text);
          if (send.ok) {
            try {
              await deps.recordMessage({
                igAccountId,
                userId,
                direction: 'out',
                text: action.text,
                mid: send.messageId ?? `flow-${Date.now()}-${i}`,
                at: Date.now()
              });
            } catch (err) {
              deps.emitLog(
                log('error', `No se pudo registrar el mensaje del flujo: ${errMsg(err)}`)
              );
            }
            deps.emitLog(log('flow_step', `Flujo envió: ${action.text.slice(0, 40)}`));
          } else {
            deps.emitLog(log('error', `Falló envío de flujo a ${userId}: ${send.error}`));
          }
        } catch (err) {
          deps.emitLog(log('error', `Falló envío de flujo a ${userId}: ${errMsg(err)}`));
        }
      } else if (action.type === 'enter_ai') {
        try {
          await deps.updateConversation(igAccountId, userId, {
            status: 'ai',
            activeFlowId: null,
            currentNodeId: null
          });
        } catch (err) {
          deps.emitLog(
            log('error', `No se pudo activar el modo IA desde el flujo: ${errMsg(err)}`)
          );
        }
        deps.emitLog(log('flow_step', 'Flujo → modo IA'));
        clearedByTerminal = true;
      } else if (action.type === 'handoff') {
        try {
          await deps.updateConversation(igAccountId, userId, {
            status: 'human',
            activeFlowId: null,
            currentNodeId: null
          });
        } catch (err) {
          deps.emitLog(log('error', `No se pudo derivar a humano desde el flujo: ${errMsg(err)}`));
        }
        deps.emitLog(log('handoff', 'Flujo derivó a humano'));
        clearedByTerminal = true;
      }
    }

    if (result.waitAtNodeId) {
      try {
        await deps.updateConversation(igAccountId, userId, {
          activeFlowId: flowId,
          currentNodeId: result.waitAtNodeId
        });
      } catch (err) {
        deps.emitLog(log('error', `No se pudo guardar el estado del flujo: ${errMsg(err)}`));
      }
    } else if (result.ended && !clearedByTerminal) {
      try {
        await deps.updateConversation(igAccountId, userId, {
          activeFlowId: null,
          currentNodeId: null
        });
      } catch (err) {
        deps.emitLog(log('error', `No se pudo limpiar el estado del flujo: ${errMsg(err)}`));
      }
      deps.emitLog(log('flow_step', 'Flujo finalizado'));
    }
  }

  return {
    async handleEvent(event: NormalizedEvent): Promise<void> {
      const key = eventKey(event);

      if (key) {
        let alreadyProcessed = false;
        try {
          alreadyProcessed = await deps.wasProcessed(key);
        } catch (err) {
          deps.emitLog(log('error', `No se pudo verificar duplicado (${key}): ${errMsg(err)}`));
        }
        if (alreadyProcessed) {
          deps.emitLog(log('skipped', `Evento duplicado ignorado: ${key}`));
          return;
        }
      }

      deps.emitLog(log('webhook', webhookSummary(event), event));

      try {
        await deps.persistEvent(event);
      } catch (err) {
        deps.emitLog(log('error', `No se pudo guardar en Firestore: ${errMsg(err)}`));
      }

      if (event.type === 'message' && !event.isEcho) {
        try {
          await deps.upsertContact({
            igAccountId: event.igAccountId,
            userId: event.senderId,
            lastIncomingAt: event.timestamp,
            ...(event.senderName ? { username: event.senderName } : {})
          });
        } catch (err) {
          deps.emitLog(log('error', `No se pudo actualizar contacto: ${errMsg(err)}`));
        }
        try {
          await deps.recordMessage({
            igAccountId: event.igAccountId,
            userId: event.senderId,
            direction: 'in',
            text: event.text ?? '[adjunto]',
            mid: event.messageId,
            at: event.timestamp
          });
        } catch (err) {
          deps.emitLog(log('error', `No se pudo registrar el mensaje: ${errMsg(err)}`));
        }
      } else if (event.type === 'comment' && event.fromId !== event.igAccountId) {
        try {
          await deps.upsertContact({
            igAccountId: event.igAccountId,
            userId: event.fromId,
            username: event.fromUsername,
            lastIncomingAt: event.timestamp
          });
        } catch (err) {
          deps.emitLog(log('error', `No se pudo actualizar contacto: ${errMsg(err)}`));
        }
      }

      if (event.type === 'message' && event.isEcho) {
        try {
          await deps.recordMessage({
            igAccountId: event.igAccountId,
            userId: event.recipientId,
            direction: 'out',
            text: event.text ?? '[adjunto]',
            mid: event.messageId,
            at: event.timestamp
          });
        } catch (err) {
          deps.emitLog(log('error', `No se pudo registrar el mensaje: ${errMsg(err)}`));
        }
        return;
      }

      if (event.type === 'unknown') return;

      const maxAge = event.type === 'comment' ? 7 * DAY_MS : DAY_MS;
      if (event.timestamp > 0 && Date.now() - event.timestamp > maxAge) {
        deps.emitLog(log('skipped', `Evento fuera de ventana (${key}), no se responde`));
        return;
      }

      if (event.type === 'message') {
        let status: 'bot' | 'ai' | 'human' = 'bot';
        try {
          status = await deps.getConversationStatus(event.igAccountId, event.senderId);
        } catch (err) {
          deps.emitLog(
            log('error', `No se pudo verificar el estado de la conversación: ${errMsg(err)}`)
          );
        }
        if (status === 'human') {
          deps.emitLog(
            log('skipped', `Conversación en modo humano, el bot no responde a ${event.senderId}`)
          );
          return;
        }
        if (status === 'ai') {
          if (key) {
            try {
              await deps.markProcessed(key);
            } catch (err) {
              deps.emitLog(log('error', `No se pudo marcar procesado (${key}): ${errMsg(err)}`));
            }
          }
          await runAiTurn(event.igAccountId, event.senderId);
          return;
        }

        let flowState: { activeFlowId: string | null; currentNodeId: string | null } = {
          activeFlowId: null,
          currentNodeId: null
        };
        try {
          flowState = await deps.getFlowState(event.igAccountId, event.senderId);
        } catch (err) {
          deps.emitLog(log('error', `No se pudo obtener el estado del flujo: ${errMsg(err)}`));
        }

        if (flowState.activeFlowId) {
          let flows: Flow[] = [];
          try {
            flows = await deps.loadFlows(event.igAccountId);
          } catch (err) {
            deps.emitLog(log('error', `No se pudieron cargar los flujos: ${errMsg(err)}`));
          }
          const activeFlow = flows.find((f) => f.id === flowState.activeFlowId);
          if (activeFlow) {
            if (key) {
              try {
                await deps.markProcessed(key);
              } catch (err) {
                deps.emitLog(log('error', `No se pudo marcar procesado (${key}): ${errMsg(err)}`));
              }
            }
            const compiled = compileFlow(activeFlow);
            const result = resumeFlow(compiled, flowState.currentNodeId ?? '', event.text ?? '');
            await runFlowStep(event.igAccountId, event.senderId, result, activeFlow.id);
            return;
          }
          try {
            await deps.updateConversation(event.igAccountId, event.senderId, {
              activeFlowId: null,
              currentNodeId: null
            });
          } catch (err) {
            deps.emitLog(log('error', `No se pudo limpiar el estado del flujo: ${errMsg(err)}`));
          }
        }

        if (!flowState.activeFlowId) {
          let flows: Flow[] = [];
          try {
            flows = await deps.loadFlows(event.igAccountId);
          } catch (err) {
            deps.emitLog(log('error', `No se pudieron cargar los flujos: ${errMsg(err)}`));
          }
          const matched = findMatchingFlow(flows, event);
          if (matched) {
            if (key) {
              try {
                await deps.markProcessed(key);
              } catch (err) {
                deps.emitLog(log('error', `No se pudo marcar procesado (${key}): ${errMsg(err)}`));
              }
            }
            const result = startFlow(compileFlow(matched));
            await runFlowStep(event.igAccountId, event.senderId, result, matched.id);
            return;
          }
        }
      }

      let rules: Rule[];
      try {
        rules = await deps.loadRules(event.igAccountId);
      } catch (err) {
        deps.emitLog(log('error', `No se pudieron cargar reglas: ${errMsg(err)}`));
        return;
      }

      const action = findMatchingAction(rules, event);
      if (!action) {
        deps.emitLog(log('skipped', 'Sin regla que matchee'));
        return;
      }

      if (key) {
        try {
          await deps.markProcessed(key);
        } catch (err) {
          deps.emitLog(log('error', `No se pudo marcar procesado (${key}): ${errMsg(err)}`));
        }
      }

      if (event.type === 'message' && action.rule.mode === 'ai') {
        try {
          await deps.updateConversation(event.igAccountId, event.senderId, { status: 'ai' });
        } catch (err) {
          deps.emitLog(log('error', `No se pudo activar el modo IA: ${errMsg(err)}`));
        }
        deps.emitLog(log('rule_matched', `Regla "${action.rule.id}" activó modo IA`));
        await runAiTurn(event.igAccountId, event.senderId);
        return;
      }

      try {
        const result = await deps.sendMessage(event.igAccountId, action.recipient, action.text);
        if (result.ok) {
          deps.emitLog(log('rule_matched', `Regla "${action.rule.id}" respondió`));
          if (event.type === 'message') {
            try {
              await deps.recordMessage({
                igAccountId: event.igAccountId,
                userId: event.senderId,
                direction: 'out',
                text: action.text,
                mid: result.messageId ?? `out-${Date.now()}`,
                at: Date.now()
              });
            } catch (err) {
              deps.emitLog(log('error', `No se pudo registrar el mensaje: ${errMsg(err)}`));
            }
          }
        } else {
          deps.emitLog(log('error', `Falló el envío (regla ${action.rule.id}): ${result.error}`));
        }
      } catch (err) {
        deps.emitLog(log('error', `Falló el envío (regla ${action.rule.id}): ${errMsg(err)}`));
      }
    }
  };
}
