import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'swinghaven2024@gmail.com',
  'kyle@swinghavendanceclub.com',
] as const;

export const ALLOWED_VOLUNTEER_ROLES = [
  'Greeting & check-in',
  'Setup & teardown',
  'DJ / music',
  'Teaching or helping with lessons',
  'Photos & social media',
  'Snacks & hospitality',
] as const;

export const SCHEMA_LIMITS = {
  event: {
    monthAbbr: 12,
    dayNum: 4,
    weekdayAbbr: 12,
    title: 200,
    fullDate: 120,
    timeRange: 80,
    venue: 160,
    address: 300,
    subtitle: 260,
    description: 2000,
    coverImage: 260000,
    facebookUrl: 1000,
  },
  subscriber: {
    firstName: 80,
    lastName: 80,
    email: 160,
    phone: 40,
  },
  volunteer: {
    name: 120,
    email: 160,
    phone: 40,
    notes: 1500,
  },
  contactMessage: {
    name: 120,
    email: 160,
    message: 3000,
  },
  admin: {
    email: 160,
    addedBy: 160,
  },
  importerSettings: {
    endpointUrl: 300,
  },
  newsletterSettings: {
    title: 200,
    sheetId: 128,
    sheetTab: 120,
    formId: 128,
    destinationUrl: 1000,
    entryId: 64,
  },
} as const;

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailToAdminKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

export function isBootstrappedAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(
    user.email.trim().toLowerCase()
  );
}

export function makeSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'doc';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}-${Date.now()}-${rand}`;
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutCurrentUser(): Promise<void> {
  await signOut(auth);
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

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
  path: string | null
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
