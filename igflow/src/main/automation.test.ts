import { describe, expect, it, vi } from 'vitest';
import { createAutomation } from './automation';
import type { CommentEvent, MessageEvent } from './meta/parse-webhook';
import type { Rule } from './rules/engine';
import type { Flow } from './flows/types';

const msg = (over: Partial<MessageEvent> = {}): MessageEvent => ({
  type: 'message',
  channel: 'instagram',
  igAccountId: '178414',
  senderId: '1111',
  recipientId: '2222',
  messageId: 'm1',
  text: 'hola',
  isEcho: false,
  timestamp: Date.now(),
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
  timestamp: Date.now(),
  ...over
});

const rule = (over: Partial<Rule> = {}): Rule => ({
  id: 'r1',
  igAccountId: '178414',
  active: true,
  trigger: 'dm_keyword',
  keywords: [],
  replyText: 'gracias!',
  ...over
});

const makeDeps = () => ({
  loadRules: vi.fn().mockResolvedValue([]),
  sendMessage: vi.fn().mockResolvedValue({ ok: true as const, messageId: 'mid.x' }),
  persistEvent: vi.fn().mockResolvedValue(undefined),
  wasProcessed: vi.fn().mockResolvedValue(false),
  markProcessed: vi.fn().mockResolvedValue(undefined),
  upsertContact: vi.fn().mockResolvedValue(undefined),
  getConversationStatus: vi.fn().mockResolvedValue('bot' as const),
  recordMessage: vi.fn().mockResolvedValue(undefined),
  loadHistory: vi.fn().mockResolvedValue([]),
  aiReply: vi.fn().mockResolvedValue({
    ok: true as const,
    reply: 'IA dice hola',
    handoff: false,
    handoffReason: '',
    lead: 'warm' as const
  }),
  updateConversation: vi.fn().mockResolvedValue(undefined),
  emitLog: vi.fn(),
  loadFlows: vi.fn().mockResolvedValue([]),
  getFlowState: vi.fn().mockResolvedValue({ activeFlowId: null, currentNodeId: null })
});

