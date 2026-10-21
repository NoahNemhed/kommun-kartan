import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const defaultProjectId = 'kommunkartan-5d42b';

// Credentials: FIREBASE_SERVICE_ACCOUNT holds the service account JSON (for
// example on Render); otherwise Google application default credentials are
// used. The Firestore emulator (FIRESTORE_EMULATOR_HOST) needs none.
export function connectFirestore({ projectId = process.env.FIREBASE_PROJECT_ID || defaultProjectId } = {}) {
  let app = getApps()[0];
  if (!app) {
    const credential = process.env.FIRESTORE_EMULATOR_HOST ? undefined
      : process.env.FIREBASE_SERVICE_ACCOUNT ? cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) : applicationDefault();
    app = initializeApp({ projectId, ...(credential ? { credential } : {}) });
  }
  const db = getFirestore(app);
  try { db.settings({ ignoreUndefinedProperties: true }); }
  catch { /* Settings can only be applied before first use. */ }
  return db;
}
