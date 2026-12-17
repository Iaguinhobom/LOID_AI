import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export type ConnectorAuthStatus =
  | 'disconnected'
  | 'pending'
  | 'configured_untested'
  | 'verified'
  | 'error';

export type OAuthProviderId =
  | 'github'
  | 'gitlab'
  | 'discord'
  | 'slack'
  | 'notion'
  | 'google-drive'
  | 'trello'
  | 'vercel-netlify';

export interface DiscoveredConnectorResource {
  id: string;
  name: string;
  url?: string;
  kind?: string;
}

export interface ConnectorVaultRecord {
  id: string;
  enabled: boolean;
  connected: boolean;
  authStatus: ConnectorAuthStatus;
  publicFields: Record<string, string>;
  secrets: Record<string, string>;
  secretConfiguredKeys: string[];
  oauthConnected: boolean;
  accountInfo?: {
    username?: string;
    name?: string;
    email?: string;
    avatarUrl?: string;
  };
  discoveredResources: DiscoveredConnectorResource[];
  lastTestedAt?: number;
  lastStatusText?: string;
  updatedAt: number;
}

export interface PublicConnectorSnapshot {
  id: string;
  enabled: boolean;
  connected: boolean;
  authStatus: ConnectorAuthStatus;
  fields: Record<string, string>;
  secretConfiguredKeys: string[];
  oauthConnected: boolean;
  accountInfo?: ConnectorVaultRecord['accountInfo'];
  discoveredResources: DiscoveredConnectorResource[];
  lastTestedAt?: number;
  lastStatusText?: string;
  updatedAt: number;
}

interface PendingOAuthEntry {
  connectorId: OAuthProviderId;
  sessionId: string;
  nonceHash: string;
  expiresAt: number;
}

interface SessionVaultEntry {
  connectors: Map<string, ConnectorVaultRecord>;
  expiresAt: number;
}

export interface OAuthProviderConfig {
  connectorId: OAuthProviderId;
  label: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  useBasicAuthOnToken?: boolean;
  extraAuthorizeParams?: Record<string, string>;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const MAX_SESSIONS = 4000;

export const CONNECTOR_SESSION_COOKIE = 'loid_conn_sid';
export const OAUTH_STATE_NONCE_COOKIE = 'loid_oauth_nonce';

const SECRET_KEYS_BY_CONNECTOR: Record<string, Set<string>> = {
  github: new Set(['token', 'oauthAccessToken']),
  gitlab: new Set(['token', 'oauthAccessToken']),
  gitea: new Set(['token']),
  whatsapp: new Set(['apiToken', 'webhookUrl']),
  email: new Set(['webhookUrl', 'smtpWebhook']),
  discord: new Set(['webhookUrl', 'oauthAccessToken']),
  telegram: new Set(['botToken']),
  slack: new Set(['webhookUrl', 'oauthAccessToken']),
  'google-drive': new Set(['oauthAccessToken']),
  notion: new Set(['token', 'oauthAccessToken']),
  trello: new Set(['apiKey', 'token', 'oauthAccessToken']),
  cloudflare: new Set(['apiToken']),
  'vercel-netlify': new Set(['hookUrl', 'deployHookUrl', 'oauthAccessToken']),
  firebase: new Set(),
  'http-webhook': new Set(['authHeader']),
};

export const OAUTH_PROVIDER_CONFIGS: Record<OAuthProviderId, OAuthProviderConfig> = {
  github: {
    connectorId: 'github',
    label: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scopes: ['read:user', 'repo'],
  },
  gitlab: {
    connectorId: 'gitlab',
    label: 'GitLab',
    clientIdEnv: 'GITLAB_CLIENT_ID',
    clientSecretEnv: 'GITLAB_CLIENT_SECRET',
    authorizeUrl: 'https://gitlab.com/oauth/authorize',
    tokenUrl: 'https://gitlab.com/oauth/token',
    scopes: ['read_user', 'read_api'],
  },
  discord: {
    connectorId: 'discord',
    label: 'Discord',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    authorizeUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scopes: ['identify', 'guilds'],
  },
  slack: {
    connectorId: 'slack',
    label: 'Slack',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    authorizeUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    scopes: ['channels:read', 'chat:write'],
  },
  notion: {
    connectorId: 'notion',
    label: 'Notion',
    clientIdEnv: 'NOTION_CLIENT_ID',
    clientSecretEnv: 'NOTION_CLIENT_SECRET',
    authorizeUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    scopes: [],
    useBasicAuthOnToken: true,
    extraAuthorizeParams: { owner: 'user' },
  },
  'google-drive': {
    connectorId: 'google-drive',
    label: 'Google Drive',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: [
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/userinfo.email',
    ],
    extraAuthorizeParams: { access_type: 'offline', prompt: 'consent' },
  },
  trello: {
    connectorId: 'trello',
    label: 'Linear / Trello',
    clientIdEnv: 'LINEAR_CLIENT_ID',
    clientSecretEnv: 'LINEAR_CLIENT_SECRET',
    authorizeUrl: 'https://linear.app/oauth/authorize',
    tokenUrl: 'https://api.linear.app/oauth/token',
    scopes: ['read'],
  },
  'vercel-netlify': {
    connectorId: 'vercel-netlify',
    label: 'Vercel',
    clientIdEnv: 'VERCEL_CLIENT_ID',
    clientSecretEnv: 'VERCEL_CLIENT_SECRET',
    authorizeUrl: 'https://vercel.com/oauth/authorize',
    tokenUrl: 'https://api.vercel.com/v2/oauth/access_token',
    scopes: [],
  },
};

const globalVault = globalThis as typeof globalThis & {
  __loidPendingOAuthStates?: Map<string, PendingOAuthEntry>;
  __loidConnectorSessions?: Map<string, SessionVaultEntry>;
  __loidVaultHmacSecret?: string;
};

const pendingOAuthStates = (globalVault.__loidPendingOAuthStates ??= new Map());
const connectorSessions = (globalVault.__loidConnectorSessions ??= new Map());

export function isVaultCookieSecretConfigured(): boolean {
  return Boolean(process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].length >= 16);
}

