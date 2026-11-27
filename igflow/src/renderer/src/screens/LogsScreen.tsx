import type { LogEntry } from '../App';

export function LogsScreen({ entries }: { entries: LogEntry[] }): React.JSX.Element {
  return (
    <main>
      {entries.length === 0 && (
        <p className="hint">
          Sin eventos aún. Inicia el servidor y envía un DM (o corre scripts/simulate-webhook.mjs).
        </p>
      )}
      <ul className="logs">
        {entries.map((e, i) => (
          <li key={i} className={e.kind}>
            <time>{new Date(e.at).toLocaleTimeString()}</time>
            <b>{e.kind}</b>
            <span>{e.summary}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
