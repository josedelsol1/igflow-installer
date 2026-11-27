import { useEffect, useState } from 'react';
import { FlowEditor } from './FlowEditor';

type Flow = Awaited<ReturnType<typeof window.igflow.listFlows>>[number];

export function FlowsScreen({
  firebaseConfigured,
  selectedAccountId
}: {
  firebaseConfigured: boolean;
  selectedAccountId: string | null;
}): React.JSX.Element {
  const [flows, setFlows] = useState<Flow[]>([]);
  const [editing, setEditing] = useState<Flow | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = (): void => {
    window.igflow
      .listFlows()
      .then(setFlows)
      .catch((err) => setError(String(err)));
  };

  useEffect(() => {
    if (!firebaseConfigured) return;
    refresh();
    return window.igflow.onDataChanged((scope) => {
      if (scope === 'flows') refresh();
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

  if (editing) {
    return (
      <FlowEditor
        flow={editing === 'new' ? null : editing}
        selectedAccountId={selectedAccountId}
        onClose={() => {
          setEditing(null);
          refresh();
        }}
      />
    );
  }

  const visibleFlows = flows.filter(
    (flow) =>
      selectedAccountId === null || !flow.igAccountId || flow.igAccountId === selectedAccountId
  );

  const toggleActive = (flow: Flow): void => {
    setError(null);
    window.igflow
      .saveFlow({ ...flow, active: !flow.active })
      .then(() => refresh())
      .catch((err) => setError(String(err)));
  };

  const remove = (flow: Flow): void => {
    if (!window.confirm(`¿Eliminar el flujo "${flow.name}"?`)) return;
    setError(null);
    window.igflow
      .deleteFlow(flow.id)
      .then(() => refresh())
      .catch((err) => setError(String(err)));
  };

  return (
    <main>
      <button onClick={() => setEditing('new')}>Nuevo flujo</button>
      {error && <p className="error">{error}</p>}
      <ul className="rules-list">
        {visibleFlows.length === 0 && <li className="hint">Sin flujos todavía.</li>}
        {visibleFlows.map((flow) => (
          <li key={flow.id}>
            <div>
              <b>{flow.name || '(sin nombre)'}</b>
              <span className="badge-account">{flow.igAccountId || 'todas'}</span>
              <span className={flow.active ? 'ok' : 'error'}>
                {flow.active ? 'activo' : 'inactivo'}
              </span>
            </div>
            <p>{flow.graph.nodes.length} nodos</p>
            <div className="actions">
              <button onClick={() => setEditing(flow)}>Editar</button>
              <button onClick={() => toggleActive(flow)}>
                {flow.active ? 'Desactivar' : 'Activar'}
              </button>
              <button onClick={() => remove(flow)}>Eliminar</button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
