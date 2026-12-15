import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account', hd: 'bu.ac.th' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const BOOTSTRAP_ADMIN_EMAIL = 'surapun.j@bu.ac.th';
export const ALLOWED_UNIVERSITY_DOMAIN = '@bu.ac.th';

export function isUniversityEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const parts = normalized.split('@');
  return parts.length === 2 && parts[0].length > 0 && parts[1] === 'bu.ac.th';
}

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
  const code = rawMessage.includes('permission') || rawMessage.includes('PERMISSION_DENIED')
    ? 'PERMISSION_DENIED'
    : rawMessage.includes('quota') || rawMessage.includes('RESOURCE_EXHAUSTED')
      ? 'QUOTA_EXCEEDED'
      : 'FIRESTORE_ERROR';

  // Never log PII (emails, UIDs, or raw provider data) to browser console or errors.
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection offline.');
      return false;
    }
    return true;
  }
}

void testConnection();
