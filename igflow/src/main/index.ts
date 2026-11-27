import { app, shell, BrowserWindow, ipcMain } from 'electron';
import { mkdirSync } from 'fs';
import { join } from 'path';
import type { Server } from 'http';
import type { Firestore } from 'firebase-admin/firestore';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { ConfigStore, type AppConfig, type IgAccount } from './config/config-store';
import { sendForAccount } from './meta/send-for-account';
import { initFirestore } from './firebase/admin';
import { createRuntime } from './runtime';
import {
  listConversationsInFirestore,
  listMessagesInFirestore,
  recordMessageInFirestore,
  updateConversationInFirestore
} from './firebase/conversations-repo';
import { deleteFlow, listFlows, saveFlow } from './firebase/flows-repo';
import {
  _resetAccountsCache,
  deleteAccount,
  getAccountsCached,
  loadAccounts,
  saveAccount
} from './firebase/accounts-repo';
import type { Rule } from './rules/engine';
import type { Flow } from './flows/types';
import type { LogEntry } from '../shared/log-entry';
import type { DataChangedScope } from '../shared/dtos';

// --- igflow wiring ---
type ServerStatus = { running: boolean; port?: number; error?: string };

const communityDataPath = join(app.getPath('appData'), 'IGFLOW Community');
mkdirSync(communityDataPath, { recursive: true, mode: 0o700 });
app.setPath('userData', communityDataPath);
const configStore = new ConfigStore(join(communityDataPath, 'config.json'));
let server: Server | null = null;
let runningPort: number | null = null;
let startPromise: Promise<ServerStatus> | null = null;

function emitLog(entry: LogEntry): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('log:entry', entry);
  }
}

function broadcastDataChanged(scope: DataChangedScope): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('data:changed', scope);
  }
}

// cache module-level de Firestore + firma de la config; re-init solo si cambió o no hay db
let db: Firestore | null = null;
let dbSignature = '';

function configSignature(config: AppConfig): string {
  return `${config.firebaseProjectId}|${config.firebaseClientEmail}|${config.firebasePrivateKey.length}`;
}

async function ensureDb(): Promise<Firestore | null> {
  const config = configStore.load();
  const signature = configSignature(config);
  if (!db || signature !== dbSignature) {
    db = await initFirestore(config);
    dbSignature = signature;
  }
  return db;
}

function startServer(): Promise<ServerStatus> {
  if (server) return Promise.resolve({ running: true, port: runningPort ?? undefined });
  // guard de reentrancia: un doble click en "iniciar" no debe intentar
  // un segundo listen() sobre el mismo puerto (EADDRINUSE espurio)
  if (startPromise) return startPromise;
  startPromise = doStartServer().finally(() => {
    startPromise = null;
  });
  return startPromise;
}

async function doStartServer(): Promise<ServerStatus> {
  const config: AppConfig = configStore.load();
  try {
    const db = await ensureDb();
    const { server: srv } = await createRuntime(config, db, { emitLog, broadcastDataChanged });
    server = srv;
    runningPort = config.serverPort;
    emitLog({
      at: new Date().toISOString(),
      kind: 'server',
      summary: `Servidor escuchando en http://localhost:${config.serverPort}/api/meta/webhook${db ? '' : ' (Firestore no configurado: eventos solo en pantalla)'}`
    });
    return { running: true, port: config.serverPort };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    emitLog({
      at: new Date().toISOString(),
      kind: 'error',
      summary: `No se pudo iniciar el servidor: ${error}`
    });
    return { running: false, error };
  }
}

async function stopServer(): Promise<void> {
  if (!server) return;
  await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = null;
  runningPort = null;
  emitLog({ at: new Date().toISOString(), kind: 'server', summary: 'Servidor detenido' });
}

ipcMain.handle('config:get', () => configStore.load());
ipcMain.handle('config:save', (_e, config: AppConfig) => configStore.save(config));
ipcMain.handle('server:start', () => startServer());
ipcMain.handle('server:stop', () => stopServer());
ipcMain.handle('server:status', () => ({
  running: server !== null,
  port: server !== null ? (runningPort ?? undefined) : configStore.load().serverPort
}));

