import type {
  AppSettings,
  ArtifactItem,
  ChatImageAttachment,
  Conversation,
  LoidModeId,
  ModelId,
  ProjectItem,
  VoiceId,
  WorkspaceFile,
} from '../types/chat';

export const HISTORY_STORAGE_KEY = 'loid_ai_conversations_v2';
export const SETTINGS_STORAGE_KEY = 'loid_ai_settings_v2';
export const WORKSPACE_FILES_STORAGE_KEY = 'loid_ai_workspace_files_v1';
export const PROJECTS_STORAGE_KEY = 'loid_ai_projects_v1';
export const MAX_STORED_CONVERSATIONS = 40;
export const MAX_IMAGES_PER_MESSAGE = 4;
export const MAX_FILES_PER_MESSAGE = 4;
export const MAX_MESSAGE_CHARS = 1000000;
export const MAX_RAW_IMAGE_FILE_BYTES = 12 * 1024 * 1024;
export const MAX_RAW_GENERIC_FILE_BYTES = 15 * 1024 * 1024;

const SUPPORTED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const VALID_VOICES = new Set<VoiceId>([
  'confident-male',
  'serious-male',
  'normal-male',
  'daniel',
  'troy',
  'austin',
  'pt',
]);

const VALID_MODES = new Set<LoidModeId>(['balanced', 'deep', 'fast']);

export function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function buildConversationTitle(text: string, imageCount = 0, fileCount = 0): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean) {
    return clean.length > 44 ? `${clean.slice(0, 44).trimEnd()}…` : clean;
  }
  if (imageCount > 0) {
    return imageCount === 1 ? 'Análise de imagem' : `Análise de ${imageCount} imagens`;
  }
  if (fileCount > 0) {
    return fileCount === 1 ? 'Leitura de arquivo' : `Leitura de ${fileCount} arquivos`;
  }
  return 'Nova conversa';
}

