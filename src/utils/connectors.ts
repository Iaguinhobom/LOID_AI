export type ConnectorCategory = 'git' | 'messaging' | 'productivity' | 'cloud' | 'automation';

export type ConnectorId =
  | 'github'
  | 'gitlab'
  | 'gitea'
  | 'whatsapp'
  | 'email'
  | 'discord'
  | 'telegram'
  | 'slack'
  | 'google-drive'
  | 'notion'
  | 'trello'
  | 'cloudflare'
  | 'vercel-netlify'
  | 'firebase'
  | 'http-webhook';

export type ConnectorAuthStatus =
  | 'disconnected'
  | 'pending'
  | 'configured_untested'
  | 'verified'
  | 'error';

export interface DiscoveredConnectorResource {
  id: string;
  name: string;
  url?: string;
  kind?: string;
}

export interface ConnectorFieldSpec {
  key: string;
  label: string;
  placeholder: string;
  type?: 'text' | 'password' | 'url' | 'email' | 'tel' | 'select';
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  secret?: boolean;
  help?: string;
}

export interface ConnectorDefinition {
  id: ConnectorId;
  name: string;
  shortDesc: string;
  category: ConnectorCategory;
  categoryLabel: string;
  supportsServerTest: boolean;
  supportsQuickSend: boolean;
  oauthSupported?: boolean;
  sendLabel?: string;
  confirmBeforeSend?: boolean;
  fields: ConnectorFieldSpec[];
}

export interface ConnectorConnectionState {
  id: ConnectorId;
  enabled?: boolean;
  connected: boolean;
  authStatus?: ConnectorAuthStatus;
  fields: Record<string, string>;
  secretConfiguredKeys?: string[];
  oauthConnected?: boolean;
  accountInfo?: {
    username?: string;
    name?: string;
    email?: string;
    avatarUrl?: string;
  };
  discoveredResources?: DiscoveredConnectorResource[];
  lastTestedAt?: number;
  lastStatusText?: string;
  updatedAt?: number;
}

export const CONNECTORS_STORAGE_KEY = 'loid_connectors_v1';

export const CONNECTOR_CATEGORIES: Array<{ id: 'all' | ConnectorCategory; label: string }> = [
  { id: 'all', label: 'Todos (15)' },
  { id: 'git', label: 'Git & Código' },
  { id: 'messaging', label: 'Mensagens & E-mail' },
  { id: 'productivity', label: 'Workspace' },
  { id: 'cloud', label: 'Deploy & Cloud' },
  { id: 'automation', label: 'Webhooks' },
];

