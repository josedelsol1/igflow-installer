import { useEffect, useState } from 'react';

type Rule = Awaited<ReturnType<typeof window.igflow.listRules>>[number];
type RuleTrigger = Rule['trigger'];
type RuleMode = NonNullable<Rule['mode']>;

const TRIGGER_LABELS: Record<RuleTrigger, string> = {
  comment: 'Comentario en post',
  dm_keyword: 'DM con keyword',
  story_reply: 'Respuesta a story'
};

type FormState = {
  id?: string;
  trigger: RuleTrigger;
  keywordsText: string;
  mediaId: string;
  replyText: string;
  priority: number;
  active: boolean;
  mode: RuleMode;
};

const EMPTY_FORM: FormState = {
  trigger: 'dm_keyword',
  keywordsText: '',
  mediaId: '',
  replyText: '',
  priority: 0,
  active: true,
  mode: 'text'
};

const toFormState = (rule: Rule): FormState => ({
  id: rule.id,
  trigger: rule.trigger,
  keywordsText: rule.keywords.join(', '),
  mediaId: rule.mediaId ?? '',
  replyText: rule.replyText,
  priority: rule.priority ?? 0,
  active: rule.active,
  mode: rule.mode ?? 'text'
});

export function RulesScreen({
  firebaseConfigured,
  selectedAccountId
}: {
  firebaseConfigured: boolean;
  selectedAccountId: string | null;
}): React.JSX.Element {
  const [rules, setRules] = useState<Rule[]>([]);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = (): void => {
    window.igflow
      .listRules()
      .then(setRules)
      .catch((err) => setError(String(err)));
  };

  useEffect(() => {
    if (!firebaseConfigured) return;
    refresh();
    return window.igflow.onDataChanged((scope) => {
      if (scope === 'rules') refresh();
    });
  }, [firebaseConfigured]);

  if (!firebaseConfigured) {
    return (
      <main>
        <p className="hint">
          Configura Firebase en la pestaña Configuración para usar esta sección.
        </p>
      </main>
    );
  }

  const visibleRules = rules.filter(
    (rule) =>
      selectedAccountId === null || !rule.igAccountId || rule.igAccountId === selectedAccountId
  );

  const save = (): void => {
    if (!form) return;
    setError(null);
    const keywords = form.keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    window.igflow
      .saveRule({
        id: form.id,
        igAccountId: selectedAccountId ?? '',
        trigger: form.trigger,
        keywords,
        mediaId:
          form.trigger === 'comment'
            ? form.mediaId.trim() === ''
              ? null
              : form.mediaId.trim()
            : null,
        replyText: form.replyText,
        priority: form.priority,
        active: form.active,
        mode: form.mode
      })
      .then(() => {
        setForm(null);
        refresh();
      })
      .catch((err) => setError(String(err)));
  };

  const toggleActive = (rule: Rule): void => {
    setError(null);
    window.igflow
      .saveRule({ ...rule, active: !rule.active })
      .then(() => refresh())
      .catch((err) => setError(String(err)));
  };

  const remove = (rule: Rule): void => {
    if (!window.confirm(`¿Eliminar la regla "${rule.replyText.slice(0, 30)}"?`)) return;
    setError(null);
    window.igflow
      .deleteRule(rule.id)
      .then(() => refresh())
      .catch((err) => setError(String(err)));
  };

  return (
    <main>
      {!form && <button onClick={() => setForm(EMPTY_FORM)}>Nueva regla</button>}
      {error && <p className="error">{error}</p>}

      {form && (
        <section className="rule-form">
          <label>
            <span>Disparador</span>
            <select
              value={form.trigger}
              onChange={(e) => setForm({ ...form, trigger: e.target.value as RuleTrigger })}
            >
              <option value="comment">Comentario en post</option>
              <option value="dm_keyword">DM con keyword</option>
              <option value="story_reply">Respuesta a story</option>
            </select>
          </label>
          <label>
            <span>Keywords (separadas por coma, vacío = cualquier texto)</span>
            <input
              type="text"
              value={form.keywordsText}
              onChange={(e) => setForm({ ...form, keywordsText: e.target.value })}
            />
          </label>
          {form.trigger === 'comment' && (
            <label>
              <span>Media ID</span>
              <input
                type="text"
                placeholder="vacío = todos los posts"
                value={form.mediaId}
                onChange={(e) => setForm({ ...form, mediaId: e.target.value })}
              />
            </label>
          )}
          <label>
            <span>Modo de respuesta</span>
            <select
              value={form.mode}
              onChange={(e) => setForm({ ...form, mode: e.target.value as RuleMode })}
            >
              <option value="text">Responder con texto</option>
              <option value="ai">Responder con IA</option>
            </select>
          </label>
          <label>
            <span>Texto de respuesta{form.mode === 'ai' ? ' (opcional, IA responde)' : ''}</span>
            <textarea
              value={form.replyText}
              onChange={(e) => setForm({ ...form, replyText: e.target.value })}
            />
          </label>
          <label>
            <span>Prioridad (menor = primero)</span>
            <input
              type="number"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <span>Activa</span>
          </label>
          <div className="actions">
            <button onClick={save} disabled={form.mode === 'text' && form.replyText.trim() === ''}>
              Guardar
            </button>
            <button onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </section>
      )}

      <ul className="rules-list">
        {visibleRules.length === 0 && !form && <li className="hint">Sin reglas todavía.</li>}
        {visibleRules.map((rule) => (
          <li key={rule.id}>
            <div>
              <b>{TRIGGER_LABELS[rule.trigger]}</b>
              {rule.mode === 'ai' && <span className="badge-ai">IA</span>}
              <span className="badge-account">{rule.igAccountId || 'todas'}</span>
              <span className={rule.active ? 'ok' : 'error'}>
                {rule.active ? 'activa' : 'inactiva'}
              </span>
            </div>
            <p>{rule.keywords.join(', ') || '(cualquier texto)'}</p>
            <p>{rule.replyText.slice(0, 80)}</p>
            <div className="actions">
              <button onClick={() => setForm(toFormState(rule))}>Editar</button>
              <button onClick={() => toggleActive(rule)}>
                {rule.active ? 'Desactivar' : 'Activar'}
              </button>
              <button onClick={() => remove(rule)}>Eliminar</button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
