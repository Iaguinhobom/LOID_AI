export type AuthMethod = 'google' | 'email' | 'phone' | 'guest';

export interface LoidAuthSession {
  id: string;
  uid?: string;
  method: AuthMethod;
  displayName: string;
  identifier: string;
  photoUrl?: string;
  createdAt: number;
}

export interface StoredLocalEmailAccount {
  email: string;
  displayName: string;
  saltHex: string;
  hashHex: string;
  createdAt: number;
}

export const AUTH_SESSION_STORAGE_KEY = 'loid_auth_session_v1';
export const AUTH_ACCOUNTS_STORAGE_KEY = 'loid_email_accounts_v1';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, '');
}

export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhoneDigits(raw).slice(0, 13);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
}

export function deriveDisplayNameFromEmail(email: string, name?: string): string {
  const cleanName = (name || '').trim().slice(0, 48);
  if (cleanName) return cleanName;
  const fallbackName = email
    .trim()
    .toLowerCase()
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 32);
  return fallbackName || 'Usuário LOID';
}

export function validateEmailAuthInput(email: string, name?: string): {
  ok: true;
  email: string;
  displayName: string;
} | {
  ok: false;
  error: string;
} {
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    return { ok: false, error: 'Digite um e-mail válido (ex.: nome@dominio.com).' };
  }
  return {
    ok: true,
    email: cleanEmail,
    displayName: deriveDisplayNameFromEmail(cleanEmail, name),
  };
}

export function validateEmailPasswordInput(params: {
  email: string;
  password: string;
  confirmPassword?: string;
  mode: 'login' | 'register';
  name?: string;
}):
  | { ok: true; email: string; password: string; displayName: string }
  | { ok: false; error: string } {
  const emailCheck = validateEmailAuthInput(params.email, params.name);
  if (!emailCheck.ok) return emailCheck;

  const password = params.password;
  if (password.length < 6) {
    return { ok: false, error: 'A senha precisa ter pelo menos 6 caracteres.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'A senha excede o limite máximo de 128 caracteres.' };
  }
  if (params.mode === 'register' && params.confirmPassword !== undefined) {
    if (password !== params.confirmPassword) {
      return { ok: false, error: 'As senhas digitadas não coincidem.' };
    }
  }

  return {
    ok: true,
    email: emailCheck.email,
    password,
    displayName: emailCheck.displayName,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const out = new Uint8Array(new ArrayBuffer(Math.floor(clean.length / 2)));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export async function hashPasswordWithSalt(
  password: string,
  saltHex?: string
): Promise<{ saltHex: string; hashHex: string }> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto indisponível para proteger sua senha.');
  }

  let saltBytes: Uint8Array<ArrayBuffer>;
  if (saltHex) {
    saltBytes = hexToBytes(saltHex);
  } else {
    saltBytes = new Uint8Array(new ArrayBuffer(16));
    globalThis.crypto.getRandomValues(saltBytes);
  }

  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as unknown as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    saltHex: bytesToHex(saltBytes),
    hashHex: bytesToHex(new Uint8Array(derivedBits)),
  };
}

export async function verifyPasswordWithSalt(
  password: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  const { hashHex } = await hashPasswordWithSalt(password, saltHex);
  if (hashHex.length !== expectedHashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < hashHex.length; i++) {
    diff |= hashHex.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }
  return diff === 0;
}

export function parseStoredLocalEmailAccounts(raw: string | null): StoredLocalEmailAccount[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredLocalEmailAccount =>
        Boolean(item) &&
        typeof item.email === 'string' &&
        typeof item.displayName === 'string' &&
        typeof item.saltHex === 'string' &&
        typeof item.hashHex === 'string'
    );
  } catch {
    return [];
  }
}

export async function registerLocalPasswordAccount(
  accounts: StoredLocalEmailAccount[],
  params: { email: string; password: string; confirmPassword?: string; name?: string }
): Promise<
  | { ok: true; session: LoidAuthSession; nextAccounts: StoredLocalEmailAccount[] }
  | { ok: false; error: string }
> {
  const check = validateEmailPasswordInput({ ...params, mode: 'register' });
  if (!check.ok) return check;

  if (accounts.some((a) => a.email === check.email)) {
    return {
      ok: false,
      error: 'Este e-mail já possui uma conta cadastrada. Use a aba Entrar e digite sua senha.',
    };
  }

  const { saltHex, hashHex } = await hashPasswordWithSalt(check.password);
  const now = Date.now();
  const nextAccount: StoredLocalEmailAccount = {
    email: check.email,
    displayName: check.displayName,
    saltHex,
    hashHex,
    createdAt: now,
  };

  return {
    ok: true,
    nextAccounts: [nextAccount, ...accounts],
    session: {
      id: `email_${now.toString(36)}`,
      method: 'email',
      displayName: check.displayName,
      identifier: check.email,
      createdAt: now,
    },
  };
}