export function createConversation(
  firstText: string,
  model: ModelId,
  imageCount = 0,
  mode: LoidModeId = 'balanced',
  fileCount = 0,
  projectId?: string
): Conversation {
  const now = Date.now();
  return {
    id: makeId('conv'),
    title: buildConversationTitle(firstText, imageCount, fileCount),
    model,
    mode,
    ...(projectId ? { projectId } : {}),
    pinned: false,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function getGreetingForHour(hour = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function filterConversations(conversations: Conversation[], query: string): Conversation[] {
  const sorted = [...conversations].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
  const q = query.trim().toLowerCase();
  if (!q) return sorted;

  return sorted.filter((conv) => {
    if (conv.title.toLowerCase().includes(q)) return true;
    return conv.messages.some((m) => m.content.toLowerCase().includes(q));
  });
}

export function validateImageFileMeta(
  file: { name: string; type: string; size: number },
  currentCount: number
): { ok: true } | { ok: false; error: string } {
  if (currentCount >= MAX_IMAGES_PER_MESSAGE) {
    return {
      ok: false,
      error: `Você pode anexar no máximo ${MAX_IMAGES_PER_MESSAGE} imagens por mensagem.`,
    };
  }
  const type = (file.type || '').toLowerCase();
  if (!SUPPORTED_IMAGE_TYPES.has(type)) {
    return {
      ok: false,
      error: `Formato não suportado (${file.name}). Use PNG, JPG, WEBP ou GIF.`,
    };
  }
  if (file.size > MAX_RAW_IMAGE_FILE_BYTES) {
    return {
      ok: false,
      error: `A imagem "${file.name}" ultrapassa o limite de 12 MB.`,
    };
  }
  return { ok: true };
}

export function dataUrlToAttachment(
  dataUrl: string,
  meta: {
    name: string;
    width?: number;
    height?: number;
    sizeBytes?: number;
    visualSummary?: string;
    ocrText?: string;
  }
): ChatImageAttachment | null {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const data = match[2];
  return {
    id: makeId('img'),
    name: meta.name || 'imagem.png',
    mimeType,
    data,
    previewUrl: `data:${mimeType};base64,${data}`,
    width: meta.width,
    height: meta.height,
    sizeBytes: meta.sizeBytes,
    visualSummary: meta.visualSummary,
    ocrText: meta.ocrText,
  };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function inferLanguageFromFilename(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'tsx',
    js: 'javascript',
    jsx: 'jsx',
    html: 'html',
    htm: 'html',
    css: 'css',
    json: 'json',
    md: 'markdown',
    py: 'python',
    sql: 'sql',
    svg: 'svg',
    sh: 'bash',
    yml: 'yaml',
    yaml: 'yaml',
    xml: 'xml',
    txt: 'text',
  };
  return map[ext] || ext || 'text';
}

export function exportConversationToMarkdown(conversation: Conversation): string {
  const lines: string[] = [
    `# ${conversation.title}`,
    '',
    `Exportado do LOID AI em ${new Date(conversation.updatedAt).toLocaleString('pt-BR')}`,
    '',
    '---',
    '',
  ];

  for (const msg of conversation.messages) {
    const speaker =
      msg.role === 'user' ? 'Você' : `LOID AI${msg.modelName ? ` (${msg.modelName})` : ''}`;
    lines.push(`## ${speaker}`);
    lines.push('');
    if (msg.images && msg.images.length > 0) {
      lines.push(msg.images.map((img) => `*[Imagem anexada: ${img.name}]*`).join(' '));
      lines.push('');
    }
    if (msg.files && msg.files.length > 0) {
      lines.push(msg.files.map((f) => `*[Arquivo anexado: ${f.name}]*`).join(' '));
      lines.push('');
    }
    lines.push(msg.content || '');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function parseStoredConversations(raw: string | null): Conversation[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Conversation =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Array.isArray(item.messages)
      )
      .slice(0, MAX_STORED_CONVERSATIONS);
  } catch {
    return [];
  }
}

export function parseStoredWorkspaceFiles(raw: string | null): WorkspaceFile[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is WorkspaceFile =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.content === 'string'
      )
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function parseStoredProjects(raw: string | null): ProjectItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ProjectItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.instruction === 'string'
      )
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function extractArtifactsFromState(
  conversations: Conversation[],
  workspaceFiles: WorkspaceFile[]
): ArtifactItem[] {
  const artifacts: ArtifactItem[] = [];
  const seenKeys = new Set<string>();

  for (const wf of workspaceFiles) {
    const key = `file:${wf.name}`;
    seenKeys.add(key);
    artifacts.push({
      id: `art_${wf.id}`,
      kind: 'file',
      title: wf.name,
      subtitle: wf.language.toUpperCase(),
      language: wf.language,
      content: wf.content,
      createdAt: wf.updatedAt,
    });
  }

  for (const conv of conversations) {
    for (const msg of conv.messages) {
      if (msg.role !== 'assistant' || !msg.content) continue;

      // Named code blocks (```lang:filename)
      const codeRegex = /```([a-zA-Z0-9_-]*):([^\n`]+)\n([\s\S]*?)```/g;
      let cm: RegExpExecArray | null;
      while ((cm = codeRegex.exec(msg.content)) !== null) {
        const lang = cm[1] || 'text';
        const fname = cm[2].trim();
        const code = cm[3] || '';
        const key = `file:${fname}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          artifacts.push({
            id: `art_code_${msg.id}_${fname}`,
            kind: 'file',
            title: fname,
            subtitle: lang.toUpperCase(),
            language: lang,
            content: code,
            createdAt: msg.createdAt,
            conversationId: conv.id,
          });
        }
      }

      // Video cards (:::video ... :::)
      const videoRegex = /:::video\s*\n([\s\S]*?):::/g;
      let vm: RegExpExecArray | null;
      while ((vm = videoRegex.exec(msg.content)) !== null) {
        const body = vm[1];
        const title = /title:\s*(.+)/i.exec(body)?.[1]?.trim() || 'Vídeo MP4';
        const url = /url:\s*(.+)/i.exec(body)?.[1]?.trim() || '';
        const embedUrl = /embedUrl:\s*(.+)/i.exec(body)?.[1]?.trim() || '';
        const downloadUrl = /downloadUrl:\s*(.+)/i.exec(body)?.[1]?.trim() || url || embedUrl;
        const source = /source:\s*(.+)/i.exec(body)?.[1]?.trim() || 'Vídeo IA';
        const primaryUrl = url || embedUrl;
        if (primaryUrl && !seenKeys.has(`vid:${primaryUrl}`)) {
          seenKeys.add(`vid:${primaryUrl}`);
          artifacts.push({
            id: `art_vid_${msg.id}_${artifacts.length}`,
            kind: 'video',
            title,
            subtitle: source,
            url: primaryUrl,
            downloadUrl,
            createdAt: msg.createdAt,
            conversationId: conv.id,
          });
        }
      }

      // Audio cards (:::audio ... :::)
      const audioRegex = /:::audio\s*\n([\s\S]*?):::/g;
      let am: RegExpExecArray | null;
      while ((am = audioRegex.exec(msg.content)) !== null) {
        const body = am[1];
        const title = /title:\s*(.+)/i.exec(body)?.[1]?.trim() || 'Música MP3';
        const artist = /artist:\s*(.+)/i.exec(body)?.[1]?.trim() || 'YouTube MP3';
        const url = /url:\s*(.+)/i.exec(body)?.[1]?.trim() || '';
        const downloadUrl = /downloadUrl:\s*(.+)/i.exec(body)?.[1]?.trim() || url;
        if (url && !seenKeys.has(`aud:${url}`)) {
          seenKeys.add(`aud:${url}`);
          artifacts.push({
            id: `art_aud_${msg.id}_${artifacts.length}`,
            kind: 'audio',
            title,
            subtitle: artist,
            url,
            downloadUrl,
            createdAt: msg.createdAt,
            conversationId: conv.id,
          });
        }
      }

      // Markdown images ![alt](url)
      const imgRegex = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/api\/media\/proxy[^\s)]+)\)/g;
      let im: RegExpExecArray | null;
      while ((im = imgRegex.exec(msg.content)) !== null) {
        const alt = im[1]?.trim() || 'Imagem';
        const url = im[2].trim();
        if (url && !seenKeys.has(`img:${url}`)) {
          seenKeys.add(`img:${url}`);
          artifacts.push({
            id: `art_img_${msg.id}_${artifacts.length}`,
            kind: 'image',
            title: alt,
            subtitle: 'Nano Banana / Mídia',
            url,
            downloadUrl: url.startsWith('/api/media/proxy')
              ? url
              : `/api/media/proxy?url=${encodeURIComponent(url)}&download=1&filename=loid-art.png`,
            createdAt: msg.createdAt,
            conversationId: conv.id,
          });
        }
      }
    }
  }

  return artifacts.sort((a, b) => b.createdAt - a.createdAt);
}