function getVaultHmacSecret(): string {
  if (process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].length >= 16) {
    return process.env['SESSION_SECRET'];
  }
  if (!globalVault.__loidVaultHmacSecret) {
    globalVault.__loidVaultHmacSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalVault.__loidVaultHmacSecret;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function signSessionId(rawId: string): string {
  const sig = crypto.createHmac('sha256', getVaultHmacSecret()).update(rawId, 'utf8').digest('hex').slice(0, 32);
  return `${rawId}.${sig}`;
}

function verifySignedSessionId(cookieVal: string | undefined): string | null {
  if (!cookieVal) return null;
  const dot = cookieVal.indexOf('.');
  if (dot <= 0) return null;
  const rawId = cookieVal.slice(0, dot);
  const sig = cookieVal.slice(dot + 1);
  if (!/^[a-f0-9]{32,64}$/i.test(rawId) || !/^[a-f0-9]{32}$/i.test(sig)) return null;
  const expected = crypto.createHmac('sha256', getVaultHmacSecret()).update(rawId, 'utf8').digest('hex').slice(0, 32);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return rawId;
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function getAppBaseUrl(req?: Pick<IncomingMessage, 'headers'> & { protocol?: string }): string {
  const envUrl = (process.env['APP_URL'] || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && envUrl !== 'MY_APP_URL') {
    return envUrl.replace(/\/+$/, '');
  }
  if (req) {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
      .split(',')[0]
      .trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
      .split(',')[0]
      .trim();
    if (host) return `${proto}://${host}`.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getRedirectUri(
  req?: Pick<IncomingMessage, 'headers'> & { protocol?: string },
  callbackPath = '/auth/callback'
): string {
  return `${getAppBaseUrl(req)}${callbackPath}`;
}

export function isHttpsContext(req?: Pick<IncomingMessage, 'headers'> & { secure?: boolean; protocol?: string }): boolean {
  if (getAppBaseUrl(req).startsWith('https://')) return true;
  if (!req) return false;
  if (req.secure) return true;
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return xfProto.includes('https');
}

export function getCookieOptionsForRequest(
  req: (Pick<IncomingMessage, 'headers'> & { secure?: boolean; protocol?: string }) | undefined,
  path = '/'
): { httpOnly: boolean; secure: boolean; sameSite: 'none' | 'lax'; path: string } {
  const https = isHttpsContext(req);
  return {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    path,
  };
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  req?: Pick<IncomingMessage, 'headers'> & { protocol?: string }
): boolean {
  if (!originHeader) return false;
  try {
    const parsedOrigin = new URL(originHeader).origin;
    const expectedFromApp = new URL(getAppBaseUrl(req)).origin;
    if (parsedOrigin === expectedFromApp) return true;
    if (req) {
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
        .split(',')[0]
        .trim();
      if (host && parsedOrigin === `${proto}://${host}`) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isSafeConnectorExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const [a, b] = host.split('.').map(Number);
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127)
      ) {
        return false;
      }
    }
    if (/^(fe80|fc00|fd[0-9a-f]{2}|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|::ffff:169\.254\.)/i.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [k, entry] of connectorSessions.entries()) {
    if (entry.expiresAt <= now) connectorSessions.delete(k);
  }
  while (connectorSessions.size >= MAX_SESSIONS) {
    const oldest = connectorSessions.keys().next().value;
    if (!oldest) break;
    connectorSessions.delete(oldest);
  }
}

export function resolveVaultSession(cookieHeader: string | undefined): {
  sessionId: string;
  signedCookieValue: string;
  isNew: boolean;
  entry: SessionVaultEntry;
} {
  pruneExpiredSessions();
  const cookies = parseCookieHeader(cookieHeader);
  const existingId = verifySignedSessionId(cookies[CONNECTOR_SESSION_COOKIE]);
  if (existingId && connectorSessions.has(existingId)) {
    const entry = connectorSessions.get(existingId)!;
    entry.expiresAt = Date.now() + SESSION_TTL_MS;
    return {
      sessionId: existingId,
      signedCookieValue: cookies[CONNECTOR_SESSION_COOKIE],
      isNew: false,
      entry,
    };
  }
  const freshId = crypto.randomBytes(24).toString('hex');
  const freshEntry: SessionVaultEntry = {
    connectors: new Map(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  connectorSessions.set(freshId, freshEntry);
  return {
    sessionId: freshId,
    signedCookieValue: signSessionId(freshId),
    isNew: true,
    entry: freshEntry,
  };
}

export function getExistingVaultSession(cookieHeader: string | undefined): {
  sessionId: string;
  entry: SessionVaultEntry;
} | null {
  pruneExpiredSessions();
  const cookies = parseCookieHeader(cookieHeader);
  const existingId = verifySignedSessionId(cookies[CONNECTOR_SESSION_COOKIE]);
  if (!existingId) return null;
  const entry = connectorSessions.get(existingId);
  if (!entry) return null;
  entry.expiresAt = Date.now() + SESSION_TTL_MS;
  return { sessionId: existingId, entry };
}

export function splitConnectorFields(
  connectorId: string,
  fields: Record<string, string> | undefined
): { publicFields: Record<string, string>; secrets: Record<string, string> } {
  const secretSet = SECRET_KEYS_BY_CONNECTOR[connectorId] || new Set<string>();
  const publicFields: Record<string, string> = {};
  const secrets: Record<string, string> = {};

  if (!fields || typeof fields !== 'object') {
    return { publicFields, secrets };
  }

  for (const [k, raw] of Object.entries(fields)) {
    if (typeof raw !== 'string') continue;
    const val = raw.trim().slice(0, 1200);
    if (!val) continue;
    if (secretSet.has(k) || /token|secret|password|authHeader|webhookUrl|deployHookUrl|hookUrl|apiKey/i.test(k)) {
      secrets[k] = val;
    } else {
      publicFields[k] = val;
    }
  }
  return { publicFields, secrets };
}

export function toPublicConnectorSnapshot(record: ConnectorVaultRecord): PublicConnectorSnapshot {
  return {
    id: record.id,
    enabled: record.enabled,
    connected: record.connected,
    authStatus: record.authStatus,
    fields: { ...record.publicFields },
    secretConfiguredKeys: [...record.secretConfiguredKeys],
    oauthConnected: record.oauthConnected,
    accountInfo: record.accountInfo ? { ...record.accountInfo } : undefined,
    discoveredResources: [...record.discoveredResources],
    lastTestedAt: record.lastTestedAt,
    lastStatusText: record.lastStatusText,
    updatedAt: record.updatedAt,
  };
}

export function getPublicConnectorsSnapshotMap(
  sessionId: string
): Record<string, PublicConnectorSnapshot> {
  const entry = connectorSessions.get(sessionId);
  const out: Record<string, PublicConnectorSnapshot> = {};
  if (!entry) return out;
  for (const [id, rec] of entry.connectors.entries()) {
    out[id] = toPublicConnectorSnapshot(rec);
  }
  return out;
}

export function saveConnectorCredentialsToVault(
  sessionId: string,
  input: {
    connectorId: string;
    fields?: Record<string, string>;
    enabled?: boolean;
    authStatus?: ConnectorAuthStatus;
    connected?: boolean;
    lastStatusText?: string;
    clearSecrets?: string[];
  }
): PublicConnectorSnapshot | null {
  const entry = connectorSessions.get(sessionId);
  if (!entry) return null;
  const id = String(input.connectorId || '').trim().toLowerCase();
  if (!id) return null;

  const prev = entry.connectors.get(id);
  const { publicFields, secrets } = splitConnectorFields(id, input.fields);

  const mergedSecrets: Record<string, string> = { ...(prev?.secrets || {}) };
  if (Array.isArray(input.clearSecrets)) {
    for (const key of input.clearSecrets) {
      delete mergedSecrets[key];
    }
  }
  for (const [k, v] of Object.entries(secrets)) {
    if (v) mergedSecrets[k] = v;
  }

  const secretKeys = Object.keys(mergedSecrets).filter((k) => Boolean(mergedSecrets[k]));
  const nextRecord: ConnectorVaultRecord = {
    id,
    enabled: input.enabled !== undefined ? input.enabled : prev?.enabled ?? true,
    connected: input.connected !== undefined ? input.connected : prev?.connected ?? false,
    authStatus:
      input.authStatus ??
      prev?.authStatus ??
      (Object.keys(publicFields).length > 0 || secretKeys.length > 0 ? 'configured_untested' : 'disconnected'),
    publicFields: { ...(prev?.publicFields || {}), ...publicFields },
    secrets: mergedSecrets,
    secretConfiguredKeys: secretKeys,
    oauthConnected: Boolean(mergedSecrets.oauthAccessToken || prev?.oauthConnected),
    accountInfo: prev?.accountInfo,
    discoveredResources: prev?.discoveredResources || [],
    lastTestedAt: prev?.lastTestedAt,
    lastStatusText: input.lastStatusText ?? prev?.lastStatusText ?? 'Credenciais salvas com segurança no servidor.',
    updatedAt: Date.now(),
  };

  entry.connectors.set(id, nextRecord);
  return toPublicConnectorSnapshot(nextRecord);
}

export function updateConnectorVerificationInVault(
  sessionId: string,
  connectorId: string,
  update: {
    connected: boolean;
    enabled?: boolean;
    authStatus: ConnectorAuthStatus;
    lastStatusText: string;
    accountInfo?: ConnectorVaultRecord['accountInfo'];
    discoveredResources?: DiscoveredConnectorResource[];
  }
): PublicConnectorSnapshot | null {
  const entry = connectorSessions.get(sessionId);
  if (!entry) return null;
  const prev = entry.connectors.get(connectorId);
  const next: ConnectorVaultRecord = {
    id: connectorId,
    enabled: update.enabled ?? prev?.enabled ?? update.connected,
    connected: update.connected,
    authStatus: update.authStatus,
    publicFields: prev?.publicFields || {},
    secrets: prev?.secrets || {},
    secretConfiguredKeys: prev?.secretConfiguredKeys || [],
    oauthConnected: Boolean(prev?.secrets?.oauthAccessToken || prev?.oauthConnected),
    accountInfo: update.accountInfo ?? prev?.accountInfo,
    discoveredResources: update.discoveredResources ?? prev?.discoveredResources ?? [],
    lastTestedAt: Date.now(),
    lastStatusText: update.lastStatusText,
    updatedAt: Date.now(),
  };
  entry.connectors.set(connectorId, next);
  return toPublicConnectorSnapshot(next);
}

export function removeConnectorFromVault(sessionId: string, connectorId: string): boolean {
  const entry = connectorSessions.get(sessionId);
  if (!entry) return false;
  return entry.connectors.delete(connectorId);
}

export function getMergedFieldsWithVaultSecrets(
  sessionId: string | undefined,
  connectorId: string,
  incomingFields: Record<string, string> | undefined
): Record<string, string> {
  const merged: Record<string, string> = {};
  const entry = sessionId ? connectorSessions.get(sessionId) : undefined;
  const saved = entry?.connectors.get(connectorId);

  if (saved) {
    Object.assign(merged, saved.publicFields);
    Object.assign(merged, saved.secrets);
    if (!merged.token && saved.secrets.oauthAccessToken) {
      merged.token = saved.secrets.oauthAccessToken;
    }
  }
  if (incomingFields && typeof incomingFields === 'object') {
    for (const [k, v] of Object.entries(incomingFields)) {
      if (typeof v === 'string' && v.trim()) {
        merged[k] = v.trim();
      }
    }
  }
  return merged;
}

export function isOAuthProviderConfigured(providerId: OAuthProviderId): {
  configured: boolean;
  config: OAuthProviderConfig;
} {
  const config = OAUTH_PROVIDER_CONFIGS[providerId];
  const clientId = (process.env[config.clientIdEnv] || '').trim();
  const clientSecret = (process.env[config.clientSecretEnv] || '').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    config,
  };
}

export function createOAuthAuthorizationRequest(
  providerId: OAuthProviderId,
  sessionId: string,
  req?: Pick<IncomingMessage, 'headers'> & { protocol?: string }
):
  | {
      ok: true;
      oauthConfigured: true;
      url: string;
      nonce: string;
      callbackUrl: string;
    }
  | {
      ok: false;
      oauthConfigured: false;
      callbackUrl: string;
      requiredEnvVars: string[];
      message: string;
    } {
  const callbackUrl = getRedirectUri(req, '/auth/callback');
  const { configured, config } = isOAuthProviderConfigured(providerId);
  if (!configured) {
    return {
      ok: false,
      oauthConfigured: false,
      callbackUrl,
      requiredEnvVars: [config.clientIdEnv, config.clientSecretEnv],
      message: `OAuth de ${config.label} ainda não tem ${config.clientIdEnv}/${config.clientSecretEnv} configurados neste servidor. Configure as variáveis de ambiente (callback: ${callbackUrl}) ou salve um token pessoal no cofre do servidor.`,
    };
  }

  const now = Date.now();
  for (const [key, item] of pendingOAuthStates.entries()) {
    if (item.expiresAt <= now) pendingOAuthStates.delete(key);
  }
  while (pendingOAuthStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingOAuthStates.keys().next().value;
    if (!oldest) break;
    pendingOAuthStates.delete(oldest);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingOAuthStates.set(state, {
    connectorId: providerId,
    sessionId,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });

  const clientId = (process.env[config.clientIdEnv] || '').trim();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    state,
  });
  if (config.scopes.length > 0) {
    params.set('scope', config.scopes.join(providerId === 'slack' ? ',' : ' '));
  }
  if (config.extraAuthorizeParams) {
    for (const [k, v] of Object.entries(config.extraAuthorizeParams)) {
      params.set(k, v);
    }
  }

  return {
    ok: true,
    oauthConfigured: true,
    url: `${config.authorizeUrl}?${params.toString()}`,
    nonce,
    callbackUrl,
  };
}

export function consumePendingOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): PendingOAuthEntry | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingOAuthStates.get(incomingState);
  if (!entry) return null;
  pendingOAuthStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }
  return entry;
}