export const CONNECTOR_CATALOG: ConnectorDefinition[] = [
  {
    id: 'github',
    name: 'GitHub',
    shortDesc: 'Repositórios, commits e contexto via OAuth ou token no cofre do servidor.',
    category: 'git',
    categoryLabel: 'Git & Código',
    supportsServerTest: true,
    supportsQuickSend: false,
    oauthSupported: true,
    fields: [
      { key: 'username', label: 'Usuário ou Organização', placeholder: 'Ex.: Iaguinhobom' },
      { key: 'repo', label: 'Repositório padrão', placeholder: 'Ex.: Iaguinhobom/LOID_AI' },
      {
        key: 'token',
        label: 'Personal Access Token (opcional)',
        placeholder: 'ghp_… (salvo só no servidor)',
        type: 'password',
        secret: true,
      },
    ],
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    shortDesc: 'Projetos GitLab, pipelines e repositórios via OAuth ou token.',
    category: 'git',
    categoryLabel: 'Git & Código',
    supportsServerTest: true,
    supportsQuickSend: false,
    oauthSupported: true,
    fields: [
      { key: 'host', label: 'Servidor GitLab', placeholder: 'https://gitlab.com', type: 'url' },
      { key: 'project', label: 'Projeto (namespace/repo)', placeholder: 'Ex.: meu-usuario/meu-app' },
      {
        key: 'token',
        label: 'Access Token (opcional)',
        placeholder: 'glpat-… (salvo só no servidor)',
        type: 'password',
        secret: true,
      },
    ],
  },
  {
    id: 'gitea',
    name: 'Gitea / Forgejo / Bitbucket',
    shortDesc: 'Conecte instâncias Gitea/Forgejo ou repositórios Bitbucket.',
    category: 'git',
    categoryLabel: 'Git & Código',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      {
        key: 'providerSubtype',
        label: 'Provedor Git',
        placeholder: 'gitea',
        type: 'select',
        options: [
          { value: 'gitea', label: 'Gitea / Forgejo / Codeberg' },
          { value: 'bitbucket', label: 'Bitbucket Cloud' },
        ],
      },
      { key: 'baseUrl', label: 'URL base do Git', placeholder: 'https://codeberg.org ou https://bitbucket.org', type: 'url', required: true },
      { key: 'repo', label: 'Dono / Repositório', placeholder: 'Ex.: usuario/projeto', required: true },
      { key: 'token', label: 'Token de acesso (opcional)', placeholder: 'Salvo só no servidor', type: 'password', secret: true },
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    shortDesc: 'Atalho rápido wa.me ou disparo autenticado via gateway/API webhook.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    confirmBeforeSend: true,
    sendLabel: 'Abrir / Enviar',
    fields: [
      {
        key: 'phone',
        label: 'Número com DDI + DDD',
        placeholder: 'Ex.: 5511999999999',
        type: 'tel',
        required: true,
        help: 'Sem webhook, gera apenas link direto wa.me (sem automação de API).',
      },
      { key: 'defaultMessage', label: 'Mensagem padrão', placeholder: 'Olá! Enviado via LOID AI.' },
      {
        key: 'webhookUrl',
        label: 'Gateway / Webhook API (opcional)',
        placeholder: 'https://… (salvo só no servidor)',
        type: 'url',
        secret: true,
      },
    ],
  },
  {
    id: 'email',
    name: 'E-mail (mailto: / Webhook SMTP)',
    shortDesc: 'Abra rascunhos locais via mailto: ou dispare via webhook SMTP seguro.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    confirmBeforeSend: true,
    sendLabel: 'Enviar E-mail',
    fields: [
      { key: 'to', label: 'E-mail de destino', placeholder: 'Ex.: contato@empresa.com', type: 'email', required: true },
      { key: 'subject', label: 'Assunto padrão', placeholder: 'Resumo gerado no LOID AI' },
      {
        key: 'webhookUrl',
        label: 'Webhook SMTP / Resend / Apps Script (opcional)',
        placeholder: 'https://… (salvo só no servidor)',
        type: 'url',
        secret: true,
      },
    ],
  },
  {
    id: 'discord',
    name: 'Discord',
    shortDesc: 'Conecte via OAuth ou envie alertas em canais via Webhook seguro.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    oauthSupported: true,
    confirmBeforeSend: true,
    sendLabel: 'Enviar no Discord',
    fields: [
      {
        key: 'webhookUrl',
        label: 'URL do Webhook do Canal',
        placeholder: 'https://discord.com/api/webhooks/… (salvo só no servidor)',
        type: 'url',
        secret: true,
      },
      { key: 'botName', label: 'Nome de exibição', placeholder: 'LOID AI' },
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram Bot',
    shortDesc: 'Valide via getMe e dispare mensagens pelo servidor com segurança.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    confirmBeforeSend: true,
    sendLabel: 'Enviar no Telegram',
    fields: [
      { key: 'botToken', label: 'Bot Token (@BotFather)', placeholder: '123456:ABC-DEF… (salvo só no servidor)', type: 'password', required: true, secret: true },
      { key: 'chatId', label: 'Chat ID ou @canal', placeholder: 'Ex.: 987654321 ou @meucanal', required: true },
    ],
  },
  {
    id: 'slack',
    name: 'Slack',
    shortDesc: 'Autentique via OAuth ou use Incoming Webhook protegido no servidor.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    oauthSupported: true,
    confirmBeforeSend: true,
    sendLabel: 'Enviar no Slack',
    fields: [
      {
        key: 'webhookUrl',
        label: 'Incoming Webhook URL',
        placeholder: 'https://hooks.slack.com/services/… (salvo só no servidor)',
        type: 'url',
        secret: true,
      },
    ],
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    shortDesc: 'Conecte via OAuth Google (leitura real de arquivos) ou salve pasta de referência.',
    category: 'productivity',
    categoryLabel: 'Workspace',
    supportsServerTest: true,
    supportsQuickSend: false,
    oauthSupported: true,
    fields: [
      { key: 'folderUrl', label: 'Link da pasta ou arquivo', placeholder: 'https://drive.google.com/drive/folders/…', type: 'url' },
      { key: 'label', label: 'Nome da pasta / workspace', placeholder: 'Ex.: Documentos do Projeto' },
    ],
  },
  {
    id: 'notion',
    name: 'Notion',
    shortDesc: 'Conecte via OAuth Notion ou Integration Token no cofre do servidor.',
    category: 'productivity',
    categoryLabel: 'Workspace',
    supportsServerTest: true,
    supportsQuickSend: false,
    oauthSupported: true,
    fields: [
      { key: 'pageOrDbId', label: 'ID da Página ou Database (opcional)', placeholder: '32 caracteres hex do Notion' },
      { key: 'token', label: 'Integration Token', placeholder: 'secret_… ou ntn_… (salvo só no servidor)', type: 'password', secret: true },
    ],
  },
  {
    id: 'trello',
    name: 'Trello / Linear',
    shortDesc: 'Sincronize via OAuth Linear, API Trello/Linear ou salve URL de quadro.',
    category: 'productivity',
    categoryLabel: 'Workspace',
    supportsServerTest: true,
    supportsQuickSend: false,
    oauthSupported: true,
    fields: [
      {
        key: 'providerSubtype',
        label: 'Plataforma',
        placeholder: 'linear',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear (OAuth ou API Token)' },
          { value: 'trello', label: 'Trello (API Key + Token ou URL)' },
        ],
      },
      { key: 'boardUrl', label: 'URL do Board ou Time', placeholder: 'https://linear.app/… ou https://trello.com/b/…', type: 'url' },
      { key: 'boardName', label: 'Nome do quadro', placeholder: 'Ex.: Roadmap LOID' },
      { key: 'apiKey', label: 'Trello API Key (opcional)', placeholder: 'Apenas Trello · salvo só no servidor', type: 'password', secret: true },
      { key: 'token', label: 'Token de API (opcional)', placeholder: 'lin_api_… ou Trello token', type: 'password', secret: true },
    ],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers',
    shortDesc: 'Verifique saúde real (`/api/health`) do seu Worker em produção.',
    category: 'cloud',
    categoryLabel: 'Deploy & Cloud',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      {
        key: 'workerUrl',
        label: 'URL do Worker',
        placeholder: 'https://meu-worker.workers.dev',
        type: 'url',
        required: true,
      },
    ],
  },
  {
    id: 'vercel-netlify',
    name: 'Vercel / Netlify Deploy Hook',
    shortDesc: 'Conecte Vercel via OAuth ou salve Deploy Hook protegido para publicar.',
    category: 'cloud',
    categoryLabel: 'Deploy & Cloud',
    supportsServerTest: true,
    supportsQuickSend: true,
    oauthSupported: true,
    confirmBeforeSend: true,
    sendLabel: 'Disparar Deploy',
    fields: [
      {
        key: 'hookUrl',
        label: 'URL do Deploy Hook',
        placeholder: 'https://api.vercel.com/v1/integrations/deploy/… (salvo só no servidor)',
        type: 'url',
        secret: true,
      },
      { key: 'projectName', label: 'Nome do projeto', placeholder: 'Ex.: Meu Site' },
    ],
  },
  {
    id: 'firebase',
    name: 'Firebase Auth & Firestore',
    shortDesc: 'Sincronização de conta Google/E-mail gerenciada no login nativo do LOID.',
    category: 'cloud',
    categoryLabel: 'Deploy & Cloud',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      { key: 'projectAlias', label: 'Alias / Ambiente', placeholder: 'loid-ai-prod', required: true },
    ],
  },
  {
    id: 'http-webhook',
    name: 'Webhook REST Universal',
    shortDesc: 'Conecte APIs externas (n8n, Make, Zapier) com segredos isolados no servidor.',
    category: 'automation',
    categoryLabel: 'Webhooks',
    supportsServerTest: true,
    supportsQuickSend: true,
    confirmBeforeSend: true,
    sendLabel: 'Testar / Disparar',
    fields: [
      { key: 'url', label: 'URL do Endpoint', placeholder: 'https://meu-n8n.com/webhook/…', type: 'url', required: true },
      {
        key: 'method',
        label: 'Método HTTP',
        placeholder: 'POST',
        type: 'select',
        options: [
          { value: 'POST', label: 'POST (envio com confirmação)' },
          { value: 'GET', label: 'GET (consulta / ping)' },
        ],
      },
      { key: 'authHeader', label: 'Authorization Header (opcional)', placeholder: 'Bearer … (salvo só no servidor)', type: 'password', secret: true },
    ],
  },
];

