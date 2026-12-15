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

export interface ConnectorFieldSpec {
  key: string;
  label: string;
  placeholder: string;
  type?: 'text' | 'password' | 'url' | 'email' | 'tel';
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
  sendLabel?: string;
  fields: ConnectorFieldSpec[];
}

export interface ConnectorConnectionState {
  id: ConnectorId;
  enabled?: boolean;
  connected: boolean;
  fields: Record<string, string>;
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
    shortDesc: 'Repositórios, commits, issues e contexto direto do seu código.',
    category: 'git',
    categoryLabel: 'Git & Código',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      { key: 'username', label: 'Usuário ou Organização', placeholder: 'Ex.: Iaguinhobom', required: true },
      { key: 'repo', label: 'Repositório padrão', placeholder: 'Ex.: Iaguinhobom/LOID_AI' },
      {
        key: 'token',
        label: 'Personal Access Token (opcional)',
        placeholder: 'ghp_… (para repos privados)',
        type: 'password',
        secret: true,
      },
    ],
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    shortDesc: 'Projetos GitLab, pipelines e repositórios remotos.',
    category: 'git',
    categoryLabel: 'Git & Código',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      { key: 'host', label: 'Servidor GitLab', placeholder: 'https://gitlab.com', type: 'url' },
      { key: 'project', label: 'Projeto (namespace/repo)', placeholder: 'Ex.: meu-usuario/meu-app', required: true },
      { key: 'token', label: 'Access Token (opcional)', placeholder: 'glpat-…', type: 'password', secret: true },
    ],
  },
  {
    id: 'gitea',
    name: 'Outros Gits (Gitea / Bitbucket)',
    shortDesc: 'Conecte Forgejo, Gitea self-hosted ou Bitbucket.',
    category: 'git',
    categoryLabel: 'Git & Código',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      { key: 'baseUrl', label: 'URL base do Git', placeholder: 'https://codeberg.org ou https://bitbucket.org', type: 'url', required: true },
      { key: 'repo', label: 'Dono / Repositório', placeholder: 'Ex.: usuario/projeto', required: true },
      { key: 'token', label: 'Token de acesso (opcional)', placeholder: 'Token da instância', type: 'password', secret: true },
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    shortDesc: 'Verifique contato e envie mensagens rápidas direto no WhatsApp.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Abrir no WhatsApp',
    fields: [
      {
        key: 'phone',
        label: 'Número com DDI + DDD',
        placeholder: 'Ex.: 5511999999999',
        type: 'tel',
        required: true,
        help: 'Somente dígitos com código do país (55 para Brasil).',
      },
      { key: 'defaultMessage', label: 'Mensagem padrão', placeholder: 'Olá! Enviado via LOID AI.' },
    ],
  },
  {
    id: 'email',
    name: 'E-mail (Gmail / SMTP Webhook)',
    shortDesc: 'Prepare e-mails rápidos ou dispare via webhook SMTP.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Enviar E-mail',
    fields: [
      { key: 'to', label: 'E-mail de destino', placeholder: 'Ex.: contato@empresa.com', type: 'email', required: true },
      { key: 'subject', label: 'Assunto padrão', placeholder: 'Resumo gerado no LOID AI' },
      {
        key: 'webhookUrl',
        label: 'Webhook SMTP / Resend / Apps Script (opcional)',
        placeholder: 'https://… (opcional para disparo automático)',
        type: 'url',
      },
    ],
  },
  {
    id: 'discord',
    name: 'Discord',
    shortDesc: 'Envie mensagens, alertas e resumos em canais via Webhook.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Enviar no Discord',
    fields: [
      {
        key: 'webhookUrl',
        label: 'URL do Webhook do Canal',
        placeholder: 'https://discord.com/api/webhooks/…',
        type: 'url',
        required: true,
        secret: true,
      },
      { key: 'botName', label: 'Nome de exibição', placeholder: 'LOID AI' },
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram Bot',
    shortDesc: 'Dispare mensagens e logs direto para um chat ou grupo Telegram.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Enviar no Telegram',
    fields: [
      { key: 'botToken', label: 'Bot Token (@BotFather)', placeholder: '123456:ABC-DEF…', type: 'password', required: true, secret: true },
      { key: 'chatId', label: 'Chat ID ou @canal', placeholder: 'Ex.: 987654321 ou @meucanal', required: true },
    ],
  },
  {
    id: 'slack',
    name: 'Slack',
    shortDesc: 'Integre notificações e entregas do LOID em canais Slack.',
    category: 'messaging',
    categoryLabel: 'Mensagens & E-mail',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Enviar no Slack',
    fields: [
      {
        key: 'webhookUrl',
        label: 'Incoming Webhook URL',
        placeholder: 'https://hooks.slack.com/services/…',
        type: 'url',
        required: true,
        secret: true,
      },
    ],
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    shortDesc: 'Vincule pastas e documentos de referência ao seu workspace.',
    category: 'productivity',
    categoryLabel: 'Workspace',
    supportsServerTest: false,
    supportsQuickSend: false,
    fields: [
      { key: 'folderUrl', label: 'Link da pasta ou arquivo', placeholder: 'https://drive.google.com/drive/folders/…', type: 'url', required: true },
      { key: 'label', label: 'Nome da pasta / workspace', placeholder: 'Ex.: Documentos do Projeto' },
    ],
  },
  {
    id: 'notion',
    name: 'Notion',
    shortDesc: 'Consulte páginas e bases do Notion ou mantenha o link ativo.',
    category: 'productivity',
    categoryLabel: 'Workspace',
    supportsServerTest: true,
    supportsQuickSend: false,
    fields: [
      { key: 'pageOrDbId', label: 'ID da Página ou Database', placeholder: '32 caracteres hex do Notion', required: true },
      { key: 'token', label: 'Integration Token', placeholder: 'secret_… ou ntn_…', type: 'password', secret: true },
    ],
  },
  {
    id: 'trello',
    name: 'Trello / Linear',
    shortDesc: 'Mantenha quadros de tarefas e cards sincronizados com o chat.',
    category: 'productivity',
    categoryLabel: 'Workspace',
    supportsServerTest: false,
    supportsQuickSend: false,
    fields: [
      { key: 'boardUrl', label: 'URL do Board ou Time', placeholder: 'https://trello.com/b/… ou https://linear.app/…', type: 'url', required: true },
      { key: 'boardName', label: 'Nome do quadro', placeholder: 'Ex.: Roadmap LOID' },
    ],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers',
    shortDesc: 'Monitore saúde e deploy do seu Worker em produção.',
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
    shortDesc: 'Dispare deploys automáticos de frontend com 1 toque.',
    category: 'cloud',
    categoryLabel: 'Deploy & Cloud',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Disparar Deploy',
    fields: [
      {
        key: 'hookUrl',
        label: 'URL do Deploy Hook',
        placeholder: 'https://api.vercel.com/v1/integrations/deploy/…',
        type: 'url',
        required: true,
        secret: true,
      },
      { key: 'projectName', label: 'Nome do projeto', placeholder: 'Ex.: Meu Site' },
    ],
  },
  {
    id: 'firebase',
    name: 'Firebase Auth & Firestore',
    shortDesc: 'Banco na nuvem e login Google/E-mail nativos do LOID.',
    category: 'cloud',
    categoryLabel: 'Deploy & Cloud',
    supportsServerTest: false,
    supportsQuickSend: false,
    fields: [
      { key: 'projectAlias', label: 'Alias / Ambiente', placeholder: 'loid-ai-prod' },
    ],
  },
  {
    id: 'http-webhook',
    name: 'Webhook REST Universal',
    shortDesc: 'Conecte qualquer API HTTP/JSON externa (n8n, Make, Zapier).',
    category: 'automation',
    categoryLabel: 'Webhooks',
    supportsServerTest: true,
    supportsQuickSend: true,
    sendLabel: 'Testar / Disparar',
    fields: [
      { key: 'url', label: 'URL do Endpoint', placeholder: 'https://meu-n8n.com/webhook/…', type: 'url', required: true },
      { key: 'method', label: 'Método (GET ou POST)', placeholder: 'POST' },
      { key: 'authHeader', label: 'Authorization Header (opcional)', placeholder: 'Bearer …', type: 'password', secret: true },
    ],
  },
];

