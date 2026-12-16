import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { LoidAuthSession } from './utils/authSession';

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

interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  googleProvider: GoogleAuthProvider;
}

let cachedServicesPromise: Promise<FirebaseServices> | null = null;

/**
 * Lazily initializes Firebase App, Auth and Firestore ONLY when an auth/sync flow
 * actually needs them. Eliminates unused Firebase JS weight and unauthenticated
 * probe requests during first paint on mobile PageSpeed.
 */
export async function getFirebaseServices(): Promise<FirebaseServices> {
  if (!cachedServicesPromise) {
    cachedServicesPromise = (async () => {
      const [{ initializeApp, getApps, getApp }, { getAuth, GoogleAuthProvider }, { getFirestore }] =
        await Promise.all([
          import('firebase/app'),
          import('firebase/auth'),
          import('firebase/firestore'),
        ]);

      const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
      const auth = getAuth(app);
      const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
      const googleProvider = new GoogleAuthProvider();
      googleProvider.setCustomParameters({ prompt: 'select_account' });

      return { app, auth, db, googleProvider };
    })();
  }
  return cachedServicesPromise;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  authInstance?: Auth
): never {
  const user = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid,
      email: user?.email,
      emailVerified: user?.emailVerified,
      isAnonymous: user?.isAnonymous,
      tenantId: user?.tenantId,
      providerInfo:
        user?.providerData?.map((provider) => ({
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

export async function subscribeFirebaseAuthState(
  callback: (firebaseUser: import('firebase/auth').User | null) => void
): Promise<() => void> {
  const [{ onAuthStateChanged }, { auth }] = await Promise.all([
    import('firebase/auth'),
    getFirebaseServices(),
  ]);
  return onAuthStateChanged(auth, callback);
}

export async function syncUserProfileToFirestore(
  uid: string,
  session: LoidAuthSession
): Promise<void> {
  const [{ doc, getDoc, serverTimestamp, setDoc, updateDoc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);

  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const cleanName = (session.displayName || 'Usuário LOID').trim().slice(0, 48) || 'Usuário LOID';
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      await updateDoc(profileRef, {
        displayName: cleanName,
        method: session.method,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(profileRef, {
        uid,
        displayName: cleanName,
        method: session.method,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath, auth);
  }

  const emailVal =
    session.method === 'google' || session.method === 'email'
      ? session.identifier.trim().slice(0, 160)
      : '';
  const phoneVal = session.method === 'phone' ? session.identifier.trim().slice(0, 32) : '';

  if (!emailVal && !phoneVal) return;

  const contactPath = `users/${uid}/private/contact`;
  const contactRef = doc(db, 'users', uid, 'private', 'contact');
  try {
    const existingContact = await getDoc(contactRef);
    const contactUpdate: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (emailVal) contactUpdate.email = emailVal;
    if (phoneVal) contactUpdate.phone = phoneVal;

    if (existingContact.exists()) {
      await updateDoc(contactRef, contactUpdate);
    } else {
      await setDoc(contactRef, {
        uid,
        ...(emailVal ? { email: emailVal } : {}),
        ...(phoneVal ? { phone: phoneVal } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, contactPath, auth);
  }
}