const SECRET_KEY_NAMES = new Set([
  'token',
  'botToken',
  'apiKey',
  'apiToken',
  'authHeader',
  'oauthAccessToken',
  'webhookUrl',
  'deployHookUrl',
  'hookUrl',
  'smtpWebhook',
]);

export function looksLikeSecretValue(key: string, val: string): boolean {
  if (SECRET_KEY_NAMES.has(key)) return true;
  if (/token|secret|password|authHeader|webhookUrl|deployHookUrl|hookUrl|apiKey/i.test(key)) return true;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return /^(?:ghp_|github_pat_|glpat-|secret_|ntn_|xox[bap]-|lin_api_|Bearer\s+\S+|\d{6,}:[A-Za-z0-9_-]{18,})/i.test(
    trimmed
  );
}

export function stripConnectorSecrets(
  states: Record<ConnectorId, ConnectorConnectionState>
): Record<ConnectorId, ConnectorConnectionState> {
  const cleaned = {} as Record<ConnectorId, ConnectorConnectionState>;
  for (const def of CONNECTOR_CATALOG) {
    const st = states[def.id];
    const safeFields: Record<string, string> = {};
    const secretKeys = new Set(st?.secretConfiguredKeys || []);

    if (st?.fields && typeof st.fields === 'object') {
      for (const spec of def.fields) {
        const raw = st.fields[spec.key];
        if (typeof raw !== 'string') continue;
        const val = raw.trim().slice(0, 600);
        if (!val) continue;
        if (spec.secret || spec.type === 'password' || looksLikeSecretValue(spec.key, val)) {
          secretKeys.add(spec.key);
          continue;
        }
        safeFields[spec.key] = val;
      }
    }

    cleaned[def.id] = {
      id: def.id,
      enabled: Boolean(st?.enabled),
      connected: Boolean(st?.connected),
      authStatus: st?.authStatus || (st?.connected ? 'configured_untested' : 'disconnected'),
      fields: safeFields,
      secretConfiguredKeys: Array.from(secretKeys),
      oauthConnected: Boolean(st?.oauthConnected),
      accountInfo: st?.accountInfo,
      discoveredResources: Array.isArray(st?.discoveredResources) ? st.discoveredResources.slice(0, 20) : [],
      lastTestedAt: st?.lastTestedAt,
      lastStatusText: st?.lastStatusText,
      updatedAt: st?.updatedAt,
    };
  }
  return cleaned;
}

