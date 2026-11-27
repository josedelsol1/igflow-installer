export type LeadStatus = 'cold' | 'warm' | 'hot' | 'unknown';

export type ConversationDto = {
  id: string; // `${igAccountId}_${userId}`
  igAccountId: string;
  userId: string;
  username?: string;
  lastMessageAt: number;
  lastMessageText: string;
  status: 'bot' | 'ai' | 'human';
  lead?: LeadStatus;
  activeFlowId?: string | null;
  currentNodeId?: string | null;
};

export type ChatMessageDto = {
  id: string; // mid
  direction: 'in' | 'out';
  text: string;
  at: number;
};

export type DataChangedScope = 'rules' | 'conversations' | 'flows' | 'accounts';
