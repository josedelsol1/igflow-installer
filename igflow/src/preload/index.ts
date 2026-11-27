import { contextBridge, ipcRenderer } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';
import type { AppConfig, IgAccount } from '../main/config/config-store';
import type { Rule } from '../main/rules/engine';
import type { Flow } from '../main/flows/types';
import type { SendResult } from '../main/meta/send-message';
import type { LogEntry } from '../shared/log-entry';
import type { ChatMessageDto, ConversationDto, DataChangedScope } from '../shared/dtos';

export type ServerStatus = { running: boolean; port?: number; error?: string };

const api = {
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke('config:get'),
  saveConfig: (config: AppConfig): Promise<void> => ipcRenderer.invoke('config:save', config),
  startServer: (): Promise<ServerStatus> => ipcRenderer.invoke('server:start'),
  stopServer: (): Promise<void> => ipcRenderer.invoke('server:stop'),
  serverStatus: (): Promise<ServerStatus> => ipcRenderer.invoke('server:status'),
  onLogEntry: (cb: (entry: LogEntry) => void): (() => void) => {
    const listener = (_e: unknown, entry: LogEntry): void => cb(entry);
    ipcRenderer.on('log:entry', listener);
    return () => ipcRenderer.removeListener('log:entry', listener);
  },
  listRules: (): Promise<Rule[]> => ipcRenderer.invoke('rules:list'),
  saveRule: (rule: Omit<Rule, 'id'> & { id?: string }): Promise<{ id: string }> =>
    ipcRenderer.invoke('rules:save', rule),
  deleteRule: (id: string): Promise<void> => ipcRenderer.invoke('rules:delete', id),
  listConversations: (): Promise<ConversationDto[]> => ipcRenderer.invoke('conv:list'),
  listMessages: (conversationId: string): Promise<ChatMessageDto[]> =>
    ipcRenderer.invoke('conv:messages', conversationId),
  setConversationStatus: (conversationId: string, status: 'bot' | 'ai' | 'human'): Promise<void> =>
    ipcRenderer.invoke('conv:setStatus', { conversationId, status }),
  sendManualMessage: (args: {
    igAccountId: string;
    userId: string;
    text: string;
  }): Promise<SendResult> => ipcRenderer.invoke('conv:send', args),
  onDataChanged: (cb: (scope: DataChangedScope) => void): (() => void) => {
    const listener = (_e: unknown, scope: DataChangedScope): void => cb(scope);
    ipcRenderer.on('data:changed', listener);
    return () => ipcRenderer.removeListener('data:changed', listener);
  },
  listFlows: (): Promise<Flow[]> => ipcRenderer.invoke('flows:list'),
  saveFlow: (flow: Omit<Flow, 'id'> & { id?: string }): Promise<{ id: string }> =>
    ipcRenderer.invoke('flows:save', flow),
  deleteFlow: (id: string): Promise<void> => ipcRenderer.invoke('flows:delete', id),
  listAccounts: (): Promise<IgAccount[]> => ipcRenderer.invoke('accounts:list'),
  saveAccount: (account: IgAccount): Promise<void> => ipcRenderer.invoke('accounts:save', account),
  deleteAccount: (igAccountId: string): Promise<void> =>
    ipcRenderer.invoke('accounts:delete', igAccountId)
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI);
    contextBridge.exposeInMainWorld('igflow', api);
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI;
  // @ts-ignore (define in dts)
  window.igflow = api;
}

export type IgflowApi = typeof api;
