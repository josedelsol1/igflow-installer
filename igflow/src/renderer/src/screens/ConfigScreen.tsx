import { useEffect, useState } from 'react';

type AppConfig = Awaited<ReturnType<typeof window.igflow.getConfig>>;
type ServerStatus = Awaited<ReturnType<typeof window.igflow.serverStatus>>;
type IgAccount = AppConfig['accounts'][number];

const EMPTY_ACCOUNT: IgAccount = { igAccountId: '', name: '', accessToken: '', systemPrompt: '' };

const FIELDS: Array<{ key: keyof AppConfig; label: string; secret?: boolean }> = [
  { key: 'metaAppSecret', label: 'Meta App Secret', secret: true },
  { key: 'metaVerifyToken', label: 'Verify Token (inventa uno y repítelo en Meta)' },
  { key: 'metaGraphBaseUrl', label: 'Graph API Base URL' },
  { key: 'waGraphBaseUrl', label: 'WhatsApp Graph Base URL' },
  { key: 'firebaseProjectId', label: 'Firebase Project ID' },
  { key: 'firebaseClientEmail', label: 'Firebase Client Email' },
  { key: 'firebasePrivateKey', label: 'Firebase Private Key', secret: true },
  { key: 'openaiApiKey', label: 'OpenAI API Key', secret: true },
  { key: 'aiModel', label: 'Modelo de IA (ej: gpt-4o-mini)' },
  { key: 'groqApiKey', label: 'Groq API Key', secret: true },
  { key: 'groqModel', label: 'Modelo Groq (ej: llama-3.3-70b-versatile)' }
];

