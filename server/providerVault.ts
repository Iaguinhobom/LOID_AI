import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isSafeConnectorExternalUrl } from './connectorVault';
import { parseCustomProviders, type CustomProviderConfig } from './aiService';
import type {
  CustomProviderCapabilities,
  CustomProviderPublicSpec,
  CustomProviderTestHistoryEntry,
} from '../src/types/chat';

export interface StoredVaultProviderRecord {
  id: string;
  name: string;
  keyName: string;
  model: string;
  endpoint: string;
  type: 'openai' | 'anthropic' | 'get-prompt';
  queryParam?: string;
  badge: string;
  description: string;
  enabled: boolean;
  priority: number;
  fallbackEnabled: boolean;
  isDefault: boolean;
  rateLimitRpm?: number;
  capabilities: CustomProviderCapabilities;
  encryptedApiKey?: string;
  keyHint?: string;
  lastTestResult?: CustomProviderTestHistoryEntry;
  failureHistory: CustomProviderTestHistoryEntry[];
  updatedAt: number;
}

interface EncryptedVaultDiskEnvelope {
  v: 1;
  scopes: Record<string, { providers: StoredVaultProviderRecord[]; updatedAt: number }>;
}

const VAULT_FILE_PATH = path.resolve(process.cwd(), '.loid-vault.enc');

const globalProviderState = globalThis as typeof globalThis & {
  __loidVaultMasterKeyBytes?: Buffer;
  __loidScopedProviders?: Map<string, StoredVaultProviderRecord[]>;
  __loidProviderDiskLoaded?: boolean;
  __loidVaultLockedExistingFile?: boolean;
  __loidVaultLockReason?: string;
};

const scopedProviders: Map<string, StoredVaultProviderRecord[]> =
  (globalProviderState.__loidScopedProviders ??= new Map<string, StoredVaultProviderRecord[]>());

export function isVaultMasterKeyConfigured(): boolean {
  const envMaster = (process.env['LOID_VAULT_MASTER_KEY'] || process.env['SESSION_SECRET'] || '').trim();
  return envMaster.length >= 16;
}

function getMasterKeyBytes(): Buffer {
  const envMaster = (process.env['LOID_VAULT_MASTER_KEY'] || process.env['SESSION_SECRET'] || '').trim();
  if (envMaster.length >= 16) {
    return crypto.createHash('sha256').update(`loid-vault-aes256:${envMaster}`, 'utf8').digest();
  }
  if (!globalProviderState.__loidVaultMasterKeyBytes) {
    globalProviderState.__loidVaultMasterKeyBytes = crypto.randomBytes(32);
  }
  return globalProviderState.__loidVaultMasterKeyBytes;
}