export async function discoverConnectorResources(
  connectorId: string,
  accessToken: string,
  extraFields: Record<string, string> = {}
): Promise<{
  accountInfo?: ConnectorVaultRecord['accountInfo'];
  resources: DiscoveredConnectorResource[];
}> {
  const resources: DiscoveredConnectorResource[] = [];
  let accountInfo: ConnectorVaultRecord['accountInfo'];

  try {
    if (connectorId === 'github') {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'LOID-AI-OAuth/1.0',
      };
      const [uResp, rResp] = await Promise.all([
        fetch('https://api.github.com/user', { headers, signal: AbortSignal.timeout(7000) }),
        fetch('https://api.github.com/user/repos?sort=updated&per_page=10', {
          headers,
          signal: AbortSignal.timeout(7000),
        }),
      ]);
      if (uResp.ok) {
        const u = (await uResp.json().catch(() => null)) as Record<string, unknown> | null;
        if (u) {
          accountInfo = {
            username: typeof u.login === 'string' ? u.login : undefined,
            name: typeof u.name === 'string' ? u.name : undefined,
            avatarUrl: typeof u.avatar_url === 'string' ? u.avatar_url : undefined,
          };
        }
      }
      if (rResp.ok) {
        const repos = (await rResp.json().catch(() => null)) as Array<Record<string, unknown>> | null;
        if (Array.isArray(repos)) {
          for (const repo of repos.slice(0, 10)) {
            if (typeof repo.full_name === 'string') {
              resources.push({
                id: repo.full_name,
                name: repo.full_name,
                url: typeof repo.html_url === 'string' ? repo.html_url : undefined,
                kind: 'repo',
              });
            }
          }
        }
      }
    } else if (connectorId === 'gitlab') {
      const host = isSafeConnectorExternalUrl(extraFields.host || '')
        ? extraFields.host.replace(/\/+$/, '')
        : 'https://gitlab.com';
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [uResp, pResp] = await Promise.all([
        fetch(`${host}/api/v4/user`, { headers, signal: AbortSignal.timeout(7000) }),
        fetch(`${host}/api/v4/projects?membership=true&per_page=10`, {
          headers,
          signal: AbortSignal.timeout(7000),
        }),
      ]);
      if (uResp.ok) {
        const u = (await uResp.json().catch(() => null)) as Record<string, unknown> | null;
        if (u) {
          accountInfo = {
            username: typeof u.username === 'string' ? u.username : undefined,
            name: typeof u.name === 'string' ? u.name : undefined,
          };
        }
      }
      if (pResp.ok) {
        const projects = (await pResp.json().catch(() => null)) as Array<Record<string, unknown>> | null;
        if (Array.isArray(projects)) {
          for (const p of projects.slice(0, 10)) {
            if (typeof p.path_with_namespace === 'string') {
              resources.push({
                id: p.path_with_namespace,
                name: p.path_with_namespace,
                url: typeof p.web_url === 'string' ? p.web_url : undefined,
                kind: 'project',
              });
            }
          }
        }
      }
    } else if (connectorId === 'discord') {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [uResp, gResp] = await Promise.all([
        fetch('https://discord.com/api/users/@me', { headers, signal: AbortSignal.timeout(7000) }),
        fetch('https://discord.com/api/users/@me/guilds', { headers, signal: AbortSignal.timeout(7000) }),
      ]);
      if (uResp.ok) {
        const u = (await uResp.json().catch(() => null)) as Record<string, unknown> | null;
        if (u) {
          accountInfo = {
            username: typeof u.username === 'string' ? u.username : undefined,
            name: typeof u.global_name === 'string' ? u.global_name : undefined,
          };
        }
      }
      if (gResp.ok) {
        const guilds = (await gResp.json().catch(() => null)) as Array<Record<string, unknown>> | null;
        if (Array.isArray(guilds)) {
          for (const g of guilds.slice(0, 10)) {
            if (typeof g.name === 'string' && typeof g.id === 'string') {
              resources.push({ id: g.id, name: g.name, kind: 'guild' });
            }
          }
        }
      }
    } else if (connectorId === 'slack') {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [authResp, chResp] = await Promise.all([
        fetch('https://slack.com/api/auth.test', { headers, signal: AbortSignal.timeout(7000) }),
        fetch('https://slack.com/api/conversations.list?limit=10', {
          headers,
          signal: AbortSignal.timeout(7000),
        }),
      ]);
      if (authResp.ok) {
        const a = (await authResp.json().catch(() => null)) as Record<string, unknown> | null;
        if (a?.ok) {
          accountInfo = {
            username: typeof a.user === 'string' ? a.user : undefined,
            name: typeof a.team === 'string' ? a.team : undefined,
          };
        }
      }
      if (chResp.ok) {
        const c = (await chResp.json().catch(() => null)) as {
          ok?: boolean;
          channels?: Array<{ id?: string; name?: string }>;
        } | null;
        if (c?.ok && Array.isArray(c.channels)) {
          for (const ch of c.channels.slice(0, 10)) {
            if (ch.id && ch.name) {
              resources.push({ id: ch.id, name: `#${ch.name}`, kind: 'channel' });
            }
          }
        }
      }
    } else if (connectorId === 'notion') {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      };
      const [uResp, sResp] = await Promise.all([
        fetch('https://api.notion.com/v1/users/me', { headers, signal: AbortSignal.timeout(7000) }),
        fetch('https://api.notion.com/v1/search', {
          method: 'POST',
          headers,
          body: JSON.stringify({ page_size: 10 }),
          signal: AbortSignal.timeout(7000),
        }),
      ]);
      if (uResp.ok) {
        const u = (await uResp.json().catch(() => null)) as Record<string, unknown> | null;
        if (u) {
          accountInfo = { name: typeof u.name === 'string' ? u.name : 'Notion Workspace' };
        }
      }
      if (sResp.ok) {
        const s = (await sResp.json().catch(() => null)) as {
          results?: Array<{ id?: string; url?: string; object?: string }>;
        } | null;
        if (Array.isArray(s?.results)) {
          for (const item of s.results.slice(0, 10)) {
            if (item.id) {
              resources.push({
                id: item.id,
                name: `${item.object || 'page'}: ${item.id.slice(0, 8)}…`,
                url: item.url,
                kind: item.object || 'page',
              });
            }
          }
        }
      }
    } else if (connectorId === 'google-drive') {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [aResp, fResp] = await Promise.all([
        fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
          headers,
          signal: AbortSignal.timeout(7000),
        }),
        fetch('https://www.googleapis.com/drive/v3/files?pageSize=10&fields=files(id,name,mimeType,webViewLink)', {
          headers,
          signal: AbortSignal.timeout(7000),
        }),
      ]);
      if (aResp.ok) {
        const a = (await aResp.json().catch(() => null)) as {
          user?: { displayName?: string; emailAddress?: string };
        } | null;
        if (a?.user) {
          accountInfo = {
            name: a.user.displayName,
            email: a.user.emailAddress,
          };
        }
      }
      if (fResp.ok) {
        const f = (await fResp.json().catch(() => null)) as {
          files?: Array<{ id?: string; name?: string; webViewLink?: string; mimeType?: string }>;
        } | null;
        if (Array.isArray(f?.files)) {
          for (const file of f.files.slice(0, 10)) {
            if (file.id && file.name) {
              resources.push({
                id: file.id,
                name: file.name,
                url: file.webViewLink,
                kind: file.mimeType?.includes('folder') ? 'folder' : 'file',
              });
            }
          }
        }
      }
    } else if (connectorId === 'trello') {
      const rResp = await fetch('https://api.linear.app/graphql', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: '{ viewer { id name email } teams(first: 10) { nodes { id name key } } }' }),
        signal: AbortSignal.timeout(7000),
      });
      if (rResp.ok) {
        const d = (await rResp.json().catch(() => null)) as {
          data?: {
            viewer?: { name?: string; email?: string };
            teams?: { nodes?: Array<{ id?: string; name?: string; key?: string }> };
          };
        } | null;
        if (d?.data?.viewer) {
          accountInfo = {
            name: d.data.viewer.name,
            email: d.data.viewer.email,
          };
        }
        for (const t of d?.data?.teams?.nodes || []) {
          if (t.id && t.name) {
            resources.push({ id: t.id, name: `${t.key || ''} ${t.name}`.trim(), kind: 'team' });
          }
        }
      }
    } else if (connectorId === 'vercel-netlify') {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [uResp, pResp] = await Promise.all([
        fetch('https://api.vercel.com/v2/user', { headers, signal: AbortSignal.timeout(7000) }),
        fetch('https://api.vercel.com/v9/projects?limit=10', { headers, signal: AbortSignal.timeout(7000) }),
      ]);
      if (uResp.ok) {
        const u = (await uResp.json().catch(() => null)) as { user?: { username?: string; email?: string } } | null;
        if (u?.user) {
          accountInfo = { username: u.user.username, email: u.user.email };
        }
      }
      if (pResp.ok) {
        const p = (await pResp.json().catch(() => null)) as {
          projects?: Array<{ id?: string; name?: string }>;
        } | null;
        for (const proj of p?.projects || []) {
          if (proj.id && proj.name) {
            resources.push({ id: proj.id, name: proj.name, kind: 'project' });
          }
        }
      }
    }
  } catch {
    // Non-fatal discovery error; OAuth token itself succeeded
  }

  return { accountInfo, resources };
}