describe('createAutomation (fase 2: motor de reglas)', () => {
  it('dm con keyword matcheada: persiste, marca procesado, envía a {id}, logs webhook+rule_matched', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ keywords: ['quiero'] })]);
    await createAutomation(deps).handleEvent(msg({ text: 'quiero info', messageId: 'm-ok' }));

    expect(deps.persistEvent).toHaveBeenCalledOnce();
    expect(deps.markProcessed).toHaveBeenCalledWith('msg:m-ok');
    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '1111' }, 'gracias!');
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'webhook' }));
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'rule_matched' }));
  });

  it('dm sin regla que matchee: no envía, log skipped', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ keywords: ['nomatch'] })]);
    await createAutomation(deps).handleEvent(msg({ text: 'hola' }));

    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.markProcessed).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'skipped', summary: expect.stringContaining('Sin regla') })
    );
  });

  it('comentario con keyword: envía a {comment_id}', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ trigger: 'comment', keywords: ['quiero'] })]);
    await createAutomation(deps).handleEvent(comment({ text: 'QUIERO', commentId: 'c-ok' }));

    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { comment_id: 'c-ok' }, 'gracias!');
    expect(deps.markProcessed).toHaveBeenCalledWith('comment:c-ok');
  });

  it('comentario propio: no envía', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ trigger: 'comment', keywords: [] })]);
    await createAutomation(deps).handleEvent(comment({ fromId: '178414', igAccountId: '178414' }));

    expect(deps.sendMessage).not.toHaveBeenCalled();
  });

  it('echo: persiste pero NO responde (evita loop)', async () => {
    const deps = makeDeps();
    await createAutomation(deps).handleEvent(msg({ isEcho: true }));

    expect(deps.persistEvent).toHaveBeenCalledOnce();
    expect(deps.sendMessage).not.toHaveBeenCalled();
  });

  it('duplicado (wasProcessed true): solo log skipped, NO persiste ni envía', async () => {
    const deps = makeDeps();
    deps.wasProcessed.mockResolvedValue(true);
    await createAutomation(deps).handleEvent(msg({ messageId: 'dup-1' }));

    expect(deps.persistEvent).not.toHaveBeenCalled();
    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'skipped', summary: expect.stringContaining('duplicado') })
    );
    expect(deps.emitLog).toHaveBeenCalledOnce();
  });

  it('evento con timestamp de hace 2 días: no envía, log skipped con "ventana"', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ keywords: [] })]);
    const twoDaysAgo = Date.now() - 2 * 24 * 60 * 60 * 1000;
    await createAutomation(deps).handleEvent(msg({ timestamp: twoDaysAgo }));

    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'skipped', summary: expect.stringContaining('ventana') })
    );
  });

  it('loadRules lanza: log error, no envía', async () => {
    const deps = makeDeps();
    deps.loadRules.mockRejectedValue(new Error('firestore caído'));
    await createAutomation(deps).handleEvent(msg());

    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' }));
  });

  it('fallo de envío: log error', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ keywords: [] })]);
    deps.sendMessage.mockResolvedValue({ ok: false as const, error: 'token vencido' });
    await createAutomation(deps).handleEvent(msg());

    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', summary: expect.stringContaining('token vencido') })
    );
  });

  it('wasProcessed lanza: se procesa igual (best-effort) y se loguea error', async () => {
    const deps = makeDeps();
    deps.wasProcessed.mockRejectedValue(new Error('firestore caído'));
    deps.loadRules.mockResolvedValue([rule({ keywords: [] })]);
    await createAutomation(deps).handleEvent(msg());

    expect(deps.persistEvent).toHaveBeenCalledOnce();
    expect(deps.sendMessage).toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' }));
  });

  it('upsert de contacto: llamado con los campos correctos para dm', async () => {
    const deps = makeDeps();
    const ts = Date.now();
    await createAutomation(deps).handleEvent(
      msg({ senderId: '5555', igAccountId: '178414', timestamp: ts })
    );

    expect(deps.upsertContact).toHaveBeenCalledWith({
      igAccountId: '178414',
      userId: '5555',
      lastIncomingAt: ts
    });
  });

  it('upsert de contacto: mensaje WA con senderName pasa username', async () => {
    const deps = makeDeps();
    const ts = Date.now();
    await createAutomation(deps).handleEvent(
      msg({
        senderId: '56922222222',
        igAccountId: 'pn-123',
        timestamp: ts,
        channel: 'whatsapp',
        senderName: 'Cliente X'
      })
    );

    expect(deps.upsertContact).toHaveBeenCalledWith({
      igAccountId: 'pn-123',
      userId: '56922222222',
      lastIncomingAt: ts,
      username: 'Cliente X'
    });
  });

  it('upsert de contacto: llamado con los campos correctos para comment', async () => {
    const deps = makeDeps();
    const ts = Date.now();
    await createAutomation(deps).handleEvent(
      comment({ fromId: '9999', fromUsername: 'cliente_x', igAccountId: '178414', timestamp: ts })
    );

    expect(deps.upsertContact).toHaveBeenCalledWith({
      igAccountId: '178414',
      userId: '9999',
      username: 'cliente_x',
      lastIncomingAt: ts
    });
  });

  it('evento unknown: no responde', async () => {
    const deps = makeDeps();
    await createAutomation(deps).handleEvent({ type: 'unknown', igAccountId: '178414' });

    expect(deps.persistEvent).toHaveBeenCalledOnce();
    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.upsertContact).not.toHaveBeenCalled();
  });
});

