import type { ChatMessageDto, LeadStatus } from '../../shared/dtos';

export type AiReplyResult =
  | { ok: true; reply: string; handoff: boolean; handoffReason: string; lead: LeadStatus }
  | { ok: false; error: string };

export type LlmMessage = { role: 'user' | 'assistant'; content: string };

export type AiEngineOutput = {
  reply: string;
  handoff: boolean;
  handoffReason: string;
  lead: LeadStatus;
};

/** El seam inyectable: la implementación real llama a OpenAI; los tests pasan un fake. */
export type AiEngine = (args: {
  system: string;
  messages: LlmMessage[];
}) => Promise<AiEngineOutput>;

/** Historial (asc por 'at') → mensajes del LLM. 'in'→user, 'out'→assistant. Vacíos se omiten. */
export function buildMessages(history: ChatMessageDto[]): LlmMessage[] {
  return history
    .filter((m) => m.text.trim().length > 0)
    .map((m) => ({ role: m.direction === 'in' ? 'user' : 'assistant', content: m.text }));
}

export function createAiResponder(opts: { systemPrompt: string; engine: AiEngine }) {
  return async function aiReply(history: ChatMessageDto[]): Promise<AiReplyResult> {
    const messages = buildMessages(history);
    if (messages.length === 0) {
      return { ok: false, error: 'Sin mensajes del usuario para responder' };
    }
    try {
      const out = await opts.engine({ system: opts.systemPrompt, messages });
      return {
        ok: true,
        reply: out.reply,
        handoff: out.handoff === true,
        handoffReason: out.handoffReason ?? '',
        lead: out.lead ?? 'unknown'
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  };
}
