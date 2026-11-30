import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_SETTING_KEYS,
  INITIAL_SETTINGS,
  type SettingKey,
  type TopGunSettings,
} from '../settings/schema.ts';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

const APP_CONFIG_COLLECTION = 'appConfig';
const GLOBAL_CONFIG_DOC_ID = 'global';
const GLOBAL_CONFIG_PATH = `${APP_CONFIG_COLLECTION}/${GLOBAL_CONFIG_DOC_ID}`;

function extractValidAdminSettings(raw: unknown): Partial<TopGunSettings> {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const out: Partial<TopGunSettings> = {};
  for (const key of ADMIN_SETTING_KEYS) {
    if (!(key in source)) continue;
    const val = source[key];
    const expectedType = typeof INITIAL_SETTINGS[key];
    if (typeof val === expectedType) {
      (out as Record<SettingKey, unknown>)[key] = val;
    }
  }
  return out;
}

export function subscribeAdminSettings(
  onUpdate: (settingsPatch: Partial<TopGunSettings>) => void,
): () => void {
  const ref = doc(db, APP_CONFIG_COLLECTION, GLOBAL_CONFIG_DOC_ID);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      if (data && typeof data === 'object' && 'settings' in data) {
        const patch = extractValidAdminSettings((data as { settings?: unknown }).settings);
        if (Object.keys(patch).length > 0) {
          onUpdate(patch);
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, GLOBAL_CONFIG_PATH);
    },
  );
}

export async function saveAdminSettings(settings: TopGunSettings): Promise<void> {
  const payload: Record<string, boolean | number | string> = {};
  for (const key of ADMIN_SETTING_KEYS) {
    payload[key] = settings[key];
  }
  try {
    await setDoc(doc(db, APP_CONFIG_COLLECTION, GLOBAL_CONFIG_DOC_ID), {
      settings: payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, GLOBAL_CONFIG_PATH);
  }
}
