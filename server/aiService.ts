import {
  BUILTIN_AI_MODELS,
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  OBITOTECH_BASE_URL,
  OMEGATECH_BASE_URL,
  UNIFIED_CATALOG_ITEMS,
  type BuiltinAiModelSpec,
} from './apisConfig';

export interface IncomingImage {
  mimeType: string;
  data?: string;
  name?: string;
  width?: number;
  height?: number;
  visualSummary?: string;
  ocrText?: string;
  visionDescription?: string;
}

export interface IncomingFile {
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  textContent?: string;
  kind?: string;
}

export interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: IncomingImage[];
  files?: IncomingFile[];
}

export interface NormalizedMessage {
  role: 'user' | 'assistant';
  rawContent: string;
  enrichedContent: string;
  images: IncomingImage[];
  files: IncomingFile[];
}

export interface CustomProviderConfig {
  id: string;
  name: string;
  model: string;
  endpoint: string;
  apiKey: string;
  badge: string;
  description: string;
  type: 'openai' | 'anthropic' | 'get-prompt';
  queryParam?: string;
  supportsVision: boolean;
  headers?: Record<string, string>;
}

export interface SystemPreset {
  id: 'default' | 'developer' | 'vision' | 'tutor';
  label: string;
  description: string;
  instruction: string;
}

export const LOID_CORE_IDENTITY =
  'Seu nome é LOID (LOID AI), um assistente de inteligência artificial criado por Iago Oliveira. Você opera em uma plataforma multimodal avançada integrada às APIs OmegaTech e ObitoTech (modelos GPT-4o Mini Vision, DeepSeek V3.2, Claude Haiku, Qwen3 80B, Qwen 3.8 27B, GPT-OSS 120B, Nano Banana para imagens, Veo para vídeos, busca de filmes em MP4 por nome, música direta do YouTube em MP3, clima em tempo real, criação/edição de arquivos, Whisper STT e voz masculina natural). Seja educado, inteligente, direto, comunicativo e natural. Responda no mesmo idioma do usuário (por padrão, português do Brasil). Quando receber descrição visual de imagens ou conteúdo OCR/arquivos anexados, analise-os diretamente como leitura real do anexo, descrevendo objetos, símbolos, letras, logotipos, cores e significados visíveis com precisão. Sempre que o usuário pedir para criar ou editar um arquivo, entregue o arquivo completo dentro de um bloco de código nomeado no formato ```extensao:nome_do_arquivo.ext (por exemplo ```html:index.html ou ```ts:app.ts) para que o usuário possa visualizar, editar no Workspace e baixar diretamente. Nunca diga "tech failed" e nunca invente ações que não executou.';

export const SYSTEM_PRESETS: SystemPreset[] = [
  {
    id: 'default',
    label: 'Assistente Geral',
    description: 'Equilibrado, inteligente e direto para conversas, arquivos, visão, música e código.',
    instruction: `${LOID_CORE_IDENTITY} Ajude em conversas, programação, leitura visual de imagens, criação/edição de arquivos, músicas, vídeos e pesquisas com clareza.`,
  },
  {
    id: 'developer',
    label: 'Engenheiro de Software',
    description: 'Arquitetura, criação e edição de arquivos, TypeScript e código pronto para produção.',
    instruction: `${LOID_CORE_IDENTITY} Atue no modo Engenharia de Software: priorize diagnóstico preciso de bugs, arquitetura sólida, criação/edição completa de arquivos nomeados e boas práticas de segurança.`,
  },
  {
    id: 'vision',
    label: 'Analista Visual e de Mídia',
    description: 'Leitura detalhada de imagens, símbolos, logotipos, documentos, códigos e tabelas.',
    instruction: `${LOID_CORE_IDENTITY} Atue no modo Análise Visual e de Mídia: examine cuidadosamente toda a análise visual e OCR das imagens, além dos arquivos anexados, descrevendo objetos, símbolos, letras e contexto completo.`,
  },
  {
    id: 'tutor',
    label: 'Tutor Didático',
    description: 'Explica passo a passo com analogias claras e exemplos práticos.',
    instruction: `${LOID_CORE_IDENTITY} Atue no modo Tutor Didático: explique passo a passo com analogias claras e exemplos práticos.`,
  },
];

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export function resolveModeSpec(modeId?: string) {
  return LOID_MODES.find((m) => m.id === modeId) ?? LOID_MODES.find((m) => m.id === 'balanced') ?? LOID_MODES[0];
}

export function resolveSystemInstruction(
  presetId?: string,
  modeId?: string,
  customInstruction?: string,
  userName?: string
): string {
  const preset = SYSTEM_PRESETS.find((p) => p.id === presetId) ?? SYSTEM_PRESETS[0];
  const mode = resolveModeSpec(modeId);
  const parts: string[] = [preset.instruction, mode.promptHint];

  const cleanName =
    typeof userName === 'string'
      ? userName.replace(/[\r\n]/g, ' ').trim().slice(0, 48)
      : '';
  const customInstr =
    typeof customInstruction === 'string' ? customInstruction.trim().slice(0, 2000) : '';

  if (cleanName) {
    parts.push(`O usuário prefere ser chamado de "${cleanName}".`);
  }
  if (customInstr) {
    parts.push(`Instruções adicionais do usuário:\n${customInstr}`);
  }
  return parts.join('\n\n');
}

export function buildEnrichedMessageText(msg: {
  role: 'user' | 'assistant';
  content: string;
  images: IncomingImage[];
  files: IncomingFile[];
}): string {
  const blocks: string[] = [];
  if (msg.content) blocks.push(msg.content);

  for (const img of msg.images) {
    const metaParts: string[] = [];
    if (img.width && img.height) metaParts.push(`${img.width}x${img.height}px`);
    if (img.visualSummary) metaParts.push(img.visualSummary);
    const ocr = typeof img.ocrText === 'string' ? img.ocrText.trim() : '';
    const vision = typeof img.visionDescription === 'string' ? img.visionDescription.trim() : '';
    const header = `[Imagem anexada: ${img.name || 'imagem.png'}${
      metaParts.length ? ` | ${metaParts.join(' | ')}` : ''
    }]`;

    const details: string[] = [];
    if (vision) {
      details.push(`Visão computacional real da imagem:\n"""\n${vision.slice(0, 4500)}\n"""`);
    }
    if (ocr) {
      details.push(`Texto detectado via OCR:\n"""\n${ocr.slice(0, 4000)}\n"""`);
    }
    if (details.length > 0) {
      blocks.push(`${header}\n${details.join('\n')}`);
    } else {
      blocks.push(header);
    }
  }

  for (const f of msg.files) {
    const content = typeof f.textContent === 'string' ? f.textContent.trim() : '';
    if (content) {
      blocks.push(
        `[Arquivo anexado: ${f.name}${f.mimeType ? ` (${f.mimeType})` : ''}]\n\`\`\`\n${content.slice(
          0,
          12000
        )}\n\`\`\``
      );
    } else {
      blocks.push(`[Arquivo anexado: ${f.name}${f.mimeType ? ` (${f.mimeType})` : ''}]`);
    }
  }

  return blocks.join('\n\n').trim();
}

export function validateAndNormalizeMessages(
  rawMessages: unknown
): { ok: true; messages: NormalizedMessage[] } | { ok: false; error: string } {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { ok: false, error: 'Envie uma mensagem para iniciar a conversa.' };
  }

  const normalized: NormalizedMessage[] = [];
  for (const item of rawMessages.slice(-24)) {
    if (!item || typeof item !== 'object') continue;
    const msg = item as {
      role?: unknown;
      content?: unknown;
      images?: unknown;
      files?: unknown;
    };
    const role = msg.role === 'assistant' ? 'assistant' : msg.role === 'user' ? 'user' : null;
    if (!role) continue;

    const rawText = typeof msg.content === 'string' ? msg.content.trim() : '';
    if (rawText.length > 16000) {
      return { ok: false, error: 'Uma das mensagens excede o limite de 16.000 caracteres.' };
    }

    const images: IncomingImage[] = [];
    if (Array.isArray(msg.images)) {
      for (const rawImg of msg.images.slice(0, 4)) {
        if (!rawImg || typeof rawImg !== 'object') continue;
        const img = rawImg as IncomingImage;
        let mime = String(img.mimeType || 'image/png').toLowerCase().trim();
        if (mime === 'image/jpg') mime = 'image/jpeg';
        if (!ALLOWED_IMAGE_MIMES.has(mime)) continue;
        let cleanData = typeof img.data === 'string' ? img.data.trim() : '';
        if (cleanData.startsWith('data:')) {
          const commaIdx = cleanData.indexOf(',');
          if (commaIdx !== -1) cleanData = cleanData.slice(commaIdx + 1);
        }
        images.push({
          mimeType: mime,
          data: cleanData || undefined,
          name: typeof img.name === 'string' ? img.name.slice(0, 120) : 'imagem.png',
          width: typeof img.width === 'number' ? img.width : undefined,
          height: typeof img.height === 'number' ? img.height : undefined,
          visualSummary:
            typeof img.visualSummary === 'string' ? img.visualSummary.slice(0, 300) : undefined,
          ocrText: typeof img.ocrText === 'string' ? img.ocrText.slice(0, 6000) : undefined,
        });
      }
    }

    const files: IncomingFile[] = [];
    if (Array.isArray(msg.files)) {
      for (const rawFile of msg.files.slice(0, 4)) {
        if (!rawFile || typeof rawFile !== 'object') continue;
        const f = rawFile as IncomingFile;
        if (typeof f.name !== 'string' || !f.name.trim()) continue;
        files.push({
          name: f.name.trim().slice(0, 140),
          mimeType: typeof f.mimeType === 'string' ? f.mimeType.slice(0, 120) : undefined,
          sizeBytes: typeof f.sizeBytes === 'number' ? f.sizeBytes : undefined,
          textContent:
            typeof f.textContent === 'string' ? f.textContent.slice(0, 14000) : undefined,
          kind: typeof f.kind === 'string' ? f.kind.slice(0, 40) : undefined,
        });
      }
    }

    const fallbackPrompt =
      images.length > 0 && !rawText
        ? 'Analise detalhadamente a imagem anexada, descrevendo objetos, símbolos, letras, nomes, cores e significado.'
        : files.length > 0 && !rawText
          ? 'Leia e analise os arquivos anexados em detalhes.'
          : rawText;

    if (!fallbackPrompt && images.length === 0 && files.length === 0) continue;

    const enrichedContent = buildEnrichedMessageText({
      role,
      content: fallbackPrompt,
      images,
      files,
    });

    normalized.push({
      role,
      rawContent: fallbackPrompt,
      enrichedContent,
      images,
      files,
    });
  }

  if (normalized.length === 0 || normalized[normalized.length - 1].role !== 'user') {
    return {
      ok: false,
      error: 'A conversa precisa terminar com uma mensagem válida do usuário.',
    };
  }

  return { ok: true, messages: normalized };
}

