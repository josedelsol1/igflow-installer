import { useCallback, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  type EdgeChange,
  type NodeMouseHandler
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

type Flow = Awaited<ReturnType<typeof window.igflow.listFlows>>[number];
type FlowGraphNode = Flow['graph']['nodes'][number];
type FlowGraphEdge = Flow['graph']['edges'][number];
type FlowNodeType = FlowGraphNode['type'];
type FlowTrigger = NonNullable<FlowGraphNode['data']['trigger']>;

type EditorNodeData = {
  kind: FlowNodeType;
  text?: string;
  options?: string[];
  trigger?: FlowTrigger;
  label: string;
};

type EditorNode = Node<EditorNodeData>;
type EditorEdge = Edge<{ option?: string }>;

const KIND_LABEL: Record<FlowNodeType, string> = {
  trigger: '🚀 disparador',
  message: '✉️ mensaje',
  question: '❓ pregunta',
  ai: '🧠 IA',
  handoff: '🙋 derivar',
  end: '🏁 fin'
};

let idSeq = 0;
const nextId = (prefix: string): string => `${prefix}-${Date.now()}-${idSeq++}`;

const toEditorNodes = (flow: Flow | null): EditorNode[] => {
  if (!flow || flow.graph.nodes.length === 0) {
    return [
      {
        id: nextId('trigger'),
        type: 'default',
        position: { x: 40, y: 40 },
        data: {
          kind: 'trigger',
          trigger: { kind: 'dm_keyword', keywords: [] },
          label: KIND_LABEL.trigger
        }
      }
    ];
  }
  return flow.graph.nodes.map((n) => ({
    id: n.id,
    type: 'default',
    position: n.position,
    data: {
      kind: n.type,
      text: n.data.text,
      options: n.data.options,
      trigger: n.data.trigger,
      label: KIND_LABEL[n.type]
    }
  }));
};

const toEditorEdges = (flow: Flow | null): EditorEdge[] => {
  if (!flow) return [];
  return flow.graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.data?.option,
    data: { option: e.data?.option }
  }));
};