describe('createAutomation (fase 3: historial de conversaciones y modo humano)', () => {
  it('entrante no-echo: registra mensaje "in" con mid y userId=senderId', async () => {
    const deps = makeDeps();
    const ts = Date.now();
    await createAutomation(deps).handleEvent(
      msg({ senderId: '5555', messageId: 'm-in-1', text: 'hola', timestamp: ts })
    );

    expect(deps.recordMessage).toHaveBeenCalledWith({
      igAccountId: '178414',
      userId: '5555',
      direction: 'in',
      text: 'hola',
      mid: 'm-in-1',
      at: ts
    });
  });

  it('echo: registra mensaje "out" con userId=recipientId y no evalúa reglas', async () => {
    const deps = makeDeps();
    const ts = Date.now();
    await createAutomation(deps).handleEvent(
      msg({
        isEcho: true,
        recipientId: '2222',
        messageId: 'm-echo-1',
        text: 'ya te respondi',
        timestamp: ts
      })
    );

    expect(deps.recordMessage).toHaveBeenCalledWith({
      igAccountId: '178414',
      userId: '2222',
      direction: 'out',
      text: 'ya te respondi',
      mid: 'm-echo-1',
      at: ts
    });
    expect(deps.loadRules).not.toHaveBeenCalled();
    expect(deps.sendMessage).not.toHaveBeenCalled();
  });

  it('status human: no llama loadRules ni sendMessage, log skipped', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('human');
    await createAutomation(deps).handleEvent(msg());

    expect(deps.loadRules).not.toHaveBeenCalled();
    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'skipped', summary: expect.stringContaining('modo humano') })
    );
  });

  it('status human no bloquea comentarios: comentario con regla matcheada envía igual', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('human');
    deps.loadRules.mockResolvedValue([rule({ trigger: 'comment', keywords: ['quiero'] })]);
    await createAutomation(deps).handleEvent(comment({ text: 'QUIERO', commentId: 'c-human' }));

    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { comment_id: 'c-human' }, 'gracias!');
    expect(deps.getConversationStatus).not.toHaveBeenCalled();
  });

  it('envío exitoso de regla en dm: registra "out" con el messageId del resultado', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ keywords: ['quiero'] })]);
    deps.sendMessage.mockResolvedValue({ ok: true as const, messageId: 'mid.reply-1' });
    await createAutomation(deps).handleEvent(
      msg({ text: 'quiero info', senderId: '5555', messageId: 'm-req-1' })
    );

    expect(deps.recordMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        igAccountId: '178414',
        userId: '5555',
        direction: 'out',
        text: 'gracias!',
        mid: 'mid.reply-1'
      })
    );
  });

  it('getConversationStatus lanza: se procesa como bot (envía) y loguea error', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockRejectedValue(new Error('firestore caído'));
    deps.loadRules.mockResolvedValue([rule({ keywords: [] })]);
    await createAutomation(deps).handleEvent(msg());

    expect(deps.sendMessage).toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' }));
  });

  it('recordMessage lanza: no bloquea el flujo (la regla igual responde)', async () => {
    const deps = makeDeps();
    deps.recordMessage.mockRejectedValue(new Error('firestore caído'));
    deps.loadRules.mockResolvedValue([rule({ keywords: [] })]);
    await createAutomation(deps).handleEvent(msg());

    expect(deps.sendMessage).toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' }));
  });
});

describe('createAutomation (fase 4: modo IA)', () => {
  it('status ai: llama loadHistory + aiReply, envía el reply de la IA, registra "out", NO llama loadRules, log ai_reply', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('ai');
    await createAutomation(deps).handleEvent(msg({ senderId: '5555', messageId: 'm-ai-1' }));

    expect(deps.loadHistory).toHaveBeenCalledWith('178414', '5555');
    expect(deps.aiReply).toHaveBeenCalled();
    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, 'IA dice hola');
    expect(deps.recordMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        igAccountId: '178414',
        userId: '5555',
        direction: 'out',
        text: 'IA dice hola'
      })
    );
    expect(deps.loadRules).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ai_reply' }));
  });

  it('status ai con aiReply ok:false: log error, NO envía', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('ai');
    deps.aiReply.mockResolvedValue({ ok: false, error: 'sin api key' });
    await createAutomation(deps).handleEvent(msg());

    expect(deps.sendMessage).not.toHaveBeenCalled();
    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', summary: expect.stringContaining('sin api key') })
    );
  });

  it('status ai con handoff:true: tras enviar, updateConversation(status:human) y log handoff', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('ai');
    deps.aiReply.mockResolvedValue({
      ok: true,
      reply: 'te derivo con un humano',
      handoff: true,
      handoffReason: 'quiere hablar con alguien',
      lead: 'hot'
    });
    await createAutomation(deps).handleEvent(msg({ senderId: '5555' }));

    expect(deps.sendMessage).toHaveBeenCalled();
    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', { status: 'human' });
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'handoff' }));
  });

  it('lead "hot": updateConversation({lead:"hot"})', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('ai');
    deps.aiReply.mockResolvedValue({
      ok: true,
      reply: 'ok',
      handoff: false,
      handoffReason: '',
      lead: 'hot'
    });
    await createAutomation(deps).handleEvent(msg({ senderId: '5555' }));

    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', { lead: 'hot' });
  });

  it('lead "unknown": NO llama updateConversation con lead', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('ai');
    deps.aiReply.mockResolvedValue({
      ok: true,
      reply: 'ok',
      handoff: false,
      handoffReason: '',
      lead: 'unknown'
    });
    await createAutomation(deps).handleEvent(msg({ senderId: '5555' }));

    expect(deps.updateConversation).not.toHaveBeenCalledWith(
      '178414',
      '5555',
      expect.objectContaining({ lead: expect.anything() })
    );
  });

  it('regla mode:"ai" matcheada en DM bot: updateConversation(status:ai) + runAiTurn, NO envía el texto fijo de la regla', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ mode: 'ai', keywords: [], replyText: 'fijo' })]);
    await createAutomation(deps).handleEvent(msg({ senderId: '5555' }));

    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', { status: 'ai' });
    expect(deps.aiReply).toHaveBeenCalled();
    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, 'IA dice hola');
    expect(deps.sendMessage).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), 'fijo');
  });

  it('regla mode:"ai" en COMMENT: se ignora el modo IA, envía action.text como private reply normal', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([
      rule({ trigger: 'comment', mode: 'ai', keywords: ['quiero'], replyText: 'gracias!' })
    ]);
    await createAutomation(deps).handleEvent(comment({ text: 'QUIERO', commentId: 'c-ai' }));

    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { comment_id: 'c-ai' }, 'gracias!');
    expect(deps.aiReply).not.toHaveBeenCalled();
    expect(deps.updateConversation).not.toHaveBeenCalled();
  });

  it('regla mode:"text" (o sin mode): comportamiento fase 3 intacto (envía texto fijo)', async () => {
    const deps = makeDeps();
    deps.loadRules.mockResolvedValue([rule({ mode: 'text', keywords: [], replyText: 'fijo' })]);
    await createAutomation(deps).handleEvent(msg({ senderId: '5555' }));

    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, 'fijo');
    expect(deps.aiReply).not.toHaveBeenCalled();
    expect(deps.updateConversation).not.toHaveBeenCalled();
  });

  it('loadHistory que lanza: runAiTurn sigue con history vacío (aiReply igual se llama)', async () => {
    const deps = makeDeps();
    deps.getConversationStatus.mockResolvedValue('ai');
    deps.loadHistory.mockRejectedValue(new Error('firestore caído'));
    await createAutomation(deps).handleEvent(msg());

    expect(deps.aiReply).toHaveBeenCalledWith('178414', []);
    expect(deps.sendMessage).toHaveBeenCalled();
  });
});