export function parseCustomProviders(rawJson: string | undefined): CustomProviderConfig[] {
  if (!rawJson || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && item.enabled !== false)
      .map((item) => {
        const rawType = String(item.type || '').toLowerCase();
        const type: CustomProviderConfig['type'] =
          rawType === 'anthropic'
            ? 'anthropic'
            : rawType === 'get-prompt'
              ? 'get-prompt'
              : 'openai';
        return {
          id: String(item.id || '').trim(),
          name: String(item.name || item.id || 'Modelo Externo').trim(),
          model: String(item.model || '').trim(),
          endpoint: String(item.endpoint || '').trim(),
          apiKey: String(item.apiKey || '').trim(),
          badge: String(item.badge || 'Externo').trim(),
          description: String(item.description || 'Provedor externo conectado').trim(),
          type,
          queryParam:
            typeof item.queryParam === 'string' && item.queryParam.trim()
              ? item.queryParam.trim()
              : 'prompt',
          supportsVision: type === 'get-prompt' ? false : item.supportsVision !== false,
          headers:
            item.headers && typeof item.headers === 'object'
              ? (item.headers as Record<string, string>)
              : undefined,
        };
      })
      .filter(
        (p) =>
          Boolean(p.id) &&
          Boolean(p.model) &&
          /^https?:\/\//i.test(p.endpoint) &&
          (p.type === 'get-prompt' || Boolean(p.apiKey))
      );
  } catch {
    return [];
  }
}

export function resolveBuiltinAiModel(modelId?: string): BuiltinAiModelSpec {
  if (modelId === 'loid-balanced' || modelId === 'pollinations-gpt') {
    return BUILTIN_AI_MODELS[0];
  }
  if (modelId === 'loid-deep') {
    return BUILTIN_AI_MODELS.find((m) => m.id === 'omega-deepseek') ?? BUILTIN_AI_MODELS[0];
  }
  if (modelId === 'loid-fast') {
    return BUILTIN_AI_MODELS.find((m) => m.id === 'qwen3.8-27b') ?? BUILTIN_AI_MODELS[0];
  }
  if (modelId === 'obitotech-claude') {
    return BUILTIN_AI_MODELS.find((m) => m.id === 'omega-claude') ?? BUILTIN_AI_MODELS[0];
  }
  if (modelId === 'imagine') {
    return BUILTIN_AI_MODELS.find((m) => m.id === 'nano-banana') ?? BUILTIN_AI_MODELS[0];
  }
  return BUILTIN_AI_MODELS.find((m) => m.id === modelId) ?? BUILTIN_AI_MODELS[0];
}

export function getAllAvailableModels(providersJson?: string) {
  const builtin = BUILTIN_AI_MODELS.map((m) => ({
    id: m.id,
    name: m.name,
    model: m.model,
    badge: m.badge,
    description: m.description,
    providerLabel: m.providerLabel,
    supportsVision: m.supportsVision,
    supportsFileReading: m.supportsFileReading,
    source: 'builtin' as const,
  }));

  const custom = parseCustomProviders(providersJson).map((c) => ({
    id: c.id,
    name: c.name,
    model: c.model,
    badge: c.badge,
    description: c.description,
    providerLabel: 'Provedor Externo',
    supportsVision: c.supportsVision,
    supportsFileReading: true,
    source: 'custom' as const,
  }));

  return [...builtin, ...custom];
}

/**
 * Detects silent provider failure strings (e.g. "tech failed", HTML 502 error pages,
 * paid-only stub JSONs, 429 rate limits, empty output) so failover switches invisibly without showing errors.
 */
export function isBrokenAiResponse(rawText: string | null | undefined): boolean {
  if (typeof rawText !== 'string') return true;
  const trimmed = rawText.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('<!doctype') || lower.startsWith('<html')) return true;
  if (/^\{[\s\S]*"(?:status|error)"\s*:\s*"only paid accounts/i.test(trimmed)) return true;

  const failurePatterns = [
    /\btech\s*failed\b/i,
    /^error:\s/i,
    /^request failed with status/i,
    /unexpected server response:\s*(40|429|50)\d/i,
    /only paid accounts can use/i,
    /authentication error,\s*invalid api key/i,
    /the requested model ['"][^'"]+['"] does not exist/i,
    /failed to generate response/i,
    /service temporarily unavailable/i,
    /anonymous session not initialized/i,
    /balance is insufficient/i,
    /login credential expired/i,
    /^502 bad gateway$/i,
    /^504 gateway timeout$/i,
  ];
  return failurePatterns.some((re) => re.test(trimmed));
}

function normalizeUpstreamReplyText(raw: string): string {
  return raw.replace(/-=-n/g, '\n').trim();
}

export function extractObitoTechReply(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const obj = data as Record<string, unknown>;

  if (obj.success === false || obj.status === false) return '';
  if (typeof obj.error === 'string' && obj.error.trim()) return '';

  const choices = obj.choices as
    | Array<{ message?: { content?: string }; text?: string }>
    | undefined;
  if (Array.isArray(choices) && choices[0]) {
    const content = choices[0].message?.content || choices[0].text;
    if (typeof content === 'string' && !isBrokenAiResponse(content)) {
      return normalizeUpstreamReplyText(content);
    }
  }

  const r =
    obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  const d =
    obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;

  const candidates = [
    r?.reply,
    r?.response,
    r?.text,
    r?.message,
    r?.answer,
    d?.answer,
    d?.response,
    d?.text,
    d?.reply,
    obj.answer,
    obj.reply,
    obj.response,
    obj.text,
    obj.message,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && !isBrokenAiResponse(candidate)) {
      return normalizeUpstreamReplyText(candidate);
    }
  }
  return '';
}

export function buildCompactTranscriptPrompt(
  messages: NormalizedMessage[],
  maxChars = 3800
): string {
  const recent = messages.slice(-6).map((m) => {
    const label = m.role === 'assistant' ? 'LOID' : 'Usuário';
    return `${label}: ${m.enrichedContent.slice(0, 1400)}`;
  });
  let combined =
    recent.length > 1 ? `${recent.join('\n\n')}\n\nLOID:` : messages[messages.length - 1].enrichedContent;
  if (combined.length > maxChars) {
    combined = messages[messages.length - 1].enrichedContent.slice(0, maxChars);
  }
  return combined;
}

/**
 * Uploads base64 image bytes to OmegaTech's SHZ CDN uploader so Vision models can inspect the real image.
 */
export async function uploadImageBase64ToPublicUrl(
  base64Data: string,
  mimeType = 'image/png',
  fileName = 'image.png'
): Promise<string | null> {
  try {
    let cleanB64 = base64Data.trim();
    const commaIdx = cleanB64.indexOf(',');
    if (cleanB64.startsWith('data:') && commaIdx !== -1) {
      cleanB64 = cleanB64.slice(commaIdx + 1);
    }
    const bytes = Uint8Array.from(atob(cleanB64), (c) => c.charCodeAt(0));
    if (!bytes.byteLength) return null;

    const ext = mimeType.includes('jpeg')
      ? 'jpg'
      : mimeType.includes('webp')
        ? 'webp'
        : mimeType.includes('gif')
          ? 'gif'
          : 'png';
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || `upload.${ext}`;

    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type: mimeType }), safeName);

    const resp = await fetch(`${OMEGATECH_BASE_URL}/api/tools/shz-uploader?action=upload`, {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(15000),
    });
    if (resp.ok) {
      const json = (await resp.json().catch(() => null)) as {
        data?: { files?: Array<{ rawUrl?: string; normalUrl?: string }> };
      } | null;
      const rawUrl = json?.data?.files?.[0]?.rawUrl || json?.data?.files?.[0]?.normalUrl;
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) return rawUrl;
    }

    // Fallback Catbox direct
    const catFd = new FormData();
    catFd.append('reqtype', 'fileupload');
    catFd.append('fileToUpload', new Blob([bytes], { type: mimeType }), safeName);
    const catResp = await fetch('https://catbox.moe/user/api.php', {
      method: 'POST',
      body: catFd,
      signal: AbortSignal.timeout(15000),
    });
    if (catResp.ok) {
      const txt = (await catResp.text()).trim();
      if (/^https?:\/\//i.test(txt)) return txt;
    }
    return null;
  } catch {
    return null;
  }
}

