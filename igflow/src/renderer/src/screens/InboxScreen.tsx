import { useEffect, useRef, useState } from 'react';

type Conversation = Awaited<ReturnType<typeof window.igflow.listConversations>>[number];
type ChatMessage = Awaited<ReturnType<typeof window.igflow.listMessages>>[number];
type ConversationStatus = Conversation['status'];

const STATUS_ICON: Record<ConversationStatus, string> = {
  bot: '🤖',
  ai: '🧠',
  human: '🙋'
};

export function InboxScreen({
  firebaseConfigured,
  selectedAccountId
}: {
  firebaseConfigured: boolean;
  selectedAccountId: string | null;
}): React.JSX.Element {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  const refreshConversations = (): void => {
    window.igflow.listConversations().then(setConversations);
  };

  const refreshMessages = (conversationId: string): void => {
    window.igflow.listMessages(conversationId).then(setMessages);
  };

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    if (!firebaseConfigured) return;
    refreshConversations();
    return window.igflow.onDataChanged((scope) => {
      if (scope !== 'conversations') return;
      refreshConversations();
      if (selectedIdRef.current) refreshMessages(selectedIdRef.current);
    });
  }, [firebaseConfigured]);

  useEffect(() => {
    if (selectedId) refreshMessages(selectedId);
  }, [selectedId]);

  if (!firebaseConfigured) {
    return (
      <main>
        <p className="hint">
          Configura Firebase en la pestaña Configuración para usar esta sección.
        </p>
      </main>
    );
  }

  const send = (): void => {
    if (!selected || draft.trim() === '') return;
    setSendError(null);
    window.igflow
      .sendManualMessage({
        igAccountId: selected.igAccountId,
        userId: selected.userId,
        text: draft
      })
      .then((result) => {
        if (!result.ok) {
          setSendError(result.error);
          return;
        }
        setDraft('');
        refreshMessages(selected.id);
      })
      .catch((err) => setSendError(String(err)));
  };

  const setStatus = (status: ConversationStatus): void => {
    if (!selected) return;
    window.igflow.setConversationStatus(selected.id, status).then(() => refreshConversations());
  };

  const visibleConversations = conversations.filter(
    (c) => selectedAccountId === null || c.igAccountId === selectedAccountId
  );

  return (
    <main className="inbox">
      <ul className="conversations-list">
        {visibleConversations.length === 0 && <li className="hint">Sin conversaciones todavía.</li>}
        {visibleConversations.map((c) => (
          <li
            key={c.id}
            className={c.id === selectedId ? 'active' : ''}
            onClick={() => setSelectedId(c.id)}
          >
            <div>
              <b>{c.username ?? c.userId}</b>
              <span>{STATUS_ICON[c.status]}</span>
            </div>
            <p>{c.lastMessageText.slice(0, 60) || '[adjunto]'}</p>
            {c.lead && c.lead !== 'unknown' && (
              <span className={`lead-badge ${c.lead}`}>{c.lead}</span>
            )}
            <time>{new Date(c.lastMessageAt).toLocaleTimeString()}</time>
          </li>
        ))}
      </ul>

      <section className="thread">
        {!selected && <p className="hint">Elige una conversación.</p>}
        {selected && (
          <>
            <header className="thread-header">
              <b>{selected.username ?? selected.userId}</b>
              {selected.lead && selected.lead !== 'unknown' && (
                <span className={`lead-badge ${selected.lead}`}>{selected.lead}</span>
              )}
              <div className="actions">
                {selected.status === 'bot' && (
                  <>
                    <button onClick={() => setStatus('ai')}>Activar IA</button>
                    <button onClick={() => setStatus('human')}>Tomar control</button>
                  </>
                )}
                {selected.status === 'ai' && (
                  <>
                    <button onClick={() => setStatus('human')}>Tomar control</button>
                    <button onClick={() => setStatus('bot')}>Volver a bot</button>
                  </>
                )}
                {selected.status === 'human' && (
                  <>
                    <button onClick={() => setStatus('bot')}>Reactivar bot</button>
                    <button onClick={() => setStatus('ai')}>Activar IA</button>
                  </>
                )}
              </div>
            </header>
            <ul className="thread-messages">
              {messages.map((m) => (
                <li key={m.id} className={`msg ${m.direction}`}>
                  <p>{m.text}</p>
                  <time>{new Date(m.at).toLocaleTimeString()}</time>
                </li>
              ))}
            </ul>
            <div className="composer">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') send();
                }}
                placeholder="Escribe un mensaje…"
              />
              <button onClick={send}>Enviar</button>
              {sendError && <span className="error">{sendError}</span>}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