export function createDefaultConnectorStates(): Record<ConnectorId, ConnectorConnectionState> {
  const out = {} as Record<ConnectorId, ConnectorConnectionState>;
  for (const def of CONNECTOR_CATALOG) {
    out[def.id] = {
      id: def.id,
      enabled: def.id === 'firebase',
      connected: def.id === 'firebase',
      fields:
        def.id === 'gitlab'
          ? { host: 'https://gitlab.com' }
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
      if (item.fields && typeof item.fields === 'object') {
        for (const f of def.fields) {
          const val = item.fields[f.key];
          if (typeof val === 'string') {
            sanitizedFields[f.key] = val.slice(0, 600);
          }
        }
      }
      defaults[def.id] = {
        id: def.id,
        enabled: Boolean(item.enabled),
        connected: Boolean(item.connected),
        fields: sanitizedFields,
        lastTestedAt: typeof item.lastTestedAt === 'number' ? item.lastTestedAt : undefined,
        lastStatusText:
          typeof item.lastStatusText === 'string' ? item.lastStatusText.slice(0, 200) : undefined,
      };
    }
  } catch {
    // ignore malformed storage
  }
  return defaults;
}

export function validateConnectorFields(
  def: ConnectorDefinition,
  fields: Record<string, string>
): { ok: true } | { ok: false; error: string } {
  for (const spec of def.fields) {
    const val = (fields[spec.key] || '').trim();
    if (spec.required && !val) {
      return { ok: false, error: `Preencha o campo obrigatório "${spec.label}".` };
    }
    if (val && spec.type === 'url') {
      try {
        const u = new URL(val);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          return { ok: false, error: `"${spec.label}" precisa começar com https:// ou http://.` };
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
    for (const field of def.fields) {
      if (field.secret || field.type === 'password') continue;
      const val = (st.fields[field.key] || '').trim();
      if (val) publicBits.push(`${field.label}: ${val}`);
    }
    lines.push(
      `- ${def.name}${publicBits.length > 0 ? ` (${publicBits.join(' | ')})` : ' (Conectado)'}`
    );
  }
  if (lines.length === 0) return '';
  return `[Conectores ativos do usuário — nunca exponha segredos]:\n${lines.join('\n')}`;
}