export function encryptSecretAesGcm(plaintext: string): string {
  const clean = String(plaintext || '').trim();
  if (!clean) return '';
  const key = getMasterKeyBytes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecretAesGcm(ciphertext: string | undefined): string {
  if (!ciphertext || typeof ciphertext !== 'string') return '';
  const parts = ciphertext.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return '';
  try {
    const key = getMasterKeyBytes();
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const data = Buffer.from(parts[3], 'base64');
    if (iv.length !== 12 || tag.length !== 16) return '';
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecretHint(secret: string): string {
  const clean = String(secret || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 3)}••••${clean.slice(-4)}`;
}

export function getVaultLockStatus(): {
  locked: boolean;
  reason?: string;
  fileExists: boolean;
  masterKeyConfigured: boolean;
} {
  hydrateProvidersFromDiskOnce();
  let fileExists = false;
  try {
    fileExists = fs.existsSync(VAULT_FILE_PATH);
  } catch {
    fileExists = false;
  }
  return {
    locked: Boolean(globalProviderState.__loidVaultLockedExistingFile),
    reason: globalProviderState.__loidVaultLockReason,
    fileExists,
    masterKeyConfigured: isVaultMasterKeyConfigured(),
  };
}

function hydrateProvidersFromDiskOnce() {
  if (globalProviderState.__loidProviderDiskLoaded) return;
  globalProviderState.__loidProviderDiskLoaded = true;
  try {
    if (!fs.existsSync(VAULT_FILE_PATH)) return;
    const raw = fs.readFileSync(VAULT_FILE_PATH, 'utf8').trim();
    if (!raw) return;
    const decrypted = decryptSecretAesGcm(raw);
    if (!decrypted) {
      globalProviderState.__loidVaultLockedExistingFile = true;
      globalProviderState.__loidVaultLockReason = isVaultMasterKeyConfigured()
        ? 'O cofre .loid-vault.enc existente não corresponde ao LOID_VAULT_MASTER_KEY/SESSION_SECRET atual. Gravação bloqueada para evitar perda de chaves.'
        : 'Existe um cofre .loid-vault.enc salvo, mas LOID_VAULT_MASTER_KEY/SESSION_SECRET não está definido. Gravação bloqueada para proteger os dados.';
      return;
    }
    const parsed = JSON.parse(decrypted) as EncryptedVaultDiskEnvelope;
    if (parsed?.v === 1 && parsed.scopes && typeof parsed.scopes === 'object') {
      for (const [scopeKey, entry] of Object.entries(parsed.scopes)) {
        if (Array.isArray(entry?.providers)) {
          scopedProviders.set(scopeKey, entry.providers.slice(0, 30));
        }
      }
      globalProviderState.__loidVaultLockedExistingFile = false;
      globalProviderState.__loidVaultLockReason = undefined;
    } else {
      globalProviderState.__loidVaultLockedExistingFile = true;
      globalProviderState.__loidVaultLockReason =
        'Formato inesperado em .loid-vault.enc. Gravação bloqueada para evitar sobrescrita acidental.';
    }
  } catch {
    // ignore read-only fs errors (e.g. Cloudflare Workers)
  }
}

function persistProvidersToDisk(): boolean {
  if (globalProviderState.__loidVaultLockedExistingFile) {
    return false;
  }
  try {
    const scopesObj: EncryptedVaultDiskEnvelope['scopes'] = {};
    for (const [scopeKey, list] of scopedProviders.entries()) {
      scopesObj[scopeKey] = { providers: list.slice(0, 30), updatedAt: Date.now() };
    }
    const serialized = JSON.stringify({ v: 1, scopes: scopesObj } satisfies EncryptedVaultDiskEnvelope);
    const enc = encryptSecretAesGcm(serialized);
    fs.writeFileSync(VAULT_FILE_PATH, enc, 'utf8');
    return true;
  } catch {
    // ignore read-only fs errors (e.g. Cloudflare Workers)
    return false;
  }
}

export function toPublicProviderSpec(rec: StoredVaultProviderRecord): CustomProviderPublicSpec {
  return {
    id: rec.id,
    name: rec.name,
    keyName: rec.keyName,
    model: rec.model,
    endpoint: rec.endpoint,
    type: rec.type,
    queryParam: rec.queryParam,
    badge: rec.badge,
    description: rec.description,
    enabled: rec.enabled,
    priority: rec.priority,
    fallbackEnabled: rec.fallbackEnabled,
    isDefault: rec.isDefault,
    hasApiKey: Boolean(rec.encryptedApiKey),
    keyHint: rec.keyHint,
    rateLimitRpm: rec.rateLimitRpm,
    capabilities: { ...rec.capabilities },
    source: 'vault',
    lastTestResult: rec.lastTestResult ? { ...rec.lastTestResult } : undefined,
    failureHistory: rec.failureHistory.slice(0, 10),
    updatedAt: rec.updatedAt,
  };
}

export function listScopedCustomProvidersPublic(
  scopeKey: string,
  envProvidersJson?: string
): CustomProviderPublicSpec[] {
  hydrateProvidersFromDiskOnce();
  const userList = (scopedProviders.get(scopeKey) || []).map(toPublicProviderSpec);
  const envList: CustomProviderPublicSpec[] = parseCustomProviders(envProvidersJson).map((p, idx) => ({
    id: p.id,
    name: p.name,
    keyName: 'Ambiente Servidor (PROVIDERS_JSON)',
    model: p.model,
    endpoint: p.endpoint,
    type: p.type,
    queryParam: p.queryParam,
    badge: p.badge || 'Env',
    description: p.description,
    enabled: true,
    priority: 100 + idx,
    fallbackEnabled: true,
    isDefault: false,
    hasApiKey: Boolean(p.apiKey),
    keyHint: p.apiKey ? maskSecretHint(p.apiKey) : undefined,
    capabilities: {
      vision: p.supportsVision,
      files: true,
      reasoning: false,
      streaming: p.type !== 'get-prompt',
    },
    source: 'env',
    failureHistory: [],
    updatedAt: Date.now(),
  }));

  return [...userList, ...envList].sort((a, b) => a.priority - b.priority);
}

export function getRuntimeCustomProvidersForScope(
  scopeKey: string | undefined,
  envProvidersJson?: string
): Array<
  CustomProviderConfig & {
    priority: number;
    fallbackEnabled: boolean;
    isDefault: boolean;
    capabilities: CustomProviderCapabilities;
  }
> {
  hydrateProvidersFromDiskOnce();
  const envEntries = parseCustomProviders(envProvidersJson).map((p, idx) => ({
    ...p,
    priority: 100 + idx,
    fallbackEnabled: true,
    isDefault: false,
    capabilities: {
      vision: p.supportsVision,
      files: true,
      reasoning: false,
      streaming: p.type !== 'get-prompt',
    },
  }));

  if (!scopeKey) return envEntries;
  const userEntries = (scopedProviders.get(scopeKey) || [])
    .filter((rec) => rec.enabled)
    .sort((a, b) => a.priority - b.priority)
    .map((rec) => {
      const apiKey = decryptSecretAesGcm(rec.encryptedApiKey);
      return {
        id: rec.id,
        name: rec.name,
        model: rec.model,
        endpoint: rec.endpoint,
        apiKey,
        badge: rec.badge || rec.keyName || 'Custom',
        description: rec.description || `Chave: ${rec.keyName}`,
        type: rec.type,
        queryParam: rec.queryParam || 'prompt',
        supportsVision: rec.capabilities.vision,
        priority: rec.priority,
        fallbackEnabled: rec.fallbackEnabled,
        isDefault: rec.isDefault,
        capabilities: rec.capabilities,
      };
    })
    .filter((entry) => entry.type === 'get-prompt' || Boolean(entry.apiKey));

  return [...userEntries, ...envEntries];
}

export function upsertScopedCustomProvider(
  scopeKey: string,
  input: {
    id?: string;
    name: string;
    keyName?: string;
    model: string;
    endpoint: string;
    type?: 'openai' | 'anthropic' | 'get-prompt';
    queryParam?: string;
    badge?: string;
    description?: string;
    apiKey?: string;
    enabled?: boolean;
    priority?: number;
    fallbackEnabled?: boolean;
    isDefault?: boolean;
    rateLimitRpm?: number;
    capabilities?: Partial<CustomProviderCapabilities>;
  }
): { ok: true; provider: CustomProviderPublicSpec } | { ok: false; status: number; error: string } {
  hydrateProvidersFromDiskOnce();
  if (globalProviderState.__loidVaultLockedExistingFile) {
    return {
      ok: false,
      status: 409,
      error:
        globalProviderState.__loidVaultLockReason ||
        'Cofre bloqueado para evitar sobrescrita de chaves existentes.',
    };
  }
  if (!scopeKey) {
    return { ok: false, status: 401, error: 'Sessão de cofre inválida.' };
  }

  const name = String(input.name || '').trim().slice(0, 64);
  const keyName = String(input.keyName || name || 'Chave Principal').trim().slice(0, 64);
  const model = String(input.model || '').trim().slice(0, 120);
  const endpoint = String(input.endpoint || '').trim().slice(0, 400);
  const type: 'openai' | 'anthropic' | 'get-prompt' =
    input.type === 'anthropic' ? 'anthropic' : input.type === 'get-prompt' ? 'get-prompt' : 'openai';

  if (!name || !model || !endpoint) {
    return { ok: false, status: 400, error: 'Nome, modelo e endpoint são obrigatórios.' };
  }
  if (!isSafeConnectorExternalUrl(endpoint)) {
    return { ok: false, status: 400, error: 'Endpoint bloqueado: informe URL pública HTTP/HTTPS válida.' };
  }

  const existingList = [...(scopedProviders.get(scopeKey) || [])];
  if (existingList.length >= 25 && !input.id) {
    return { ok: false, status: 400, error: 'Limite de 25 provedores personalizados por conta.' };
  }

  const cleanId =
    (input.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .slice(0, 60) || `prov_${crypto.randomBytes(6).toString('hex')}`;

  const prevIdx = existingList.findIndex((p) => p.id === cleanId);
  const prev = prevIdx >= 0 ? existingList[prevIdx] : undefined;

  const incomingKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
  const encryptedApiKey = incomingKey ? encryptSecretAesGcm(incomingKey) : prev?.encryptedApiKey;
  const keyHint = incomingKey ? maskSecretHint(incomingKey) : prev?.keyHint;

  if (type !== 'get-prompt' && !encryptedApiKey) {
    return { ok: false, status: 400, error: 'Informe uma API Key válida para provedores OpenAI/Anthropic.' };
  }

  const nextIsDefault = Boolean(input.isDefault);
  const normalizedList = nextIsDefault
    ? existingList.map((item) => ({ ...item, isDefault: false }))
    : existingList;

  const nextRecord: StoredVaultProviderRecord = {
    id: cleanId,
    name,
    keyName,
    model,
    endpoint,
    type,
    queryParam: String(input.queryParam || prev?.queryParam || 'prompt').trim().slice(0, 40) || 'prompt',
    badge: String(input.badge || prev?.badge || keyName).trim().slice(0, 28) || 'Custom',
    description: String(input.description || prev?.description || `Chave ${keyName}`).trim().slice(0, 180),
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : prev?.enabled ?? true,
    priority: Number.isFinite(Number(input.priority))
      ? Math.max(1, Math.min(999, Number(input.priority)))
      : prev?.priority ?? normalizedList.length + 1,
    fallbackEnabled:
      input.fallbackEnabled !== undefined ? Boolean(input.fallbackEnabled) : prev?.fallbackEnabled ?? true,
    isDefault: nextIsDefault || (normalizedList.length === 0 && !prev),
    rateLimitRpm:
      typeof input.rateLimitRpm === 'number' && input.rateLimitRpm > 0
        ? Math.min(6000, Math.round(input.rateLimitRpm))
        : prev?.rateLimitRpm,
    capabilities: {
      vision: input.capabilities?.vision ?? prev?.capabilities.vision ?? type !== 'get-prompt',
      files: input.capabilities?.files ?? prev?.capabilities.files ?? true,
      reasoning: input.capabilities?.reasoning ?? prev?.capabilities.reasoning ?? false,
      streaming: input.capabilities?.streaming ?? prev?.capabilities.streaming ?? type !== 'get-prompt',
    },
    encryptedApiKey,
    keyHint,
    lastTestResult: prev?.lastTestResult,
    failureHistory: prev?.failureHistory || [],
    updatedAt: Date.now(),
  };

  if (prevIdx >= 0) {
    normalizedList[prevIdx] = nextRecord;
  } else {
    normalizedList.push(nextRecord);
  }

  scopedProviders.set(scopeKey, normalizedList);
  persistProvidersToDisk();

  return { ok: true, provider: toPublicProviderSpec(nextRecord) };
}

export function rotateScopedProviderKey(
  scopeKey: string,
  providerId: string,
  newApiKey: string
): { ok: true; provider: CustomProviderPublicSpec } | { ok: false; status: number; error: string } {
  hydrateProvidersFromDiskOnce();
  if (globalProviderState.__loidVaultLockedExistingFile) {
    return {
      ok: false,
      status: 409,
      error:
        globalProviderState.__loidVaultLockReason ||
        'Cofre bloqueado para evitar sobrescrita de chaves existentes.',
    };
  }
  const cleanKey = String(newApiKey || '').trim();
  if (cleanKey.length < 6) {
    return { ok: false, status: 400, error: 'A nova chave deve ter pelo menos 6 caracteres.' };
  }
  const list = [...(scopedProviders.get(scopeKey) || [])];
  const idx = list.findIndex((p) => p.id === providerId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Provedor não encontrado nesta conta.' };
  }
  list[idx] = {
    ...list[idx],
    encryptedApiKey: encryptSecretAesGcm(cleanKey),
    keyHint: maskSecretHint(cleanKey),
    updatedAt: Date.now(),
  };
  scopedProviders.set(scopeKey, list);
  persistProvidersToDisk();
  return { ok: true, provider: toPublicProviderSpec(list[idx]) };
}

export function deleteScopedCustomProvider(scopeKey: string, providerId: string): boolean {
  hydrateProvidersFromDiskOnce();
  const list = scopedProviders.get(scopeKey) || [];
  const next = list.filter((p) => p.id !== providerId);
  if (next.length === list.length) return false;
  scopedProviders.set(scopeKey, next);
  persistProvidersToDisk();
  return true;
}

export async function testScopedCustomProvider(
  scopeKey: string,
  providerId: string
): Promise<
  | { ok: true; result: CustomProviderTestHistoryEntry; provider: CustomProviderPublicSpec }
  | { ok: false; status: number; error: string }
> {
  hydrateProvidersFromDiskOnce();
  const list = [...(scopedProviders.get(scopeKey) || [])];
  const idx = list.findIndex((p) => p.id === providerId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Provedor não encontrado nesta conta.' };
  }

  const target = list[idx];
  if (!isSafeConnectorExternalUrl(target.endpoint)) {
    return { ok: false, status: 400, error: 'Endpoint externo inválido ou bloqueado.' };
  }

  const apiKey = decryptSecretAesGcm(target.encryptedApiKey);
  if (target.type !== 'get-prompt' && !apiKey) {
    return { ok: false, status: 400, error: 'Chave ausente ou indisponível no cofre.' };
  }

  const start = Date.now();
  let testOk = false;
  let statusText = '';

  try {
    if (target.type === 'get-prompt') {
      const url = new URL(target.endpoint);
      url.searchParams.set(target.queryParam || 'prompt', 'Responda apenas OK');
      const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
      testOk = resp.ok;
      statusText = resp.ok ? `HTTP ${resp.status} · GET respondendo` : `HTTP ${resp.status}`;
    } else if (target.type === 'anthropic') {
      const resp = await fetch(target.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: target.model,
          max_tokens: 12,
          messages: [{ role: 'user', content: 'Responda apenas OK' }],
        }),
        signal: AbortSignal.timeout(8000),
      });
      testOk = resp.ok;
      statusText = resp.ok ? `HTTP ${resp.status} · Anthropic OK` : `HTTP ${resp.status}`;
    } else {
      const resp = await fetch(target.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: target.model,
          max_tokens: 12,
          messages: [{ role: 'user', content: 'Responda apenas OK' }],
        }),
        signal: AbortSignal.timeout(8000),
      });
      testOk = resp.ok;
      statusText = resp.ok ? `HTTP ${resp.status} · OpenAI-compatible OK` : `HTTP ${resp.status}`;
    }
  } catch (err) {
    testOk = false;
    statusText = err instanceof Error ? err.message.slice(0, 120) : 'Timeout / erro de rede';
  }

  const entry: CustomProviderTestHistoryEntry = {
    testedAt: Date.now(),
    ok: testOk,
    latencyMs: Date.now() - start,
    statusText,
  };

  list[idx] = {
    ...target,
    lastTestResult: entry,
    failureHistory: testOk ? target.failureHistory : [entry, ...target.failureHistory].slice(0, 10),
    updatedAt: Date.now(),
  };
  scopedProviders.set(scopeKey, list);
  persistProvidersToDisk();

  return { ok: true, result: entry, provider: toPublicProviderSpec(list[idx]) };
}