export async function completeOAuthCodeExchange(input: {
  pending: PendingOAuthEntry;
  code: string;
  req?: Pick<IncomingMessage, 'headers'> & { protocol?: string };
}): Promise<{ ok: true; connectorId: OAuthProviderId; snapshot: PublicConnectorSnapshot | null } | { ok: false; error: string }> {
  const { pending, code, req } = input;
  const config = OAUTH_PROVIDER_CONFIGS[pending.connectorId];
  const clientId = (process.env[config.clientIdEnv] || '').trim();
  const clientSecret = (process.env[config.clientSecretEnv] || '').trim();
  if (!clientId || !clientSecret) {
    return { ok: false, error: `Credenciais OAuth (${config.clientIdEnv}) não configuradas.` };
  }

  const redirectUri = getRedirectUri(req, '/auth/callback');
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  let body: string;
  if (config.useBasicAuthOnToken) {
    const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    headers.Authorization = `Basic ${basic}`;
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    });
  } else {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }).toString();
  }

  const tokenResp = await fetch(config.tokenUrl, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(12000),
  });
  const tokenData = (await tokenResp.json().catch(() => null)) as Record<string, unknown> | null;
  const accessToken =
    (typeof tokenData?.access_token === 'string' && tokenData.access_token) ||
    (typeof (tokenData?.authed_user as Record<string, unknown> | undefined)?.access_token === 'string' &&
      String((tokenData?.authed_user as Record<string, unknown>).access_token)) ||
    '';

  if (!tokenResp.ok || !accessToken) {
    const errDesc = String(tokenData?.error_description || tokenData?.error || `HTTP ${tokenResp.status}`);
    return { ok: false, error: `Falha na troca de token OAuth (${errDesc}).` };
  }

  const discovered = await discoverConnectorResources(pending.connectorId, accessToken);
  if (!connectorSessions.has(pending.sessionId)) {
    connectorSessions.set(pending.sessionId, {
      connectors: new Map(),
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
  }

  saveConnectorCredentialsToVault(pending.sessionId, {
    connectorId: pending.connectorId,
    fields: { oauthAccessToken: accessToken },
    enabled: true,
    connected: true,
    authStatus: 'verified',
  });

  const snapshot = updateConnectorVerificationInVault(pending.sessionId, pending.connectorId, {
    connected: true,
    enabled: true,
    authStatus: 'verified',
    accountInfo: discovered.accountInfo,
    discoveredResources: discovered.resources,
    lastStatusText: `OAuth ${config.label} verificado${
      discovered.accountInfo?.username
        ? ` (@${discovered.accountInfo.username})`
        : discovered.accountInfo?.name
          ? ` (${discovered.accountInfo.name})`
          : ''
    }.`,
  });

  return { ok: true, connectorId: pending.connectorId, snapshot };
}

export function renderOAuthCallbackHtml(
  success: boolean,
  connectorId?: string,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', connectorId: connectorId || '' }
    : { type: 'OAUTH_AUTH_ERROR', connectorId: connectorId || '', error: errorMessage || 'Falha na autenticação OAuth' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Autenticação concluída com sucesso. Esta janela será fechada automaticamente.'
    : 'Não foi possível autenticar via OAuth. Você pode fechar esta janela e tentar novamente.';

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>LOID AI — OAuth</title>
    <style>
      body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080c;color:#f3f2f4;font-family:system-ui,sans-serif;padding:24px;text-align:center}
      .card{max-width:420px;padding:24px;border-radius:20px;border:1px solid rgba(255,255,255,.1);background:#12121a}
      h1{font-size:16px;margin:0 0 8px}
      p{font-size:13px;color:#9693a0;margin:0}
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${success ? 'Conectado ao LOID AI' : 'Autenticação OAuth'}</h1>
      <p>${statusText}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(msg, window.location.origin);
            setTimeout(function () { window.close(); }, 180);
            return;
          }
        } catch (e) {}
        setTimeout(function () { window.location.href = '/'; }, 600);
      })();
    </script>
  </body>
</html>`;
}
