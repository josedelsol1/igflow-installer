export type LogEntry = {
  at: string; // ISO timestamp
  kind:
    | 'server'
    | 'webhook'
    | 'reply_sent'
    | 'rule_matched'
    | 'skipped'
    | 'error'
    | 'ai_reply'
    | 'handoff'
    | 'flow_step';
  summary: string;
  detail?: unknown;
};
