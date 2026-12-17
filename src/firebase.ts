import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseAppletConfig from '../firebase-applet-config.json';

export { isUniversityEmail } from './utils/authGuards';

const env = import.meta.env;
const hasEnvFirebaseConfig = Boolean(
  env.VITE_FIREBASE_API_KEY &&
    env.VITE_FIREBASE_AUTH_DOMAIN &&
    env.VITE_FIREBASE_PROJECT_ID &&
    env.VITE_FIREBASE_APP_ID
);

const firebaseConfig = hasEnvFirebaseConfig
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY as string,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string,
      projectId: env.VITE_FIREBASE_PROJECT_ID as string,
      storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || undefined,
      messagingSenderId:
        (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || undefined,
      appId: env.VITE_FIREBASE_APP_ID as string,
    }
  : {
      apiKey: firebaseAppletConfig.apiKey,
      authDomain: firebaseAppletConfig.authDomain,
      projectId: firebaseAppletConfig.projectId,
      storageBucket: firebaseAppletConfig.storageBucket,
      messagingSenderId: firebaseAppletConfig.messagingSenderId,
      appId: firebaseAppletConfig.appId,
    };

const firestoreDatabaseId =
  (env.VITE_FIRESTORE_DATABASE_ID as string | undefined) ||
  firebaseAppletConfig.firestoreDatabaseId ||
  '(default)';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account', hd: 'bu.ac.th' });

export const FIREBASE_CONFIGURED = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firestoreDatabaseId;
export const BOOTSTRAP_ADMIN_EMAIL =
  (env.VITE_BOOTSTRAP_ADMIN_EMAIL as string | undefined) || 'surapun.j@bu.ac.th';
export const ALLOWED_UNIVERSITY_DOMAIN = '@bu.ac.th';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface SanitizedFirestoreError {
  code: string;
  operationType: OperationType;
  path: string | null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const code =
    rawMessage.includes('permission') || rawMessage.includes('PERMISSION_DENIED')
      ? 'PERMISSION_DENIED'
      : rawMessage.includes('quota') || rawMessage.includes('RESOURCE_EXHAUSTED')
        ? 'QUOTA_EXCEEDED'
        : 'FIRESTORE_ERROR';

  // Never log PII (emails, UIDs, or raw provider details) to browser console or thrown errors.
  const sanitized: SanitizedFirestoreError = {
    code,
    operationType,
    path,
  };
  console.error('Firestore operation failed:', sanitized.code, sanitized.operationType);
  throw new Error(
    code === 'PERMISSION_DENIED'
      ? 'Missing or insufficient permissions'
      : code === 'QUOTA_EXCEEDED'
        ? 'Quota exceeded'
        : 'ไม่สามารถเชื่อมต่อข้อมูลได้ในขณะนี้'
  );
}