type FlowNode = Flow['graph']['nodes'][number];
type FlowEdge = Flow['graph']['edges'][number];

const fnode = (id: string, type: FlowNode['type'], data: FlowNode['data'] = {}): FlowNode => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data
});

const fedge = (id: string, source: string, target: string, option?: string): FlowEdge => ({
  id,
  source,
  target,
  ...(option ? { data: { option } } : {})
});

const flow = (over: Partial<Flow> = {}): Flow => ({
  id: 'f1',
  igAccountId: '178414',
  name: 'Flujo test',
  active: true,
  graph: { nodes: [], edges: [] },
  ...over
});

describe('createAutomation (fase 5: flujos)', () => {
  it('DM sin flujo activo que matchea un flujo: startFlow, envía el mensaje y guarda activeFlowId+currentNodeId (espera en question)', async () => {
    const deps = makeDeps();
    const f = flow({
      graph: {
        nodes: [
          fnode('t1', 'trigger', { trigger: { kind: 'dm_keyword', keywords: ['hola'] } }),
          fnode('q1', 'question', { text: '¿Sigues?', options: ['si', 'no'] })
        ],
        edges: [fedge('e1', 't1', 'q1')]
      }
    });
    deps.loadFlows.mockResolvedValue([f]);
    await createAutomation(deps).handleEvent(msg({ text: 'hola', senderId: '5555' }));

    expect(deps.markProcessed).toHaveBeenCalled();
    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, '¿Sigues?');
    expect(deps.recordMessage).toHaveBeenCalledWith(
      expect.objectContaining({ userId: '5555', direction: 'out', text: '¿Sigues?' })
    );
    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', {
      activeFlowId: 'f1',
      currentNodeId: 'q1'
    });
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'flow_step' }));
    expect(deps.loadRules).not.toHaveBeenCalled();
  });

  it('DM con flujo activo en una question: resume por la opción, envía el siguiente mensaje y limpia el estado al terminar', async () => {
    const deps = makeDeps();
    const f = flow({
      graph: {
        nodes: [
          fnode('t1', 'trigger', { trigger: { kind: 'dm_keyword', keywords: ['hola'] } }),
          fnode('q1', 'question', { text: '¿Sigues?', options: ['si', 'no'] }),
          fnode('m2', 'message', { text: 'Genial!' }),
          fnode('e1', 'end')
        ],
        edges: [fedge('e0', 't1', 'q1'), fedge('e2', 'q1', 'm2', 'si'), fedge('e3', 'm2', 'e1')]
      }
    });
    deps.getFlowState.mockResolvedValue({ activeFlowId: 'f1', currentNodeId: 'q1' });
    deps.loadFlows.mockResolvedValue([f]);
    await createAutomation(deps).handleEvent(msg({ text: 'si', senderId: '5555' }));

    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, 'Genial!');
    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', {
      activeFlowId: null,
      currentNodeId: null
    });
  });

  it('flujo que llega a un nodo ai: updateConversation status ai y limpia el flujo', async () => {
    const deps = makeDeps();
    const f = flow({
      graph: {
        nodes: [
          fnode('t1', 'trigger', { trigger: { kind: 'dm_keyword', keywords: ['hola'] } }),
          fnode('a1', 'ai')
        ],
        edges: [fedge('e1', 't1', 'a1')]
      }
    });
    deps.loadFlows.mockResolvedValue([f]);
    await createAutomation(deps).handleEvent(msg({ text: 'hola', senderId: '5555' }));

    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', {
      status: 'ai',
      activeFlowId: null,
      currentNodeId: null
    });
    expect(deps.emitLog).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'flow_step', summary: expect.stringContaining('IA') })
    );
  });

  it('flujo que llega a un nodo handoff: status human y limpia el flujo', async () => {
    const deps = makeDeps();
    const f = flow({
      graph: {
        nodes: [
          fnode('t1', 'trigger', { trigger: { kind: 'dm_keyword', keywords: ['hola'] } }),
          fnode('h1', 'handoff')
        ],
        edges: [fedge('e1', 't1', 'h1')]
      }
    });
    deps.loadFlows.mockResolvedValue([f]);
    await createAutomation(deps).handleEvent(msg({ text: 'hola', senderId: '5555' }));

    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', {
      status: 'human',
      activeFlowId: null,
      currentNodeId: null
    });
    expect(deps.emitLog).toHaveBeenCalledWith(expect.objectContaining({ kind: 'handoff' }));
  });

  it('flujo activo cuyo id ya no existe en loadFlows: limpia el estado y cae a reglas', async () => {
    const deps = makeDeps();
    deps.getFlowState.mockResolvedValue({ activeFlowId: 'missing', currentNodeId: 'q1' });
    deps.loadFlows.mockResolvedValue([]);
    deps.loadRules.mockResolvedValue([rule({ keywords: [] })]);
    await createAutomation(deps).handleEvent(msg({ senderId: '5555' }));

    expect(deps.updateConversation).toHaveBeenCalledWith('178414', '5555', {
      activeFlowId: null,
      currentNodeId: null
    });
    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, 'gracias!');
  });

  it('con flujo Y regla que matchearían: gana el flujo (no se envía la regla)', async () => {
    const deps = makeDeps();
    const f = flow({
      graph: {
        nodes: [
          fnode('t1', 'trigger', { trigger: { kind: 'dm_keyword', keywords: ['quiero'] } }),
          fnode('m1', 'message', { text: 'Flujo dice hola' }),
          fnode('e1', 'end')
        ],
        edges: [fedge('e0', 't1', 'm1'), fedge('e2', 'm1', 'e1')]
      }
    });
    deps.loadFlows.mockResolvedValue([f]);
    deps.loadRules.mockResolvedValue([
      rule({ keywords: ['quiero'], replyText: 'Regla dice hola' })
    ]);
    await createAutomation(deps).handleEvent(msg({ text: 'quiero info', senderId: '5555' }));

    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { id: '5555' }, 'Flujo dice hola');
    expect(deps.sendMessage).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'Regla dice hola'
    );
    expect(deps.loadRules).not.toHaveBeenCalled();
  });

  it('comentario nunca entra a flujo: sigue directo a reglas', async () => {
    const deps = makeDeps();
    const f = flow({
      graph: {
        nodes: [fnode('t1', 'trigger', { trigger: { kind: 'dm_keyword', keywords: [] } })],
        edges: []
      }
    });
    deps.loadFlows.mockResolvedValue([f]);
    deps.loadRules.mockResolvedValue([rule({ trigger: 'comment', keywords: ['hola'] })]);
    await createAutomation(deps).handleEvent(comment({ text: 'hola', commentId: 'c-flow' }));

    expect(deps.getFlowState).not.toHaveBeenCalled();
    expect(deps.loadFlows).not.toHaveBeenCalled();
    expect(deps.sendMessage).toHaveBeenCalledWith('178414', { comment_id: 'c-flow' }, 'gracias!');
  });
});