export function ConfigScreen(): React.JSX.Element {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [accounts, setAccounts] = useState<IgAccount[]>([]);
  const [status, setStatus] = useState<ServerStatus>({ running: false });
  const [saved, setSaved] = useState(false);
  const [uiError, setUiError] = useState<string | null>(null);

  const loadAccounts = (): void => {
    window.igflow
      .listAccounts()
      .then(setAccounts)
      .catch((err) => setUiError(String(err)));
  };

  useEffect(() => {
    window.igflow
      .getConfig()
      .then(setConfig)
      .catch((err) => setUiError(String(err)));
    window.igflow
      .serverStatus()
      .then(setStatus)
      .catch((err) => setUiError(String(err)));
    loadAccounts();
    const off = window.igflow.onDataChanged((scope) => {
      if (scope === 'accounts') loadAccounts();
    });
    return off;
  }, []);

  if (!config) return <p className="hint">{uiError ?? 'Cargando…'}</p>;

  const set = (key: keyof AppConfig, value: string): void => {
    setSaved(false);
    setConfig({ ...config, [key]: key === 'serverPort' ? Number(value) : value });
  };

  const setAccount = (index: number, patch: Partial<IgAccount>): void => {
    setAccounts(accounts.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  };

  const addAccount = (): void => {
    setAccounts([...accounts, { ...EMPTY_ACCOUNT }]);
  };

  const saveAccountAt = (index: number): void => {
    setUiError(null);
    window.igflow
      .saveAccount(accounts[index])
      .then(loadAccounts)
      .catch((err) => setUiError(String(err)));
  };

  const removeAccount = (index: number): void => {
    setUiError(null);
    const account = accounts[index];
    // cuenta nueva sin persistir todavía (aún no tiene igAccountId guardado): solo sacarla del estado
    if (!account.igAccountId) {
      setAccounts(accounts.filter((_, i) => i !== index));
      return;
    }
    window.igflow
      .deleteAccount(account.igAccountId)
      .then(loadAccounts)
      .catch((err) => setUiError(String(err)));
  };

  const save = (): void => {
    setUiError(null);
    window.igflow
      .saveConfig(config)
      .then(() => setSaved(true))
      .catch((err) => setUiError(String(err)));
  };

  const start = (): void => {
    setUiError(null);
    window.igflow
      .startServer()
      .then(setStatus)
      .catch((err) => setStatus({ running: false, error: String(err) }));
  };

  const stop = (): void => {
    setUiError(null);
    window.igflow
      .stopServer()
      .then(() => setStatus({ running: false }))
      .catch((err) => setUiError(String(err)));
  };

  return (
    <main>
      <section className="fields accounts">
        <h2>Cuentas de Instagram</h2>
        {accounts.length === 0 && <p className="hint">Sin cuentas todavía.</p>}
        {accounts.map((account, i) => {
          const channel = account.channel ?? 'instagram';
          const isWhatsApp = channel === 'whatsapp';
          return (
            <div className="account-card" key={i}>
              <label>
                <span>Nombre</span>
                <input
                  type="text"
                  value={account.name}
                  onChange={(e) => setAccount(i, { name: e.target.value })}
                />
              </label>
              <label>
                <span>Canal</span>
                <select
                  value={channel}
                  onChange={(e) =>
                    setAccount(i, { channel: e.target.value as 'instagram' | 'whatsapp' })
                  }
                >
                  <option value="instagram">Instagram</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </label>
              <label>
                <span>{isWhatsApp ? 'Phone Number ID (WhatsApp)' : 'IG Account ID'}</span>
                <input
                  type="text"
                  value={account.igAccountId}
                  onChange={(e) => setAccount(i, { igAccountId: e.target.value })}
                />
              </label>
              <label>
                <span>Access Token</span>
                <input
                  type="password"
                  value={account.accessToken}
                  onChange={(e) => setAccount(i, { accessToken: e.target.value })}
                />
                <span className="hint">
                  {isWhatsApp
                    ? 'Token permanente de WhatsApp Cloud API'
                    : 'Token de acceso de la cuenta IG'}
                </span>
              </label>
              <label>
                <span>System prompt de IA para esta cuenta</span>
                <textarea
                  placeholder="vacío = usa el prompt por defecto"
                  value={account.systemPrompt}
                  onChange={(e) => setAccount(i, { systemPrompt: e.target.value })}
                />
              </label>
              <div className="actions">
                <button onClick={() => saveAccountAt(i)}>Guardar</button>
                <button onClick={() => removeAccount(i)}>Eliminar</button>
              </div>
            </div>
          );
        })}
        <div className="actions">
          <button onClick={addAccount}>Añadir cuenta</button>
        </div>
      </section>

      <section className="fields">
        <label>
          <span>Proveedor de IA</span>
          <select
            value={config.aiProvider}
            onChange={(e) => set('aiProvider', e.target.value as 'openai' | 'groq')}
          >
            <option value="groq">Groq (open-source, gratis)</option>
            <option value="openai">OpenAI</option>
          </select>
        </label>
        {FIELDS.map(({ key, label, secret }) => (
          <label key={key}>
            <span>{label}</span>
            <input
              type={secret ? 'password' : 'text'}
              value={String(config[key])}
              onChange={(e) => set(key, e.target.value)}
            />
          </label>
        ))}
        <label>
          <span>Puerto del servidor local</span>
          <input
            type="number"
            value={config.serverPort}
            onChange={(e) => set('serverPort', e.target.value)}
          />
        </label>
      </section>

      <section className="fields">
        <label>
          <span>System prompt de IA por defecto (si una cuenta no define el suyo)</span>
          <textarea
            className="ai-system-prompt"
            value={config.aiSystemPrompt}
            onChange={(e) => set('aiSystemPrompt', e.target.value)}
          />
        </label>
      </section>

      <section className="actions">
        <button onClick={save}>Guardar</button>
        {saved && <span className="ok">Guardado ✓</span>}
        {status.running ? (
          <button onClick={stop}>Detener servidor (puerto {status.port})</button>
        ) : (
          <button onClick={start}>Iniciar servidor</button>
        )}
        {status.error && <span className="error">{status.error}</span>}
        {uiError && <span className="error">{uiError}</span>}
      </section>

      <section className="hint">
        <p>
          Webhook local: <code>http://localhost:{config.serverPort}/api/meta/webhook</code>
        </p>
        <p>
          Meta exige HTTPS público. En desarrollo, expón el puerto con:{' '}
          <code>cloudflared tunnel --url http://localhost:{config.serverPort}</code> y registra en
          Meta la URL del túnel + <code>/api/meta/webhook</code>.
        </p>
      </section>
    </main>
  );
}