export async function loginLocalPasswordAccount(
  accounts: StoredLocalEmailAccount[],
  params: { email: string; password: string }
): Promise<{ ok: true; session: LoidAuthSession } | { ok: false; error: string }> {
  const check = validateEmailPasswordInput({ ...params, mode: 'login' });
  if (!check.ok) return check;

  const account = accounts.find((a) => a.email === check.email);
  if (!account) {
    return {
      ok: false,
      error: 'Nenhuma conta encontrada para este e-mail. Clique em "Criar conta" primeiro.',
    };
  }

  const valid = await verifyPasswordWithSalt(check.password, account.saltHex, account.hashHex);
  if (!valid) {
    return {
      ok: false,
      error: 'Senha incorreta para este e-mail. Tente novamente.',
    };
  }

  return {
    ok: true,
    session: {
      id: `email_${Date.now().toString(36)}`,
      method: 'email',
      displayName: account.displayName,
      identifier: account.email,
      createdAt: Date.now(),
    },
  };
}

export function validatePhoneAuthInput(phone: string, name?: string): {
  ok: true;
  phoneDigits: string;
  formattedPhone: string;
  displayName: string;
} | {
  ok: false;
  error: string;
} {
  const digits = normalizePhoneDigits(phone);
  if (digits.length < 10 || digits.length > 15) {
    return {
      ok: false,
      error: 'Digite um número de telefone válido com DDD (10 a 15 dígitos).',
    };
  }
  const formatted = formatPhoneDisplay(digits);
  const cleanName = (name || '').trim();
  return {
    ok: true,
    phoneDigits: digits,
    formattedPhone: formatted,
    displayName: cleanName || `LOID ${digits.slice(-4)}`,
  };
}

export function createGoogleAuthSession(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
}): LoidAuthSession {
  const cleanEmail = params.email.trim().toLowerCase();
  return {
    id: `google_${params.uid}`,
    uid: params.uid,
    method: 'google',
    displayName: deriveDisplayNameFromEmail(cleanEmail, params.displayName || undefined),
    identifier: cleanEmail,
    photoUrl: params.photoUrl || undefined,
    createdAt: Date.now(),
  };
}

export function createGuestAuthSession(existingName?: string): LoidAuthSession {
  const cleanName = (existingName || '').trim().slice(0, 48);
  return {
    id: `guest_${Date.now().toString(36)}`,
    method: 'guest',
    displayName: cleanName || 'Convidado',
    identifier: 'Acesso Convidado',
    createdAt: Date.now(),
  };
}

export function createEmailAuthSession(
  email: string,
  name?: string,
  uid?: string
): { ok: true; session: LoidAuthSession } | { ok: false; error: string } {
  const check = validateEmailAuthInput(email, name);
  if (!check.ok) return check;
  return {
    ok: true,
    session: {
      id: uid ? `email_${uid}` : `email_${Date.now().toString(36)}`,
      uid,
      method: 'email',
      displayName: check.displayName,
      identifier: check.email,
      createdAt: Date.now(),
    },
  };
}

export function createPhoneAuthSession(
  phone: string,
  name?: string
): { ok: true; session: LoidAuthSession } | { ok: false; error: string } {
  const check = validatePhoneAuthInput(phone, name);
  if (!check.ok) return check;
  return {
    ok: true,
    session: {
      id: `phone_${Date.now().toString(36)}`,
      method: 'phone',
      displayName: check.displayName,
      identifier: check.formattedPhone,
      createdAt: Date.now(),
    },
  };
}

export function parseStoredAuthSession(raw: string | null): LoidAuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LoidAuthSession>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      parsed.method !== 'google' &&
      parsed.method !== 'email' &&
      parsed.method !== 'phone' &&
      parsed.method !== 'guest'
    ) {
      return null;
    }
    if (typeof parsed.displayName !== 'string' || !parsed.displayName.trim()) {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : `auth_${Date.now().toString(36)}`,
      uid: typeof parsed.uid === 'string' && parsed.uid ? parsed.uid : undefined,
      method: parsed.method,
      displayName: parsed.displayName.trim().slice(0, 48),
      identifier:
        typeof parsed.identifier === 'string' && parsed.identifier.trim()
          ? parsed.identifier.trim().slice(0, 80)
          : parsed.method === 'guest'
            ? 'Acesso Convidado'
            : parsed.displayName.trim(),
      photoUrl: typeof parsed.photoUrl === 'string' ? parsed.photoUrl : undefined,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function shouldBypassAuthGate(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    return params.get('autostart') === '1';
  } catch {
    return false;
  }
}