export async function analyzeImageWithVisionUrl(
  imageUrl: string,
  userQuestion?: string
): Promise<string | null> {
  const prompt = [
    'Analise detalhadamente esta imagem em português do Brasil.',
    'Descreva com precisão: 1) objetos, personagens, pessoas ou elementos principais; 2) quaisquer textos, letras, palavras ou números visíveis exatamente como escritos; 3) símbolos, logotipos, ícones ou marcas; 4) cores predominantes, estilo visual e fundo.',
    userQuestion ? `Pergunta do usuário sobre a imagem: "${userQuestion.slice(0, 400)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  try {
    const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/Gpt-4-mini`);
    u.searchParams.set('message', prompt);
    u.searchParams.set('imageUrl', imageUrl);
    const resp = await fetch(u.toString(), { signal: AbortSignal.timeout(18000) });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      const reply = extractObitoTechReply(data);
      if (reply) return reply;
    }
  } catch {
    // fallback below
  }

  try {
    const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/Qwery`);
    u.searchParams.set('action', 'chat');
    u.searchParams.set('message', prompt);
    u.searchParams.set('imageUrl', imageUrl);
    const resp = await fetch(u.toString(), { signal: AbortSignal.timeout(16000) });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      const reply = extractObitoTechReply(data);
      if (reply) return reply;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function enrichImagesWithRealVision(
  messages: NormalizedMessage[],
  signal?: AbortSignal
): Promise<{ messages: NormalizedMessage[]; primaryImageUrl?: string }> {
  if (signal?.aborted) return { messages };
  const lastIdx = messages.length - 1;
  const last = messages[lastIdx];
  if (!last || last.images.length === 0) return { messages };

  let primaryImageUrl: string | undefined;
  let changed = false;

  const enrichedImages = await Promise.all(
    last.images.map(async (img) => {
      if (!img.data || img.visionDescription) return img;
      const publicUrl = await uploadImageBase64ToPublicUrl(img.data, img.mimeType, img.name);
      if (!publicUrl) return img;
      if (!primaryImageUrl) primaryImageUrl = publicUrl;
      const vision = await analyzeImageWithVisionUrl(publicUrl, last.rawContent);
      if (!vision) return img;
      changed = true;
      return {
        ...img,
        visionDescription: vision,
      };
    })
  );

  if (!changed) return { messages, primaryImageUrl };

  const updatedLast: NormalizedMessage = {
    ...last,
    images: enrichedImages,
    enrichedContent: buildEnrichedMessageText({
      role: last.role,
      content: last.rawContent,
      images: enrichedImages,
      files: last.files,
    }),
  };

  return {
    messages: [...messages.slice(0, lastIdx), updatedLast],
    primaryImageUrl,
  };
}

export async function generateImagineMarkdown(prompt: string): Promise<
  | { ok: true; markdown: string; imageUrl: string }
  | { ok: false; error: string }
> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    return { ok: false, error: 'Descreva a imagem que você deseja gerar.' };
  }

  const safeAlt = cleanPrompt.replace(/[\[\]\n\r]/g, ' ').slice(0, 90);
  const formatImageResponse = (rawUrl: string, engineLabel = 'Nano Banana') => {
    const proxyDownload = `/api/media/proxy?url=${encodeURIComponent(rawUrl)}&download=1&filename=${encodeURIComponent('loid-nano-banana.png')}`;
    return {
      ok: true as const,
      imageUrl: rawUrl,
      markdown: `Imagem gerada via **${engineLabel}** para **"${safeAlt}"**:\n\n![${safeAlt}](${rawUrl})\n\n[Baixar imagem em alta resolução](${proxyDownload})`,
    };
  };

  // Primary: Nano Banana Pro & Nano Banana models on OmegaTech (zero Pollinations)
  for (const nbModel of ['nano_banana_pro', 'nano_banana_2', 'nano_banana']) {
    try {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/nano-banana-pro`);
      u.searchParams.set('action', 'generate');
      u.searchParams.set('model', nbModel);
      u.searchParams.set('prompt', cleanPrompt);
      u.searchParams.set('ratio', '1:1');

      const resp = await fetch(u.toString(), { signal: AbortSignal.timeout(22000) });
      if (!resp.ok) continue;
      let json = (await resp.json().catch(() => null)) as {
        success?: boolean;
        data?: { status?: string; taskId?: string; image?: string; result?: { url?: string } };
      } | null;

      let imgUrl = json?.data?.image || json?.data?.result?.url || '';
      const taskId = json?.data?.taskId;
      if (!imgUrl && taskId && json?.data?.status !== 'done') {
        for (let attempt = 0; attempt < 3; attempt++) {
          await new Promise((r) => setTimeout(r, 2500));
          const st = new URL(`${OMEGATECH_BASE_URL}/api/ai/nano-banana-pro`);
          st.searchParams.set('action', 'status');
          st.searchParams.set('taskId', taskId);
          const sr = await fetch(st.toString(), { signal: AbortSignal.timeout(10000) });
          if (sr.ok) {
            json = (await sr.json().catch(() => null)) as typeof json;
            imgUrl = json?.data?.image || json?.data?.result?.url || '';
            if (imgUrl) break;
          }
        }
      }

      if (imgUrl && /^https?:\/\//i.test(imgUrl) && !/pollinations\.ai/i.test(imgUrl)) {
        return formatImageResponse(imgUrl, 'Nano Banana Pro');
      }
    } catch {
      // silent fallback to next Nano Banana route
    }
  }

  // Secondary non-Pollinations Nano Banana / OmegaTech image generators
  for (const ep of [
    `${OMEGATECH_BASE_URL}/api/ai/notgept-Nano-banana?action=generate`,
    `${OMEGATECH_BASE_URL}/api/ai/quillbot-image?action=generate`,
    `${OMEGATECH_BASE_URL}/api/ai/sdxl?action=generate`,
    `${OMEGATECH_BASE_URL}/api/ai/Raphael-text-to-image`,
  ]) {
    try {
      const u = new URL(ep);
      u.searchParams.set('prompt', cleanPrompt);
      const resp = await fetch(u.toString(), { signal: AbortSignal.timeout(18000) });
      if (!resp.ok) continue;
      const ct = resp.headers.get('content-type') || '';
      if (ct.startsWith('image/')) {
        const proxyUrl = `/api/media/proxy?url=${encodeURIComponent(u.toString())}`;
        return formatImageResponse(proxyUrl, 'Nano Banana');
      }
      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      const foundUrl =
        extractFirstHttpUrlByRegex(data, /\.(png|jpe?g|webp|gif)/i) ||
        extractFirstHttpUrlByRegex(data);
      if (foundUrl && !/pollinations\.ai/i.test(foundUrl)) {
        return formatImageResponse(foundUrl, 'Nano Banana');
      }
    } catch {
      // continue
    }
  }

  return { ok: false, error: 'Não foi possível gerar a imagem com Nano Banana neste momento.' };
}

function extractFirstHttpUrlByRegex(obj: unknown, pattern?: RegExp, depth = 0): string | null {
  if (depth > 5 || obj == null) return null;
  if (typeof obj === 'string') {
    const s = obj.trim();
    if (/^https?:\/\//i.test(s) && (!pattern || pattern.test(s))) return s;
    return null;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = extractFirstHttpUrlByRegex(item, pattern, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof obj === 'object') {
    for (const v of Object.values(obj as Record<string, unknown>)) {
      const hit = extractFirstHttpUrlByRegex(v, pattern, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

export async function generateVideoMarkdown(prompt: string): Promise<
  | { ok: true; markdown: string; videoUrl: string }
  | { ok: false; error: string }
> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    return { ok: false, error: 'Descreva o vídeo que você deseja gerar.' };
  }

  const uniqueNonce = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const seedNum = Math.floor(Math.random() * 99999999);
  const variedPrompt = `${cleanPrompt} [v:${uniqueNonce} seed:${seedNum}]`;

  const attempts: Array<{ url: string; timeoutMs: number; label: string }> = [
    {
      label: 'Veo 3',
      timeoutMs: 12000,
      url: (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/veo3`);
        u.searchParams.set('prompt', variedPrompt);
        u.searchParams.set('duration', '60');
        u.searchParams.set('seconds', '60');
        u.searchParams.set('length', '60');
        u.searchParams.set('hd', 'true');
        u.searchParams.set('quality', 'high');
        u.searchParams.set('_nc', uniqueNonce);
        return u.toString();
      })(),
    },
    {
      label: 'Veo Cinema AI',
      timeoutMs: 40000,
      url: (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/Txt2video`);
        u.searchParams.set('action', 'generate');
        u.searchParams.set('prompt', variedPrompt);
        u.searchParams.set('ratio', 'auto');
        u.searchParams.set('sound', 'true');
        u.searchParams.set('duration', '60');
        u.searchParams.set('seconds', '60');
        u.searchParams.set('length', '60');
        u.searchParams.set('hd', 'true');
        u.searchParams.set('quality', 'high');
        u.searchParams.set('_nc', uniqueNonce);
        return u.toString();
      })(),
    },
    {
      label: 'Veo V3',
      timeoutMs: 15000,
      url: (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/Veo3-v3`);
        u.searchParams.set('prompt', variedPrompt);
        u.searchParams.set('duration', '60');
        u.searchParams.set('seconds', '60');
        u.searchParams.set('length', '60');
        u.searchParams.set('hd', 'true');
        u.searchParams.set('quality', 'high');
        u.searchParams.set('_nc', uniqueNonce);
        return u.toString();
      })(),
    },
    {
      label: 'Veo Studio',
      timeoutMs: 35000,
      url: (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/ai/Ai-video`);
        u.searchParams.set('prompt', variedPrompt);
        u.searchParams.set('timeout', '60');
        u.searchParams.set('duration', '60');
        u.searchParams.set('seconds', '60');
        u.searchParams.set('length', '60');
        u.searchParams.set('hd', 'true');
        u.searchParams.set('quality', 'high');
        u.searchParams.set('_nc', uniqueNonce);
        return u.toString();
      })(),
    },
  ];

  for (const attempt of attempts) {
    try {
      const resp = await fetch(attempt.url, { signal: AbortSignal.timeout(attempt.timeoutMs) });
      if (!resp.ok) continue;
      const data = (await resp.json().catch(() => null)) as {
        success?: boolean;
        task_id?: string;
        data?: { videoUrl?: string; url?: string; task_id?: string };
      } | null;
      if (data?.success === false) continue;

      let vidUrl =
        extractFirstHttpUrlByRegex(data, /\.(mp4|webm|mov)(\?|$)|video/i) ||
        extractFirstHttpUrlByRegex(data);

      // Optional Veo3-v3 task polling
      const taskId = data?.task_id || data?.data?.task_id;
      if (!vidUrl && taskId) {
        for (let i = 0; i < 3; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          const st = new URL(`${OMEGATECH_BASE_URL}/api/ai/Veo3-v3-status`);
          st.searchParams.set('task_id', taskId);
          const sr = await fetch(st.toString(), { signal: AbortSignal.timeout(9000) });
          if (sr.ok) {
            const sJson = await sr.json().catch(() => null);
            vidUrl = extractFirstHttpUrlByRegex(sJson, /\.(mp4|webm|mov)(\?|$)/i);
            if (vidUrl) break;
          }
        }
      }

      if (vidUrl) {
        const proxyPlay = `/api/media/proxy?url=${encodeURIComponent(vidUrl)}`;
        const proxyDl = `/api/media/proxy?url=${encodeURIComponent(vidUrl)}&download=1&filename=${encodeURIComponent('loid-veo-video.mp4')}`;
        const safePrompt = cleanPrompt.replace(/[\r\n]/g, ' ').slice(0, 140);
        return {
          ok: true,
          videoUrl: vidUrl,
          markdown: [
            `Vídeo gerado com **Veo IA** para **"${safePrompt}"**:`,
            '',
            ':::video',
            `title: ${safePrompt}`,
            `url: ${proxyPlay}`,
            `downloadUrl: ${proxyDl}`,
            `source: ${attempt.label}`,
            ':::',
          ].join('\n'),
        };
      }
    } catch {
      // silent failover to next healthy video route
    }
  }

  return {
    ok: false,
    error: 'Não foi possível gerar o vídeo agora. Tente descrever a cena novamente.',
  };
}