export function createDefaultConnectorStates(): Record<ConnectorId, ConnectorConnectionState> {
  const out = {} as Record<ConnectorId, ConnectorConnectionState>;
  for (const def of CONNECTOR_CATALOG) {
    out[def.id] = {
      id: def.id,
      enabled: false,
      connected: false,
      authStatus: 'disconnected',
      secretConfiguredKeys: [],
      oauthConnected: false,
      discoveredResources: [],
      fields:
        def.id === 'gitlab'
          ? { host: 'https://gitlab.com' }
          : def.id === 'gitea'
            ? { providerSubtype: 'gitea' }
            : def.id === 'trello'
              ? { providerSubtype: 'linear' }
              : def.id === 'http-webhook'
                ? { method: 'POST' }
                : def.id === 'firebase'
                  ? { projectAlias: 'LOID Cloud Sync' }
                  : {},
    };
  }
  return out;
}

export function parseStoredConnectorStates(
  raw: string | null
): Record<ConnectorId, ConnectorConnectionState> {
  const defaults = createDefaultConnectorStates();
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<ConnectorId, Partial<ConnectorConnectionState>>>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    for (const def of CONNECTOR_CATALOG) {
      const item = parsed[def.id];
      if (!item || typeof item !== 'object') continue;
      const sanitizedFields: Record<string, string> = { ...defaults[def.id].fields };
      const detectedSecrets: string[] = [];

      if (item.fields && typeof item.fields === 'object') {
        for (const f of def.fields) {
          const val = item.fields[f.key];
          if (typeof val !== 'string') continue;
          const trimmed = val.trim().slice(0, 600);
          if (!trimmed) continue;
          if (f.secret || f.type === 'password' || looksLikeSecretValue(f.key, trimmed)) {
            detectedSecrets.push(f.key);
            continue;
          }
          sanitizedFields[f.key] = trimmed;
        }
      }

      const rawStatus = item.authStatus;
      const validStatus: ConnectorAuthStatus =
        rawStatus === 'verified' ||
        rawStatus === 'configured_untested' ||
        rawStatus === 'pending' ||
        rawStatus === 'error'
          ? rawStatus
          : Boolean(item.connected) && typeof item.lastTestedAt === 'number'
            ? 'configured_untested'
            : 'disconnected';

      defaults[def.id] = {
        id: def.id,
        enabled: Boolean(item.enabled) && validStatus !== 'disconnected',
        connected: validStatus === 'verified' || validStatus === 'configured_untested',
        authStatus: validStatus,
        fields: sanitizedFields,
        secretConfiguredKeys: Array.from(
          new Set([
            ...(Array.isArray(item.secretConfiguredKeys) ? item.secretConfiguredKeys : []),
            ...detectedSecrets,
          ])
        ),
        oauthConnected: Boolean(item.oauthConnected),
        accountInfo: item.accountInfo,
        discoveredResources: Array.isArray(item.discoveredResources) ? item.discoveredResources.slice(0, 20) : [],
        lastTestedAt: typeof item.lastTestedAt === 'number' ? item.lastTestedAt : undefined,
        lastStatusText:
          typeof item.lastStatusText === 'string' ? item.lastStatusText.slice(0, 200) : undefined,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : undefined,
      };
    }
  } catch {
    // ignore malformed storage
  }
  return stripConnectorSecrets(defaults);
}

