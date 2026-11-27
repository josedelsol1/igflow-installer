export type FlowTrigger = { kind: 'dm_keyword' | 'story_reply'; keywords: string[] };

export type FlowNodeType = 'trigger' | 'message' | 'question' | 'ai' | 'handoff' | 'end';

// Nodo tal como lo produce React Flow (posición + data). El compilador solo mira id/type/data.
export type FlowGraphNode = {
  id: string;
  type: FlowNodeType;
  position: { x: number; y: number };
  data: {
    trigger?: FlowTrigger;
    text?: string;
    options?: string[];
  };
};

export type FlowGraphEdge = {
  id: string;
  source: string;
  target: string;
  data?: { option?: string };
};

export type FlowGraph = { nodes: FlowGraphNode[]; edges: FlowGraphEdge[] };

export type Flow = {
  id: string;
  igAccountId: string;
  name: string;
  active: boolean;
  graph: FlowGraph;
};