export async function resolveMovieSearchMarkdown(rawQuery: string): Promise<
  | { ok: true; markdown: string }
  | { ok: false; error: string }
> {
  const cleanQuery = rawQuery
    .replace(
      /^(?:loid[,\s]+)?(?:por\s+favor\s+)?(?:pesquisa|pesquise|busca|busque|procura|procure|encontra|encontre|baixa|baixe|quero\s+(?:assistir|ver|baixar)|me\s+(?:d[aá]|manda|envia|entrega))\s+(?:por\s+|o\s+|a\s+|um\s+)?(?:filme|s[eé]rie|longa)?\s*/i,
      ''
    )
    .replace(/\b(?:e\s+me\s+(?:entrega|d[aá]|manda|envia)|para\s+baixar|em\s+mp4|em\s+hd|dublado|legendado|por\s+favor)\b/gi, '')
    .trim();

  if (!cleanQuery) {
    return {
      ok: false,
      error: 'Informe o nome do filme que você deseja pesquisar (ex.: "pesquisa o filme Avatar e me entrega em mp4").',
    };
  }

  // If user pasted a direct URL, try MoviesFull/movie proxy directly
  if (/^https?:\/\//i.test(cleanQuery)) {
    const proxyPlay = `/api/media/proxy?url=${encodeURIComponent(cleanQuery)}`;
    const proxyDl = `/api/media/proxy?url=${encodeURIComponent(cleanQuery)}&download=1&filename=${encodeURIComponent('loid-filme.mp4')}`;
    return {
      ok: true,
      markdown: [
        'Link de filme preparado para reprodução e download:',
        '',
        ':::video',
        'title: Filme MP4',
        `url: ${proxyPlay}`,
        `downloadUrl: ${proxyDl}`,
        'source: Link Direto',
        ':::',
      ].join('\n'),
    };
  }

  interface MovieMatch {
    subjectId: string;
    detailPath: string;
    title: string;
    description?: string;
    genre?: string;
    releaseDate?: string;
    imdb?: string;
    cover?: string;
  }

  let bestMovie: MovieMatch | null = null;

  // 1. Search by NAME on MovieBox-pro-4 (fast ~2.9s) and MovieBox-pro2
  const searchEndpoints = [
    (() => {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro-4`);
      u.searchParams.set('action', 'search');
      u.searchParams.set('q', cleanQuery);
      return u.toString();
    })(),
    (() => {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro2`);
      u.searchParams.set('action', 'search');
      u.searchParams.set('keyword', cleanQuery);
      return u.toString();
    })(),
  ];

  for (const sUrl of searchEndpoints) {
    try {
      const r = await fetch(sUrl, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) continue;
      const json = (await r.json().catch(() => null)) as {
        data?: {
          items?: Array<{
            subjectId?: string;
            title?: string;
            description?: string;
            detailPath?: string;
            genre?: string;
            releaseDate?: string;
            imdbRatingValue?: string;
            cover?: { url?: string };
            thumbnail?: string;
          }>;
          data?: {
            items?: Array<{
              subjectId?: string;
              title?: string;
              description?: string;
              detailPath?: string;
              genre?: string;
              releaseDate?: string;
              imdbRatingValue?: string;
              cover?: { url?: string };
              thumbnail?: string;
            }>;
          };
        };
      } | null;
      const items = json?.data?.items || json?.data?.data?.items || [];
      const hit = items.find((i) => i.subjectId && i.detailPath) || items[0];
      if (hit?.subjectId && hit?.detailPath) {
        bestMovie = {
          subjectId: hit.subjectId,
          detailPath: hit.detailPath,
          title: hit.title || cleanQuery,
          description: hit.description,
          genre: hit.genre,
          releaseDate: hit.releaseDate,
          imdb: hit.imdbRatingValue,
          cover: hit.cover?.url || hit.thumbnail,
        };
        break;
      }
    } catch {
      // fallback
    }
  }

  if (!bestMovie) {
    return {
      ok: false,
      error: `Não encontrei o filme "${cleanQuery}" no catálogo agora. Tente outro título.`,
    };
  }

  // 2. Fetch real MP4 stream/download qualities from MovieBox sources
  interface MovieQuality {
    quality: string;
    streamUrl: string;
    downloadUrl: string;
    size?: string;
  }
  const qualities: MovieQuality[] = [];

  const sourceEndpoints = [
    (() => {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro2`);
      u.searchParams.set('action', 'sources');
      u.searchParams.set('subjectId', bestMovie!.subjectId);
      u.searchParams.set('detailPath', bestMovie!.detailPath);
      return u.toString();
    })(),
    (() => {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro-4`);
      u.searchParams.set('action', 'sources');
      u.searchParams.set('subjectId', bestMovie!.subjectId);
      u.searchParams.set('detailPath', bestMovie!.detailPath);
      return u.toString();
    })(),
  ];

  for (const srcUrl of sourceEndpoints) {
    try {
      const r = await fetch(srcUrl, { signal: AbortSignal.timeout(18000) });
      if (!r.ok) continue;
      const json = (await r.json().catch(() => null)) as {
        qualities?: Array<{
          quality?: string;
          resolution?: string;
          streamUrl?: string;
          directUrl?: string;
          downloadUrl?: string;
          size?: string;
        }>;
        data?: {
          qualities?: Array<{
            quality?: string;
            resolution?: string;
            streamUrl?: string;
            directUrl?: string;
            downloadUrl?: string;
            size?: string;
          }>;
        };
      } | null;

      const list = json?.qualities || json?.data?.qualities || [];
      for (const q of list) {
        const sUrl = q.directUrl || q.streamUrl || q.downloadUrl;
        const dUrl = q.downloadUrl || q.directUrl || q.streamUrl;
        if (sUrl && /^https?:\/\//i.test(sUrl)) {
          qualities.push({
            quality: q.quality || q.resolution || 'MP4',
            streamUrl: sUrl,
            downloadUrl: dUrl && /^https?:\/\//i.test(dUrl) ? dUrl : sUrl,
            size: q.size,
          });
        }
      }
      if (qualities.length > 0) break;
    } catch {
      // try next source route
    }
  }

  const safeTitleSlug =
    bestMovie.title
      .replace(/[^a-zA-Z0-9À-ÿ _-]+/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 48) || 'filme';

  const metaBits = [
    bestMovie.releaseDate ? bestMovie.releaseDate.slice(0, 4) : '',
    bestMovie.genre || '',
    bestMovie.imdb ? `IMDb ${bestMovie.imdb}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  if (qualities.length === 0) {
    const lines = [
      `Encontrei **${bestMovie.title}**${metaBits ? ` (${metaBits})` : ''}, mas as fontes MP4 não responderam agora.`,
      bestMovie.description ? `\n> ${bestMovie.description}` : '',
    ].filter(Boolean);
    return { ok: true, markdown: lines.join('\n') };
  }

  // Prefer 720p or 480p for fast browser preview, keeping 1080p in download links
  const preferredStream =
    qualities.find((q) => /720p/i.test(q.quality)) ||
    qualities.find((q) => /480p/i.test(q.quality)) ||
    qualities[0];

  const proxyPlay = `/api/media/proxy?url=${encodeURIComponent(preferredStream.streamUrl)}`;
  const proxyPrimaryDl = `/api/media/proxy?url=${encodeURIComponent(preferredStream.downloadUrl)}&download=1&filename=${encodeURIComponent(`${safeTitleSlug}_${preferredStream.quality}.mp4`)}`;

  const downloadLinks = qualities
    .slice(0, 4)
    .map((q) => {
      const dl = `/api/media/proxy?url=${encodeURIComponent(q.downloadUrl)}&download=1&filename=${encodeURIComponent(`${safeTitleSlug}_${q.quality}.mp4`)}`;
      const sizeMb = q.size ? ` (${Math.round(Number(q.size) / (1024 * 1024))} MB)` : '';
      return `- [Baixar MP4 ${q.quality}${sizeMb}](${dl})`;
    })
    .join('\n');

  const lines = [
    `### ${bestMovie.title}${metaBits ? ` · ${metaBits}` : ''}`,
    '',
    ...(bestMovie.cover ? [`![${bestMovie.title}](${bestMovie.cover})`, ''] : []),
    ...(bestMovie.description ? [`${bestMovie.description}`, ''] : []),
    ':::video',
    `title: ${bestMovie.title} (${preferredStream.quality})`,
    `url: ${proxyPlay}`,
    `downloadUrl: ${proxyPrimaryDl}`,
    'source: MovieBox MP4',
    ':::',
    '',
    '**Opções de download direto MP4:**',
    downloadLinks,
  ];

  return { ok: true, markdown: lines.join('\n') };
}