export function FlowEditor({
  flow,
  selectedAccountId,
  onClose
}: {
  flow: Flow | null;
  selectedAccountId: string | null;
  onClose: () => void;
}): React.JSX.Element {
  const [name, setName] = useState(flow?.name ?? '');
  const [nodes, setNodes] = useState<EditorNode[]>(() => toEditorNodes(flow));
  const [edges, setEdges] = useState<EditorEdge[]>(() => toEditorEdges(flow));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = nodes.find((n) => n.id === selectedId) ?? null;

  const onNodesChange = useCallback(
    (changes: NodeChange<EditorNode>[]) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange<EditorEdge>[]) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      const sourceNode = nodes.find((n) => n.id === connection.source);
      let option: string | undefined;
      if (sourceNode?.data.kind === 'question') {
        const answer = window.prompt('Opción para esta rama (debe matchear la respuesta)');
        if (!answer || answer.trim() === '') return;
        option = answer.trim();
      }
      const newEdge: EditorEdge = {
        id: nextId('e'),
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle,
        targetHandle: connection.targetHandle,
        label: option,
        data: { option }
      };
      setEdges((eds) => addEdge<EditorEdge>(newEdge, eds));
    },
    [nodes]
  );

  const onNodeClick: NodeMouseHandler<EditorNode> = useCallback((_e, node) => {
    setSelectedId(node.id);
  }, []);

  const addNode = (kind: Exclude<FlowNodeType, 'trigger'>): void => {
    const id = nextId(kind);
    setNodes((nds) => [
      ...nds,
      {
        id,
        type: 'default',
        position: { x: 80 + ((nds.length * 60) % 400), y: 140 + ((nds.length * 90) % 360) },
        data: {
          kind,
          label: KIND_LABEL[kind],
          ...(kind === 'question' ? { options: [] } : {})
        }
      }
    ]);
  };

  const updateSelectedData = (patch: Partial<EditorNodeData>): void => {
    if (!selectedId) return;
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedId ? { ...n, data: { ...n.data, ...patch } } : n))
    );
  };

  const save = (): void => {
    setError(null);
    const graphNodes: FlowGraphNode[] = nodes.map((n) => ({
      id: n.id,
      type: n.data.kind,
      position: n.position,
      data: {
        ...(n.data.trigger ? { trigger: n.data.trigger } : {}),
        ...(n.data.text !== undefined ? { text: n.data.text } : {}),
        ...(n.data.options !== undefined ? { options: n.data.options } : {})
      }
    }));
    const graphEdges: FlowGraphEdge[] = edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      ...(e.data?.option ? { data: { option: e.data.option } } : {})
    }));
    window.igflow
      .saveFlow({
        id: flow?.id,
        igAccountId: selectedAccountId ?? '',
        name,
        active: flow?.active ?? true,
        graph: { nodes: graphNodes, edges: graphEdges }
      })
      .then(() => onClose())
      .catch((err) => setError(String(err)));
  };

  return (
    <div className="flow-editor">
      <div className="flow-editor-toolbar">
        <input
          type="text"
          placeholder="Nombre del flujo"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="flow-editor-palette">
          <button onClick={() => addNode('message')}>+ Mensaje</button>
          <button onClick={() => addNode('question')}>+ Pregunta</button>
          <button onClick={() => addNode('ai')}>+ IA</button>
          <button onClick={() => addNode('handoff')}>+ Derivar</button>
          <button onClick={() => addNode('end')}>+ Fin</button>
        </div>
        <div className="actions">
          <button onClick={save} disabled={name.trim() === ''}>
            Guardar
          </button>
          <button onClick={onClose}>Cancelar</button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="flow-editor-body">
        <div className="flow-editor-canvas">
          <ReactFlow<EditorNode, EditorEdge>
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            fitView
          >
            <Background />
            <Controls />
          </ReactFlow>
        </div>
        <aside className="flow-editor-panel">
          {!selected && <p className="hint">Selecciona un nodo para configurarlo.</p>}
          {selected && (
            <>
              <h3>{KIND_LABEL[selected.data.kind]}</h3>
              {selected.data.kind === 'trigger' && (
                <>
                  <label>
                    <span>Disparador</span>
                    <select
                      value={selected.data.trigger?.kind ?? 'dm_keyword'}
                      onChange={(e) =>
                        updateSelectedData({
                          trigger: {
                            kind: e.target.value as FlowTrigger['kind'],
                            keywords: selected.data.trigger?.keywords ?? []
                          }
                        })
                      }
                    >
                      <option value="dm_keyword">DM con keyword</option>
                      <option value="story_reply">Respuesta a story</option>
                    </select>
                  </label>
                  <label>
                    <span>Keywords (separadas por coma, vacío = cualquier texto)</span>
                    <input
                      type="text"
                      value={(selected.data.trigger?.keywords ?? []).join(', ')}
                      onChange={(e) =>
                        updateSelectedData({
                          trigger: {
                            kind: selected.data.trigger?.kind ?? 'dm_keyword',
                            keywords: e.target.value
                              .split(',')
                              .map((k) => k.trim())
                              .filter(Boolean)
                          }
                        })
                      }
                    />
                  </label>
                </>
              )}
              {(selected.data.kind === 'message' || selected.data.kind === 'question') && (
                <label>
                  <span>Texto</span>
                  <textarea
                    value={selected.data.text ?? ''}
                    onChange={(e) => updateSelectedData({ text: e.target.value })}
                  />
                </label>
              )}
              {selected.data.kind === 'question' && (
                <label>
                  <span>Opciones (una por línea)</span>
                  <textarea
                    value={(selected.data.options ?? []).join('\n')}
                    onChange={(e) =>
                      updateSelectedData({
                        options: e.target.value
                          .split('\n')
                          .map((o) => o.trim())
                          .filter(Boolean)
                      })
                    }
                  />
                </label>
              )}
              {(selected.data.kind === 'ai' ||
                selected.data.kind === 'handoff' ||
                selected.data.kind === 'end') && (
                <p className="hint">Este nodo no tiene configuración adicional.</p>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
