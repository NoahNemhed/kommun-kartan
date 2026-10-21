import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const defaultProjectId = 'kommunkartan-5d42b';

const backendDirectory = fileURLToPath(new URL('../../', import.meta.url));

// Credentials: FIREBASE_SERVICE_ACCOUNT holds the service account JSON (for
// example on Render) and FIREBASE_SERVICE_ACCOUNT_FILE a path to the key file,
// relative to backend/ (for example from .env); otherwise Google application
// default credentials are used. The Firestore emulator needs none.
function credentials() {
  const { FIRESTORE_EMULATOR_HOST, FIREBASE_SERVICE_ACCOUNT, FIREBASE_SERVICE_ACCOUNT_FILE } = process.env;
  if (FIRESTORE_EMULATOR_HOST) return undefined;
  if (FIREBASE_SERVICE_ACCOUNT) return cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT));
  if (FIREBASE_SERVICE_ACCOUNT_FILE) return cert(path.resolve(backendDirectory, FIREBASE_SERVICE_ACCOUNT_FILE));
  return applicationDefault();
}

export function connectFirestore({ projectId = process.env.FIREBASE_PROJECT_ID || defaultProjectId } = {}) {
  let app = getApps()[0];
  if (!app) {
    const credential = credentials();
    app = initializeApp({ projectId, ...(credential ? { credential } : {}) });
  }
  const db = getFirestore(app);
  try { db.settings({ ignoreUndefinedProperties: true }); }
  catch { /* Settings can only be applied before first use. */ }
  return db;
}