export function serializeConversationsWithQuotaFallback(
  conversations: Conversation[],
  writer: (key: string, value: string) => void
): boolean {
  const trimmed = conversations.slice(0, MAX_STORED_CONVERSATIONS);
  try {
    writer(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    const compact = trimmed.map((conv, convIdx) => ({
      ...conv,
      messages: conv.messages.map((msg) => ({
        ...msg,
        images:
          convIdx === 0
            ? msg.images
            : msg.images?.map((img) => ({
                ...img,
                data: '',
                previewUrl: '',
              })),
      })),
    }));
    try {
      writer(HISTORY_STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      const textOnly = trimmed.map((conv) => ({
        ...conv,
        messages: conv.messages.map((msg) => ({
          ...msg,
          images: undefined,
          files: msg.files?.map((f) => ({ ...f, textContent: f.textContent.slice(0, 400) })),
        })),
      }));
      try {
        writer(HISTORY_STORAGE_KEY, JSON.stringify(textOnly));
        return true;
      } catch {
        return false;
      }
    }
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  preset: 'default',
  customInstruction: '',
  defaultModel: 'omega-gpt-4o-mini',
  defaultMode: 'balanced',
  userName: '',
  voiceName: 'confident-male',
};

export function migrateLegacyModelId(rawModel?: string): ModelId {
  if (!rawModel || !rawModel.trim()) return 'omega-gpt-4o-mini';
  const m = rawModel.trim();
  if (m === 'loid-balanced' || m === 'pollinations-gpt') return 'omega-gpt-4o-mini';
  if (m === 'loid-deep') return 'omega-deepseek';
  if (m === 'loid-fast') return 'qwen3.8-27b';
  if (m === 'obitotech-claude') return 'omega-claude';
  if (m === 'imagine') return 'nano-banana';
  return m;
}

export function migrateLegacyVoiceId(rawVoice?: string): VoiceId {
  if (!rawVoice || !rawVoice.trim()) return 'confident-male';
  const v = rawVoice.trim();
  if (VALID_VOICES.has(v as VoiceId)) return v as VoiceId;
  // Upgrade old non-male defaults smoothly to male voice
  if (v === 'autumn' || v === 'diana' || v === 'hannah') return 'confident-male';
  return 'confident-male';
}

export function parseStoredSettings(raw: string | null): AppSettings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validPresets = new Set(['default', 'developer', 'vision', 'tutor']);
    const defaultModel = migrateLegacyModelId(parsed.defaultModel);
    const defaultMode: LoidModeId = VALID_MODES.has(parsed.defaultMode as LoidModeId)
      ? (parsed.defaultMode as LoidModeId)
      : parsed.defaultModel === 'loid-deep'
        ? 'deep'
        : parsed.defaultModel === 'loid-fast'
          ? 'fast'
          : 'balanced';
    const voiceName = migrateLegacyVoiceId(parsed.voiceName);

    return {
      preset: validPresets.has(String(parsed.preset))
        ? (parsed.preset as AppSettings['preset'])
        : 'default',
      customInstruction:
        typeof parsed.customInstruction === 'string'
          ? parsed.customInstruction.slice(0, 2000)
          : '',
      defaultModel,
      defaultMode,
      userName: typeof parsed.userName === 'string' ? parsed.userName.slice(0, 48) : '',
      voiceName,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