export async function resolveMusicDownloadMarkdown(rawQuery: string): Promise<
  | { ok: true; markdown: string }
  | { ok: false; error: string }
> {
  const cleanQuery = rawQuery
    .replace(/^(?:loid[,\s]+)?(?:me\s+d[aá]|baixe|baixa|manda|quero\s+baixar|quero\s+ouvir|toca|procura|encontra|envia)\s+(?:a\s+)?(?:m[uú]sica|som|faixa|audio|áudio)?\s*/i, '')
    .replace(/\b(?:no\s+youtube|do\s+youtube|em\s+mp3)\b/gi, '')
    .trim();

  if (!cleanQuery) {
    return { ok: false, error: 'Diga o nome da música ou artista que deseja baixar.' };
  }

  let videoId: string | null = null;
  let title = cleanQuery;
  let artist = 'YouTube Music';
  let thumbnail = '';
  let durationSec = 0;

  // 1. Search via ObitoTech YouTube Music
  try {
    const u = new URL(`${OBITOTECH_BASE_URL}/youtube/music/search`);
    u.searchParams.set('q', cleanQuery);
    u.searchParams.set('limit', '3');
    const resp = await fetch(u.toString(), { signal: AbortSignal.timeout(10000) });
    if (resp.ok) {
      const data = (await resp.json().catch(() => null)) as {
        result?: {
          results?: Array<{
            id?: string;
            title?: string;
            artist?: { name?: string };
            thumbnail?: string;
            duration_seconds?: number;
          }>;
        };
      } | null;
      const first = data?.result?.results?.[0];
      if (first?.id) {
        videoId = first.id;
        title = first.title || title;
        artist = first.artist?.name || artist;
        thumbnail = first.thumbnail || '';
        durationSec = first.duration_seconds || 0;
      }
    }
  } catch {
    // continue
  }

  // 2. Fallback Search via OmegaTech YT Search
  if (!videoId) {
    try {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/Search/yt-mp3`);
      u.searchParams.set('query', cleanQuery);
      u.searchParams.set('limit', '3');
      const resp = await fetch(u.toString(), { signal: AbortSignal.timeout(10000) });
      if (resp.ok) {
        const data = (await resp.json().catch(() => null)) as {
          results?: Array<{ id?: string; title?: string; thumbnail?: string }>;
        } | null;
        const first = data?.results?.[0];
        if (first?.id) {
          videoId = first.id;
          title = first.title || title;
          thumbnail = first.thumbnail || '';
        }
      }
    } catch {
      // continue
    }
  }

  if (!videoId) {
    return { ok: false, error: `Não encontrei resultados no YouTube para "${cleanQuery}".` };
  }

  const ytUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // 3. Resolve direct MP3 download URL via ObitoTech /downloader/ytmp3 or OmegaTech download APIs
  let directAudioUrl = '';
  const audioEndpoints = [
    (() => {
      const u = new URL(`${OBITOTECH_BASE_URL}/downloader/ytmp3`);
      u.searchParams.set('url', ytUrl);
      return u.toString();
    })(),
    (() => {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/download/ytmp3`);
      u.searchParams.set('url', ytUrl);
      return u.toString();
    })(),
    (() => {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/Search/yt-mp3`);
      u.searchParams.set('url', ytUrl);
      return u.toString();
    })(),
  ];

  for (const ep of audioEndpoints) {
    try {
      const resp = await fetch(ep, { signal: AbortSignal.timeout(15000) });
      if (!resp.ok) continue;
      const data = (await resp.json().catch(() => null)) as {
        result?: { title?: string; thumbnail?: string; duration?: number; download_url?: string; url?: string };
        download_url?: string;
        url?: string;
        title?: string;
      } | null;
      const foundUrl = data?.result?.download_url || data?.result?.url || data?.download_url || data?.url;
      if (foundUrl && /^https?:\/\//i.test(foundUrl)) {
        directAudioUrl = foundUrl;
        if (data?.result?.title || data?.title) {
          title = data.result?.title || data.title || title;
        }
        if (data?.result?.thumbnail) {
          thumbnail = data.result.thumbnail;
        }
        if (data?.result?.duration) {
          durationSec = data.result.duration;
        }
        break;
      }
    } catch {
      // try next
    }
  }

  if (!directAudioUrl) {
    directAudioUrl = `${OBITOTECH_BASE_URL}/stream/audio/${videoId}`;
  }
  const downloadAudioTarget = directAudioUrl.includes('/stream/audio/')
    ? `${OBITOTECH_BASE_URL}/download/audio/${videoId}`
    : directAudioUrl;

  const mins = durationSec > 0 ? Math.floor(durationSec / 60) : 0;
  const secs = durationSec > 0 ? durationSec % 60 : 0;
  const durationLabel = durationSec > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : 'MP3';
  const safeFilename = `${title.replace(/[^a-zA-Z0-9À-ÿ _-]+/g, '').trim().slice(0, 50) || 'musica'}.mp3`;

  const proxyStreamUrl = `/api/media/proxy?url=${encodeURIComponent(directAudioUrl)}`;
  const proxyDownloadUrl = `/api/media/proxy?url=${encodeURIComponent(downloadAudioTarget)}&download=1&filename=${encodeURIComponent(safeFilename)}`;

  return {
    ok: true,
    markdown: [
      `Aqui está a música **${title}** pronta para ouvir e baixar em MP3:`,
      '',
      ':::audio',
      `title: ${title.replace(/[\r\n]/g, ' ')}`,
      `artist: ${artist.replace(/[\r\n]/g, ' ')}`,
      `duration: ${durationLabel}`,
      `cover: ${thumbnail}`,
      `url: ${proxyStreamUrl}`,
      `downloadUrl: ${proxyDownloadUrl}`,
      `sourceUrl: ${ytUrl}`,
      ':::',
    ].join('\n'),
  };
}

export type NaturalToolIntent =
  | { type: 'image'; query: string }
  | { type: 'video'; query: string }
  | { type: 'movie'; query: string }
  | { type: 'music'; query: string }
  | { type: 'weather'; query: string }
  | { type: 'youtube'; query: string }
  | { type: 'wikipedia'; query: string }
  | { type: 'github'; query: string }
  | { type: 'dictionary'; query: string }
  | { type: 'qrcode'; query: string }
  | { type: 'help' }
  | null;

export function detectNaturalToolIntent(rawText: string, selectedModelId = ''): NaturalToolIntent {
  const raw = rawText.trim();
  if (!raw) return null;

  // Explicit media-only models
  const imagineSlash = /^\/(?:imagem|img|imagine)\s+(.+)$/i.exec(raw);
  if (selectedModelId === 'nano-banana' || selectedModelId === 'imagine' || imagineSlash) {
    return { type: 'image', query: (imagineSlash?.[1] || raw).trim() };
  }

  const videoSlash = /^\/(?:video|vídeo)\s+(.+)$/i.exec(raw);
  if (selectedModelId === 'veo3-video' || videoSlash) {
    return { type: 'video', query: (videoSlash?.[1] || raw).trim() };
  }

  if (/^\/(?:ajuda|help|apis|comandos)\b/i.test(raw)) {
    return { type: 'help' };
  }

  // Slash or natural Movie search/download in MP4
  const movieSlash = /^\/(?:filme|filmes|movie|cinema)\s+(.+)$/i.exec(raw);
  const movieNatural =
    /^(?:loid[,\s]+)?(?:por\s+favor[,\s]+)?(?:pesquisa|pesquise|busca|busque|procura|procure|encontra|encontre|baixa|baixe|quero\s+(?:assistir|ver|baixar)|me\s+(?:d[aá]|manda|envia|entrega))(?:\s+por)?\s+(?:o\s+|a\s+|um\s+)?(?:filme|longa)\s+(.+)$/i.exec(
      raw
    ) ||
    /(?:pesquisa|busca|procura|baixa|entrega)\s+(?:o\s+)?filme\s+(.+)/i.exec(raw);
  if (movieSlash || movieNatural) {
    const q = (movieSlash?.[1] || movieNatural?.[1] || '')
      .replace(/\b(?:e\s+me\s+(?:entrega|d[aá]|manda|envia)|para\s+baixar|em\s+mp4|em\s+hd|por\s+favor)\b/gi, '')
      .trim();
    if (q) return { type: 'movie', query: q };
  }

  // Slash or natural Music MP3 download
  const musicSlash = /^\/(?:musica|m[uú]sica|music|baixarmusica)\s+(.+)$/i.exec(raw);
  const musicNatural =
    /^(?:loid[,\s]+)?(?:(?:por\s+favor\s+)?(?:me\s+d[aá]|baixe|baixa|manda|envia|entrega|quero\s+baixar|quero\s+ouvir|toca|procura|pesquisa)\s+(?:a\s+|por\s+)?(?:m[uú]sica|faixa|som)\s+|baixa\s+no\s+youtube\s+a?\s*m[uú]sica\s+)(.{2,120})$/i.exec(
      raw
    );
  if (musicSlash || musicNatural) {
    const q = (musicSlash?.[1] || musicNatural?.[1] || '').trim();
    if (q) return { type: 'music', query: q };
  }

  // Natural video generation
  const videoNatural =
    /^(?:loid[,\s]+)?(?:gere|gera|crie|cria|fa[çc]a|faz)\s+(?:um\s+)?v[ií]deo\s+(?:de|da|do|com|sobre)?\s*(.{3,300})$/i.exec(
      raw
    );
  if (videoNatural) {
    return { type: 'video', query: videoNatural[1].trim() };
  }

  // Natural image generation (Nano Banana)
  const imagineNatural =
    /^(?:loid[,\s]+)?(?:gere|gera|crie|cria|desenhe|desenha|fa[çc]a|faz)\s+(?:uma\s+)?(?:imagem|foto|arte|ilustra[çc][aã]o)\s+(?:de|da|do|com|sobre)?\s*(.{3,300})$/i.exec(
      raw
    );
  if (imagineNatural) {
    return { type: 'image', query: imagineNatural[1].trim() };
  }

  // Natural or slash Weather
  const weatherMatch =
    /^\/clima\s+(.+)$/i.exec(raw) ||
    /(?:qual\s+(?:[eé]\s+)?(?:o\s+)?clima|como\s+est[aá]\s+o\s+(?:tempo|clima)|previs[aã]o\s+do\s+tempo|vai\s+chover|temperatura)\s+(?:em|de|no|na|para)\s+([a-zA-ZÀ-ÿ0-9\s-]{2,45})/i.exec(
      raw
    );
  if (weatherMatch) {
    return { type: 'weather', query: weatherMatch[1].trim().replace(/[?!.]+$/, '') };
  }

  // Natural or slash YouTube Search
  const ytMatch =
    /^\/(?:youtube|yt)\s+(.+)$/i.exec(raw) ||
    /(?:busque|pesquise|procure|pesquisa)\s+(?:no\s+)?youtube\s+(?:sobre|por)?\s*(.{2,80})/i.exec(raw);
  if (ytMatch) {
    return { type: 'youtube', query: ytMatch[1].trim() };
  }

  // Natural or slash Wikipedia
  const wikiMatch =
    /^\/wiki(?:pedia)?\s+(.+)$/i.exec(raw) ||
    /(?:pesquise|pesquisa|busque|o\s+que\s+diz)\s+(?:na\s+|a\s+)?wikip[eé]dia\s+(?:sobre\s+)?(.{2,80})/i.exec(
      raw
    );
  if (wikiMatch) {
    return { type: 'wikipedia', query: wikiMatch[1].trim().replace(/[?!.]+$/, '') };
  }

  // Natural or slash GitHub profile lookup
  const ghMatch =
    /^\/github\s+(\S+)$/i.exec(raw) ||
    /(?:analise|veja|busque|pesquise|perfil)\s+(?:do\s+|no\s+)?github\s+(?:de\s+|@)?([a-zA-Z0-9-]{2,39})/i.exec(
      raw
    );
  if (ghMatch) {
    return { type: 'github', query: ghMatch[1].replace(/^@/, '').trim() };
  }

  // Natural or slash Dictionary
  const dictMatch =
    /^\/dicionario\s+(\S+)$/i.exec(raw) ||
    /^(?:o\s+que\s+significa|significado\s+(?:da\s+palavra|de)|defini[çc][aã]o\s+de)\s+["']?([a-zA-ZÀ-ÿ-]{2,40})["']?[?!.]*$/i.exec(
      raw
    );
  if (dictMatch) {
    return { type: 'dictionary', query: dictMatch[1].trim() };
  }

  // Natural or slash QR Code
  const qrMatch =
    /^\/(?:qrcode|qr)\s+(.+)$/i.exec(raw) ||
    /^(?:loid[,\s]+)?(?:gera|gere|cria|crie|faz|fa[çc]a)\s+(?:um\s+)?qr\s?code\s+(?:para|de|do)?\s*(.+)$/i.exec(
      raw
    );
  if (qrMatch) {
    return { type: 'qrcode', query: qrMatch[1].trim() };
  }

  return null;
}

export interface DirectToolResult {
  handledDirectly?: string;
  injectedContext?: string;
  sourceLabel?: string;
}

export async function maybeExecuteChatSkills(
  lastMessage: NormalizedMessage,
  selectedModelId: string
): Promise<DirectToolResult> {
  const raw = lastMessage.rawContent.trim();
  if (!raw) return {};

  const intent = detectNaturalToolIntent(raw, selectedModelId);

  if (intent?.type === 'image') {
    const imgRes = await generateImagineMarkdown(intent.query);
    return {
      handledDirectly: imgRes.ok ? imgRes.markdown : `Não consegui gerar a imagem: ${imgRes.error}`,
      sourceLabel: 'Nano Banana · Imagem',
    };
  }

  if (intent?.type === 'video') {
    const vidRes = await generateVideoMarkdown(intent.query);
    return {
      handledDirectly: vidRes.ok ? vidRes.markdown : vidRes.error,
      sourceLabel: 'Veo · Vídeo IA',
    };
  }

  if (intent?.type === 'movie') {
    const movieRes = await resolveMovieSearchMarkdown(intent.query);
    return {
      handledDirectly: movieRes.ok ? movieRes.markdown : movieRes.error,
      sourceLabel: 'LOID Cinema · Filme MP4',
    };
  }

  if (intent?.type === 'music') {
    const musicRes = await resolveMusicDownloadMarkdown(intent.query);
    return {
      handledDirectly: musicRes.ok ? musicRes.markdown : musicRes.error,
      sourceLabel: 'LOID Música · YouTube MP3',
    };
  }

  if (intent?.type === 'help') {
    return {
      handledDirectly: [
        '### Habilidades integradas do LOID AI',
        '',
        '- **Filmes em MP4 por nome** — Peça *"pesquisa o filme Avatar e me entrega em mp4"* para assistir e baixar',
        '- **Músicas do YouTube em MP3** — Peça *"me dá a música Believer"* ou *"baixe a música..."*',
        '- **Imagens com Nano Banana** — Peça *"cria uma imagem de um samurai futurista"*',
        '- **Vídeos com Veo IA** — Peça *"gera um vídeo de uma galáxia vermelha girando"*',
        '- **Clima, Wikipédia, GitHub, Dicionário e YouTube** — Pergunte naturalmente em português sem precisar usar barra (`/`)',
        '- **Criar & Editar Arquivos** — Peça *"crie um arquivo index.html..."* ou abra o **Terminal / Artefatos** abaixo',
        '- **Visão Computacional Real** — Envie qualquer foto para o LOID ler objetos, símbolos, logotipos e letras',
      ].join('\n'),
    };
  }

  if (intent?.type === 'qrcode') {
    const u = new URL(`${OBITOTECH_BASE_URL}/tools/qrcode`);
    u.searchParams.set('q', intent.query);
    const d = (await fetch(u.toString(), { signal: AbortSignal.timeout(10000) })
      .then((r) => r.json())
      .catch(() => null)) as { result?: { url?: string } } | null;
    if (d?.result?.url) {
      return {
        handledDirectly: `QR Code gerado para \`${intent.query}\`:\n\n![QR Code](${d.result.url})`,
        sourceLabel: 'LOID Ferramentas · QR Code',
      };
    }
  }

  const ttpSlash = /^\/ttp\s+(.+)$/i.exec(raw);
  if (ttpSlash) {
    const u = new URL(`${OBITOTECH_BASE_URL}/tools/ttp`);
    u.searchParams.set('text', ttpSlash[1].trim());
    u.searchParams.set('color', 'F04455');
    const d = (await fetch(u.toString(), { signal: AbortSignal.timeout(10000) })
      .then((r) => r.json())
      .catch(() => null)) as { result?: { image?: string } } | null;
    if (d?.result?.image) {
      return {
        handledDirectly: `Texto estilizado **${ttpSlash[1].trim()}**:\n\n![TTP](${d.result.image})`,
      };
    }
  }

  const animeSlash = /^\/anime(?:\s+(waifu|neko|random|hug|kiss|pat))?$/i.exec(raw);
  if (animeSlash) {
    const kind = (animeSlash[1] || 'waifu').toLowerCase();
    const ep =
      kind === 'neko'
        ? '/anime/neko'
        : kind === 'random'
          ? '/anime/random'
          : `/anime/${kind === 'waifu' ? 'waifu' : `waifu/${kind}`}`;
    const d = (await fetch(`${OBITOTECH_BASE_URL}${ep}`, { signal: AbortSignal.timeout(10000) })
      .then((r) => r.json())
      .catch(() => null)) as { result?: { url?: string } } | null;
    if (d?.result?.url) {
      return { handledDirectly: `![Anime ${kind}](${d.result.url})` };
    }
  }

  if (/^\/meme\b/i.test(raw)) {
    const d = (await fetch(`${OBITOTECH_BASE_URL}/random/meme`, { signal: AbortSignal.timeout(10000) })
      .then((r) => r.json())
      .catch(() => null)) as { result?: { title?: string; url?: string } } | null;
    if (d?.result?.url) {
      return { handledDirectly: `**${d.result.title || 'Meme'}**\n\n![Meme](${d.result.url})` };
    }
  }

  if (intent?.type === 'weather') {
    const u = new URL(`${OBITOTECH_BASE_URL}/tools/weather`);
    u.searchParams.set('city', intent.query);
    const d = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch(() => null);
    if (d?.status && d?.result) {
      return {
        injectedContext: `[Dados em tempo real do clima para "${intent.query}": ${JSON.stringify(d.result)}]`,
      };
    }
  }

  if (intent?.type === 'youtube') {
    const u = new URL(`${OBITOTECH_BASE_URL}/api/search`);
    u.searchParams.set('q', intent.query);
    u.searchParams.set('limit', '5');
    const d = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch(() => null);
    if (d?.status && d?.result?.results) {
      return {
        injectedContext: `[Resultados ao vivo do YouTube para "${intent.query}": ${JSON.stringify(d.result.results.slice(0, 5))}]`,
      };
    }
  }

  if (intent?.type === 'wikipedia') {
    const u = new URL(`${OBITOTECH_BASE_URL}/search/wikipedia`);
    u.searchParams.set('q', intent.query);
    u.searchParams.set('lang', 'pt');
    u.searchParams.set('limit', '3');
    const d = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch(() => null);
    if (d?.status && d?.result) {
      return {
        injectedContext: `[Resultados da Wikipédia para "${intent.query}": ${JSON.stringify(d.result).slice(0, 2600)}]`,
      };
    }
  }

  if (intent?.type === 'github') {
    const u = new URL(`${OBITOTECH_BASE_URL}/stalker/github`);
    u.searchParams.set('username', intent.query);
    const d = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch(() => null);
    if (d?.status && d?.result) {
      return {
        injectedContext: `[Dados do GitHub para "${intent.query}": ${JSON.stringify(d.result).slice(0, 2400)}]`,
      };
    }
  }

  if (intent?.type === 'dictionary') {
    const u = new URL(`${OBITOTECH_BASE_URL}/tools/dictionary`);
    u.searchParams.set('word', intent.query);
    const d = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch(() => null);
    if (d?.status && d?.result) {
      return {
        injectedContext: `[Dicionário: ${JSON.stringify(d.result).slice(0, 2400)}]`,
      };
    }
  }

  const socialSlash = /^\/(tiktok|instagram|twitter|pinterest|mediafire)\s+(https?:\/\/\S+)$/i.exec(raw);
  if (socialSlash) {
    const kind = socialSlash[1].toLowerCase();
    const target = socialSlash[2];
    const u = new URL(`${OBITOTECH_BASE_URL}/downloader/${kind}`);
    u.searchParams.set('url', target);
    if (kind === 'mediafire') u.searchParams.set('download', 'false');
    const d = await fetch(u.toString(), { signal: AbortSignal.timeout(12000) })
      .then((r) => r.json())
      .catch(() => null);
    if (d) {
      return {
        injectedContext: `[Resultado do downloader (${kind}): ${JSON.stringify(d).slice(0, 3000)}]`,
      };
    }
  }

  return {};
}

