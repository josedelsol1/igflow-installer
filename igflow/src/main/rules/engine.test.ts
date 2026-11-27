import { describe, expect, it } from 'vitest';
import { findMatchingAction, normalizeText, type Rule } from './engine';
import type { CommentEvent, MessageEvent } from '../meta/parse-webhook';

const rule = (over: Partial<Rule> = {}): Rule => ({
  id: 'r1',
  igAccountId: '178414',
  active: true,
  trigger: 'dm_keyword',
  keywords: ['quiero'],
  replyText: 'gracias!',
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

const comment = (over: Partial<CommentEvent> = {}): CommentEvent => ({
  type: 'comment',
  igAccountId: '178414',
  commentId: 'c-1',
  mediaId: 'media-1',
  fromId: '9999',
  fromUsername: 'cliente_x',
  text: 'QUIERO',
  timestamp: 1,
  ...over
});

describe('normalizeText', () => {
  it('quita acentos, pasa a minúscula y recorta espacios', () => {
    expect(normalizeText('  Quiéro!! ')).toBe('quiero!!');
    expect(normalizeText('Quiéro')).toBe('quiero');
  });
});

describe('findMatchingAction', () => {
  it('matchea keyword insensible a mayúsculas y acentos', () => {
    const action = findMatchingAction([rule()], dm({ text: 'Quiéro!!' }));
    expect(action).not.toBeNull();
    expect(action?.rule.id).toBe('r1');
  });

  it('keywords: [] matchea cualquier texto', () => {
    const action = findMatchingAction([rule({ keywords: [] })], dm({ text: 'cualquier cosa' }));
    expect(action).not.toBeNull();
  });

  it('regla inactiva no matchea', () => {
    const action = findMatchingAction([rule({ active: false })], dm({ text: 'quiero' }));
    expect(action).toBeNull();
  });

  it('trigger comment solo matchea eventos de comentario', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'comment', keywords: ['quiero'] })],
      comment({ text: 'QUIERO' })
    );
    expect(action).not.toBeNull();
  });

  it('trigger story_reply matchea cuando replyToStoryId está presente', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'story_reply', keywords: [] })],
      dm({ replyToStoryId: 'story-7', text: 'me encantó' })
    );
    expect(action).not.toBeNull();
  });

  it('trigger dm_keyword no matchea un story_reply', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'dm_keyword', keywords: [] })],
      dm({ replyToStoryId: 'story-7', text: 'me encantó' })
    );
    expect(action).toBeNull();
  });

  it('mediaId limita el post: matchea el correcto', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'comment', keywords: [], mediaId: 'media-1' })],
      comment({ mediaId: 'media-1' })
    );
    expect(action).not.toBeNull();
  });

  it('mediaId limita el post: no matchea otro post', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'comment', keywords: [], mediaId: 'media-1' })],
      comment({ mediaId: 'media-OTRO' })
    );
    expect(action).toBeNull();
  });

  it('mediaId null/undefined matchea todos los posts', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'comment', keywords: [], mediaId: null })],
      comment({ mediaId: 'lo-que-sea' })
    );
    expect(action).not.toBeNull();
  });

  it('prioridad menor gana ante doble match', () => {
    const low = rule({ id: 'low-priority', priority: 5, keywords: [] });
    const high = rule({ id: 'high-priority', priority: 1, keywords: [] });
    const action = findMatchingAction([low, high], dm({ text: 'hola' }));
    expect(action?.rule.id).toBe('high-priority');
  });

  it('echo no matchea (devuelve null)', () => {
    const action = findMatchingAction([rule({ keywords: [] })], dm({ isEcho: true }));
    expect(action).toBeNull();
  });

  it('comentario propio (fromId === igAccountId) no matchea', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'comment', keywords: [] })],
      comment({ fromId: '178414', igAccountId: '178414' })
    );
    expect(action).toBeNull();
  });

  it('comment matcheado devuelve recipient {comment_id}', () => {
    const action = findMatchingAction(
      [rule({ trigger: 'comment', keywords: [] })],
      comment({ commentId: 'c-99' })
    );
    expect(action?.recipient).toEqual({ comment_id: 'c-99' });
  });

  it('dm matcheado devuelve recipient {id: senderId}', () => {
    const action = findMatchingAction([rule({ keywords: [] })], dm({ senderId: '5555' }));
    expect(action?.recipient).toEqual({ id: '5555' });
  });

  it('texto null (mensaje solo-adjunto) no matchea keywords no vacías', () => {
    const action = findMatchingAction([rule({ keywords: ['quiero'] })], dm({ text: null }));
    expect(action).toBeNull();
  });

  it('texto null (mensaje solo-adjunto) sí matchea keywords: []', () => {
    const action = findMatchingAction([rule({ keywords: [] })], dm({ text: null }));
    expect(action).not.toBeNull();
  });

  it('sin regla que matchee devuelve null', () => {
    const action = findMatchingAction([rule({ keywords: ['nomatch'] })], dm({ text: 'hola' }));
    expect(action).toBeNull();
  });

  it('regla con mode:"ai" matchea normal y RuleAction.rule.mode se preserva', () => {
    const action = findMatchingAction([rule({ mode: 'ai', keywords: [] })], dm({ text: 'hola' }));
    expect(action).not.toBeNull();
    expect(action?.rule.mode).toBe('ai');
  });

  it('evento unknown devuelve null', () => {
    const action = findMatchingAction([rule({ keywords: [] })], {
      type: 'unknown',
      igAccountId: '178414'
    });
    expect(action).toBeNull();
  });
});