ipcMain.handle('rules:list', async (): Promise<Rule[]> => {
  const db = await ensureDb();
  if (!db) return [];
  const snap = await db.collection('rules').get();
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Rule, 'id'>) }));
});

ipcMain.handle(
  'rules:save',
  async (_e, payload: Omit<Rule, 'id'> & { id?: string }): Promise<{ id: string }> => {
    const db = await ensureDb();
    if (!db) return { id: '' };
    const { id, ...data } = payload;
    let docId = id;
    if (id) {
      await db.collection('rules').doc(id).set(data);
    } else {
      const ref = await db.collection('rules').add(data);
      docId = ref.id;
    }
    broadcastDataChanged('rules');
    return { id: docId! };
  }
);

ipcMain.handle('rules:delete', async (_e, id: string): Promise<void> => {
  const db = await ensureDb();
  if (!db) return;
  await db.collection('rules').doc(id).delete();
  broadcastDataChanged('rules');
});

ipcMain.handle('conv:list', async () => {
  const db = await ensureDb();
  if (!db) return [];
  return listConversationsInFirestore(db);
});

ipcMain.handle('conv:messages', async (_e, conversationId: string) => {
  const db = await ensureDb();
  if (!db) return [];
  return listMessagesInFirestore(db, conversationId);
});

ipcMain.handle(
  'conv:setStatus',
  async (
    _e,
    { conversationId, status }: { conversationId: string; status: 'bot' | 'ai' | 'human' }
  ) => {
    const db = await ensureDb();
    if (!db) return;
    await updateConversationInFirestore(db, conversationId, { status });
    broadcastDataChanged('conversations');
  }
);

ipcMain.handle(
  'conv:send',
  async (
    _e,
    { igAccountId, userId, text }: { igAccountId: string; userId: string; text: string }
  ) => {
    const db = await ensureDb();
    if (!db) return { ok: false as const, error: 'Firebase no configurado' };
    const config = configStore.load();
    // regla de compatibilidad: Firestore es fuente de verdad solo si tiene al menos una cuenta
    const fsAccounts = await getAccountsCached(db);
    const accounts = fsAccounts.length ? fsAccounts : config.accounts;
    const result = await sendForAccount(accounts, config, igAccountId, { id: userId }, text);
    if (result.ok) {
      await recordMessageInFirestore(db, {
        igAccountId,
        userId,
        direction: 'out',
        text,
        mid: result.messageId ?? `out-${Date.now()}`,
        at: Date.now()
      });
      broadcastDataChanged('conversations');
    }
    return result;
  }
);

ipcMain.handle('flows:list', async (): Promise<Flow[]> => {
  const db = await ensureDb();
  if (!db) return [];
  return listFlows(db);
});

ipcMain.handle(
  'flows:save',
  async (_e, payload: Omit<Flow, 'id'> & { id?: string }): Promise<{ id: string }> => {
    const db = await ensureDb();
    if (!db) return { id: '' };
    const result = await saveFlow(db, payload);
    broadcastDataChanged('flows');
    return result;
  }
);

ipcMain.handle('flows:delete', async (_e, id: string): Promise<void> => {
  const db = await ensureDb();
  if (!db) return;
  await deleteFlow(db, id);
  broadcastDataChanged('flows');
});

ipcMain.handle('accounts:list', async (): Promise<IgAccount[]> => {
  const db = await ensureDb();
  return db ? loadAccounts(db) : [];
});

ipcMain.handle('accounts:save', async (_e, acct: IgAccount): Promise<void> => {
  const db = await ensureDb();
  if (!db) return;
  await saveAccount(db, acct);
  _resetAccountsCache();
  broadcastDataChanged('accounts');
});

ipcMain.handle('accounts:delete', async (_e, igAccountId: string): Promise<void> => {
  const db = await ensureDb();
  if (!db) return;
  await deleteAccount(db, igAccountId);
  _resetAccountsCache();
  broadcastDataChanged('accounts');
});
// --- fin igflow wiring ---

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron');

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // IPC test
  ipcMain.on('ping', () => console.log('pong'));

  createWindow();

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  // fire-and-forget: webhooks en vuelo pueden perderse al cerrar; aceptado en Fase 1
  void stopServer();
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
