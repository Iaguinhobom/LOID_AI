import {
  AUTH_ACCOUNTS_STORAGE_KEY,
  createEmailAuthSession,
  createGoogleAuthSession,
  loginLocalPasswordAccount,
  parseStoredLocalEmailAccounts,
  registerLocalPasswordAccount,
  validateEmailPasswordInput,
  type LoidAuthSession,
} from './authSession';

function extractFirebaseAuthCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

export async function signInWithGoogleAccount(): Promise<
  { ok: true; session: LoidAuthSession } | { ok: false; error: string }
> {
  try {
    const [{ signInWithPopup }, { getFirebaseServices, syncUserProfileToFirestore }] = await Promise.all([
      import('firebase/auth'),
      import('../firebase'),
    ]);
    const { auth, googleProvider } = await getFirebaseServices();
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    const session = createGoogleAuthSession({
      uid: user.uid,
      email: user.email || `${user.uid}@google.user`,
      displayName: user.displayName,
      photoUrl: user.photoURL,
    });
    void syncUserProfileToFirestore(user.uid, session).catch(() => {});
    return { ok: true, session };
  } catch (err) {
    const code = extractFirebaseAuthCode(err);
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, error: 'Escolha uma conta Google na janela para concluir o login.' };
    }
    if (code === 'auth/popup-blocked') {
      return {
        ok: false,
        error: 'O navegador bloqueou o pop-up do Google. Permita pop-ups para este site e tente novamente.',
      };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        ok: false,
        error: 'Domínio ainda não autorizado no Firebase Auth para login Google neste endereço.',
      };
    }
    return {
      ok: false,
      error: 'Não foi possível concluir o login com Google agora. Tente novamente.',
    };
  }
}

let emailPasswordProviderUnavailable = false;

async function handleLocalEmailPasswordFallback(params: {
  mode: 'login' | 'register';
  email: string;
  password: string;
  confirmPassword?: string;
  name?: string;
}): Promise<{ ok: true; session: LoidAuthSession } | { ok: false; error: string }> {
  const stored = parseStoredLocalEmailAccounts(
    typeof localStorage !== 'undefined' ? localStorage.getItem(AUTH_ACCOUNTS_STORAGE_KEY) : null
  );
  if (params.mode === 'register') {
    const reg = await registerLocalPasswordAccount(stored, {
      email: params.email,
      password: params.password,
      confirmPassword: params.confirmPassword,
      name: params.name,
    });
    if (!reg.ok) return reg;
    try {
      localStorage.setItem(AUTH_ACCOUNTS_STORAGE_KEY, JSON.stringify(reg.nextAccounts));
    } catch {
      // ignore quota error
    }
    return { ok: true, session: reg.session };
  }

  return loginLocalPasswordAccount(stored, {
    email: params.email,
    password: params.password,
  });
}

export async function signInWithEmailPasswordAuth(params: {
  mode: 'login' | 'register';
  email: string;
  password: string;
  confirmPassword?: string;
  name?: string;
}): Promise<{ ok: true; session: LoidAuthSession } | { ok: false; error: string }> {
  const check = validateEmailPasswordInput(params);
  if (!check.ok) return check;

  if (emailPasswordProviderUnavailable) {
    return handleLocalEmailPasswordFallback({
      mode: params.mode,
      email: check.email,
      password: check.password,
      confirmPassword: params.confirmPassword,
      name: params.name,
    });
  }

  try {
    const [
      { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile },
      { getFirebaseServices, syncUserProfileToFirestore },
    ] = await Promise.all([import('firebase/auth'), import('../firebase')]);
    const { auth } = await getFirebaseServices();

    if (params.mode === 'register') {
      const cred = await createUserWithEmailAndPassword(auth, check.email, check.password);
      if (check.displayName) {
        await updateProfile(cred.user, { displayName: check.displayName }).catch(() => {});
      }
      const created = createEmailAuthSession(check.email, check.displayName, cred.user.uid);
      if (!created.ok) return created;
      void syncUserProfileToFirestore(cred.user.uid, created.session).catch(() => {});
      return created;
    }

    const cred = await signInWithEmailAndPassword(auth, check.email, check.password);
    const created = createEmailAuthSession(
      check.email,
      cred.user.displayName || check.displayName,
      cred.user.uid
    );
    if (!created.ok) return created;
    void syncUserProfileToFirestore(cred.user.uid, created.session).catch(() => {});
    return created;
  } catch (err) {
    const code = extractFirebaseAuthCode(err);
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials'
    ) {
      return { ok: false, error: 'E-mail ou senha incorretos. Verifique e tente novamente.' };
    }
    if (code === 'auth/user-not-found') {
      return {
        ok: false,
        error: 'Nenhuma conta encontrada com este e-mail. Use a opção "Criar conta".',
      };
    }
    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        error: 'Este e-mail já está cadastrado. Use a aba "Entrar" e digite sua senha.',
      };
    }
    if (code === 'auth/weak-password') {
      return { ok: false, error: 'Escolha uma senha mais forte (mínimo 6 caracteres).' };
    }
    if (code === 'auth/too-many-requests') {
      return { ok: false, error: 'Muitas tentativas seguidas. Aguarde um instante e tente de novo.' };
    }

    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation' || !code) {
      emailPasswordProviderUnavailable = true;
      return handleLocalEmailPasswordFallback({
        mode: params.mode,
        email: check.email,
        password: check.password,
        confirmPassword: params.confirmPassword,
        name: params.name,
      });
    }

    return { ok: false, error: 'Erro ao autenticar com e-mail e senha. Tente novamente.' };
  }
}

export async function signOutFirebaseSession(): Promise<void> {
  try {
    const [{ signOut }, { getFirebaseServices }] = await Promise.all([
      import('firebase/auth'),
      import('../firebase'),
    ]);
    const { auth } = await getFirebaseServices();
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // ignore signout errors
  }
}
