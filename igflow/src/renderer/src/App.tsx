import { useEffect, useState } from 'react';
import { ConfigScreen } from './screens/ConfigScreen';
import { LogsScreen } from './screens/LogsScreen';
import { RulesScreen } from './screens/RulesScreen';
import { InboxScreen } from './screens/InboxScreen';
import { FlowsScreen } from './screens/FlowsScreen';

export type LogEntry = Parameters<Parameters<typeof window.igflow.onLogEntry>[0]>[0];
type AppConfig = Awaited<ReturnType<typeof window.igflow.getConfig>>;

const MAX_LOG_ENTRIES = 500;

type Tab = 'config' | 'rules' | 'flows' | 'inbox' | 'logs';

export default function App(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('config');
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [firebaseConfigured, setFirebaseConfigured] = useState(false);
  const [accounts, setAccounts] = useState<AppConfig['accounts']>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  useEffect(
    () =>
      window.igflow.onLogEntry((entry) =>
        setEntries((prev) => [entry, ...prev].slice(0, MAX_LOG_ENTRIES))
      ),
    []
  );

  useEffect(() => {
    window.igflow.getConfig().then((config) => {
      setFirebaseConfigured(config.firebaseProjectId !== '');
      setAccounts(config.accounts);
    });
  }, []);

  return (
    <div className="shell">
      <header>
        <h1>igflow</h1>
        <nav>
          <button className={tab === 'config' ? 'active' : ''} onClick={() => setTab('config')}>
            Configuración
          </button>
          <button className={tab === 'rules' ? 'active' : ''} onClick={() => setTab('rules')}>
            Reglas
          </button>
          <button className={tab === 'flows' ? 'active' : ''} onClick={() => setTab('flows')}>
            Flujos
          </button>
          <button className={tab === 'inbox' ? 'active' : ''} onClick={() => setTab('inbox')}>
            Conversaciones
          </button>
          <button className={tab === 'logs' ? 'active' : ''} onClick={() => setTab('logs')}>
            Logs {entries.length > 0 ? `(${entries.length})` : ''}
          </button>
        </nav>
        <select
          className="account-select"
          value={selectedAccountId ?? ''}
          onChange={(e) => setSelectedAccountId(e.target.value === '' ? null : e.target.value)}
        >
          <option value="">Todas las cuentas</option>
          {accounts.map((a) => (
            <option key={a.igAccountId} value={a.igAccountId}>
              {a.name || a.igAccountId}
            </option>
          ))}
        </select>
      </header>
      {tab === 'config' && <ConfigScreen />}
      {tab === 'rules' && (
        <RulesScreen
          firebaseConfigured={firebaseConfigured}
          selectedAccountId={selectedAccountId}
        />
      )}
      {tab === 'flows' && (
        <FlowsScreen
          firebaseConfigured={firebaseConfigured}
          selectedAccountId={selectedAccountId}
        />
      )}
      {tab === 'inbox' && (
        <InboxScreen
          firebaseConfigured={firebaseConfigured}
          selectedAccountId={selectedAccountId}
        />
      )}
      {tab === 'logs' && <LogsScreen entries={entries} />}
    </div>
  );
}
