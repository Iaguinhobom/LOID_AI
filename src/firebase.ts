import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AppSettings,
  Conversation,
  ProjectItem,
  ProjectKnowledgeDoc,
} from './types/chat';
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
let connectionTested = false;

/**
 * Lazily initializes Firebase App, Auth and Firestore ONLY when an auth/sync flow
 * actually needs them. Eliminates unused Firebase JS weight during first paint.
 */
export async function getFirebaseServices(): Promise<FirebaseServices> {
  if (!cachedServicesPromise) {
    cachedServicesPromise = (async () => {
      const [{ initializeApp, getApps, getApp }, { getAuth, GoogleAuthProvider }, { getFirestore, doc, getDocFromServer }] =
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

      if (!connectionTested) {
        connectionTested = true;
        void getDocFromServer(doc(db, 'test', 'connection')).catch((error: unknown) => {
          if (error instanceof Error && error.message.includes('the client is offline')) {
            console.error('Please check your Firebase configuration (client offline).');
          }
        });
      }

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

function sanitizeSyncId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 120) || `item_${Date.now()}`;
}

function compactMessagesForCloud(messages: Conversation['messages']) {
  return messages.slice(-80).map((m) => ({
    id: String(m.id || ''),
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 16000),
    createdAt: Number(m.createdAt || Date.now()),
    ...(m.modelName ? { modelName: String(m.modelName).slice(0, 100) } : {}),
    ...(m.providerId ? { providerId: String(m.providerId).slice(0, 60) } : {}),
    ...(m.adapterId ? { adapterId: String(m.adapterId).slice(0, 60) } : {}),
    ...(m.mode ? { mode: m.mode } : {}),
    ...(m.fallbackUsed ? { fallbackUsed: true } : {}),
    ...(m.fallbackReason ? { fallbackReason: String(m.fallbackReason).slice(0, 200) } : {}),
    ...(m.isError ? { isError: true } : {}),
  }));
}

export async function loadUserWorkspaceFromFirestore(uid: string): Promise<{
  settings: Partial<AppSettings> | null;
  conversations: Conversation[];
  projects: ProjectItem[];
  knowledgeDocs: ProjectKnowledgeDoc[];
} | null> {
  const [{ collection, doc, getDoc, getDocs, limit, query, where }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);

  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return null;

  let cloudSettings: Partial<AppSettings> | null = null;
  const settingsPath = `users/${uid}/settings/preferences`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'));
    if (snap.exists()) {
      const d = snap.data();
      cloudSettings = {
        preset: d.preset,
        customInstruction: d.customInstruction,
        defaultModel: d.defaultModel,
        defaultMode: d.defaultMode,
        userName: d.userName,
        voiceName: d.voiceName,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath, auth);
  }

  const conversations: Conversation[] = [];
  const convPath = `users/${uid}/conversations`;
  try {
    const q = query(collection(db, 'users', uid, 'conversations'), where('uid', '==', uid), limit(45));
    const snaps = await getDocs(q);
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      conversations.push({
        id: String(d.id || docSnap.id),
        title: String(d.title || 'Conversa').slice(0, 160),
        model: String(d.model || 'gpt-5.4-mini'),
        mode: d.mode === 'fast' || d.mode === 'deep' ? d.mode : 'balanced',
        ...(d.projectId ? { projectId: String(d.projectId) } : {}),
        pinned: Boolean(d.pinned),
        messages: Array.isArray(d.messages) ? d.messages : [],
        createdAt: Number(d.clientUpdatedAt || Date.now()),
        updatedAt: Number(d.clientUpdatedAt || Date.now()),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, convPath, auth);
  }

  const projects: ProjectItem[] = [];
  const projPath = `users/${uid}/projects`;
  try {
    const q = query(collection(db, 'users', uid, 'projects'), where('uid', '==', uid), limit(40));
    const snaps = await getDocs(q);
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      projects.push({
        id: String(d.id || docSnap.id),
        name: String(d.name || 'Projeto'),
        description: String(d.description || ''),
        instruction: String(d.instruction || ''),
        createdAt: Number(d.clientUpdatedAt || Date.now()),
        updatedAt: Number(d.clientUpdatedAt || Date.now()),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, projPath, auth);
  }

  const knowledgeDocs: ProjectKnowledgeDoc[] = [];
  const knowPath = `users/${uid}/knowledge`;
  try {
    const q = query(collection(db, 'users', uid, 'knowledge'), where('uid', '==', uid), limit(50));
    const snaps = await getDocs(q);
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      knowledgeDocs.push({
        id: String(d.id || docSnap.id),
        projectId: String(d.projectId || ''),
        title: String(d.title || 'Documento'),
        category: d.category || 'doc',
        content: String(d.content || ''),
        createdAt: Number(d.clientUpdatedAt || Date.now()),
        updatedAt: Number(d.clientUpdatedAt || Date.now()),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, knowPath, auth);
  }

  return { settings: cloudSettings, conversations, projects, knowledgeDocs };
}

export async function syncSettingsToFirestore(uid: string, settings: AppSettings): Promise<void> {
  const [{ doc, getDoc, serverTimestamp, setDoc, updateDoc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const docPath = `users/${uid}/settings/preferences`;
  const ref = doc(db, 'users', uid, 'settings', 'preferences');
  const payload = {
    preset: settings.preset,
    customInstruction: String(settings.customInstruction || '').slice(0, 2000),
    defaultModel: String(settings.defaultModel || 'gpt-5.4-mini').slice(0, 120),
    defaultMode: settings.defaultMode,
    userName: String(settings.userName || '').slice(0, 48),
    voiceName: String(settings.voiceName || 'confident-male').slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { uid, ...payload, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath, auth);
  }
}

export async function syncConversationToFirestore(uid: string, conv: Conversation): Promise<void> {
  const [{ doc, getDoc, serverTimestamp, setDoc, updateDoc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const cleanId = sanitizeSyncId(conv.id);
  const docPath = `users/${uid}/conversations/${cleanId}`;
  const ref = doc(db, 'users', uid, 'conversations', cleanId);
  const body = {
    title: (conv.title || 'Nova conversa').trim().slice(0, 160) || 'Nova conversa',
    model: String(conv.model || 'gpt-5.4-mini').slice(0, 120),
    mode: conv.mode === 'fast' || conv.mode === 'deep' ? conv.mode : 'balanced',
    ...(conv.projectId ? { projectId: sanitizeSyncId(conv.projectId) } : {}),
    pinned: Boolean(conv.pinned),
    clientUpdatedAt: Number(conv.updatedAt || Date.now()),
    messages: compactMessagesForCloud(conv.messages),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, body);
    } else {
      await setDoc(ref, { uid, id: cleanId, ...body, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath, auth);
  }
}

export async function deleteConversationFromFirestore(uid: string, convId: string): Promise<void> {
  const [{ deleteDoc, doc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  const cleanId = sanitizeSyncId(convId);
  const docPath = `users/${uid}/conversations/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath, auth);
  }
}

export async function syncProjectToFirestore(uid: string, proj: ProjectItem): Promise<void> {
  const [{ doc, getDoc, serverTimestamp, setDoc, updateDoc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const cleanId = sanitizeSyncId(proj.id);
  const docPath = `users/${uid}/projects/${cleanId}`;
  const ref = doc(db, 'users', uid, 'projects', cleanId);
  const body = {
    name: (proj.name || 'Projeto').trim().slice(0, 80) || 'Projeto',
    description: String(proj.description || '').slice(0, 300),
    instruction: String(proj.instruction || '').slice(0, 4000),
    clientUpdatedAt: Number(proj.updatedAt || Date.now()),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, body);
    } else {
      await setDoc(ref, { uid, id: cleanId, ...body, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath, auth);
  }
}

export async function deleteProjectFromFirestore(uid: string, projectId: string): Promise<void> {
  const [{ deleteDoc, doc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  const cleanId = sanitizeSyncId(projectId);
  const docPath = `users/${uid}/projects/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath, auth);
  }
}

export async function syncKnowledgeDocToFirestore(uid: string, kDoc: ProjectKnowledgeDoc): Promise<void> {
  const [{ doc, getDoc, serverTimestamp, setDoc, updateDoc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;

  const cleanId = sanitizeSyncId(kDoc.id);
  const docPath = `users/${uid}/knowledge/${cleanId}`;
  const ref = doc(db, 'users', uid, 'knowledge', cleanId);
  const body = {
    projectId: sanitizeSyncId(kDoc.projectId),
    title: (kDoc.title || 'Documento').trim().slice(0, 140) || 'Documento',
    category: kDoc.category || 'doc',
    content: String(kDoc.content || ' ').slice(0, 60000) || ' ',
    clientUpdatedAt: Number(kDoc.updatedAt || Date.now()),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, body);
    } else {
      await setDoc(ref, { uid, id: cleanId, ...body, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath, auth);
  }
}

export async function deleteKnowledgeDocFromFirestore(uid: string, docId: string): Promise<void> {
  const [{ deleteDoc, doc }, { auth, db }] = await Promise.all([
    import('firebase/firestore'),
    getFirebaseServices(),
  ]);
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  const cleanId = sanitizeSyncId(docId);
  const docPath = `users/${uid}/knowledge/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'knowledge', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath, auth);
  }
}