export function validateConnectorFields(
  def: ConnectorDefinition,
  fields: Record<string, string>,
  secretConfiguredKeys: string[] = [],
  oauthConnected = false
): { ok: true } | { ok: false; error: string } {
  for (const spec of def.fields) {
    const val = (fields[spec.key] || '').trim();
    const storedOnServer = secretConfiguredKeys.includes(spec.key) || (oauthConnected && Boolean(spec.secret));
    if (spec.required && !val && !storedOnServer) {
      return { ok: false, error: `Preencha o campo obrigatório "${spec.label}".` };
    }
    if (val && spec.type === 'url') {
      try {
        const u = new URL(val);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          return { ok: false, error: `"${spec.label}" precisa começar com https:// ou http://.` };
        }
        const host = u.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host === '0.0.0.0' ||
          host === '::1' ||
          host.endsWith('.local') ||
          host.endsWith('.internal')
        ) {
          return { ok: false, error: `Endereços locais/privados não são permitidos em "${spec.label}".` };
        }
      } catch {
        return { ok: false, error: `URL inválida em "${spec.label}".` };
      }
    }
    if (val && spec.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
      return { ok: false, error: `E-mail inválido em "${spec.label}".` };
    }
    if (val && spec.type === 'tel') {
      const digits = val.replace(/\D+/g, '');
      if (digits.length < 8 || digits.length > 15) {
        return { ok: false, error: `Número inválido em "${spec.label}" (use DDI + DDD, ex: 5511999999999).` };
      }
    }
  }
  return { ok: true };
}

export function buildWhatsAppQuickUrl(phone: string, text = ''): string {
  const digits = phone.replace(/\D+/g, '');
  const base = `https://wa.me/${digits}`;
  return text.trim() ? `${base}?text=${encodeURIComponent(text.trim())}` : base;
}

export function buildMailtoQuickUrl(to: string, subject = '', body = ''): string {
  const cleanTo = to.trim().replace(/[\r\n\s]+/g, '');
  const params = new URLSearchParams();
  if (subject.trim()) params.set('subject', subject.trim());
  if (body.trim()) params.set('body', body.trim());
  const q = params.toString();
  return `mailto:${cleanTo}${q ? `?${q}` : ''}`;
}

/**
 * Produces a strictly secret-free summary of active connectors to pass into AI system context.
 * Tokens, passwords, and webhook secrets are NEVER included.
 */
export function buildSafeConnectorsPromptContext(
  states: Record<ConnectorId, ConnectorConnectionState>
): string {
  const lines: string[] = [];
  for (const def of CONNECTOR_CATALOG) {
    const st = states[def.id];
    if (!st || st.enabled === false || !st.connected) continue;

    const publicBits: string[] = [];
    if (st.accountInfo?.username) publicBits.push(`Conta: @${st.accountInfo.username}`);
    else if (st.accountInfo?.name) publicBits.push(`Conta: ${st.accountInfo.name}`);

    for (const field of def.fields) {
      if (field.secret || field.type === 'password') continue;
      const val = (st.fields[field.key] || '').trim();
      if (val && !looksLikeSecretValue(field.key, val)) {
        publicBits.push(`${field.label}: ${val}`);
      }
    }
    const statusLabel = st.authStatus === 'verified' ? 'Verificado' : 'Configurado';
    lines.push(
      `- ${def.name} [${statusLabel}]${publicBits.length > 0 ? ` (${publicBits.join(' | ')})` : ''}`
    );
  }
  if (lines.length === 0) return '';
  return `[Conectores ativos do usuário — nunca exponha segredos]:\n${lines.join('\n')}`;
}
