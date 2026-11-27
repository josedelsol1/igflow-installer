import { applicationDefault, cert, deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { AppConfig } from '../config/config-store';

let currentApp: App | null = null;

/** null si la config de Firebase está incompleta (la app funciona igual, solo no persiste). */
export async function initFirestore(
  config: AppConfig,
  useDefaultCredentials = false
): Promise<Firestore | null> {
  // re-inicializar siempre: si cambiaron las credenciales tras un stop/start,
  // reutilizar el app viejo seguiría escribiendo con la config anterior
  if (currentApp) {
    await deleteApp(currentApp);
    currentApp = null;
  }
  if (useDefaultCredentials && config.firebaseProjectId) {
    currentApp = initializeApp({
      credential: applicationDefault(),
      projectId: config.firebaseProjectId
    });
    return getFirestore(currentApp);
  }
  if (!config.firebaseProjectId || !config.firebaseClientEmail || !config.firebasePrivateKey) {
    return null;
  }
  currentApp = initializeApp({
    credential: cert({
      projectId: config.firebaseProjectId,
      clientEmail: config.firebaseClientEmail,
      privateKey: config.firebasePrivateKey.replace(/\\n/g, '\n')
    })
  });
  return getFirestore(currentApp);
}
