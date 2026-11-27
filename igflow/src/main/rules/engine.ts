import type { CommentEvent, MessageEvent, NormalizedEvent } from '../meta/parse-webhook';

export type RuleTrigger = 'comment' | 'dm_keyword' | 'story_reply';

export type Rule = {
  id: string;
  igAccountId: string;
  active: boolean;
  trigger: RuleTrigger;
  keywords: string[]; // vacío = matchea cualquier texto
  mediaId?: string | null; // solo trigger comment: limita a un post; null/undefined = todos
  replyText: string;
  priority?: number; // menor primero; default 0
  mode?: 'text' | 'ai'; // default 'text'; lo interpreta automation, no el matcher
};

export type Recipient = { id: string } | { comment_id: string };

export type RuleAction = { rule: Rule; recipient: Recipient; text: string };

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function keywordsMatch(keywords: string[], text: string): boolean {
  if (keywords.length === 0) return true;
  const normalized = normalizeText(text);
  return keywords.some((k) => normalizeText(k).length > 0 && normalized.includes(normalizeText(k)));
}

function triggerFor(event: MessageEvent | CommentEvent): RuleTrigger {
  if (event.type === 'comment') return 'comment';
  return event.replyToStoryId ? 'story_reply' : 'dm_keyword';
}

/** Devuelve la acción de la primera regla activa que matchea, o null. */
export function findMatchingAction(rules: Rule[], event: NormalizedEvent): RuleAction | null {
  if (event.type === 'unknown') return null;
  if (event.type === 'message' && event.isEcho) return null;
  if (event.type === 'comment' && event.fromId === event.igAccountId) return null; // comentario propio

  const trigger = triggerFor(event);
  const text = event.type === 'comment' ? event.text : (event.text ?? '');
  const candidates = rules
    .filter((r) => r.active && r.trigger === trigger)
    .filter((r) => (event.type === 'comment' && r.mediaId ? r.mediaId === event.mediaId : true))
    .filter((r) => keywordsMatch(r.keywords, text))
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));

  const rule = candidates[0];
  if (!rule) return null;
  const recipient: Recipient =
    event.type === 'comment' ? { comment_id: event.commentId } : { id: event.senderId };
  return { rule, recipient, text: rule.replyText };
}