async function callSingleAiModel(
  spec: BuiltinAiModelSpec,
  messages: NormalizedMessage[],
  systemInstruction: string,
  primaryImageUrl?: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (spec.kind === 'omega-vision') {
    try {
      const u = new URL(spec.endpoint);
      const compactPrompt = buildCompactTranscriptPrompt(messages);
      const fullMsg = `[Instruções do sistema: ${systemInstruction.slice(0, 500)}]\n\n${compactPrompt}`.slice(0, 3800);
      u.searchParams.set(spec.queryParam || 'message', fullMsg);
      if (primaryImageUrl) {
        u.searchParams.set('imageUrl', primaryImageUrl);
      }
      const r = await fetch(u.toString(), { signal: signal || AbortSignal.timeout(16000) });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        const t = extractObitoTechReply(d);
        if (t && !isBrokenAiResponse(t)) return t;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (spec.kind === 'omega-chat') {
    try {
      const u = new URL(spec.endpoint);
      const compactPrompt = buildCompactTranscriptPrompt(messages);
      if (spec.systemParam) {
        u.searchParams.set(spec.queryParam || 'message', compactPrompt.slice(0, 3400));
        u.searchParams.set(spec.systemParam, systemInstruction.slice(0, 700));
      } else {
        const fullPrompt = `[Instruções: ${systemInstruction.slice(0, 450)}]\n\n${compactPrompt}`.slice(0, 3600);
        u.searchParams.set(spec.queryParam || 'message', fullPrompt);
      }
      const r = await fetch(u.toString(), { signal: signal || AbortSignal.timeout(16000) });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        const t = extractObitoTechReply(d);
        if (t && !isBrokenAiResponse(t)) return t;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (spec.kind === 'duck-openai') {
    try {
      const resp = await fetch(spec.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: spec.model,
          messages: [
            { role: 'system', content: systemInstruction },
            ...messages.map((m) => ({
              role: m.role,
              content: m.enrichedContent,
            })),
          ],
        }),
        signal: signal || AbortSignal.timeout(8500),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        const text = extractObitoTechReply(data);
        if (text && !isBrokenAiResponse(text)) return text;
      }
    } catch {
      // fall through to GET alias if available
    }

    if (spec.fallbackGetEndpoint) {
      try {
        const u = new URL(spec.fallbackGetEndpoint);
        u.searchParams.set(
          spec.fallbackQueryParam || 'prompt',
          buildCompactTranscriptPrompt(messages)
        );
        u.searchParams.set('system', systemInstruction.slice(0, 900));
        const r = await fetch(u.toString(), { signal: signal || AbortSignal.timeout(8500) });
        if (r.ok) {
          const d = await r.json().catch(() => null);
          const t = extractObitoTechReply(d);
          if (t && !isBrokenAiResponse(t)) return t;
        }
      } catch {
        // fall through
      }
    }
    return null;
  }

  if (spec.kind === 'get-prompt') {
    try {
      const u = new URL(spec.endpoint);
      const paramName = spec.queryParam || 'q';
      const promptText = buildCompactTranscriptPrompt(messages);
      if (spec.systemParam) {
        u.searchParams.set(paramName, promptText);
        u.searchParams.set(spec.systemParam, systemInstruction.slice(0, 900));
      } else {
        u.searchParams.set(
          paramName,
          `[Instruções: ${systemInstruction.slice(0, 500)}]\n\n${promptText}`.slice(0, 3600)
        );
      }
      const r = await fetch(u.toString(), { signal: signal || AbortSignal.timeout(12000) });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        const t = extractObitoTechReply(d);
        if (t && !isBrokenAiResponse(t)) return t;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function runObitoTechChat(params: {
  modelId?: string;
  messages: NormalizedMessage[];
  systemInstruction: string;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; text: string; usedModelId: string; usedModelName: string }
  | { ok: false; error: string }
> {
  const primary = resolveBuiltinAiModel(params.modelId);
  const lastMsg = params.messages[params.messages.length - 1];

  // Check direct / natural-language tool & media skills first
  const skillResult = await maybeExecuteChatSkills(lastMsg, primary.id);
  if (skillResult.handledDirectly) {
    return {
      ok: true,
      text: skillResult.handledDirectly,
      usedModelId: primary.id,
      usedModelName: skillResult.sourceLabel || primary.name,
    };
  }

  // Run Real Vision Pipeline whenever user attached images!
  const visionEnriched = await enrichImagesWithRealVision(params.messages, params.signal);
  const baseMessages = visionEnriched.messages;
  const activeLast = baseMessages[baseMessages.length - 1];

  const effectiveMessages = skillResult.injectedContext
    ? [
        ...baseMessages.slice(0, -1),
        {
          ...activeLast,
          enrichedContent: `${activeLast.enrichedContent}\n\n${skillResult.injectedContext}`,
        },
      ]
    : baseMessages;

  // Build resilient silent failover chain prioritizing verified fast healthy endpoints
  const fallbackIds = [
    'omega-gpt-4o-mini',
    'omega-deepseek',
    'qwen3.8-27b',
    'gpt-oss-120b',
    'omega-claude',
    'omega-qwen3-80b',
    'gpt-oss-20b',
    'compound',
    'gpt-5.4-mini',
    'claude-haiku-5-5',
    'gpt-6-luna',
    'mistral-small-2603',
  ];

  const candidates: BuiltinAiModelSpec[] = [];
  if (primary.kind !== 'imagine' && primary.kind !== 'video') {
    candidates.push(primary);
  }
  for (const id of fallbackIds) {
    const spec = BUILTIN_AI_MODELS.find((m) => m.id === id);
    if (spec && !candidates.some((c) => c.id === spec.id)) {
      candidates.push(spec);
    }
  }

  for (const candidate of candidates) {
    if (params.signal?.aborted) break;
    const text = await callSingleAiModel(
      candidate,
      effectiveMessages,
      params.systemInstruction,
      visionEnriched.primaryImageUrl,
      params.signal
    );
    if (text && !isBrokenAiResponse(text)) {
      return {
        ok: true,
        text,
        usedModelId: candidate.id,
        usedModelName: candidate.name,
      };
    }
  }

  return {
    ok: false,
    error: 'Os provedores estão momentaneamente ocupados. Tente enviar novamente em instantes.',
  };
}

export async function transcribeWithWhisper(
  audioBase64: string,
  mimeType = 'audio/webm',
  model = BUILTIN_VOICE_CONFIG.sttModel
): Promise<{ ok: true; text: string; language?: string } | { ok: false; error: string }> {
  try {
    let cleanB64 = audioBase64.trim();
    const commaIdx = cleanB64.indexOf(',');
    if (cleanB64.startsWith('data:') && commaIdx !== -1) {
      cleanB64 = cleanB64.slice(commaIdx + 1);
    }
    const bytes = Uint8Array.from(atob(cleanB64), (c) => c.charCodeAt(0));
    if (!bytes.byteLength) {
      return { ok: false, error: 'Áudio vazio.' };
    }
    const cleanMime = mimeType.split(';')[0].trim().toLowerCase() || 'audio/webm';
    const ext =
      cleanMime.includes('wav')
        ? 'wav'
        : cleanMime.includes('mp4') || cleanMime.includes('m4a')
          ? 'm4a'
          : cleanMime.includes('ogg')
            ? 'ogg'
            : cleanMime.includes('mpeg') || cleanMime.includes('mp3')
              ? 'mp3'
              : 'webm';

    const fd = new FormData();
    fd.append('audio', new Blob([bytes], { type: cleanMime }), `voice.${ext}`);
    const u = new URL(BUILTIN_VOICE_CONFIG.sttEndpoint);
    u.searchParams.set('model', model || 'whisper-large-v3-turbo');

    const resp = await fetch(u.toString(), {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(25000),
    });
    const data = (await resp.json().catch(() => null)) as {
      status?: boolean;
      result?: { text?: string; language?: string };
      error?: string;
    } | null;

    const text = String(data?.result?.text || '').trim();
    if (!resp.ok || !text) {
      return {
        ok: false,
        error: data?.error || `Falha na transcrição Whisper (${resp.status}).`,
      };
    }
    return {
      ok: true,
      text,
      language: data?.result?.language,
    };
  } catch (err) {
    return {
      ok: false,
      error: `Erro ao transcrever áudio: ${String(err).slice(0, 180)}`,
    };
  }
}

async function fetchAudioAsBase64(url: string): Promise<{
  audioBase64: string;
  audioMimeType: string;
  audioUrl: string;
} | null> {
  const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!resp.ok) return null;
  const arr = await resp.arrayBuffer();
  if (!arr.byteLength) return null;
  const bytes = new Uint8Array(arr);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return {
    audioBase64: btoa(binary),
    audioMimeType: resp.headers.get('content-type') || 'audio/mpeg',
    audioUrl: url,
  };
}

export async function synthesizeWithObitoTechTts(
  text: string,
  voice = BUILTIN_VOICE_CONFIG.defaultVoice
): Promise<{ audioBase64: string; audioMimeType: string; audioUrl: string } | null> {
  if (!BUILTIN_VOICE_CONFIG.enabled || !text.trim()) return null;
  const cleanSpeech = text
    .replace(/```[\s\S]*?```/g, ' bloco de código ')
    .replace(/:::(?:audio|video|file)[\s\S]*?:::/g, ' ')
    .replace(/[`*_#>|\[\]]/g, ' ')
    .replace(/https?:\/\/\S+/g, ' link ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 480);
  if (!cleanSpeech) return null;

  const primaryVoice = LOID_VOICES.find((v) => v.id === voice) ?? LOID_VOICES[0];
  const voiceQueue = [
    primaryVoice,
    ...LOID_VOICES.filter((v) => v.id !== primaryVoice.id && (v.id === 'daniel' || v.id === 'pt')),
  ];

  for (const vSpec of voiceQueue) {
    try {
      if (vSpec.provider === 'omegatech-tts2') {
        const u = new URL(BUILTIN_VOICE_CONFIG.omegaTts2Endpoint);
        u.searchParams.set('text', cleanSpeech);
        u.searchParams.set('voice', vSpec.upstreamVoice);
        const r = await fetch(u.toString(), { signal: AbortSignal.timeout(11000) });
        if (!r.ok) continue;
        const d = (await r.json().catch(() => null)) as { success?: boolean; result?: string } | null;
        if (d?.success && d.result && /^https?:\/\//i.test(d.result)) {
          const audio = await fetchAudioAsBase64(d.result);
          if (audio) return audio;
        }
      } else {
        const ttsUrl = new URL(BUILTIN_VOICE_CONFIG.ttsEndpoint);
        ttsUrl.searchParams.set('text', cleanSpeech);
        ttsUrl.searchParams.set('voice', vSpec.upstreamVoice);
        const ttsResp = await fetch(ttsUrl.toString(), { signal: AbortSignal.timeout(11000) });
        if (!ttsResp.ok) continue;
        const ttsData = (await ttsResp.json().catch(() => null)) as {
          result?: { url?: string };
        } | null;
        const audioUrl = ttsData?.result?.url;
        if (audioUrl && /^https?:\/\//i.test(audioUrl)) {
          const audio = await fetchAudioAsBase64(audioUrl);
          if (audio) return audio;
        }
      }
    } catch {
      // silent fallback to next male/PT voice
    }
  }

  return null;
}

export async function executeObitoTechCatalogEndpoint(
  endpointPath: string,
  paramsInput: Record<string, string> = {},
  methodOverride?: string,
  sourceHint?: 'obitotech' | 'omegatech'
): Promise<{
  ok: boolean;
  status: number;
  url: string;
  contentType: string;
  data?: unknown;
  binaryBase64?: string;
  error?: string;
}> {
  const cleanPath = String(endpointPath || '').trim();
  if (!cleanPath.startsWith('/') || /\/(?:nsfw|porn)\b/i.test(cleanPath)) {
    return {
      ok: false,
      status: 400,
      url: '',
      contentType: 'application/json',
      error: 'Rota da API inválida ou não permitida.',
    };
  }

  const catalogMatch = UNIFIED_CATALOG_ITEMS.find(
    (e) => e.path === cleanPath && (!sourceHint || e.source === sourceHint)
  ) || UNIFIED_CATALOG_ITEMS.find((e) => e.path === cleanPath);

  const resolvedSource =
    sourceHint ||
    catalogMatch?.source ||
    (cleanPath.startsWith('/api/') && cleanPath !== '/api/search' ? 'omegatech' : 'obitotech');

  const baseUrl = resolvedSource === 'omegatech' ? OMEGATECH_BASE_URL : OBITOTECH_BASE_URL;
  const method = (methodOverride || catalogMatch?.method || 'GET').toUpperCase();

  let resolvedPath = cleanPath;
  const remainingQuery: Record<string, string> = {};
  for (const [k, rawVal] of Object.entries(paramsInput || {})) {
    const val = String(rawVal ?? '').trim();
    if (!val) continue;
    if (resolvedPath.includes(`:${k}`)) {
      resolvedPath = resolvedPath.replace(`:${k}`, encodeURIComponent(val));
    } else {
      remainingQuery[k] = val;
    }
  }

  if (catalogMatch) {
    for (const p of catalogMatch.params) {
      if (resolvedPath.includes(`:${p.n}`) && p.d) {
        resolvedPath = resolvedPath.replace(`:${p.n}`, encodeURIComponent(p.d));
      }
    }
  }

  const targetUrl = new URL(`${baseUrl}${resolvedPath}`);
  let fetchOpts: RequestInit = {
    method,
    signal: AbortSignal.timeout(25000),
  };

  if (method === 'POST' && cleanPath === '/v1/duck/chat/completions') {
    const bodyText = remainingQuery.body || '{}';
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch {
      parsedBody = {
        model: 'gpt-5.4-mini',
        messages: [{ role: 'user', content: bodyText }],
      };
    }
    fetchOpts = {
      ...fetchOpts,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsedBody),
    };
  } else if (method === 'POST' && resolvedSource === 'omegatech') {
    fetchOpts = {
      ...fetchOpts,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(remainingQuery),
    };
  } else {
    for (const [k, v] of Object.entries(remainingQuery)) {
      targetUrl.searchParams.set(k, v);
    }
  }

  try {
    const resp = await fetch(targetUrl.toString(), fetchOpts);
    const ct = resp.headers.get('content-type') || 'application/json';
    if (ct.startsWith('image/') || ct.startsWith('audio/')) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 8192) {
        bin += String.fromCharCode(...buf.subarray(i, i + 8192));
      }
      return {
        ok: resp.ok,
        status: resp.status,
        url: targetUrl.toString(),
        contentType: ct,
        binaryBase64: `data:${ct.split(';')[0]};base64,${btoa(bin)}`,
      };
    }
    const text = await resp.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // plain text
    }
    return {
      ok: resp.ok,
      status: resp.status,
      url: targetUrl.toString(),
      contentType: ct,
      data: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      url: targetUrl.toString(),
      contentType: 'application/json',
      error: `Falha ao chamar ${cleanPath}: ${String(err).slice(0, 200)}`,
    };
  }
}

export function buildOpenAIMessages(
  messages: NormalizedMessage[],
  systemInstruction: string
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  return [
    { role: 'system', content: systemInstruction },
    ...messages.map((m) => ({
      role: m.role,
      content: m.enrichedContent,
    })),
  ];
}

export function buildAnthropicMessages(
  messages: NormalizedMessage[]
): Array<{ role: 'user' | 'assistant'; content: string }> {
  return messages.map((m) => ({
    role: m.role,
    content: m.enrichedContent,
  }));
}
