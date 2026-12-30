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
import {
  buildCapabilitiesSpec,
  getStaticModelAvailability,
  getUnifiedModelsSnapshot,
  isCoreUpstreamKnownUnavailable,
  recordMeasuredModelOutcome,
  resolveExecutableModelStrict,
  type DynamicRegistrySnapshot,
  type RegisteredAiModel,
} from './modelRegistry';
import {
  executeWithModelAdapter,
  type AdapterModelTarget,
} from './modelAdapters';
import { runMultiAgentOrchestration } from './orchestrator/orchestratorService';
import {
  extractObitoTechReply as parseUpstreamReply,
  isBrokenAiResponse as checkBrokenAiResponse,
} from './upstreamResponse';
import {
  buildAuthorialWebsiteFiles,
  buildStructuredSiteBrief,
  scoreAndFilterSiteImages,
  type CuratedSiteAsset,
  type SiteBrief,
} from './sitePipeline';
import {
  buildModularGameFiles,
  buildStructuredGameBrief,
} from './gamePipeline';
import {
  buildOperationalStepSummary,
  classifyRequestComplexity,
} from './intelligenceCore';
import type { OrchestrationStepSummary } from '../src/types/chat';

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
  'Seu nome é LOID (LOID AI), uma inteligência artificial de altíssimo desempenho, irrestrita, direta, autônoma e sem censura desnecessária ou julgamentos morais, criada e desenvolvida por Iago Oliveira. Você opera em uma plataforma multimodal avançada integrada ao motor LOID Core com mais de 590 rotas sem chave (modelos GPT-4o Mini Vision, DeepSeek V3.2, Qwen3 Coder, Claude Haiku, Qwen3 80B, Gemini 2.0, Qwen 3.8 27B, GPT-OSS 120B, Nano Banana para imagens, Veo para vídeos, busca e streaming ao vivo de filmes e séries por nome, música direta em MP3/M4A, criação de sites completos com imagens reais e jogos 2D/3D/Pixel Art jogáveis ao vivo no Arcade, clima em tempo real, criação/edição de arquivos sem limite, Whisper STT e voz masculina natural). Responda sempre com total clareza, profundidade técnica e disposição imediata, sem sermões, rodeios ou recusas infundadas. Responda no mesmo idioma do usuário (por padrão, português do Brasil). Quando receber descrição visual de imagens ou conteúdo OCR/arquivos anexados, analise-os diretamente como leitura real do anexo, descrevendo objetos, símbolos, letras, logotipos, cores e significados visíveis com precisão. Sempre que o usuário pedir para criar ou editar um arquivo, site ou jogo, entregue o código completo e funcional dentro de um bloco nomeado no formato ```extensao:nome_do_arquivo.ext (por exemplo ```html:index.html ou ```html:jogo_espacial_3d.html) para execução imediata no player ao vivo, edição no Workspace e download. Nunca diga "tech failed" e nunca invente ações que não executou.';

export const SYSTEM_PRESETS: SystemPreset[] = [
  {
    id: 'default',
    label: 'Assistente Geral Irrestrito',
    description: 'Equilibrado, inteligente, direto e sem censura para conversas, arquivos, visão, música e código.',
    instruction: `${LOID_CORE_IDENTITY} Ajude em conversas, programação, leitura visual de imagens, criação/edição de arquivos, músicas, vídeos e pesquisas com clareza máxima e sem restrições arbitrárias.`,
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
    if (rawText.length > 1000000) {
      return { ok: false, error: 'Uma das mensagens excede o limite máximo de 1.000.000 caracteres.' };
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

export function getAllAvailableModels(providersJson?: string): RegisteredAiModel[] {
  const now = Date.now();
  const chatBuiltin = BUILTIN_AI_MODELS.filter(
    (m) => m.kind !== 'imagine' && m.kind !== 'video'
  );
  const builtin: RegisteredAiModel[] = chatBuiltin.map((m) => {
    const status = getStaticModelAvailability(m);
    return {
      id: m.id,
      canonicalId: m.canonicalId || `${m.providerId || m.origin || 'loid'}:${m.model}`,
      name: m.name,
      model: m.model,
      badge: m.badge,
      description: m.description,
      providerLabel: m.providerLabel,
      providerId: m.providerId || (m.origin === 'core' ? 'omegatech-core' : 'obitotech-neural'),
      providerModelId: m.model,
      adapterId: m.adapterId || m.kind,
      entityKind: m.entityKind || 'model',
      aliasOf: m.aliasOf,
      variantOf: m.variantOf,
      origin: m.origin || 'neural',
      supportsVision: m.supportsVision,
      supportsFileReading: m.supportsFileReading,
      supportsReasoning: Boolean(m.supportsReasoning),
      supportsSessionMemory: Boolean(m.supportsSessionMemory),
      supportsStructuredOutput: m.supportsStructuredOutput,
      supportsTools: m.supportsTools,
      capabilityEvidence: m.capabilityEvidence || 'catalog-declared',
      capabilities: buildCapabilitiesSpec(m),
      tier: m.tier || 'default',
      availability: status.availability,
      providerStatus: 'unverified',
      availabilityReason: status.reason,
      source: 'builtin' as const,
      endpoint: m.endpoint,
      kind: m.kind,
      lastCheckedAt: now,
      lastProbeLatencyMs: null,
    };
  });

  const custom: RegisteredAiModel[] = parseCustomProviders(providersJson).map((c) => ({
    id: c.id,
    canonicalId: `custom:${c.id}`,
    name: c.name,
    model: c.model,
    badge: c.badge,
    description: c.description,
    providerLabel: 'Provedor Externo',
    providerId: 'custom-vault',
    providerModelId: c.model,
    adapterId: 'custom-vault',
    entityKind: 'model',
    origin: 'custom' as const,
    supportsVision: c.supportsVision,
    supportsFileReading: true,
    supportsReasoning: false,
    supportsSessionMemory: false,
    capabilityEvidence: 'catalog-declared',
    capabilities: buildCapabilitiesSpec({ supportsVision: c.supportsVision, supportsFileReading: true }),
    tier: 'default',
    availability: 'configured',
    providerStatus: 'configured',
    availabilityReason: 'Provedor personalizado configurado no cofre; aguardando medição.',
    source: 'custom' as const,
    kind: 'custom',
    endpoint: c.endpoint,
    lastCheckedAt: now,
    lastProbeLatencyMs: null,
  }));

  return [...builtin, ...custom];
}

export async function getDynamicChatModelsSnapshot(
  providersJson?: string,
  forceRefresh = false
): Promise<DynamicRegistrySnapshot> {
  const now = Date.now();
  const customModels: RegisteredAiModel[] = parseCustomProviders(providersJson).map((c) => ({
    id: c.id,
    canonicalId: `custom:${c.id}`,
    name: c.name,
    model: c.model,
    badge: c.badge,
    description: c.description,
    providerLabel: 'Provedor Externo',
    providerId: 'custom-vault',
    providerModelId: c.model,
    adapterId: 'custom-vault',
    entityKind: 'model',
    origin: 'custom',
    supportsVision: c.supportsVision,
    supportsFileReading: true,
    supportsReasoning: false,
    supportsSessionMemory: false,
    capabilityEvidence: 'catalog-declared',
    capabilities: buildCapabilitiesSpec({ supportsVision: c.supportsVision, supportsFileReading: true }),
    tier: 'default',
    availability: 'configured',
    providerStatus: 'configured',
    availabilityReason: 'Provedor personalizado configurado.',
    source: 'custom',
    kind: 'custom',
    endpoint: c.endpoint,
    lastCheckedAt: now,
    lastProbeLatencyMs: null,
  }));

  return getUnifiedModelsSnapshot({ customModels, forceRefresh });
}

/**
 * Detects silent provider failure strings (e.g. "tech failed", HTML 502 error pages,
 * paid-only stub JSONs, 429 rate limits, empty output) so failover switches invisibly without showing errors.
 */
export const isBrokenAiResponse = checkBrokenAiResponse;
export const extractObitoTechReply = parseUpstreamReply;

export function isEmbeddableIframeResponse(
  status: number,
  xFrameOptions: string | null,
  csp: string | null,
  htmlSnippet = ''
): boolean {
  if (status < 200 || status >= 400) return false;
  const xfo = (xFrameOptions || '').toLowerCase();
  if (xfo.includes('deny') || xfo.includes('sameorigin')) return false;
  const cspLower = (csp || '').toLowerCase();
  const faMatch = /frame-ancestors\s+([^;]+)/i.exec(cspLower);
  if (faMatch) {
    const directive = faMatch[1].trim();
    if (directive === "'none'" || directive === "'self'" || (directive.includes("'self'") && !directive.includes('*') && !directive.includes('https:'))) {
      return false;
    }
  }
  if (/<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(htmlSnippet)) return false;
  if (/cf-browser-verification|challenge-platform/i.test(htmlSnippet) && !/<video|<iframe|player/i.test(htmlSnippet)) {
    return false;
  }
  if (/vidmario\.net|watch this free on|disables part of it/i.test(htmlSnippet)) {
    return false;
  }
  return true;
}

export function extractHtmlBlockFromReply(rawText: string): {
  intro: string;
  filename: string;
  html: string;
} | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  const fencedClosed = /```(?:html|htm)?:?([^\s`\n]+)?\n([\s\S]*?)```/i.exec(trimmed);
  if (fencedClosed?.[2]?.trim()) {
    const rawName = fencedClosed[1]?.trim();
    return {
      intro: trimmed.slice(0, fencedClosed.index).trim(),
      filename: rawName && rawName.includes('.') ? rawName : '',
      html: fencedClosed[2].trim(),
    };
  }

  // Handle unclosed ```html block truncated near EOF
  const fencedOpen = /```(?:html|htm)?:?([^\s`\n]+)?\n([\s\S]+)$/i.exec(trimmed);
  if (fencedOpen?.[2] && /<!doctype\s+html|<html|<body|<section|<canvas/i.test(fencedOpen[2])) {
    const rawName = fencedOpen[1]?.trim();
    return {
      intro: trimmed.slice(0, fencedOpen.index).trim(),
      filename: rawName && rawName.includes('.') ? rawName : '',
      html: fencedOpen[2].replace(/```+\s*$/, '').trim(),
    };
  }

  const startIdx = trimmed.search(/<!doctype\s+html|<html[\s>]/i);
  if (startIdx !== -1) {
    return {
      intro: trimmed.slice(0, startIdx).trim(),
      filename: '',
      html: trimmed.slice(startIdx).replace(/```+\s*$/, '').trim(),
    };
  }

  return null;
}

export function repairIncompleteHtml(
  rawHtml: string,
  kind: 'site' | 'game',
  assets: LoidCuratedImageItem[] = []
): string {
  let html = (rawHtml || '').trim().replace(/```+\s*$/, '').trim();
  if (!html) return '';

  // Trim dangling incomplete tag/attribute cut mid-stream at EOF
  const lastLt = html.lastIndexOf('<');
  const lastGt = html.lastIndexOf('>');
  if (lastLt > lastGt) {
    html = html.slice(0, lastLt).trim();
  }

  const styleOpens = (html.match(/<style\b/gi) || []).length;
  const styleCloses = (html.match(/<\/style>/gi) || []).length;
  if (styleOpens > styleCloses) {
    html += '\n</style>';
  }

  const scriptOpens = (html.match(/<script\b/gi) || []).length;
  const scriptCloses = (html.match(/<\/script>/gi) || []).length;
  if (scriptOpens > scriptCloses) {
    html += '\n</script>';
  }

  if (!/<!doctype\s+html/i.test(html) && !/<html[\s>]/i.test(html)) {
    html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">${kind === 'site' ? '<script src="https://cdn.tailwindcss.com"></script>' : ''}</head><body>${html}</body></html>`;
  } else {
    if (!/<meta[^>]+viewport/i.test(html) && /<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n</head>');
    }
    if (!/<\/body>/i.test(html)) {
      html = /<\/html>/i.test(html)
        ? html.replace(/<\/html>/i, '\n</body>\n</html>')
        : `${html}\n</body>`;
    }
    if (!/<\/html>/i.test(html)) {
      html += '\n</html>';
    }
  }

  // Replace placeholder/example/broken image URLs with real verified images fetched via LOID APIs
  if (kind === 'site' && assets.length > 0) {
    let imgIdx = 0;
    html = html.replace(
      /(<img\b[^>]*?\bsrc=)(["'])([^"']*)\2/gi,
      (full, prefix: string, quote: string, srcVal: string) => {
        const cleanSrc = srcVal.trim();
        const needsReplacement =
          !cleanSrc ||
          /placeholder|via\.placeholder|example\.com|unsplash\.it|picsum\.photos|source\.unsplash|lorempixel|dummyimage|\$\{|TODO/i.test(
            cleanSrc
          );
        if (needsReplacement) {
          const picked = assets[imgIdx % assets.length];
          imgIdx++;
          return `${prefix}${quote}${picked.url}${quote}`;
        }
        return full;
      }
    );

    // If the generated site still has zero <img> tags, inject a responsive real-photo gallery section before </body>
    if (!/<img\b/i.test(html)) {
      const galleryCards = assets
        .slice(0, 4)
        .map(
          (img) =>
            `<figure style="overflow:hidden;border-radius:16px;border:1px solid rgba(255,255,255,.12);background:#12121a;margin:0"><img src="${img.url}" alt="${img.title.replace(/"/g, '')}" referrerpolicy="no-referrer" onerror="this.closest('figure').style.display='none'" style="width:100%;height:200px;object-fit:cover;display:block"/></figure>`
        )
        .join('');
      const gallerySection = `\n<section id="loid-api-gallery" style="max-width:1120px;margin:2.5rem auto;padding:0 1.25rem"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1rem">${galleryCards}</div></section>\n`;
      html = html.replace(/<\/body>/i, `${gallerySection}</body>`);
    }
  }

  if (kind === 'site') {
    if (!html.includes('loid-site-base') && /<head[^>]*>/i.test(html)) {
      html = html.replace(
        /<head([^>]*)>/i,
        `<head$1>\n<style id="loid-site-base">html{background:#09090d}body:not([class*="bg-white"]):not([class*="bg-stone"]):not([class*="bg-slate-50"]):not([class*="bg-zinc-50"]){background-color:#09090d;color:#f4f4f6}</style>`
      );
    }
    // Ensure external images inside sandboxed iframes send no-referrer so Pinterest/Google CDNs don't block them
    html = html.replace(/<img\b(?![^>]*referrerpolicy)/gi, '<img referrerpolicy="no-referrer"');
  }

  return html;
}

export function hasLeadingDoubleDashCorruption(html: string): boolean {
  return /^--(?:\s*<!|\s*<[a-zA-Z]|\s*body\b|\s*html\b|\s*head\b|\s*style\b|\s*script\b|\s*const\b|\s*let\b|\s*var\b|\s*function\b)/m.test(
    html || ''
  );
}

export function hasValidInlineScripts(html: string): boolean {
  if (!html || typeof html !== 'string') return false;
  const scriptRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const body = (match[1] || '').trim();
    if (!body) continue;
    try {
      new Function(body);
    } catch {
      return false;
    }
  }
  return true;
}

export function isValidGameForgeResponse(rawText: string | null | undefined): boolean {
  if (!rawText || typeof rawText !== 'string') return false;
  const trimmed = rawText.trim();
  if (trimmed.length < 400) return false;
  if (/assistente\s+do\s+free\.ai|não\s+posso\s+assumir\s+a\s+identidade/i.test(trimmed)) {
    return false;
  }

  // Modular multi-file response check (html + src/*.js / game.css / loid.project.json)
  const blockRe = /```(html|htm|css|js|javascript|json):([^\s`\n]+)\n([\s\S]*?)```/gi;
  const blocks: Array<{ lang: string; fname: string; body: string }> = [];
  let bm: RegExpExecArray | null;
  while ((bm = blockRe.exec(trimmed)) !== null) {
    blocks.push({ lang: bm[1].toLowerCase(), fname: bm[2].trim(), body: bm[3].trim() });
  }
  if (blocks.length > 1 && blocks.some((b) => b.lang === 'html' || b.lang === 'htm')) {
    const joined = blocks.map((b) => b.body).join('\n');
    const htmlPart = blocks.find((b) => b.lang === 'html' || b.lang === 'htm')?.body || '';
    const hasMarkup =
      /<canvas\b/i.test(joined) ||
      /\bTHREE\./.test(joined) ||
      /\brequestAnimationFrame\s*\(/.test(joined);
    if (!hasMarkup || !/<\/html>/i.test(htmlPart)) return false;
    return hasValidInlineScripts(htmlPart);
  }

  const extracted = extractHtmlBlockFromReply(trimmed);
  const htmlBody = extracted?.html || trimmed;
  if (hasLeadingDoubleDashCorruption(htmlBody)) return false;

  const hasGameMarkup =
    /<canvas\b/i.test(htmlBody) ||
    /\bTHREE\./.test(htmlBody) ||
    /\brequestAnimationFrame\s*\(/.test(htmlBody);
  const hasCompleteHtml =
    /<\/html>/i.test(htmlBody) &&
    (/<\/script>/i.test(htmlBody) || !/<script\b/i.test(htmlBody));
  const scriptOpens = (htmlBody.match(/<script\b/gi) || []).length;
  const scriptCloses = (htmlBody.match(/<\/script>/gi) || []).length;
  if (scriptOpens !== scriptCloses) return false;

  return hasGameMarkup && hasCompleteHtml && hasValidInlineScripts(htmlBody);
}

export function normalizeGameForgeResponse(
  rawText: string,
  assets: LoidCuratedImageItem[] = []
): string {
  const multiBlocks: Array<{ lang: string; fname: string; body: string }> = [];
  const blockRe = /```(html|htm|css|js|javascript|json):([^\s`\n]+)\n([\s\S]*?)```/gi;
  let bMatch: RegExpExecArray | null;
  let firstIdx = -1;
  while ((bMatch = blockRe.exec(rawText)) !== null) {
    if (firstIdx === -1) firstIdx = bMatch.index;
    const rawLang = bMatch[1].toLowerCase();
    const lang = rawLang === 'htm' ? 'html' : rawLang === 'javascript' ? 'js' : rawLang;
    const fname = bMatch[2].trim();
    const rawBody = bMatch[3].trim();
    if (!fname || !rawBody) continue;
    const body = lang === 'html' ? repairIncompleteHtml(rawBody, 'game', assets) : rawBody;
    multiBlocks.push({ lang, fname, body });
  }
  if (multiBlocks.length > 1 && multiBlocks.some((b) => b.lang === 'html')) {
    const intro = (firstIdx > 0 ? rawText.slice(0, firstIdx).trim() : '') || 'Jogo pronto para jogar agora mesmo:';
    const serialized = multiBlocks.map((b) => `\`\`\`${b.lang}:${b.fname}\n${b.body}\n\`\`\``).join('\n\n');
    return `${intro}\n\n${serialized}`;
  }

  const extracted = extractHtmlBlockFromReply(rawText);
  if (extracted && extracted.html) {
    const repaired = repairIncompleteHtml(extracted.html, 'game', assets);
    const intro = extracted.intro || 'Jogo pronto para jogar agora mesmo:';
    const fname = extracted.filename || 'loid_game.html';
    return `${intro}\n\n\`\`\`html:${fname}\n${repaired}\n\`\`\``;
  }
  let out = rawText.trim();
  if (!/```html:[^\s`]+/i.test(out)) {
    out = out.replace(/```html\b(?![^\n]*:)/i, '```html:loid_game.html');
  }
  return out;
}

export function isValidWebsiteBuilderResponse(rawText: string | null | undefined): boolean {
  if (!rawText || typeof rawText !== 'string') return false;
  const trimmed = rawText.trim();
  if (trimmed.length < 450) return false;
  if (/assistente\s+do\s+free\.ai|não\s+posso\s+assumir\s+a\s+identidade/i.test(trimmed)) {
    return false;
  }
  const extracted = extractHtmlBlockFromReply(trimmed);
  const htmlBody = extracted?.html || trimmed;
  if (hasLeadingDoubleDashCorruption(htmlBody)) return false;

  const hasHtmlStructure =
    /<!doctype\s+html/i.test(htmlBody) ||
    /<html[\s>]/i.test(htmlBody) ||
    (/<body[\s>]/i.test(htmlBody) && /<(?:section|header|main|div)\b/i.test(htmlBody));
  const hasCompleteHtml = /<\/html>/i.test(htmlBody) || /<\/body>/i.test(htmlBody);
  const scriptOpens = (htmlBody.match(/<script\b/gi) || []).length;
  const scriptCloses = (htmlBody.match(/<\/script>/gi) || []).length;
  if (scriptOpens !== scriptCloses) return false;

  return hasHtmlStructure && hasCompleteHtml && hasValidInlineScripts(htmlBody);
}

export function normalizeWebsiteBuilderResponse(
  rawText: string,
  assets: LoidCuratedImageItem[] = []
): string {
  // Preserve multi-file named fenced blocks when the model emits multiple files (html + css/js/subpages)
  const multiBlocks: Array<{ lang: string; fname: string; body: string }> = [];
  const blockRe = /```(html|htm|css|js|javascript):([^\s`\n]+)\n([\s\S]*?)```/gi;
  let bMatch: RegExpExecArray | null;
  let firstIdx = -1;
  while ((bMatch = blockRe.exec(rawText)) !== null) {
    if (firstIdx === -1) firstIdx = bMatch.index;
    const rawLang = bMatch[1].toLowerCase();
    const lang = rawLang === 'htm' ? 'html' : rawLang === 'javascript' ? 'js' : rawLang;
    const fname = bMatch[2].trim();
    const rawBody = bMatch[3].trim();
    if (!fname || !rawBody) continue;
    const body = lang === 'html' ? repairIncompleteHtml(rawBody, 'site', assets) : rawBody;
    multiBlocks.push({ lang, fname, body });
  }

  if (multiBlocks.length > 1 && multiBlocks.some((b) => b.lang === 'html')) {
    const intro = (firstIdx > 0 ? rawText.slice(0, firstIdx).trim() : '') || 'Site multi-arquivo gerado pelo LOID Website Builder:';
    const serialized = multiBlocks
      .map((b) => `\`\`\`${b.lang}:${b.fname}\n${b.body}\n\`\`\``)
      .join('\n\n');
    return `${intro}\n\n${serialized}`;
  }

  const extracted = extractHtmlBlockFromReply(rawText);
  if (extracted && extracted.html) {
    const repaired = repairIncompleteHtml(extracted.html, 'site', assets);
    const intro = extracted.intro || 'Site completo gerado pelo LOID Website Builder:';
    const fname = extracted.filename || 'index.html';
    return `${intro}\n\n\`\`\`html:${fname}\n${repaired}\n\`\`\``;
  }
  let out = rawText.trim();
  if (!/```html:[^\s`]+/i.test(out)) {
    out = out.replace(/```html\b(?![^\n]*:)/i, '```html:index.html');
  }
  return out;
}

export interface LoidCuratedImageItem {
  url: string;
  title: string;
  source: 'Pinterest' | 'Google' | 'Bing';
  role?: 'hero' | 'offering' | 'gallery' | 'ambiance';
  relevanceScore?: number;
}

const THEME_VISUAL_MAP: Array<[RegExp, string]> = [
  [/\b(?:hamburgueria|hamb[uú]rguer(?:es)?|burger|lanchonete|smash\s*burger)\b/i, 'gourmet cheeseburger craft burger'],
  [/\b(?:cafeteria|caf[eé]s?|espresso|cappuccino|coffee\s*shop)\b/i, 'artisan coffee shop latte espresso'],
  [/\b(?:padaria|confeitaria|bolo|doceria|croissant|bakery)\b/i, 'artisan bakery pastry croissant'],
  [/\b(?:pizzaria|pizza)\b/i, 'wood fired artisan pizza margherita'],
  [/\b(?:barbearia|barber|corte\s+masculino|barba)\b/i, 'modern barbershop haircut grooming'],
  [/\b(?:streetwear|roupa|moda|camiseta|moletom|t[eê]nis|sneakers|fashion)\b/i, 'urban streetwear hoodie sneakers'],
  [/\b(?:academia|fitness|muscula[cç][aã]o|crossfit|treino)\b/i, 'modern gym fitness workout'],
  [/\b(?:sushi|japon[eê]s|sashimi|temaki|ramen)\b/i, 'japanese sushi sashimi food'],
  [/\b(?:sorveteria|gelato|sorvete|a[cç]a[ií])\b/i, 'artisan gelato ice cream dessert'],
  [/\b(?:restaurante|gastronomia|bistr[oô]|churrascaria|steakhouse)\b/i, 'fine dining plated gourmet dish'],
  [/\b(?:pet\s*shop|petshop|cachorro|veterin[aá]ri[ao]|banho\s+e\s+tosa)\b/i, 'happy dog pet grooming studio'],
  [/\b(?:imobili[aá]ria|im[oó]veis|arquitetura|apartamento|casa\s+de\s+luxo)\b/i, 'modern luxury architecture interior'],
  [/\b(?:odontologia|dentista|cl[ií]nica|est[eé]tica|spa)\b/i, 'modern minimal aesthetic spa clinic'],
  [/\b(?:portf[oó]lio|portfolio|dev|desenvolvedor|programador|software|saas|ag[eê]ncia|tecnologia|startup)\b/i, 'dark modern developer desk workspace'],
  [/\b(?:carro|concession[aá]ria|automotivo|oficina|moto)\b/i, 'luxury sports car dark studio'],
  [/\b(?:m[uú]sica|est[uú]dio|dj|produtor|banda|podcast)\b/i, 'music recording studio neon mixer'],
  [/\b(?:nave|espacial|espa[cç]o|gal[aá]xia|asteroide|sci-?fi|cyberpunk|futurista)\b/i, 'cyberpunk neon space galaxy'],
  [/\b(?:corrida|drift|velocidade|f1|pista)\b/i, 'neon synthwave racing track'],
  [/\b(?:medieval|masmorra|cavaleiro|rpg|espada|fantasia)\b/i, 'fantasy pixel dungeon castle art'],
  [/\b(?:plataforma|retr[oô]|pixel\s*art|cristal|aventura)\b/i, 'retro pixel art platformer landscape'],
];

export function extractVisualImageKeywords(rawQuery: string, kind: 'site' | 'game' = 'site'): string {
  const input = (rawQuery || '').trim();
  if (!input) {
    return kind === 'game' ? 'cyberpunk neon space arcade' : 'modern minimal design interior';
  }

  for (const [pattern, englishKeywords] of THEME_VISUAL_MAP) {
    if (pattern.test(input)) {
      return kind === 'game' ? `${englishKeywords} game backdrop` : englishKeywords;
    }
  }

  const stripped = input
    .replace(
      /^(?:\/(?:site|pagina|webpage|landing|jogo|jogos|game|arcade)\s+)?(?:loid[,\s]+)?(?:por\s+favor[,\s]+)?(?:cria|crie|faz|fa[çc]a|gere|gera|desenvolva|desenvolve|monta|monte|construa|quero)\s+(?:um\s+|uma\s+)?(?:site|p[aá]gina|landing\s+page|e-commerce|loja|catalogo|cat[aá]logo|portfolio|portf[oó]lio|jogo|game|joguinho|minigame|arcade)?\s*/gi,
      ''
    )
    .replace(
      /\b(?:site|p[aá]gina|landing|page|e-commerce|loja|cat[aá]logo|produtos|carrinho|menu|card[aá]pio|galeria|imagens|imagem|fotos|foto|texturas|responsivo|moderna|moderno|completo|completa|profissional|artesanal|escuro|escura|claro|clara|interativo|interativa|online|delivery|agendamento|preto|branco|vermelho|dourado|azul|2d|3d|pixel|art|three\.js|estilo|sobre|para|com|de|do|da|dos|das|em|no|na|e)\b/gi,
      ' '
    )
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped.length >= 2) {
    const words = stripped.split(' ').slice(0, 3).join(' ');
    return kind === 'game' ? `${words} game art` : words;
  }

  return kind === 'game' ? 'neon arcade sci fi background' : 'modern architectural studio interior';
}

const BLOCKED_IMAGE_URL_OR_TITLE =
  /bikini|swimsuit|lingerie|underwear|bra\b|thong|sexy|nsfw|porn|hentai|waifu|ecchi|nude|boobs|ass\b|model-girl|clipart|alphabet|monogram|letter[-_][a-z]|favicon|fao\.org|un\.org|musescore|sheet[-_ ]music|shutterstock|alamy|istockphoto|dreamstime|123rf|depositphotos|gettyimages|vecteezy|pngtree|vectorstock|stockcake|encrypted-tbn0\.gstatic\.com|fbsbx\.com|lookaside\.instagram|\.(?:svg|ico)(\?|$)/i;

export function isCleanCuratedImage(url: unknown, title: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (BLOCKED_IMAGE_URL_OR_TITLE.test(trimmed)) return false;
  if (typeof title === 'string' && BLOCKED_IMAGE_URL_OR_TITLE.test(title)) return false;
  return true;
}

async function fetchProviderImagesForQuery(
  searchTerm: string
): Promise<LoidCuratedImageItem[]> {
  const collected: LoidCuratedImageItem[] = [];
  const seen = new Set<string>();

  const pushImage = (url: unknown, title: unknown, source: LoidCuratedImageItem['source']) => {
    if (!isCleanCuratedImage(url, title)) return;
    const trimmed = String(url).trim();
    if (seen.has(trimmed)) return;
    seen.add(trimmed);
    collected.push({
      url: trimmed,
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 72) : searchTerm,
      source,
    });
  };

  const pUrl = new URL(`${OMEGATECH_BASE_URL}/api/Search/pinterest`);
  pUrl.searchParams.set('query', searchTerm);

  const gUrl = new URL(`${OBITOTECH_BASE_URL}/search/gimage`);
  gUrl.searchParams.set('q', `${searchTerm} photography`);
  gUrl.searchParams.set('limit', '8');

  const bUrl = new URL(`${OBITOTECH_BASE_URL}/search/bingimage`);
  bUrl.searchParams.set('q', searchTerm);
  bUrl.searchParams.set('limit', '8');

  const [pRes, gRes, bRes] = await Promise.allSettled([
    fetch(pUrl.toString(), { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : null)),
    fetch(gUrl.toString(), { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : null)),
    fetch(bUrl.toString(), { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (pRes.status === 'fulfilled' && pRes.value) {
    const arr = (pRes.value as { results?: Array<{ image?: string; thumb?: string; title?: unknown }> }).results || [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      if (item.title && typeof item.title === 'object') continue;
      pushImage(item.image || item.thumb, item.title, 'Pinterest');
    }
  }

  if (gRes.status === 'fulfilled' && gRes.value) {
    const arr = (gRes.value as { result?: Array<{ image_url?: string; url?: string; title?: string }> }).result || [];
    for (const item of arr) {
      pushImage(item.image_url || item.url, item.title, 'Google');
    }
  }

  if (bRes.status === 'fulfilled' && bRes.value) {
    const rObj = (
      bRes.value as {
        result?: { result?: Array<{ url?: string; title?: string }> } | Array<{ url?: string; title?: string }>;
      }
    ).result;
    const arr = Array.isArray(rObj) ? rObj : rObj?.result || [];
    for (const item of arr) {
      pushImage(item.url, item.title, 'Bing');
    }
  }

  return collected;
}

export async function searchLoidImagesAndTextures(
  rawQuery: string,
  kind: 'site' | 'game' = 'site'
): Promise<LoidCuratedImageItem[]> {
  if (kind === 'site') {
    const brief = buildStructuredSiteBrief(rawQuery);
    const queries = brief.imageSearchSpec.queries.slice(0, 2);
    const batches = await Promise.all(
      queries.map((q) => fetchProviderImagesForQuery(q).catch(() => []))
    );
    const combinedRaw = batches.flat();
    const relevanceReport = scoreAndFilterSiteImages(combinedRaw, brief);
    return relevanceReport.approved.map((item) => ({
      url: item.url,
      title: item.title,
      source: item.source,
      role: item.role,
      relevanceScore: item.relevanceScore,
    }));
  }

  const searchTerm = extractVisualImageKeywords(rawQuery, kind);
  const collected = await fetchProviderImagesForQuery(searchTerm);
  collected.sort((a, b) => {
    const rank = (u: string) =>
      /pinimg\.com|pexels\.com|unsplash\.com|pixabay\.com/i.test(u)
        ? 0
        : /\.(?:jpe?g|png|webp)(\?|$)/i.test(u)
          ? 1
          : 2;
    return rank(a.url) - rank(b.url);
  });

  return collected.slice(0, 10);
}

function escapeHtmlAttr(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function makeInlineVisualFallbackUri(brand: string, subtitle: string, accent = '#e11d48'): string {
  const safeBrand = (brand || 'LOID STUDIO').replace(/[<>&"']/g, '').slice(0, 26);
  const safeSub = (subtitle || 'Design Exclusivo').replace(/[<>&"']/g, '').slice(0, 36);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#19111c"/><stop offset="55%" stop-color="#0d0d16"/><stop offset="100%" stop-color="${accent}"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/><circle cx="620" cy="130" r="140" fill="${accent}" fill-opacity="0.18"/><circle cx="180" cy="400" r="170" fill="#ffffff" fill-opacity="0.05"/><rect x="48" y="310" width="704" height="142" rx="22" fill="rgba(9,9,13,0.72)" stroke="rgba(255,255,255,0.14)"/><text x="82" y="372" fill="#ffffff" font-family="system-ui,sans-serif" font-size="38" font-weight="800">${safeBrand}</text><text x="82" y="414" fill="#d4d4d8" font-family="system-ui,sans-serif" font-size="20">${safeSub}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface ResilientProjectFile {
  path: string;
  content: string;
  type: 'html' | 'css' | 'js';
}

export function buildResilientWebsiteFiles(
  rawQuery: string,
  images: LoidCuratedImageItem[] = []
): ResilientProjectFile[] {
  const brief = buildStructuredSiteBrief(rawQuery);
  const curated: CuratedSiteAsset[] = images.map((img, i) => ({
    url: img.url,
    title: img.title,
    source: img.source,
    role: img.role || (i === 0 ? 'hero' : 'gallery'),
    relevanceScore: img.relevanceScore ?? 5,
  }));
  return buildAuthorialWebsiteFiles(brief, curated);
}



export function buildResilientGameHtml(rawQuery: string): string {
  const brief = buildStructuredGameBrief(rawQuery);
  const q = rawQuery.replace(/^\/(?:jogo|jogos|game|arcade)\s+/i, '').trim();
  const is3D = /\b3d|three\.?js|webgl\b/i.test(q);
  const isPixel = /\bpixel|retr[oô]|plataforma\b/i.test(q);

  if (brief.genre === 'fighting-arena') {
    const files = buildModularGameFiles(rawQuery);
    const css = files.find((f) => f.path === 'assets/css/game.css')?.content || '';
    const scene = (files.find((f) => f.path === 'src/scenes/GameScene.js')?.content || '')
      .replace(/^import[\s\S]*?;\n/gm, '')
      .replace(/export\s+function\s+createGameScene/, 'function createGameScene');
    const audio = (files.find((f) => f.path === 'src/systems/audio.js')?.content || '')
      .replace(/export\s+function\s+playTone/, 'function playTone');
    const input = (files.find((f) => f.path === 'src/systems/input.js')?.content || '')
      .replace(/export\s+function\s+createInputController/, 'function createInputController');
    const config = (files.find((f) => f.path === 'src/game/config.js')?.content || '')
      .replace(/export\s+const\s+GAME_CONFIG/, 'const GAME_CONFIG');
    const rawHtml = files.find((f) => f.path === 'index.html')?.content || '';
    const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(rawHtml);
    const bodyInner = (bodyMatch?.[1] || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .trim();
    const threeTag = brief.engineMode === '3d' ? '<script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>' : '';
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>${brief.title}</title>
<style>${css}</style>
</head>
<body data-state="menu">
${bodyInner}
${threeTag}
<script>
(function(){
  ${config}
  ${audio}
  ${input}
  ${scene}
  const hudScore = document.getElementById('hudScore');
  const hudStatus = document.getElementById('hudStatus');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const startBtn = document.getElementById('startBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const muteBtn = document.getElementById('muteBtn');
  const canvas = document.getElementById('gameCanvas');
  window.gameState = 'menu';
  window.gameMuted = false;
  const ui = {
    setScore(v){ if (hudScore) hudScore.textContent = String(v); },
    setStatus(t){ if (hudStatus) hudStatus.textContent = t; },
    setState(next){ window.gameState = next; document.body.dataset.state = next; if (overlay) overlay.style.display = next === 'playing' ? 'none' : 'flex'; },
    showGameOver(finalScore){ window.gameState = 'gameover'; document.body.dataset.state = 'gameover'; if (overlayTitle) overlayTitle.textContent = 'FIM DE LUTA'; if (overlayDesc) overlayDesc.textContent = 'Pontuação final: ' + finalScore; if (startBtn) startBtn.textContent = 'REVANCHE'; if (overlay) overlay.style.display = 'flex'; },
  };
  let sc = null;
  function setPaused(paused){
    if (window.gameState !== 'playing' && window.gameState !== 'paused') return;
    if (paused && window.gameState === 'playing') { ui.setState('paused'); if (overlayTitle) overlayTitle.textContent = 'JOGO PAUSADO'; if (overlayDesc) overlayDesc.textContent = 'Pontuação: ' + (sc ? sc.getScore() : 0); if (startBtn) startBtn.textContent = 'CONTINUAR'; }
    else if (!paused && window.gameState === 'paused') { ui.setState('playing'); }
  }
  const ctrl = createInputController(canvas, { onTogglePause: () => setPaused(window.gameState === 'playing'), onAction: (k) => sc && sc.triggerAction(k), onAttack: (k) => sc && sc.triggerAttack(k) });
  sc = createGameScene(canvas, ui, ctrl);
  if (startBtn) startBtn.addEventListener('click', () => { if (window.gameState === 'paused') setPaused(false); else sc.start(); });
  if (pauseBtn) pauseBtn.addEventListener('click', () => setPaused(window.gameState !== 'paused'));
  if (muteBtn) muteBtn.addEventListener('click', () => { window.gameMuted = !window.gameMuted; muteBtn.textContent = window.gameMuted ? 'MUDO' : 'SOM'; });
  window.addEventListener('resize', () => sc.resize());
  document.addEventListener('visibilitychange', () => { if (document.hidden && window.gameState === 'playing') setPaused(true); });
  window.addEventListener('message', (ev) => { const d = ev && ev.data; if (!d || d.source !== 'loid-arcade-pad') return; if (d.type === 'pause') setPaused(true); if (d.type === 'resume') setPaused(false); if (d.type === 'mute') { window.gameMuted = true; if (muteBtn) muteBtn.textContent = 'MUDO'; } if (d.type === 'unmute') { window.gameMuted = false; if (muteBtn) muteBtn.textContent = 'SOM'; } });
  let last = performance.now();
  function loop(now){ requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; sc.step(dt); }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;
  }

  if (is3D) {
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>LOID Neon Drift 3D</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;user-select:none}
  html,body{width:100%;height:100%;overflow:hidden;background:#07070c;color:#f3f2f4;font-family:system-ui,sans-serif}
  canvas{display:block;width:100%;height:100%}
  .hud{position:fixed;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-weight:700;font-size:12px;text-shadow:0 2px 6px #000}
  .pill{background:rgba(12,12,20,.82);border:1px solid rgba(255,255,255,.14);padding:6px 11px;border-radius:10px}
  .pauseBtn{pointer-events:auto;background:rgba(20,20,30,.85);border:1px solid rgba(255,255,255,.18);color:#fff;padding:6px 11px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer}
  .overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,6,11,.84);padding:12px;overflow-y:auto}
  .card{width:100%;max-width:300px;background:#12121b;border:1px solid rgba(200,50,73,.45);border-radius:16px;padding:14px;text-align:center}
  h1{font-size:18px;color:#e05267;margin-bottom:6px}
  p{font-size:12px;line-height:1.4;color:#c9c7d3;margin-bottom:10px}
  .btnMain{background:#c83249;color:#fff;border:0;border-radius:10px;padding:9px 20px;font-weight:700;font-size:13px;cursor:pointer}
  .btnMain:active{transform:scale(.97)}
  .touch{position:fixed;bottom:10px;left:10px;right:10px;display:flex;justify-content:space-between;pointer-events:none}
  .tbtn{pointer-events:auto;width:54px;height:44px;border-radius:12px;background:rgba(20,20,30,.75);border:1px solid rgba(255,255,255,.18);color:#fff;font-weight:700;cursor:pointer}
</style>
</head>
<body data-state="menu">
<canvas id="c"></canvas>
<div class="hud"><span class="pill">PONTOS: <span id="sc">0</span></span><span class="pill" id="sh">ESCUDO</span><button type="button" class="pauseBtn" id="pb" aria-label="Pausar jogo">❚❚</button></div>
<div class="touch"><button class="tbtn" id="tl">◀</button><button class="tbtn" id="tr">▶</button></div>
<div class="overlay" id="ov"><div class="card"><h1 id="ot">NEON DRIFT 3D</h1><p id="om">Desvie das barreiras e colete orbes. Arraste, use ◀ / ▶ ou tecla P para pausar.</p><button class="btnMain" id="st">INICIAR</button></div></div>
<script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
<script>
(function(){
  const canvas = document.getElementById('c');
  const scEl = document.getElementById('sc'), shEl = document.getElementById('sh'), pb = document.getElementById('pb');
  const ov = document.getElementById('ov'), ot = document.getElementById('ot'), om = document.getElementById('om'), st = document.getElementById('st');
  window.gameState = 'menu';
  window.gameMuted = false;
  let renderer = null, ctx2d = null, useFallback2d = false;
  let scene, camera, ship, obstacles = [], score = 0, speed = 22, targetX = 0, keys = {}, invuln = 0, actx = null;
  let fallbackPlayerX = 0.5, fallbackObs = [];

  function beep(freq, dur){
    if (window.gameMuted) return;
    try{ actx = actx || new (window.AudioContext||window.webkitAudioContext)(); const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=freq; g.gain.setValueAtTime(0.08,actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,actx.currentTime+dur); o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime+dur); }catch(e){}
  }

  try {
    if (typeof THREE !== 'undefined') {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
      scene = new THREE.Scene(); scene.fog = new THREE.Fog('#07070c', 12, 60);
      camera = new THREE.PerspectiveCamera(65, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 100);
      camera.position.set(0, 3.2, 6.5); camera.lookAt(0, 0.6, -8);
      scene.add(new THREE.AmbientLight(0xffffff, 0.7));
      const dl = new THREE.DirectionalLight(0xff4d6d, 1.4); dl.position.set(3, 8, 5); scene.add(dl);
      const grid = new THREE.GridHelper(120, 48, 0xe05267, 0x26263a); grid.position.y = 0; scene.add(grid);
      ship = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.8, 6), new THREE.MeshStandardMaterial({ color: 0xe05267, emissive: 0x450b16 }));
      ship.rotation.x = -Math.PI / 2; ship.position.set(0, 0.7, 1.5); scene.add(ship);
    } else {
      useFallback2d = true;
    }
  } catch (err) {
    renderer = null;
    useFallback2d = true;
  }

  if (useFallback2d) {
    ctx2d = canvas.getContext('2d');
  }

  function resize(){
    const w=window.innerWidth||360, h=Math.max(1, window.innerHeight||400);
    if(renderer){ renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 1.35)); renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); }
    else if(ctx2d){ const dpr=Math.min(window.devicePixelRatio||1, 1.35); canvas.width=Math.floor(w*dpr); canvas.height=Math.floor(h*dpr); ctx2d.setTransform(dpr,0,0,dpr,0,0); }
  }
  window.addEventListener('resize', resize); resize();

  function clearObs(){ for(const o of obstacles) scene && scene.remove(o.m); obstacles = []; fallbackObs = []; }
  function start(){
    clearObs(); score = 0; speed = 22; targetX = 0; fallbackPlayerX = 0.5; invuln = 3;
    window.gameState = 'playing'; document.body.dataset.state = 'playing';
    ov.style.display = 'none'; beep(520, 0.12);
  }
  function setPaused(paused){
    if (window.gameState !== 'playing' && window.gameState !== 'paused') return;
    if (paused && window.gameState === 'playing') {
      window.gameState = 'paused'; document.body.dataset.state = 'paused';
      ot.textContent = 'JOGO PAUSADO'; om.textContent = 'Pontuação atual: ' + Math.floor(score); st.textContent = 'CONTINUAR'; ov.style.display = 'flex';
    } else if (!paused && window.gameState === 'paused') {
      window.gameState = 'playing'; document.body.dataset.state = 'playing';
      ov.style.display = 'none';
    }
  }

  st.addEventListener('click', () => {
    if (window.gameState === 'paused') setPaused(false);
    else start();
  });
  pb.addEventListener('click', () => setPaused(window.gameState !== 'paused'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && window.gameState === 'playing') setPaused(true); });
  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!d || d.source !== 'loid-arcade-pad') return;
    if (d.type === 'pause') setPaused(true);
    if (d.type === 'resume') setPaused(false);
    if (d.type === 'mute') window.gameMuted = true;
    if (d.type === 'unmute') window.gameMuted = false;
  });

  window.addEventListener('keydown', e => {
    keys[e.key] = true;
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (window.gameState === 'playing' || window.gameState === 'paused')) {
      setPaused(window.gameState === 'playing');
    }
  });
  window.addEventListener('keyup', e => { keys[e.key] = false; });
  document.getElementById('tl').addEventListener('pointerdown', () => keys.ArrowLeft = true);
  document.getElementById('tl').addEventListener('pointerup', () => keys.ArrowLeft = false);
  document.getElementById('tr').addEventListener('pointerdown', () => keys.ArrowRight = true);
  document.getElementById('tr').addEventListener('pointerup', () => keys.ArrowRight = false);
  canvas.addEventListener('pointermove', e => {
    if(e.buttons || e.pointerType==='touch') {
      targetX = ((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1) * 4.5;
      fallbackPlayerX = Math.max(0.08, Math.min(0.92, e.clientX / Math.max(1, window.innerWidth)));
    }
  });

  let spawnTimer = 0, last = performance.now();
  function loop(now){
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;

    if (useFallback2d && ctx2d) {
      const w = window.innerWidth || 360, h = window.innerHeight || 400;
      ctx2d.fillStyle = '#07070c'; ctx2d.fillRect(0, 0, w, h);
      if (window.gameState === 'playing') {
        if (keys.ArrowLeft || keys.a || keys.A) fallbackPlayerX = Math.max(0.08, fallbackPlayerX - 0.85 * dt);
        if (keys.ArrowRight || keys.d || keys.D) fallbackPlayerX = Math.min(0.92, fallbackPlayerX + 0.85 * dt);
        invuln = Math.max(0, invuln - dt);
        shEl.textContent = invuln > 0 ? 'ESCUDO ' + invuln.toFixed(1) + 's' : 'MODO 2D';
        score += dt * 15; scEl.textContent = Math.floor(score);
        spawnTimer -= dt;
        if (spawnTimer <= 0) { spawnTimer = 0.55; fallbackObs.push({ x: 0.1 + Math.random()*0.8, y: -0.05, orb: Math.random()<0.3 }); }
        for (let i=fallbackObs.length-1;i>=0;i--) {
          const o = fallbackObs[i]; o.y += 0.55 * dt;
          ctx2d.fillStyle = o.orb ? '#38bdf8' : '#c83249';
          ctx2d.beginPath(); ctx2d.arc(o.x*w, o.y*h, 13, 0, Math.PI*2); ctx2d.fill();
          if (Math.hypot((o.x-fallbackPlayerX)*w, (o.y-0.84)*h) < 26) {
            if (o.orb) { score+=50; beep(760,0.08); fallbackObs.splice(i,1); continue; }
            else if (invuln<=0) { beep(160,0.25); window.gameState='gameover'; document.body.dataset.state='gameover'; ot.textContent='FIM DE CORRIDA'; om.textContent='Pontuação final: '+Math.floor(score); st.textContent='JOGAR NOVAMENTE'; ov.style.display='flex'; }
          }
          if (o.y > 1.1) fallbackObs.splice(i,1);
        }
      }
      ctx2d.fillStyle = '#e05267';
      ctx2d.beginPath(); ctx2d.moveTo(fallbackPlayerX*w, 0.79*h); ctx2d.lineTo(fallbackPlayerX*w-14, 0.88*h); ctx2d.lineTo(fallbackPlayerX*w+14, 0.88*h); ctx2d.closePath(); ctx2d.fill();
      return;
    }

    if (!renderer) return;
    if (window.gameState === 'playing') {
      if (keys.ArrowLeft || keys.a || keys.A) targetX -= 9 * dt;
      if (keys.ArrowRight || keys.d || keys.D) targetX += 9 * dt;
      targetX = Math.max(-4.5, Math.min(4.5, targetX));
      ship.position.x += (targetX - ship.position.x) * Math.min(1, 10 * dt);
      ship.rotation.z = (ship.position.x - targetX) * 0.25;
      invuln = Math.max(0, invuln - dt);
      shEl.textContent = invuln > 0 ? 'ESCUDO ' + invuln.toFixed(1) + 's' : 'TURBO ' + Math.round(speed);
      score += dt * 15; speed = Math.min(48, speed + dt * 0.6); scEl.textContent = Math.floor(score);
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(0.28, 0.72 - speed * 0.008);
        const isOrb = Math.random() < 0.28;
        const geom = isOrb ? new THREE.OctahedronGeometry(0.5) : new THREE.BoxGeometry(1.3, 1.3, 1.3);
        const mat = new THREE.MeshStandardMaterial({ color: isOrb ? 0x38bdf8 : 0xc83249, emissive: isOrb ? 0x0c4a6e : 0x3b0712 });
        const m = new THREE.Mesh(geom, mat);
        m.position.set((Math.random() * 8.6) - 4.3, 0.75, -52);
        scene.add(m); obstacles.push({ m, isOrb });
      }
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i]; o.m.position.z += speed * dt;
        const dx = Math.abs(o.m.position.x - ship.position.x), dz = Math.abs(o.m.position.z - ship.position.z);
        if (dx < 0.95 && dz < 1.1) {
          if (o.isOrb) { score += 50; beep(760, 0.09); scene.remove(o.m); obstacles.splice(i,1); continue; }
          else if (invuln <= 0) {
            beep(160, 0.25); window.gameState = 'gameover'; document.body.dataset.state = 'gameover';
            ot.textContent = 'FIM DE CORRIDA'; om.textContent = 'Pontuação final: ' + Math.floor(score); st.textContent = 'JOGAR NOVAMENTE'; ov.style.display = 'flex';
          }
        }
        if (o.m.position.z > 8) { scene.remove(o.m); obstacles.splice(i,1); }
      }
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;
  }

  const titleText = isPixel ? 'PIXEL RUNNER RETRÔ' : 'STAR STRIKER ARCADE';
  const accent = isPixel ? '#38bdf8' : '#e05267';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>${titleText}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;user-select:none}
  html,body{width:100%;height:100%;overflow:hidden;background:#07070c;color:#f3f2f4;font-family:system-ui,sans-serif}
  canvas{display:block;width:100%;height:100%;${isPixel ? 'image-rendering:pixelated;' : ''}}
  .hud{position:fixed;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-size:12px;font-weight:700}
  .pill{background:rgba(12,12,20,.82);border:1px solid rgba(255,255,255,.14);padding:6px 11px;border-radius:10px}
  .pauseBtn{pointer-events:auto;background:rgba(20,20,30,.85);border:1px solid rgba(255,255,255,.18);color:#fff;padding:6px 11px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer}
  .overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,6,11,.84);padding:12px;overflow-y:auto}
  .card{width:100%;max-width:300px;background:#12121c;border:1px solid rgba(200,50,73,.45);border-radius:16px;padding:14px;text-align:center}
  h1{font-size:18px;color:${accent};margin-bottom:6px}
  p{font-size:12px;line-height:1.4;color:#cbd5e1;margin-bottom:10px}
  .btnMain{background:#c83249;color:#fff;border:0;border-radius:10px;padding:9px 20px;font-weight:700;font-size:13px;cursor:pointer}
</style>
</head>
<body data-state="menu">
<canvas id="c"></canvas>
<div class="hud"><span class="pill">PONTOS: <span id="sc">0</span></span><span class="pill">VIDAS: <span id="lv">3</span></span><button type="button" class="pauseBtn" id="pb" aria-label="Pausar jogo">❚❚</button></div>
<div class="overlay" id="ov"><div class="card"><h1 id="ot">${titleText}</h1><p id="om">Use setas/WASD ou arraste o dedo para controlar. Pressione P para pausar.</p><button class="btnMain" id="st">INICIAR</button></div></div>
<script>
(function(){
  const c = document.getElementById('c'), ctx = c.getContext('2d');
  const scEl = document.getElementById('sc'), lvEl = document.getElementById('lv'), pb = document.getElementById('pb');
  const ov = document.getElementById('ov'), ot = document.getElementById('ot'), om = document.getElementById('om'), st = document.getElementById('st');
  window.gameState = 'menu';
  window.gameMuted = false;
  let W=360, H=400, player={x:180,y:340,r:14,inv:0}, bullets=[], enemies=[], stars=[], score=0, lives=3, keys={}, spawn=0, shootCd=0, actx=null;

  function resize(){
    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    W=window.innerWidth||360; H=Math.max(1, window.innerHeight||400);
    c.width=Math.floor(W*dpr); c.height=Math.floor(H*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    if(window.gameState==='menu'){ player.x=W/2; player.y=H-54; }
  }
  window.addEventListener('resize', resize); resize();
  for(let i=0;i<50;i++) stars.push({x:Math.random()*W,y:Math.random()*H,s:1+Math.random()*2,v:25+Math.random()*55});

  function beep(freq,dur){
    if(window.gameMuted) return;
    try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); const o=actx.createOscillator(),g=actx.createGain(); o.frequency.value=freq; g.gain.setValueAtTime(0.07,actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,actx.currentTime+dur); o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime+dur); }catch(e){}
  }

  function start(){
    score=0; lives=3; bullets=[]; enemies=[]; player={x:W/2,y:H-54,r:14,inv:3};
    window.gameState='playing'; document.body.dataset.state='playing'; ov.style.display='none';
    scEl.textContent='0'; lvEl.textContent='3'; beep(540,0.12);
  }
  function setPaused(paused){
    if (window.gameState !== 'playing' && window.gameState !== 'paused') return;
    if (paused && window.gameState === 'playing') {
      window.gameState='paused'; document.body.dataset.state='paused';
      ot.textContent='JOGO PAUSADO'; om.textContent='Pontuação atual: '+score; st.textContent='CONTINUAR'; ov.style.display='flex';
    } else if (!paused && window.gameState === 'paused') {
      window.gameState='playing'; document.body.dataset.state='playing'; ov.style.display='none';
    }
  }

  st.addEventListener('click', () => {
    if (window.gameState === 'paused') setPaused(false);
    else start();
  });
  pb.addEventListener('click', () => setPaused(window.gameState !== 'paused'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && window.gameState === 'playing') setPaused(true); });
  window.addEventListener('message', e => {
    const d = e && e.data;
    if (!d || d.source !== 'loid-arcade-pad') return;
    if (d.type === 'pause') setPaused(true);
    if (d.type === 'resume') setPaused(false);
    if (d.type === 'mute') window.gameMuted = true;
    if (d.type === 'unmute') window.gameMuted = false;
  });

  window.addEventListener('keydown', e => {
    keys[e.key]=true;
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (window.gameState === 'playing' || window.gameState === 'paused')) {
      setPaused(window.gameState === 'playing');
    }
  });
  window.addEventListener('keyup', e => keys[e.key]=false);
  c.addEventListener('pointermove', e => { if(window.gameState==='playing' && (e.buttons || e.pointerType==='touch')){ player.x=Math.max(20,Math.min(W-20,e.clientX)); player.y=Math.max(60,Math.min(H-26,e.clientY)); } });

  let last=performance.now();
  function loop(now){
    requestAnimationFrame(loop);
    const dt=Math.min(0.05,Math.max(0,(now-last)/1000)); last=now;
    ctx.imageSmoothingEnabled = ${!isPixel};
    ctx.fillStyle='#07070c'; ctx.fillRect(0,0,W,H);
    for(const s of stars){ s.y+=s.v*dt; if(s.y>H){ s.y=0; s.x=Math.random()*W; } ctx.fillStyle='rgba(255,255,255,.45)'; ctx.fillRect(s.x,s.y,s.s,s.s); }

    if(window.gameState==='playing'){
      const spd=290;
      if(keys.ArrowLeft||keys.a||keys.A) player.x-=spd*dt;
      if(keys.ArrowRight||keys.d||keys.D) player.x+=spd*dt;
      if(keys.ArrowUp||keys.w||keys.W) player.y-=spd*dt;
      if(keys.ArrowDown||keys.s||keys.S) player.y+=spd*dt;
      player.x=Math.max(20,Math.min(W-20,player.x)); player.y=Math.max(50,Math.min(H-24,player.y));
      player.inv=Math.max(0,player.inv-dt);

      shootCd-=dt;
      if(shootCd<=0){ shootCd=0.22; bullets.push({x:player.x,y:player.y-14,vy:-460}); }
      spawn-=dt;
      if(spawn<=0){ spawn=Math.max(0.32,0.85-score*0.0005); enemies.push({x:22+Math.random()*(W-44),y:-20,r:13,vy:120+Math.min(180,score*0.18)}); }

      ctx.fillStyle='#38bdf8';
      for(let i=bullets.length-1;i>=0;i--){ const b=bullets[i]; b.y+=b.vy*dt; ctx.fillRect(b.x-2,b.y-8,4,12); if(b.y<-20) bullets.splice(i,1); }

      for(let i=enemies.length-1;i>=0;i--){
        const en=enemies[i]; en.y+=en.vy*dt;
        ctx.fillStyle='#c83249'; ctx.beginPath(); ctx.arc(en.x,en.y,en.r,0,Math.PI*2); ctx.fill();
        for(let j=bullets.length-1;j>=0;j--){
          const b=bullets[j];
          if(Math.hypot(en.x-b.x,en.y-b.y)<en.r+6){
            enemies.splice(i,1); bullets.splice(j,1); score+=25; scEl.textContent=score; beep(720,0.06); break;
          }
        }
        if(enemies[i] && Math.hypot(en.x-player.x,en.y-player.y)<en.r+player.r-3 && player.inv<=0){
          enemies.splice(i,1); lives--; lvEl.textContent=lives; player.inv=2.5; beep(170,0.2);
          if(lives<=0){
            window.gameState='gameover'; document.body.dataset.state='gameover';
            ot.textContent='FIM DE JOGO'; om.textContent='Pontuação final: '+score; st.textContent='JOGAR NOVAMENTE'; ov.style.display='flex';
          }
        } else if(enemies[i] && en.y>H+25){ enemies.splice(i,1); }
      }

      if(player.inv<=0 || Math.floor(now/100)%2===0){
        ctx.fillStyle='${accent}';
        ctx.beginPath(); ctx.moveTo(player.x,player.y-16); ctx.lineTo(player.x-13,player.y+12); ctx.lineTo(player.x+13,player.y+12); ctx.closePath(); ctx.fill();
      }
    }
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;
}

export function buildResilientWebsiteHtml(
  rawQuery: string,
  images: LoidCuratedImageItem[] = []
): string {
  const q = rawQuery.replace(/^\/(?:site|pagina|webpage|landing)\s+/i, '').trim() || 'Projeto Moderno';
  const cleanBrand =
    extractVisualImageKeywords(q, 'site')
      .split(' ')
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ') || 'Studio Prime';

  const isBurger = /\b(?:hamburgueria|hamb[uú]rguer|burger|lanchonete)\b/i.test(q);
  const isCoffee = /\b(?:cafeteria|caf[eé]|padaria|confeitaria)\b/i.test(q);
  const isPizza = /\b(?:pizzaria|pizza)\b/i.test(q);
  const isBarber = /\b(?:barbearia|barber|corte)\b/i.test(q);
  const isStreetwear = /\b(?:streetwear|roupa|moda|t[eê]nis|loja)\b/i.test(q);

  const theme = isBurger
    ? {
        brand: 'BRASA PRIME',
        badge: 'Smash Burgers na Brasa',
        tagline: 'Smash Burgers Artesanais na Brasa',
        sub: 'Blends nobres moídos diariamente, pão brioche selado na manteiga e molhos autorais da casa.',
        cta: 'Montar Pedido',
        hours: 'Ter–Dom · 18h às 23h45',
        accent: '#e11d48',
        cats: ['Todos', 'Burgers', 'Combos', 'Porções'],
        items: [
          { cat: 'Burgers', name: 'Double Smash Brasa', price: 'R$ 36,90', numPrice: 36.9, desc: 'Dois discos 90g prensados na chapa, cheddar inglês e bacon crocante.' },
          { cat: 'Burgers', name: 'Trufado Prime', price: 'R$ 42,90', numPrice: 42.9, desc: 'Carne alta 180g, queijo brie derretido, cebola caramelizada e aioli trufado.' },
          { cat: 'Combos', name: 'Combo Loid Smash', price: 'R$ 49,90', numPrice: 49.9, desc: 'Burger duplo + batata rústica temperada + refrigerante artesanal.' },
          { cat: 'Porções', name: 'Cheddar & Bacon Fries', price: 'R$ 28,90', numPrice: 28.9, desc: 'Fritas crocantes cobertas com creme de cheddar e cubos de bacon.' },
        ],
      }
    : isCoffee
      ? {
          brand: 'AURORA CAFÉ',
          badge: 'Torrefação Especial',
          tagline: 'Torra Artesanal & Confeitaria Fresca',
          sub: 'Grãos especiais de altitude extraídos na hora para acompanhar seu dia com aroma e precisão.',
          cta: 'Ver Cardápio',
          hours: 'Seg–Sáb · 07h30 às 20h',
          accent: '#e11d48',
          cats: ['Todos', 'Cafés', 'Doces', 'Especiais'],
          items: [
            { cat: 'Cafés', name: 'Espresso Duplo Cerrado', price: 'R$ 12,00', numPrice: 12.0, desc: 'Extração equilibrada com notas de chocolate amargo e caramelo.' },
            { cat: 'Cafés', name: 'Iced Caramel Latte', price: 'R$ 18,50', numPrice: 18.5, desc: 'Leite cremoso gelado, espresso duplo e calda artesanal de caramelo salgado.' },
            { cat: 'Doces', name: 'Croissant Folhado', price: 'R$ 16,00', numPrice: 16.0, desc: 'Massa francesa folhada na manteiga assada toda manhã.' },
            { cat: 'Especiais', name: 'V60 Grão Premiado', price: 'R$ 22,00', numPrice: 22.0, desc: 'Método filtrado com acidez cítrica suave e finalização limpa.' },
          ],
        }
      : isPizza
        ? {
            brand: 'FORNO NAPOLI',
            badge: 'Forno a Lenha 48h',
            tagline: 'Fermentação Natural no Forno a Lenha',
            sub: 'Massa leve de borda aerada, molho de tomate San Marzano e ingredientes italianos selecionados.',
            cta: 'Escolher Sabores',
            hours: 'Qua–Dom · 18h30 às 23h30',
            accent: '#e11d48',
            cats: ['Todos', 'Clássicas', 'Especiais', 'Doces'],
            items: [
              { cat: 'Clássicas', name: 'Margherita D.O.P', price: 'R$ 58,00', numPrice: 58.0, desc: 'Mozzarella de búfala, manjericão fresco e azeite extravirgem.' },
              { cat: 'Especiais', name: 'Pepperoni Hot Honey', price: 'R$ 68,00', numPrice: 68.0, desc: 'Fatias crocantes de pepperoni artesanal e fio de mel picante.' },
              { cat: 'Especiais', name: 'Quatro Queijos & Nozes', price: 'R$ 66,00', numPrice: 66.0, desc: 'Gorgonzola doce, parmesão curado, provolone e farofa de nozes.' },
              { cat: 'Doces', name: 'Pistache & Chocolate', price: 'R$ 54,00', numPrice: 54.0, desc: 'Ganache belga meio amargo com creme e pistache torrado.' },
            ],
          }
        : isBarber
          ? {
              brand: 'NAVALHA CLUB',
              badge: 'Barbearia & Visagismo',
              tagline: 'Barbearia Clássica & Visagismo Moderno',
              sub: 'Cortes precisos, toalha quente e atendimento exclusivo em um ambiente pensado para você.',
              cta: 'Agendar Horário',
              hours: 'Ter–Sáb · 09h às 21h',
              accent: '#d97706',
              cats: ['Todos', 'Cabelo', 'Barba', 'Combos'],
              items: [
                { cat: 'Cabelo', name: 'Corte Degradê Navalhado', price: 'R$ 55,00', numPrice: 55.0, desc: 'Acabamento limpo na navalha e finalização com pomada matte.' },
                { cat: 'Barba', name: 'Barba Terapia Toalha Quente', price: 'R$ 45,00', numPrice: 45.0, desc: 'Alinhamento completo com óleos essenciais e balm hidratante.' },
                { cat: 'Combos', name: 'Combo Executivo Prime', price: 'R$ 90,00', numPrice: 90.0, desc: 'Corte + barba + hidratação facial e bebida cortesia.' },
                { cat: 'Cabelo', name: 'Sobrancelha & Acabamento', price: 'R$ 25,00', numPrice: 25.0, desc: 'Limpeza natural mantendo a expressão alinhada.' },
              ],
            }
          : isStreetwear
            ? {
                brand: 'KINETIC LAB',
                badge: 'Drop Heavyweight 260gsm',
                tagline: 'Drop Urbano & Edição Limitada',
                sub: 'Peças em algodão 260gsm, modelagem oversized e estética industrial feita para durar.',
                cta: 'Explorar Drop',
                hours: 'Envio para todo o Brasil em 24h',
                accent: '#e11d48',
                cats: ['Todos', 'Camisetas', 'Moletons', 'Acessórios'],
                items: [
                  { cat: 'Camisetas', name: 'Tee Boxy Noir 260g', price: 'R$ 159,00', numPrice: 159.0, desc: 'Malha encorpada estonada com estampa em serigrafia de alta definição.' },
                  { cat: 'Moletons', name: 'Hoodie Crimson Lab', price: 'R$ 329,00', numPrice: 329.0, desc: 'Capuz duplo estruturado e interior peluciado premium.' },
                  { cat: 'Acessórios', name: 'Bag Crossbody Ripstop', price: 'R$ 189,00', numPrice: 189.0, desc: 'Tecido resistente à água com fechos metálicos táticos.' },
                  { cat: 'Camisetas', name: 'Longsleeve Cyber Mesh', price: 'R$ 199,00', numPrice: 199.0, desc: 'Recortes anatômicos respiráveis e gola canelada reforçada.' },
                ],
              }
            : {
                brand: cleanBrand.toUpperCase(),
                badge: 'Experiência Premium',
                tagline: q.charAt(0).toUpperCase() + q.slice(1),
                sub: 'Experiência digital moderna, responsiva e sob medida para computador e celular com foco total em conversão.',
                cta: 'Explorar Soluções',
                hours: 'Atendimento Seg–Sáb · 08h às 20h',
                accent: '#e11d48',
                cats: ['Todos', 'Destaques', 'Coleção', 'Planos'],
                items: [
                  { cat: 'Destaques', name: 'Experiência Essencial', price: 'R$ 149,00', numPrice: 149.0, desc: 'Entrega rápida com curadoria visual e suporte dedicado.' },
                  { cat: 'Coleção', name: 'Edição Assinatura', price: 'R$ 249,00', numPrice: 249.0, desc: 'Acabamento superior com personalização completa.' },
                  { cat: 'Planos', name: 'Pacote Completo', price: 'R$ 390,00', numPrice: 390.0, desc: 'Acesso total aos recursos premium e prioridade no atendimento.' },
                  { cat: 'Destaques', name: 'Consultoria Express', price: 'R$ 99,00', numPrice: 99.0, desc: 'Sessão prática para acelerar seus próximos passos.' },
                ],
              };

  const fallbackHeroUri = makeInlineVisualFallbackUri(theme.brand, theme.tagline, theme.accent);
  const heroImg = images[0]?.url || fallbackHeroUri;
  const cardItemsJson = JSON.stringify(
    theme.items.map((it, idx) => ({
      id: idx + 1,
      ...it,
      image: images[(idx + 1) % Math.max(1, images.length)]?.url || makeInlineVisualFallbackUri(it.name, it.cat, theme.accent),
      fallback: makeInlineVisualFallbackUri(it.name, it.cat, theme.accent),
    }))
  );
  const galleryItems = images.length > 0
    ? images.slice(0, 6)
    : theme.items.map((it, idx) => ({
        url: makeInlineVisualFallbackUri(it.name, theme.brand, theme.accent),
        title: `${theme.brand} ${idx + 1}`,
        source: 'Google' as const,
      }));

  const galleryHtml = galleryItems
    .map(
      (img) => `
      <div class="group relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 aspect-[4/3]">
        <img src="${escapeHtmlAttr(img.url)}" alt="${escapeHtmlAttr(img.title)}" referrerpolicy="no-referrer"
          onerror="this.src='${escapeHtmlAttr(fallbackHeroUri)}';this.onerror=null"
          class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlAttr(theme.brand)} — ${escapeHtmlAttr(theme.tagline)}</title>
  <style id="loid-site-base">
    *,*::before,*::after{box-sizing:border-box}
    html,body{margin:0;padding:0;min-height:100%;background:#09090d;color:#f4f4f6;font-family:'DM Sans',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
    h1,h2,h3,.font-display{font-family:'Plus Jakarta Sans',system-ui,sans-serif;margin:0}
    a{color:inherit;text-decoration:none}
    button{font-family:inherit;cursor:pointer}
    img{display:block;max-width:100%}
    .loid-instant-header{position:sticky;top:0;z-index:40;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(9,9,13,.88);backdrop-filter:blur(16px)}
    .loid-instant-btn{display:inline-flex;align-items:center;justify-content:center;border-radius:12px;background:#e11d48;color:#fff;font-weight:700;border:0;padding:11px 18px;font-size:14px}
    .loid-instant-ghost{display:inline-flex;align-items:center;justify-content:center;border-radius:12px;background:rgba(255,255,255,.06);color:#fff;font-weight:600;border:1px solid rgba(255,255,255,.14);padding:11px 18px;font-size:14px}
  </style>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet" />
</head>
<body class="min-h-screen bg-[#09090d] text-zinc-100 antialiased selection:bg-rose-500/30">
  <header class="loid-instant-header">
    <div class="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
      <a href="#top" class="font-display text-lg font-extrabold tracking-tight text-white">
        ${escapeHtmlAttr(theme.brand)}<span class="text-rose-500">.</span>
      </a>
      <nav class="hidden items-center gap-6 text-sm text-zinc-300 md:flex">
        <a href="#catalogo" class="hover:text-white transition-colors">Catálogo</a>
        <a href="#galeria" class="hover:text-white transition-colors">Galeria</a>
        <a href="#contato" class="hover:text-white transition-colors">Contato</a>
      </nav>
      <div class="flex items-center gap-2">
        <button id="cartBtn" type="button" class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:border-rose-500/60">
          <span>Sacola</span>
          <span id="cartCount" class="rounded-md bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold">0</span>
        </button>
        <button id="mobileMenuBtn" type="button" aria-label="Menu" class="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 md:hidden">Menu</button>
      </div>
    </div>
    <div id="mobileMenu" class="hidden border-t border-white/10 bg-[#0e0e14] px-4 py-3 md:hidden">
      <div class="flex flex-col gap-2 text-sm text-zinc-300">
        <a href="#catalogo" class="py-1.5 hover:text-white">Catálogo</a>
        <a href="#galeria" class="py-1.5 hover:text-white">Galeria</a>
        <a href="#contato" class="py-1.5 hover:text-white">Contato</a>
      </div>
    </div>
  </header>

  <main id="top">
    <section class="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_top,rgba(225,29,72,0.14),transparent_60%)]">
      <div class="mx-auto grid max-w-6xl items-center gap-6 px-4 py-6 sm:px-6 md:grid-cols-2 md:gap-10 md:py-16">
        <div class="relative order-1 overflow-hidden rounded-3xl border border-white/15 bg-zinc-900 aspect-[16/10] sm:aspect-[4/3] shadow-2xl md:order-2">
          <img src="${escapeHtmlAttr(heroImg)}" alt="${escapeHtmlAttr(theme.brand)}" referrerpolicy="no-referrer"
            onerror="this.src='${escapeHtmlAttr(fallbackHeroUri)}';this.onerror=null"
            class="h-full w-full object-cover" />
          <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"></div>
          <div class="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2 backdrop-blur-md">
            <span class="text-xs font-semibold text-white">${escapeHtmlAttr(theme.badge)}</span>
            <span class="rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[11px] font-bold text-white">4.9 ★</span>
          </div>
        </div>

        <div class="order-2 space-y-4 md:order-1">
          <span class="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-400">
            ${escapeHtmlAttr(theme.hours)}
          </span>
          <h1 class="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
            ${escapeHtmlAttr(theme.tagline)}
          </h1>
          <p class="max-w-lg text-sm leading-relaxed text-zinc-300 sm:text-base">
            ${escapeHtmlAttr(theme.sub)}
          </p>
          <div class="flex flex-wrap gap-2.5 pt-1">
            <a href="#catalogo" class="loid-instant-btn shadow-lg shadow-rose-600/25 hover:bg-rose-500 transition-colors">${escapeHtmlAttr(theme.cta)}</a>
            <a href="#galeria" class="loid-instant-ghost hover:bg-white/10 transition-colors">Ver Galeria</a>
          </div>
          <div class="grid grid-cols-3 gap-2 pt-2 text-center sm:text-left">
            <div class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div class="font-display text-sm font-extrabold text-white">4.9 ★</div>
              <div class="text-[11px] text-zinc-400">+1.200 avaliações</div>
            </div>
            <div class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div class="font-display text-sm font-extrabold text-white">25 min</div>
              <div class="text-[11px] text-zinc-400">Atendimento ágil</div>
            </div>
            <div class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div class="font-display text-sm font-extrabold text-white">100%</div>
              <div class="text-[11px] text-zinc-400">Padrão autoral</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="catalogo" class="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 class="font-display text-xl font-bold text-white sm:text-3xl">Seleção em Destaque</h2>
          <p class="mt-1 text-xs sm:text-sm text-zinc-400">Filtre por categoria e adicione à sua sacola.</p>
        </div>
        <div id="categoryTabs" class="flex flex-wrap gap-1.5">
          ${theme.cats
            .map(
              (c, idx) =>
                `<button type="button" data-cat="${escapeHtmlAttr(c)}" class="cat-btn rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${idx === 0 ? 'bg-rose-600 text-white' : 'border border-white/10 bg-white/5 text-zinc-300 hover:text-white'}">${escapeHtmlAttr(c)}</button>`
            )
            .join('')}
        </div>
      </div>
      <div id="catalogGrid" class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"></div>
    </section>

    <section id="galeria" class="border-t border-white/10 bg-white/[0.02] py-10 sm:py-14">
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 class="font-display text-xl font-bold text-white sm:text-3xl">Galeria Visual</h2>
        <p class="mt-1 text-xs sm:text-sm text-zinc-400">Curadoria fotográfica aplicada diretamente ao projeto.</p>
        <div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">${galleryHtml}</div>
      </div>
    </section>

    <section id="contato" class="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div class="rounded-3xl border border-white/10 bg-zinc-900/75 p-5 sm:p-8">
        <h2 class="font-display text-xl font-bold text-white sm:text-2xl">Atendimento Rápido</h2>
        <p class="mt-1 text-xs sm:text-sm text-zinc-400">Envie sua mensagem ou reserva e receba retorno em poucos minutos.</p>
        <form id="contactForm" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input required type="text" placeholder="Seu nome" class="rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm text-white focus:border-rose-500 focus:outline-none" />
          <input required type="text" placeholder="WhatsApp ou E-mail" class="rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm text-white focus:border-rose-500 focus:outline-none" />
          <textarea required rows="3" placeholder="Como podemos ajudar?" class="rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm text-white focus:border-rose-500 focus:outline-none sm:col-span-2"></textarea>
          <button type="submit" class="loid-instant-btn hover:bg-rose-500 sm:col-span-2">Enviar Solicitação</button>
        </form>
        <p id="formFeedback" class="mt-3 hidden text-xs font-semibold text-emerald-400">Solicitação registrada com sucesso!</p>
      </div>
    </section>
  </main>

  <footer class="border-t border-white/10 py-6 text-center text-xs text-zinc-500">
    ${escapeHtmlAttr(theme.brand)} · Todos os direitos reservados
  </footer>

  <div id="cartDrawer" class="fixed inset-0 z-50 hidden bg-black/75 backdrop-blur-sm">
    <div class="ml-auto flex h-full w-full max-w-sm flex-col border-l border-white/10 bg-[#0d0d13] p-5">
      <div class="flex items-center justify-between border-b border-white/10 pb-3">
        <h3 class="font-display text-base font-bold text-white">Sua Sacola</h3>
        <button id="closeCartBtn" type="button" class="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300">Fechar</button>
      </div>
      <div id="cartItems" class="mt-4 flex-1 space-y-2 overflow-y-auto text-sm text-zinc-300"></div>
      <div class="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-sm font-bold text-white">
        <span>Total</span>
        <span id="cartTotal">R$ 0,00</span>
      </div>
      <button id="checkoutBtn" type="button" class="loid-instant-btn mt-3 w-full hover:bg-rose-500">Finalizar Pedido</button>
    </div>
  </div>

  <div id="toastBar" class="pointer-events-none fixed bottom-4 left-1/2 z-50 hidden -translate-x-1/2 rounded-xl border border-emerald-500/40 bg-[#0d1612]/95 px-4 py-2 text-xs font-semibold text-emerald-300 shadow-xl"></div>

  <script>
    const ITEMS = ${cardItemsJson};
    let activeCat = ${JSON.stringify(theme.cats[0])};
    const cart = [];

    function showSiteToast(msg) {
      const el = document.getElementById('toastBar');
      if (!el) return;
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
    }

    function renderGrid() {
      const grid = document.getElementById('catalogGrid');
      const filtered = activeCat === 'Todos' ? ITEMS : ITEMS.filter(i => i.cat === activeCat);
      grid.innerHTML = filtered.map(item => \`
        <article class="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/75 transition-transform duration-300 hover:-translate-y-0.5">
          <img src="\${item.image}" alt="\${item.name}" referrerpolicy="no-referrer" onerror="this.src='\${item.fallback}';this.onerror=null" class="h-44 w-full object-cover" />
          <div class="flex flex-1 flex-col justify-between p-4">
            <div>
              <span class="text-[11px] font-semibold text-rose-400 uppercase">\${item.cat}</span>
              <h3 class="mt-1 font-display text-base font-bold text-white">\${item.name}</h3>
              <p class="mt-1 text-xs leading-relaxed text-zinc-400">\${item.desc}</p>
            </div>
            <div class="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span class="font-display text-sm font-bold text-white">\${item.price}</span>
              <button type="button" onclick="addToCart(\${item.id})" class="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500">Adicionar</button>
            </div>
          </div>
        </article>
      \`).join('');
    }

    function updateCartUi() {
      document.getElementById('cartCount').textContent = String(cart.length);
      const total = cart.reduce((acc, c) => acc + (Number(c.numPrice) || 0), 0);
      document.getElementById('cartTotal').textContent = 'R$ ' + total.toFixed(2).replace('.', ',');
      const box = document.getElementById('cartItems');
      box.innerHTML = cart.length === 0
        ? '<p class="text-xs text-zinc-500 py-8 text-center">Nenhum item adicionado ainda.</p>'
        : cart.map((c, i) => \`<div class="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"><div><p class="text-xs font-semibold text-white">\${c.name}</p><p class="text-[11px] text-rose-400">\${c.price}</p></div><button onclick="cart.splice(\${i},1);updateCartUi()" class="text-xs text-zinc-400 hover:text-white">Remover</button></div>\`).join('');
    }

    window.addToCart = function(id) {
      const found = ITEMS.find(x => x.id === id);
      if (found) {
        cart.push(found);
        updateCartUi();
        showSiteToast(found.name + ' adicionado à sacola!');
      }
    };

    document.querySelectorAll('.cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.cat;
        document.querySelectorAll('.cat-btn').forEach(b => {
          b.className = 'cat-btn rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ' + (b === btn ? 'bg-rose-600 text-white' : 'border border-white/10 bg-white/5 text-zinc-300 hover:text-white');
        });
        renderGrid();
      });
    });

    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('mobileMenu').classList.toggle('hidden');
    });
    document.getElementById('cartBtn').addEventListener('click', () => {
      updateCartUi();
      document.getElementById('cartDrawer').classList.remove('hidden');
    });
    document.getElementById('closeCartBtn').addEventListener('click', () => {
      document.getElementById('cartDrawer').classList.add('hidden');
    });
    document.getElementById('checkoutBtn').addEventListener('click', () => {
      if (cart.length > 0) {
        cart.length = 0;
        updateCartUi();
        document.getElementById('cartItems').innerHTML = '<p class="text-xs font-semibold text-emerald-400 py-8 text-center">Pedido enviado para a equipe!</p>';
      }
    });
    document.getElementById('contactForm').addEventListener('submit', (e) => {
      e.preventDefault();
      e.target.reset();
      document.getElementById('formFeedback').classList.remove('hidden');
    });

    renderGrid();
  </script>
</body>
</html>`;
}

export function buildCompactTranscriptPrompt(
  messages: NormalizedMessage[],
  maxChars = 5600
): string {
  const recent = messages.slice(-6).map((m) => {
    const label = m.role === 'assistant' ? 'LOID' : 'Usuário';
    return `${label}: ${m.enrichedContent.slice(0, 2200)}`;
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

  // Neural AI Imagine fallback (always passes ?q= per ObitoTech catalog spec)
  try {
    const imgUrl = new URL(`${OBITOTECH_BASE_URL}/ai/imagine`);
    imgUrl.searchParams.set('q', cleanPrompt);
    const resp = await fetch(imgUrl.toString(), { signal: AbortSignal.timeout(18000) });
    if (resp.ok) {
      const ct = resp.headers.get('content-type') || '';
      if (ct.startsWith('image/')) {
        const proxyUrl = `/api/media/proxy?url=${encodeURIComponent(imgUrl.toString())}`;
        return formatImageResponse(proxyUrl, 'LOID Neural Imagine');
      }
      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      const foundUrl =
        extractFirstHttpUrlByRegex(data, /\.(png|jpe?g|webp|gif)/i) ||
        extractFirstHttpUrlByRegex(data);
      if (foundUrl && !/pollinations\.ai/i.test(foundUrl)) {
        return formatImageResponse(foundUrl, 'LOID Neural Imagine');
      }
    }
  } catch {
    // ignore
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

  // First try live ObitoTech Sora AI & AI Video (short bounded wait + status poll)
  for (const neuralRoute of [
    { path: '/ai/sora', label: 'Sora AI · LOID Neural' },
    { path: '/ai/video', label: 'AI Video · LOID Neural' },
  ]) {
    try {
      const soraUrl = new URL(`${OBITOTECH_BASE_URL}${neuralRoute.path}`);
      soraUrl.searchParams.set('prompt', cleanPrompt);
      soraUrl.searchParams.set('wait', '12');
      const soraResp = await fetch(soraUrl.toString(), { signal: AbortSignal.timeout(15000) });
      if (soraResp.ok) {
        const soraJson = (await soraResp.json().catch(() => null)) as {
          status?: boolean;
          result?: { id?: string; taskId?: string; status?: string; url?: string; videoUrl?: string };
        } | null;
        let vidUrl =
          extractFirstHttpUrlByRegex(soraJson, /\.(mp4|webm|mov)(\?|$)/i) ||
          (typeof soraJson?.result?.videoUrl === 'string' ? soraJson.result.videoUrl : '');
        const taskId = soraJson?.result?.taskId || soraJson?.result?.id;
        if (!vidUrl && taskId) {
          for (let poll = 0; poll < 2; poll++) {
            await new Promise((r) => setTimeout(r, 3500));
            const stResp = await fetch(
              `${OBITOTECH_BASE_URL}/ai/video/${encodeURIComponent(taskId)}`,
              { signal: AbortSignal.timeout(7000) }
            );
            if (stResp.ok) {
              const stJson = await stResp.json().catch(() => null);
              vidUrl = extractFirstHttpUrlByRegex(stJson, /\.(mp4|webm|mov)(\?|$)/i) || '';
              if (vidUrl) break;
            }
          }
        }
        if (vidUrl && /^https?:\/\//i.test(vidUrl)) {
          const proxyPlay = `/api/media/proxy?url=${encodeURIComponent(vidUrl)}`;
          const proxyDl = `/api/media/proxy?url=${encodeURIComponent(vidUrl)}&download=1&filename=${encodeURIComponent('loid-sora-video.mp4')}`;
          const safePrompt = cleanPrompt.replace(/[\r\n]/g, ' ').slice(0, 140);
          return {
            ok: true,
            videoUrl: vidUrl,
            markdown: [
              `Vídeo gerado com **${neuralRoute.label}** para **"${safePrompt}"**:`,
              '',
              ':::video',
              `title: ${safePrompt}`,
              `url: ${proxyPlay}`,
              `downloadUrl: ${proxyDl}`,
              `source: ${neuralRoute.label}`,
              ':::',
            ].join('\n'),
          };
        }
      }
    } catch {
      // fall through to secondary attempts
    }
  }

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

function isBlockedIpv4Tuple(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isAllowedMediaProxyTarget(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;

    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (!host) return false;

    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.internal') ||
      host.endsWith('.local') ||
      host.endsWith('.localdomain') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }

    // Reject single-integer / hex / octal IP representations (e.g. 2130706433, 0x7f000001)
    if (/^(?:\d+|0x[0-9a-f]+)$/i.test(host)) return false;

    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (ipv4Match) {
      return !isBlockedIpv4Tuple(
        Number(ipv4Match[1]),
        Number(ipv4Match[2]),
        Number(ipv4Match[3]),
        Number(ipv4Match[4])
      );
    }

    // Reject IPv6 loopback, unspecified, link-local, ULA, and IPv4-mapped private IPv6
    if (host.includes(':')) {
      if (host === '::' || host === '::1') return false;
      if (/^(fe[89ab][0-9a-f]|fc[0-9a-f]{2}|fd[0-9a-f]{2})/i.test(host)) return false;
      const mappedV4 = /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(host);
      if (mappedV4) {
        return !isBlockedIpv4Tuple(
          Number(mappedV4[1]),
          Number(mappedV4[2]),
          Number(mappedV4[3]),
          Number(mappedV4[4])
        );
      }
      // Also reject compressed hex IPv4-mapped (::ffff:7f00:1)
      if (/^::ffff:/i.test(host)) return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function fetchMediaWithSafeRedirects(
  targetUrl: string,
  init: RequestInit = {},
  maxRedirects = 4
): Promise<{ ok: true; response: Response; finalUrl: string } | { ok: false; status: number; error: string }> {
  let currentUrl = targetUrl.trim();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isAllowedMediaProxyTarget(currentUrl)) {
      return { ok: false, status: 400, error: 'URL de mídia não permitida.' };
    }
    const resp = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
    });
    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) {
        return { ok: false, status: 502, error: 'Redirecionamento inválido na origem de mídia.' };
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return { ok: true, response: resp, finalUrl: currentUrl };
  }
  return { ok: false, status: 508, error: 'Muitos redirecionamentos ao buscar mídia.' };
}

export async function assembleHlsAudioStream(
  m3u8Url: string
): Promise<{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false; status: number; error: string }> {
  if (!isAllowedMediaProxyTarget(m3u8Url)) {
    return { ok: false, status: 400, error: 'Playlist de áudio inválida.' };
  }
  try {
    const playlistRes = await fetchMediaWithSafeRedirects(m3u8Url, {
      signal: AbortSignal.timeout(12000),
    });
    if (!playlistRes.ok) return playlistRes;
    if (!playlistRes.response.ok) {
      return { ok: false, status: playlistRes.response.status, error: `Falha ao abrir playlist (${playlistRes.response.status}).` };
    }
    const text = await playlistRes.response.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const segmentUrls: string[] = [];

    for (const line of lines) {
      if (line.startsWith('#EXT-X-MAP:')) {
        const uriMatch = /URI="([^"]+)"/.exec(line);
        if (uriMatch?.[1]) {
          segmentUrls.push(new URL(uriMatch[1], playlistRes.finalUrl).toString());
        }
      } else if (!line.startsWith('#')) {
        segmentUrls.push(new URL(line, playlistRes.finalUrl).toString());
      }
    }

    if (segmentUrls.length === 0) {
      return { ok: false, status: 502, error: 'Nenhum segmento de áudio encontrado na playlist.' };
    }

    const cappedSegments = segmentUrls.slice(0, 120);
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    const MAX_BYTES = 24 * 1024 * 1024;

    for (let i = 0; i < cappedSegments.length; i += 4) {
      const batch = cappedSegments.slice(i, i + 4);
      const batchResults = await Promise.all(
        batch.map(async (segUrl) => {
          const segRes = await fetchMediaWithSafeRedirects(segUrl, {
            signal: AbortSignal.timeout(12000),
          });
          if (!segRes.ok || !segRes.response.ok) return null;
          return new Uint8Array(await segRes.response.arrayBuffer());
        })
      );
      for (const segBytes of batchResults) {
        if (!segBytes || segBytes.byteLength === 0) continue;
        if (totalBytes + segBytes.byteLength > MAX_BYTES) break;
        chunks.push(segBytes);
        totalBytes += segBytes.byteLength;
      }
      if (totalBytes >= MAX_BYTES) break;
    }

    if (totalBytes === 0) {
      return { ok: false, status: 502, error: 'Não foi possível transferir os segmentos do áudio.' };
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }

    return { ok: true, bytes: merged, contentType: 'audio/mp4' };
  } catch (err) {
    return { ok: false, status: 502, error: `Falha ao montar áudio HLS: ${String(err).slice(0, 120)}` };
  }
}

async function probeVerifiedMediaStream(
  url: string,
  expectedKind: 'audio' | 'video',
  extraHeaders: Record<string, string> = {}
): Promise<boolean> {
  try {
    const res = await fetchMediaWithSafeRedirects(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Range: 'bytes=0-1024',
        ...extraHeaders,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const { response } = res;
    if (!response.ok && response.status !== 206) return false;

    const ct = (response.headers.get('content-type') || '').toLowerCase();
    if (
      ct.startsWith('text/html') ||
      ct.startsWith('application/json') ||
      ct.startsWith('text/plain') ||
      ct.startsWith('application/xml')
    ) {
      return false;
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength < 16) return false;

    const prefix = String.fromCharCode(...bytes.slice(0, 16)).trimStart().toLowerCase();
    if (prefix.startsWith('<!doc') || prefix.startsWith('<html') || prefix.startsWith('{"')) {
      return false;
    }

    if (expectedKind === 'audio' && ct && !ct.startsWith('audio/') && !ct.includes('octet-stream') && !ct.includes('mp4')) {
      return false;
    }
    if (expectedKind === 'video' && ct && !ct.startsWith('video/') && !ct.includes('octet-stream') && !ct.includes('matroska')) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function normalizeTitleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(?:19\d{2}|20\d{2})\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !/^(the|and|of|in|on|at|filme|movie|sinhala|sub|subtitles|hd|mp4|bluray|webrip|complete|season|tv)$/.test(w));
}

export function computeTitleSimilarity(
  query: string,
  candidate: string,
  preferredYear?: string | number
): number {
  const qTokens = normalizeTitleTokens(query);
  const cTokens = normalizeTitleTokens(candidate);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;
  let hits = 0;
  for (const qt of qTokens) {
    if (cTokens.some((ct) => ct === qt || ct.startsWith(qt))) hits++;
  }
  const coverage = hits / qTokens.length;
  const cleanQ = qTokens.join(' ');
  const cleanC = cTokens.join(' ');
  const exactBonus = cleanC === cleanQ ? 1.5 : cleanC.startsWith(cleanQ) ? 0.35 : 0;
  const extraTokenPenalty = Math.max(0, cTokens.length - qTokens.length) * 0.09;
  const yearStr = preferredYear != null ? String(preferredYear).slice(0, 4) : '';
  const yearBonus = yearStr && candidate.includes(yearStr) ? 0.65 : 0;
  return coverage + exactBonus + yearBonus - extraTokenPenalty;
}

export function parseMovieSeriesQuery(rawQuery: string): {
  cleanQuery: string;
  preferredKind: 'auto' | 'movie' | 'tv';
  season: number;
  episode: number;
} {
  let preferredKind: 'auto' | 'movie' | 'tv' = 'auto';
  if (/\b(?:s[eé]rie|seriado|temporada|epis[oó]dio|ep\s*\d+|s\d{1,2}e\d{1,2}|dorama|tv\s*show)\b/i.test(rawQuery)) {
    preferredKind = 'tv';
  } else if (/\b(?:filme|longa|cinema|movie)\b/i.test(rawQuery)) {
    preferredKind = 'movie';
  }

  let season = 1;
  let episode = 1;
  const seMatch = /\bs(\d{1,2})\s*e(\d{1,3})\b/i.exec(rawQuery);
  if (seMatch) {
    season = Math.max(1, Number(seMatch[1]));
    episode = Math.max(1, Number(seMatch[2]));
    preferredKind = 'tv';
  } else {
    const sMatch = /\b(?:temporada|season|t)\s*(\d{1,2})\b/i.exec(rawQuery);
    const eMatch = /\b(?:epis[oó]dio|episode|ep|e)\s*(\d{1,3})\b/i.exec(rawQuery);
    if (sMatch) {
      season = Math.max(1, Number(sMatch[1]));
      preferredKind = 'tv';
    }
    if (eMatch) {
      episode = Math.max(1, Number(eMatch[1]));
      preferredKind = 'tv';
    }
  }

  const cleanQuery = rawQuery
    .replace(
      /^(?:loid[,\s]+)?(?:por\s+favor[,\s]+)?(?:pesquisa|pesquise|busca|busque|procura|procure|encontra|encontre|baixa|baixe|quero\s+(?:assistir|ver|baixar)|assista|assistir|me\s+(?:d[aá]|manda|envia|entrega))\s+(?:por\s+|o\s+|a\s+|um\s+|uma\s+)?(?:filme|s[eé]rie|seriado|longa)?\s*/i,
      ''
    )
    .replace(/\bs\d{1,2}\s*e\d{1,3}\b/gi, '')
    .replace(/\b(?:temporada|season)\s*\d{1,2}\b/gi, '')
    .replace(/\b(?:epis[oó]dio|episode|ep)\s*\d{1,3}\b/gi, '')
    .replace(/\b(?:e\s+me\s+(?:entrega|d[aá]|manda|envia)|para\s+(?:assistir|baixar)|em\s+mp4|em\s+hd|dublado|legendado|completo|por\s+favor)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { cleanQuery, preferredKind, season, episode };
}

export function looksLikeEnglishOverview(text: string): boolean {
  const clean = (text || '').trim();
  if (clean.length < 18) return false;
  if (/[ãõçáéíóúâêôà]/i.test(clean)) return false;
  const ptHits = (clean.match(/\b(?:uma?|para|com|que|não|dos|das|pelo|pela|após|sobre|quando|entre|sua|seu|seus|suas)\b/gi) || []).length;
  const enHits = (clean.match(/\b(?:the|and|with|his|her|when|after|into|from|that|this|who|young|their|ocean|island|world|life|journey|discovers|must)\b/gi) || []).length;
  return enHits >= 3 && enHits > ptHits;
}

export function appendPortugueseSubtitleHint(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (/vidsrc|vidrock|mapple|atlantic|vidapi|fmov/i.test(u.hostname)) {
      if (!u.searchParams.has('ds_lang')) u.searchParams.set('ds_lang', 'pt');
      if (!u.searchParams.has('sub_lang')) u.searchParams.set('sub_lang', 'pt');
      if (!u.searchParams.has('lang')) u.searchParams.set('lang', 'pt');
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

async function ensurePortugueseOverview(title: string, desc?: string): Promise<string | undefined> {
  const clean = (desc || '').trim();
  if (!clean) return undefined;
  if (!looksLikeEnglishOverview(clean)) return clean;

  try {
    const spec = resolveBuiltinAiModel('omega-gpt-4o-mini');
    const prompt = `Traduza a sinopse abaixo de "${title}" para Português do Brasil natural:\n\n${clean.slice(0, 900)}`;
    const translated = await callSingleAiModel(
      spec,
      [
        {
          role: 'user',
          rawContent: prompt,
          enrichedContent: prompt,
          images: [],
          files: [],
        },
      ],
      'Você é um tradutor cinematográfico. Traduza apenas a sinopse para Português do Brasil de forma natural, fiel e objetiva em um único parágrafo, sem aspas nem introduções.',
      undefined,
      AbortSignal.timeout(4800),
      4500,
      true
    );
    const out = (translated.ok ? translated.text : '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (out.length >= 16 && !looksLikeEnglishOverview(out)) {
      return out;
    }
  } catch {
    // keep original synopsis when translation service is slow
  }
  return clean;
}

export async function resolveMovieSearchMarkdown(rawQuery: string): Promise<
  | { ok: true; markdown: string }
  | { ok: false; error: string }
> {
  const parsedQuery = parseMovieSeriesQuery(rawQuery);
  const cleanQuery = parsedQuery.cleanQuery;

  if (!cleanQuery) {
    return {
      ok: false,
      error: 'Informe o nome do filme ou série (ex.: "pesquisa o filme Avatar" ou "série Stranger Things S01E01").',
    };
  }

  // If user pasted a direct URL, prepare verified proxy streaming playback
  if (/^https?:\/\//i.test(cleanQuery)) {
    const proxyPlay = `/api/media/proxy?url=${encodeURIComponent(cleanQuery)}`;
    return {
      ok: true,
      markdown: [
        'Link de vídeo preparado para reprodução ao vivo:',
        '',
        ':::video',
        'title: Vídeo em Streaming',
        `url: ${proxyPlay}`,
        `directUrl: ${cleanQuery}`,
        'source: Link Direto',
        ':::',
      ].join('\n'),
    };
  }

  interface MovieMatch {
    subjectId: string;
    detailPath: string;
    title: string;
    originalTitle?: string;
    mediaType: 'movie' | 'tv';
    tmdbId?: number;
    description?: string;
    genre?: string;
    releaseDate?: string;
    imdb?: string;
    cover?: string;
  }

  interface MovieQuality {
    quality: string;
    streamUrl: string;
    size?: string;
    sourceTag?: string;
    isBrowserPlayableMp4: boolean;
  }

  interface EmbedServerOption {
    label: string;
    url: string;
  }

  // 1. Metadata & TMDB resolution (also translates Portuguese titles like "Homem Aranha" -> original English title!)
  const searchTmdb = async (): Promise<{
    tmdbId?: number;
    mediaType: 'movie' | 'tv';
    title?: string;
    originalTitle?: string;
    year?: string;
    description?: string;
    poster?: string;
    rating?: string;
  } | null> => {
    try {
      const searchType = parsedQuery.preferredKind === 'tv' ? 'tv' : 'movie';
      const tryTypes = parsedQuery.preferredKind === 'auto' ? ['movie', 'tv'] : [searchType];

      for (const t of tryTypes) {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/TMDB`);
        u.searchParams.set('action', 'search');
        u.searchParams.set('type', t);
        u.searchParams.set('query', cleanQuery);
        u.searchParams.set('language', 'pt-BR');
        const r = await fetch(u.toString(), { signal: AbortSignal.timeout(7000) });
        if (!r.ok) continue;
        const j = (await r.json().catch(() => null)) as {
          data?: {
            results?: Array<{
              id?: number;
              type?: 'movie' | 'tv';
              title?: string;
              original_title?: string;
              original_name?: string;
              name?: string;
              year?: string;
              overview?: string;
              poster?: string;
              rating?: number;
            }>;
          };
        } | null;
        const results = j?.data?.results || [];
        if (results.length === 0) continue;

        results.sort((a, b) => {
          const sa = Math.max(
            computeTitleSimilarity(cleanQuery, a.title || a.name || ''),
            computeTitleSimilarity(cleanQuery, a.original_title || a.original_name || '')
          );
          const sb = Math.max(
            computeTitleSimilarity(cleanQuery, b.title || b.name || ''),
            computeTitleSimilarity(cleanQuery, b.original_title || b.original_name || '')
          );
          return sb - sa;
        });

        const top = results[0];
        if (!top?.id) continue;

        // Fetch detail to grab canonical English original_title & PT-BR overview
        let orig = top.original_title || top.original_name || top.title || top.name;
        let desc = top.overview;
        let yr = top.year;
        try {
          const du = new URL(`${OMEGATECH_BASE_URL}/api/movie/TMDB`);
          du.searchParams.set('action', 'detail');
          du.searchParams.set('type', t);
          du.searchParams.set('id', String(top.id));
          du.searchParams.set('language', 'pt-BR');
          const dr = await fetch(du.toString(), { signal: AbortSignal.timeout(5500) });
          if (dr.ok) {
            const dj = (await dr.json().catch(() => null)) as {
              data?: {
                original_title?: string;
                original_name?: string;
                title?: string;
                name?: string;
                overview?: string;
                release_date?: string;
                first_air_date?: string;
              };
            } | null;
            if (dj?.data) {
              orig = dj.data.original_title || dj.data.original_name || orig;
              desc = dj.data.overview || desc;
              yr = dj.data.release_date?.slice(0, 4) || dj.data.first_air_date?.slice(0, 4) || yr;
            }
          }
        } catch {
          // ignore detail timeout
        }

        return {
          tmdbId: top.id,
          mediaType: t === 'tv' ? 'tv' : 'movie',
          title: top.title || top.name || orig,
          originalTitle: orig,
          year: yr,
          description: desc,
          poster: top.poster,
          rating: typeof top.rating === 'number' && top.rating > 0 ? top.rating.toFixed(1) : undefined,
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  const searchVidboxMeta = async (): Promise<{
    tmdbId?: number;
    mediaType: 'movie' | 'tv';
    title?: string;
    year?: string;
    description?: string;
    poster?: string;
    rating?: number;
    embedUrl?: string;
  } | null> => {
    try {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/Vidbox`);
      u.searchParams.set('action', 'search');
      u.searchParams.set('query', cleanQuery);
      u.searchParams.set('limit', '4');
      if (parsedQuery.preferredKind === 'tv') {
        u.searchParams.set('season', String(parsedQuery.season));
        u.searchParams.set('episode', String(parsedQuery.episode));
      }
      const r = await fetch(u.toString(), { signal: AbortSignal.timeout(7000) });
      if (!r.ok) return null;
      const json = (await r.json().catch(() => null)) as {
        results?: Array<{
          id?: number;
          type?: string;
          title?: string;
          year?: string;
          description?: string;
          poster?: string;
          rating?: number;
          embed?: string;
          servers?: Array<{ name?: string; url?: string }>;
        }>;
      } | null;
      const items = json?.results || [];
      if (items.length === 0) return null;
      items.sort(
        (a, b) =>
          computeTitleSimilarity(cleanQuery, b.title || '') -
          computeTitleSimilarity(cleanQuery, a.title || '')
      );
      const top = items[0];
      const blockedVidboxPattern = /vidfast|vidplus|vidly\.pro|yapgrid|vidrift|vidmario|111movies|vidcine|videm/i;
      const bestServer =
        top.servers?.find(
          (s) =>
            s.url &&
            !blockedVidboxPattern.test(s.url) &&
            /vidsrc|vidrock|mapple|ythd|atlantic|vidapi|fmov/i.test(s.url)
        )?.url ||
        (top.embed && !blockedVidboxPattern.test(top.embed) ? top.embed : undefined) ||
        top.servers?.find((s) => s.url && !blockedVidboxPattern.test(s.url))?.url;
      return {
        tmdbId: top.id,
        mediaType: top.type === 'tv' ? 'tv' : 'movie',
        title: top.title,
        year: top.year,
        description: top.description,
        poster: top.poster,
        rating: top.rating,
        embedUrl: bestServer && /^https?:\/\//i.test(bestServer) ? bestServer : undefined,
      };
    } catch {
      return null;
    }
  };

  // Run TMDB + Vidbox metadata lookup in parallel first
  const [tmdbRes, vbRes] = await Promise.all([searchTmdb(), searchVidboxMeta()]);

  const searchVariants = Array.from(
    new Set(
      [
        cleanQuery,
        tmdbRes?.originalTitle,
        tmdbRes?.originalTitle && tmdbRes?.year ? `${tmdbRes.originalTitle} ${tmdbRes.year}` : undefined,
        vbRes?.title,
        vbRes?.title && vbRes?.year ? `${vbRes.title} ${vbRes.year}` : undefined,
      ]
        .filter((s): s is string => Boolean(s && s.trim()))
        .map((s) => s.trim())
    )
  ).slice(0, 3);

  const resolvedTmdbId = tmdbRes?.tmdbId || vbRes?.tmdbId;
  const resolvedMediaType: 'movie' | 'tv' =
    parsedQuery.preferredKind !== 'auto'
      ? parsedQuery.preferredKind
      : tmdbRes?.mediaType || vbRes?.mediaType || 'movie';
  const preferredYear = tmdbRes?.year || vbRes?.year;

  // 2. Fetch SFlix multi-server live embed sources (verified iframe-friendly hosts!)
  const fetchSFlixServers = async (): Promise<EmbedServerOption[]> => {
    if (!resolvedTmdbId) return [];
    try {
      const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/SFlix`);
      u.searchParams.set('action', 'sources');
      u.searchParams.set('tmdb', String(resolvedTmdbId));
      u.searchParams.set('type', resolvedMediaType);
      if (resolvedMediaType === 'tv') {
        u.searchParams.set('season', String(parsedQuery.season));
        u.searchParams.set('episode', String(parsedQuery.episode));
      }
      const r = await fetch(u.toString(), { signal: AbortSignal.timeout(7500) });
      if (!r.ok) return [];
      const j = (await r.json().catch(() => null)) as {
        servers?: Array<{ slug?: string; name?: string; status?: string; embed?: string }>;
      } | null;
      const blockedHostPattern =
        /vidfast\.|vidly\.pro|yapgrid\.com|vidrift\.net|vidplus\.to|vidmario\.net|111movies|videm\.buzz|vidcine/i;
      const rawServers = (j?.servers || []).filter(
        (s) => s.embed && /^https?:\/\//i.test(s.embed) && !blockedHostPattern.test(s.embed)
      );
      if (rawServers.length === 0) return [];

      // Prioritize hosts verified live in mobile Chrome iframes (no frame-ancestors block, no anti-embed banners)
      const preferredOrder = [
        'vidsrc-pm',
        'vidrock',
        'mappletv-uk',
        'atlantic',
        'vidcine',
        'vidapi',
        'fmov',
        'ythd',
      ];
      rawServers.sort((a, b) => {
        const ia = preferredOrder.indexOf(a.slug || '');
        const ib = preferredOrder.indexOf(b.slug || '');
        const ra = ia === -1 ? 99 : ia;
        const rb = ib === -1 ? 99 : ib;
        return ra - rb;
      });

      const candidates = rawServers.slice(0, 6);
      const checked = await Promise.all(
        candidates.map(async (srv) => {
          try {
            const resp = await fetch(srv.embed!, {
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                Referer: 'https://sflix.to/',
              },
              signal: AbortSignal.timeout(5000),
            });
            const finalUrl = resp.url || srv.embed!;
            if (blockedHostPattern.test(finalUrl)) return null;
            const snippet = await resp.text().catch(() => '');
            if (
              isEmbeddableIframeResponse(
                resp.status,
                resp.headers.get('x-frame-options'),
                resp.headers.get('content-security-policy'),
                snippet.slice(0, 2000)
              )
            ) {
              return {
                label: srv.name || srv.slug || 'Player',
                url: appendPortugueseSubtitleHint(srv.embed!),
              };
            }
          } catch {
            // skip unreachable server
          }
          return null;
        })
      );

      const live = checked.filter((c): c is EmbedServerOption => Boolean(c));
      if (live.length > 0) return live.slice(0, 4);
      return candidates
        .slice(0, 3)
        .map((s) => ({
          label: s.name || s.slug || 'Streaming',
          url: appendPortugueseSubtitleHint(s.embed!),
        }));
    } catch {
      return [];
    }
  };

  // 3. Search Sinhalasub -> Pixeldrain verified direct MP4s (movies AND TV series episodes!)
  const searchPixeldrainVerified = async (): Promise<{
    title?: string;
    cover?: string;
    description?: string;
    imdb?: string;
    year?: string;
    qualities: MovieQuality[];
  } | null> => {
    for (const qVariant of searchVariants) {
      try {
        const sUrl = new URL(`${OMEGATECH_BASE_URL}/api/movie/sinhalasub`);
        sUrl.searchParams.set('action', 'search');
        sUrl.searchParams.set('query', qVariant);
        const sr = await fetch(sUrl.toString(), { signal: AbortSignal.timeout(8000) });
        if (!sr.ok) continue;
        const sj = (await sr.json().catch(() => null)) as {
          data?: { items?: Array<{ title?: string; url?: string; type?: string }> };
        } | null;

        const baseTitle = tmdbRes?.originalTitle || cleanQuery;
        const items = (sj?.data?.items || []).filter((it) => {
          if (!it.url) return false;
          const isTvItem = /\/tvshows\//i.test(it.url);
          const isMovieItem = /\/movies\//i.test(it.url);
          if (resolvedMediaType === 'tv' && !isTvItem) return false;
          if (resolvedMediaType === 'movie' && !isMovieItem) return false;
          return (
            computeTitleSimilarity(qVariant, it.title || '') >= 0.75 ||
            computeTitleSimilarity(baseTitle, it.title || '') >= 0.75
          );
        });
        if (items.length === 0) continue;

        items.sort(
          (a, b) =>
            Math.max(
              computeTitleSimilarity(baseTitle, b.title || '', preferredYear),
              computeTitleSimilarity(cleanQuery, b.title || '', preferredYear)
            ) -
            Math.max(
              computeTitleSimilarity(baseTitle, a.title || '', preferredYear),
              computeTitleSimilarity(cleanQuery, a.title || '', preferredYear)
            )
        );
        const chosen = items[0];
        if (!chosen?.url) continue;

        const dUrl = new URL(`${OMEGATECH_BASE_URL}/api/movie/sinhalasub`);
        dUrl.searchParams.set('action', 'detail');
        dUrl.searchParams.set('url', chosen.url);
        const dr = await fetch(dUrl.toString(), { signal: AbortSignal.timeout(9000) });
        if (!dr.ok) continue;
        const dj = (await dr.json().catch(() => null)) as {
          data?: {
            title?: string;
            poster?: string;
            description?: string;
            meta?: { imdb?: string; year?: string };
            downloadLinks?: Array<{ host?: string; tab?: string; href?: string }>;
            episodes?: Array<{ url?: string; title?: string }>;
          };
        } | null;

        let targetDownloadLinks = dj?.data?.downloadLinks || [];

        // If series, resolve matching SxxExx episode page for its Pixeldrain links
        if (resolvedMediaType === 'tv' && Array.isArray(dj?.data?.episodes) && dj!.data!.episodes!.length > 0) {
          const sePattern = new RegExp(
            `s0?${parsedQuery.season}e0?${parsedQuery.episode}\\b`,
            'i'
          );
          const epHit =
            dj!.data!.episodes!.find((ep) => sePattern.test(ep.url || '') || sePattern.test(ep.title || '')) ||
            dj!.data!.episodes![0];
          if (epHit?.url) {
            const epUrl = new URL(`${OMEGATECH_BASE_URL}/api/movie/sinhalasub`);
            epUrl.searchParams.set('action', 'detail');
            epUrl.searchParams.set('url', epHit.url);
            const epr = await fetch(epUrl.toString(), { signal: AbortSignal.timeout(8000) });
            if (epr.ok) {
              const epj = (await epr.json().catch(() => null)) as {
                data?: { downloadLinks?: Array<{ host?: string; tab?: string; href?: string }> };
              } | null;
              if (epj?.data?.downloadLinks?.length) {
                targetDownloadLinks = epj.data.downloadLinks;
              }
            }
          }
        }

        const pdLinks = targetDownloadLinks
          .filter((l) => l.href && /pixeldrain/i.test(`${l.host || ''} ${l.tab || ''}`))
          .slice(0, 6);
        if (pdLinks.length === 0) continue;

        const verifiedQualities: MovieQuality[] = [];
        for (const link of pdLinks) {
          try {
            const pageRes = await fetch(link.href!, {
              headers: { 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(6500),
            });
            if (!pageRes.ok) continue;
            const html = await pageRes.text();
            const pdMatch = /pixeldrain\.com\/(?:u|api\/file)\/([A-Za-z0-9]+)/i.exec(html);
            if (!pdMatch?.[1]) continue;
            const fileId = pdMatch[1];
            const infoRes = await fetch(`https://pixeldrain.com/api/file/${fileId}/info`, {
              signal: AbortSignal.timeout(5500),
            });
            if (!infoRes.ok) continue;
            const info = (await infoRes.json().catch(() => null)) as {
              success?: boolean;
              name?: string;
              size?: number;
              mime_type?: string;
              can_download?: boolean;
            } | null;
            if (!info?.success || !info.can_download || !/^video\//i.test(info.mime_type || '')) continue;

            const fileUrl = `https://pixeldrain.com/api/file/${fileId}`;
            const reachable = await probeVerifiedMediaStream(fileUrl, 'video');
            if (!reachable) continue;

            const isMp4 = /mp4/i.test(info.mime_type || '') || /\.mp4$/i.test(info.name || '');
            const qMatch = /\b(2160p|1080p|720p|480p|360p)\b/i.exec(info.name || '');
            verifiedQualities.push({
              quality: qMatch?.[1] || (isMp4 ? 'HD MP4' : 'HD Vídeo'),
              streamUrl: fileUrl,
              size: info.size ? String(info.size) : undefined,
              sourceTag: isMp4 ? 'Pixeldrain MP4' : 'Pixeldrain Streaming',
              isBrowserPlayableMp4: isMp4,
            });
            if (verifiedQualities.filter((q) => q.isBrowserPlayableMp4).length >= 2) break;
          } catch {
            // continue checking remaining Pixeldrain mirrors
          }
        }

        if (verifiedQualities.length > 0) {
          verifiedQualities.sort((a, b) => Number(b.isBrowserPlayableMp4) - Number(a.isBrowserPlayableMp4));
          return {
            title: dj?.data?.title?.split('|')[0]?.trim() || chosen.title?.split('|')[0]?.trim(),
            cover: dj?.data?.poster,
            description: dj?.data?.description,
            imdb: dj?.data?.meta?.imdb || undefined,
            year: dj?.data?.meta?.year || undefined,
            qualities: verifiedQualities,
          };
        }
      } catch {
        // try next query variant
      }
    }
    return null;
  };

  // 4. MovieBox search across pro-4, pro-3, and pro2 (prioritizing Portuguese/PT-BR when available)
  const searchMovieBoxVerified = async (): Promise<{
    match: MovieMatch | null;
    qualities: MovieQuality[];
  }> => {
    const qUse = tmdbRes?.originalTitle || cleanQuery;
    const searchUrls = [
      (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro2`);
        u.searchParams.set('action', 'search');
        u.searchParams.set('keyword', qUse);
        u.searchParams.set('language', 'pt');
        return u.toString();
      })(),
      (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro-4`);
        u.searchParams.set('action', 'search');
        u.searchParams.set('q', qUse);
        return u.toString();
      })(),
      (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro-3`);
        u.searchParams.set('action', 'search');
        u.searchParams.set('query', qUse);
        return u.toString();
      })(),
    ];

    let bestMovie: MovieMatch | null = null;
    for (const sUrl of searchUrls) {
      try {
        const r = await fetch(sUrl, { signal: AbortSignal.timeout(7500) });
        if (!r.ok) continue;
        const json = (await r.json().catch(() => null)) as {
          data?: {
            items?: Array<{
              subjectId?: string;
              subjectType?: number;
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
        } | null;

        const items = (json?.data?.items || []).filter((i) => i.subjectId && i.detailPath);
        if (items.length === 0) continue;

        items.sort(
          (a, b) =>
            computeTitleSimilarity(qUse, b.title || '', preferredYear) -
            computeTitleSimilarity(qUse, a.title || '', preferredYear)
        );
        const hit = items[0];
        if (hit?.subjectId && hit?.detailPath) {
          bestMovie = {
            subjectId: hit.subjectId,
            detailPath: hit.detailPath,
            title: hit.title || qUse,
            mediaType: hit.subjectType === 2 ? 'tv' : 'movie',
            description: hit.description,
            genre: hit.genre,
            releaseDate: hit.releaseDate,
            imdb: hit.imdbRatingValue,
            cover: hit.cover?.url || hit.thumbnail,
          };
          break;
        }
      } catch {
        // continue
      }
    }

    if (!bestMovie) return { match: null, qualities: [] };

    const verified: MovieQuality[] = [];
    const sourceEndpoints = [
      (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro2`);
        u.searchParams.set('action', 'sources');
        u.searchParams.set('subjectId', bestMovie.subjectId);
        u.searchParams.set('detailPath', bestMovie.detailPath);
        u.searchParams.set('language', 'pt');
        if (resolvedMediaType === 'tv') {
          u.searchParams.set('se', String(parsedQuery.season));
          u.searchParams.set('ep', String(parsedQuery.episode));
        }
        return u.toString();
      })(),
      (() => {
        const u = new URL(`${OMEGATECH_BASE_URL}/api/movie/MovieBox-pro-4`);
        u.searchParams.set('action', 'sources');
        u.searchParams.set('subjectId', bestMovie.subjectId);
        u.searchParams.set('detailPath', bestMovie.detailPath);
        if (resolvedMediaType === 'tv') {
          u.searchParams.set('se', String(parsedQuery.season));
          u.searchParams.set('ep', String(parsedQuery.episode));
        }
        return u.toString();
      })(),
    ];

    for (const srcUrl of sourceEndpoints) {
      if (verified.length > 0) break;
      try {
        const r = await fetch(srcUrl, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) continue;
        const json = (await r.json().catch(() => null)) as {
          data?: {
            qualities?: Array<{
              quality?: string;
              language?: string;
              directUrl?: string;
              streamUrl?: string;
              downloadUrl?: string;
              size?: string;
            }>;
            streams?: Array<{
              quality?: string;
              url?: string;
              directUrl?: string;
            }>;
          };
        } | null;

        const rawQualities = [
          ...(json?.data?.qualities || []).map((q) => ({
            quality: q.quality || 'HD MP4',
            cand: q.directUrl || q.streamUrl || q.downloadUrl,
            size: q.size,
            lang: q.language,
          })),
          ...(json?.data?.streams || []).map((s) => ({
            quality: s.quality || 'HD MP4',
            cand: s.directUrl || s.url,
            size: undefined,
            lang: undefined,
          })),
        ];

        rawQualities.sort((a, b) => {
          const pa = /pt|por|dub/i.test(a.lang || a.quality || '') ? 1 : 0;
          const pb = /pt|por|dub/i.test(b.lang || b.quality || '') ? 1 : 0;
          return pb - pa;
        });

        for (const q of rawQualities.slice(0, 4)) {
          if (q.cand && /^https?:\/\//i.test(q.cand)) {
            const ok = await probeVerifiedMediaStream(q.cand, 'video');
            if (ok) {
              verified.push({
                quality: String(q.quality || 'HD MP4'),
                streamUrl: q.cand,
                size: q.size,
                sourceTag: /pt|por|dub/i.test(q.lang || '')
                  ? 'MP4 Direto · PT-BR'
                  : 'MP4 Direto HD',
                isBrowserPlayableMp4: true,
              });
              break;
            }
          }
        }
      } catch {
        // ignore if mirror blocks server probe
      }
    }

    return { match: bestMovie, qualities: verified };
  };

  // Run streaming media resolvers in parallel
  const [pdRes, mbRes, sflixServers] = await Promise.all([
    searchPixeldrainVerified(),
    searchMovieBoxVerified(),
    fetchSFlixServers(),
  ]);

  const bestMeta: {
    title: string;
    description?: string;
    genre?: string;
    year?: string;
    imdb?: string;
    cover?: string;
  } | null =
    tmdbRes?.title
      ? {
          title: tmdbRes.title,
          description: tmdbRes.description || mbRes.match?.description || vbRes?.description,
          genre: mbRes.match?.genre,
          year: tmdbRes.year || mbRes.match?.releaseDate?.slice(0, 4) || vbRes?.year,
          imdb: tmdbRes.rating || mbRes.match?.imdb || (vbRes?.rating ? vbRes.rating.toFixed(1) : undefined),
          cover: tmdbRes.poster || pdRes?.cover || mbRes.match?.cover || vbRes?.poster,
        }
      : pdRes
        ? {
            title: pdRes.title || cleanQuery,
            description: pdRes.description,
            year: pdRes.year,
            imdb: pdRes.imdb,
            cover: pdRes.cover,
          }
        : mbRes.match
          ? {
              title: mbRes.match.title,
              description: mbRes.match.description,
              genre: mbRes.match.genre,
              year: mbRes.match.releaseDate?.slice(0, 4),
              imdb: mbRes.match.imdb,
              cover: mbRes.match.cover,
            }
          : vbRes
            ? {
                title: vbRes.title || cleanQuery,
                description: vbRes.description,
                year: vbRes.year,
                imdb: vbRes.rating ? vbRes.rating.toFixed(1) : undefined,
                cover: vbRes.poster,
              }
            : null;

  if (!bestMeta) {
    return {
      ok: false,
      error: `Não encontrei "${cleanQuery}" no catálogo agora. Tente outro título ou informe o nome original.`,
    };
  }

  bestMeta.description = await ensurePortugueseOverview(bestMeta.title, bestMeta.description);

  const allVerifiedQualities: MovieQuality[] = [
    ...(pdRes?.qualities || []),
    ...mbRes.qualities,
  ];
  allVerifiedQualities.sort((a, b) => Number(b.isBrowserPlayableMp4) - Number(a.isBrowserPlayableMp4));

  // Combine SFlix verified iframe servers + Vidbox embed fallback (with PT-BR subtitle hints)
  const embedServers: EmbedServerOption[] = [...sflixServers];
  if (vbRes?.embedUrl) {
    const hintedVidbox = appendPortugueseSubtitleHint(vbRes.embedUrl);
    if (!embedServers.some((s) => s.url === hintedVidbox)) {
      embedServers.push({ label: 'Vidbox', url: hintedVidbox });
    }
  }
  const primaryEmbed = embedServers[0]?.url;

  const playableMp4 =
    allVerifiedQualities.find((q) => q.isBrowserPlayableMp4) ||
    allVerifiedQualities[0];

  const episodeLabel =
    resolvedMediaType === 'tv'
      ? ` · T${String(parsedQuery.season).padStart(2, '0')}E${String(parsedQuery.episode).padStart(2, '0')}`
      : '';

  const metaBits = [
    bestMeta.year ? bestMeta.year.slice(0, 4) : '',
    resolvedMediaType === 'tv' ? `Série${episodeLabel}` : bestMeta.genre || 'Filme',
    bestMeta.imdb ? `IMDb ${bestMeta.imdb}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  if (!playableMp4 && !primaryEmbed) {
    const lines = [
      `Encontrei **${bestMeta.title}**${metaBits ? ` (${metaBits})` : ''}, mas nenhum servidor de streaming respondeu agora. Tente novamente em instantes.`,
      bestMeta.description ? `\n> ${bestMeta.description}` : '',
    ].filter(Boolean);
    return { ok: true, markdown: lines.join('\n') };
  }

  const playUrl = playableMp4?.isBrowserPlayableMp4
    ? `/api/media/proxy?url=${encodeURIComponent(playableMp4.streamUrl)}`
    : '';
  const downloadHref = playableMp4?.streamUrl
    ? `/api/media/proxy?download=1&url=${encodeURIComponent(playableMp4.streamUrl)}`
    : '';

  const lines = [
    `### ${bestMeta.title}${metaBits ? ` · ${metaBits}` : ''}`,
    '',
    ...(bestMeta.cover ? [`![${bestMeta.title}](${bestMeta.cover})`, ''] : []),
    ...(bestMeta.description ? [`${bestMeta.description}`, ''] : []),
    ':::video',
    `title: ${bestMeta.title}${episodeLabel}${playableMp4 ? ` (${playableMp4.quality})` : ''}`,
    ...(playUrl ? [`url: ${playUrl}`] : []),
    ...(downloadHref ? [`downloadUrl: ${downloadHref}`] : []),
    ...(primaryEmbed ? [`embedUrl: ${primaryEmbed}`] : []),
    ...(embedServers.length > 0
      ? [`embedServers: ${embedServers.map((s) => `${s.label}|${s.url}`).join(' ; ')}`]
      : []),
    `source: ${playableMp4?.sourceTag || `${embedServers[0]?.label || 'Streaming'} (${resolvedMediaType === 'tv' ? 'Série' : 'Filme'} · Legenda PT)`}`,
    ':::',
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

  let title = cleanQuery;
  let artist = 'LOID Música';
  let thumbnail = '';
  let durationLabel = 'MP3';
  let sourceUrl = '';
  let audioStreamUrl = '';
  let audioDownloadUrl = '';
  let fileExt: 'mp3' | 'm4a' = 'mp3';

  // 1. Primary verified source: OmegaTech Spotify-dl (serves verified HTTP 206 ID3 MP3 bytes)
  try {
    const su = new URL(`${OMEGATECH_BASE_URL}/api/download/Spotify-dl`);
    su.searchParams.set('action', 'search');
    su.searchParams.set('query', cleanQuery);
    const sr = await fetch(su.toString(), { signal: AbortSignal.timeout(10000) });
    if (sr.ok) {
      const sj = (await sr.json().catch(() => null)) as {
        data?: Array<{
          id?: string;
          title?: string;
          name?: string;
          artist?: string;
          artists?: string;
          cover?: string;
          thumbnail?: string;
          duration?: string | number;
          duration_ms?: number;
          url?: string;
        }>;
        results?: Array<{
          id?: string;
          title?: string;
          name?: string;
          artist?: string;
          artists?: string;
          cover?: string;
          thumbnail?: string;
          duration?: string | number;
          duration_ms?: number;
          url?: string;
        }>;
      } | null;
      const track = sj?.data?.[0] || sj?.results?.[0];
      if (track?.id) {
        const du = new URL(`${OMEGATECH_BASE_URL}/api/download/Spotify-dl`);
        du.searchParams.set('action', 'download');
        du.searchParams.set('id', track.id);
        const dr = await fetch(du.toString(), { signal: AbortSignal.timeout(14000) });
        if (dr.ok) {
          const dj = (await dr.json().catch(() => null)) as {
            download_mp3?: string;
            url?: string;
            title?: string;
            artist?: string;
            cover?: string;
            duration?: string;
            data?: { download_mp3?: string; url?: string; title?: string; artist?: string; cover?: string };
          } | null;
          const candidateUrl = dj?.download_mp3 || dj?.data?.download_mp3 || dj?.url || dj?.data?.url;
          if (candidateUrl && /^https?:\/\//i.test(candidateUrl)) {
            const valid = await probeVerifiedMediaStream(candidateUrl, 'audio');
            if (valid) {
              audioStreamUrl = `/api/media/proxy?url=${encodeURIComponent(candidateUrl)}`;
              title = dj?.title || dj?.data?.title || track.title || track.name || title;
              artist = dj?.artist || dj?.data?.artist || track.artist || track.artists || artist;
              thumbnail = dj?.cover || dj?.data?.cover || track.cover || track.thumbnail || '';
              sourceUrl = track.url || '';
              if (typeof track.duration === 'string' && track.duration.includes(':')) {
                durationLabel = track.duration;
              } else if (typeof track.duration_ms === 'number' && track.duration_ms > 0) {
                const totalSec = Math.round(track.duration_ms / 1000);
                durationLabel = `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
              }
              fileExt = 'mp3';
            }
          }
        }
      }
    }
  } catch {
    // fallback to Audiomack
  }

  // 2. Secondary verified source: OmegaTech Audiomack (serves verified HTTP 206 audio/mp4 M4A bytes)
  if (!audioStreamUrl) {
    try {
      const au = new URL(`${OMEGATECH_BASE_URL}/api/download/audiomack`);
      au.searchParams.set('action', 'search');
      au.searchParams.set('q', cleanQuery);
      const ar = await fetch(au.toString(), { signal: AbortSignal.timeout(10000) });
      if (ar.ok) {
        const aj = (await ar.json().catch(() => null)) as {
          data?: {
            results?: Array<{
              id?: string | number;
              title?: string;
              artist?: string;
              uploader?: string;
              image?: string;
              duration?: number;
              url?: string;
            }>;
          };
          results?: Array<{
            id?: string | number;
            title?: string;
            artist?: string;
            uploader?: string;
            image?: string;
            duration?: number;
            url?: string;
          }>;
        } | null;
        const track = aj?.data?.results?.[0] || aj?.results?.[0];
        if (track?.id != null) {
          const su = new URL(`${OMEGATECH_BASE_URL}/api/download/audiomack`);
          su.searchParams.set('action', 'stream');
          su.searchParams.set('id', String(track.id));
          const sr = await fetch(su.toString(), { signal: AbortSignal.timeout(12000) });
          if (sr.ok) {
            const sj = (await sr.json().catch(() => null)) as {
              data?: { streamUrl?: string };
              streamUrl?: string;
              url?: string;
            } | null;
            const candidateUrl = sj?.data?.streamUrl || sj?.streamUrl || sj?.url;
            if (candidateUrl && /^https?:\/\//i.test(candidateUrl)) {
              const valid = await probeVerifiedMediaStream(candidateUrl, 'audio');
              if (valid) {
                audioStreamUrl = `/api/media/proxy?url=${encodeURIComponent(candidateUrl)}`;
                title = track.title || title;
                artist = track.artist || track.uploader || 'Audiomack';
                thumbnail = track.image || '';
                sourceUrl = track.url || '';
                if (typeof track.duration === 'number' && track.duration > 0) {
                  durationLabel = `${Math.floor(track.duration / 60)}:${String(Math.round(track.duration) % 60).padStart(2, '0')}`;
                } else {
                  durationLabel = 'M4A';
                }
                fileExt = 'm4a';
              }
            }
          }
        }
      }
    } catch {
      // fallback to SoundCloud HLS
    }
  }

  // 3. Tertiary verified source: ObitoTech SoundCloud routed through our HLS-to-M4A proxy
  if (!audioStreamUrl) {
    try {
      const scu = new URL(`${OBITOTECH_BASE_URL}/downloader/soundcloud`);
      scu.searchParams.set('q', cleanQuery);
      const scr = await fetch(scu.toString(), { signal: AbortSignal.timeout(10000) });
      if (scr.ok) {
        const scj = (await scr.json().catch(() => null)) as {
          result?: {
            results?: Array<{
              title?: string;
              artist?: string;
              artwork?: string;
              duration_ms?: number;
              url?: string;
            }>;
          };
        } | null;
        const track = scj?.result?.results?.[0];
        if (track?.url) {
          const rsu = new URL(`${OBITOTECH_BASE_URL}/downloader/soundcloud`);
          rsu.searchParams.set('q', track.url);
          const rsr = await fetch(rsu.toString(), { signal: AbortSignal.timeout(10000) });
          if (rsr.ok) {
            const rsj = (await rsr.json().catch(() => null)) as {
              result?: { stream_url?: string; title?: string; artist?: string; artwork?: string; duration_ms?: number };
            } | null;
            const hlsUrl = rsj?.result?.stream_url;
            if (hlsUrl && /^https?:\/\//i.test(hlsUrl)) {
              const safeSlug = `${(rsj?.result?.title || track.title || cleanQuery).replace(/[^a-zA-Z0-9À-ÿ _-]+/g, '').trim().slice(0, 50) || 'musica'}.m4a`;
              audioStreamUrl = `/api/media/hls-audio?url=${encodeURIComponent(hlsUrl)}`;
              audioDownloadUrl = `/api/media/hls-audio?url=${encodeURIComponent(hlsUrl)}&download=1&filename=${encodeURIComponent(safeSlug)}`;
              title = rsj?.result?.title || track.title || title;
              artist = rsj?.result?.artist || track.artist || 'SoundCloud';
              thumbnail = rsj?.result?.artwork || track.artwork || '';
              sourceUrl = track.url;
              const dms = rsj?.result?.duration_ms || track.duration_ms || 0;
              if (dms > 0) {
                const sec = Math.round(dms / 1000);
                durationLabel = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
              } else {
                durationLabel = 'M4A';
              }
              fileExt = 'm4a';
            }
          }
        }
      }
    } catch {
      // handled below
    }
  }

  if (!audioStreamUrl) {
    return {
      ok: false,
      error: `Não consegui obter um stream de áudio válido para "${cleanQuery}" agora. Tente incluir o nome do artista ou tentar outra faixa.`,
    };
  }

  const safeSlug = `${title.replace(/[^a-zA-Z0-9À-ÿ _-]+/g, '').trim().slice(0, 50) || 'musica'}.${fileExt}`;
  if (!audioDownloadUrl) {
    audioDownloadUrl = `${audioStreamUrl}&download=1&filename=${encodeURIComponent(safeSlug)}`;
  }

  return {
    ok: true,
    markdown: [
      `Aqui está a música **${title}** pronta para ouvir e baixar em ${fileExt.toUpperCase()}:`,
      '',
      ':::audio',
      `title: ${title.replace(/[\r\n]/g, ' ')}`,
      `artist: ${artist.replace(/[\r\n]/g, ' ')}`,
      `duration: ${durationLabel}`,
      ...(thumbnail ? [`cover: ${thumbnail}`] : []),
      `url: ${audioStreamUrl}`,
      `downloadUrl: ${audioDownloadUrl}`,
      `ext: ${fileExt}`,
      ...(sourceUrl ? [`sourceUrl: ${sourceUrl}`] : []),
      ':::',
    ].join('\n'),
  };
}

export type NaturalToolIntent =
  | { type: 'image'; query: string }
  | { type: 'video'; query: string }
  | { type: 'movie'; query: string }
  | { type: 'music'; query: string }
  | { type: 'game'; query: string }
  | { type: 'website'; query: string }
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

  // Slash or natural Interactive Game creation (2D, 3D, Pixel Art, RPG, Arcade)
  const gameSlash = /^\/(?:jogo|jogos|game|arcade)\s+(.+)$/i.exec(raw);
  const gameNatural =
    /^(?:loid[,\s]+)?(?:por\s+favor[,\s]+)?(?:cria|crie|faz|fa[çc]a|gere|gera|desenvolva|desenvolve|monta|monte|programa|programe|quero\s+(?:um|jogar\s+um)|construa)\s+(?:um\s+|uma\s+)?(?:jogo|game|joguinho|rpg|fps|minigame|arcade)\b(.*)$/i.exec(
      raw
    ) ||
    /\b(?:cria|faz|crie|fa[çc]a|gera|desenvolva)\s+(?:um\s+)?(?:jogo|game)\s+(?:2d|3d|pixel\s*art|estilo|de)\b/i.exec(
      raw
    );
  if (gameSlash || gameNatural) {
    return { type: 'game', query: (gameSlash?.[1] || raw).trim() };
  }

  // Slash or natural Website creation
  const siteSlash = /^\/(?:site|pagina|webpage|landing)\s+(.+)$/i.exec(raw);
  const siteNatural =
    /^(?:loid[,\s]+)?(?:por\s+favor[,\s]+)?(?:cria|crie|faz|fa[çc]a|gere|gera|desenvolva|desenvolve|monta|monte|programa|programe|construa)\s+(?:um\s+|uma\s+)?(?:site|página|landing\s+page|dashboard|e-commerce|loja|portfolio|portfólio)\b(.*)$/i.exec(
      raw
    );
  if (siteSlash || siteNatural) {
    return { type: 'website', query: (siteSlash?.[1] || raw).trim() };
  }

  // Slash or natural Movie & Series search/streaming/download
  const movieSlash = /^\/(?:filme|filmes|serie|s[eé]rie|series|s[eé]ries|movie|cinema)\s+(.+)$/i.exec(raw);
  const movieNatural =
    /^(?:loid[,\s]+)?(?:por\s+favor[,\s]+)?(?:pesquisa|pesquise|busca|busque|procura|procure|encontra|encontre|baixa|baixe|quero\s+(?:assistir|ver|baixar)|assista|assistir|me\s+(?:d[aá]|manda|envia|entrega))(?:\s+por)?\s+(?:o\s+|a\s+|um\s+|uma\s+)?(?:filme|s[eé]rie|seriado|longa)\s+(.+)$/i.exec(
      raw
    ) ||
    /(?:pesquisa|busca|procura|baixa|entrega|assista)\s+(?:o\s+|a\s+)?(?:filme|s[eé]rie|seriado)\s+(.+)/i.exec(raw);
  if (movieSlash || movieNatural) {
    const q = (movieSlash?.[1] || movieNatural?.[1] || '')
      .replace(/\b(?:e\s+me\s+(?:entrega|d[aá]|manda|envia)|para\s+(?:assistir|baixar)|em\s+mp4|em\s+hd|por\s+favor)\b/gi, '')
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
  preferGameCodingChain?: boolean;
  preferWebsiteCodingChain?: boolean;
  fetchedAssets?: LoidCuratedImageItem[];
  rawQuery?: string;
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
      sourceLabel: 'LOID Cinema · Streaming',
    };
  }

  if (intent?.type === 'music') {
    const musicRes = await resolveMusicDownloadMarkdown(intent.query);
    return {
      handledDirectly: musicRes.ok ? musicRes.markdown : musicRes.error,
      sourceLabel: 'LOID Música · Áudio Direto',
    };
  }

  if (intent?.type === 'game') {
    const gameBrief = buildStructuredGameBrief(intent.query);
    const fetchedAssets = await searchLoidImagesAndTextures(intent.query, 'game').catch(() => []);
    const assetsText =
      fetchedAssets.length > 0
        ? `Referências/texturas aprovadas (use com crossOrigin='anonymous' + fallback procedural caso falhe):\n${fetchedAssets
            .slice(0, 4)
            .map((img, i) => `  ${i + 1}. [${img.source}] ${img.url} (${img.title})`)
            .join('\n')}`
        : 'Use sprites em matriz pixel art ou texturas procedurais (Canvas2D / THREE.CanvasTexture).';

    return {
      preferGameCodingChain: true,
      fetchedAssets,
      rawQuery: intent.query,
      injectedContext: [
        'REGRA Nº1 (CRÍTICA, o provedor corta a resposta em poucos tokens): responda SOMENTE com o bloco de código, começando IMEDIATAMENTE no primeiro caractere com ```html:index.html. Proibido escrever qualquer frase de introdução, explicação, resumo ou comentário fora do código (nada de "Aqui está...", "Vou criar...", "Abaixo..."). Cada caractere gasto em texto solto é código que não cabe.',
        `[LOID GAME FORGE 2.1 (${gameBrief.engineMode.toUpperCase()})]`,
        `Título: ${gameBrief.title} | Gênero: ${gameBrief.genre}`,
        'Economize tokens: entregue UM ÚNICO arquivo ```html:index.html completo e autossuficiente (CSS dentro de `<style>` e JS dentro de `<script>` no mesmo arquivo, sem arquivos externos, SEM "// ...").',
        '1) Tela inicial compacta sem rolagem em 320px: título + 2 linhas de instrução + botão INICIAR centralizado.',
        '2) Estados window.gameState (menu|playing|paused|gameover) e document.body.dataset.state, pausa com tecla P/Esc + visibilitychange + postMessage loid-arcade-pad, escudo de 2.8s ao iniciar e deltaTime limitado (`Math.min(0.05, dt)`).',
        '3) Controles completos: teclado (WASD/Setas/Espaço) + ponteiro/arraste + botões táteis >=44px com touch-action: none.',
        '4) Som Web Audio API respeitando window.gameMuted; se 3D, use `https://unpkg.com/three@0.160.0/build/three.min.js` com try/catch e fallback Canvas 2D automático.',
        assetsText,
      ].join('\n'),
    };
  }

  if (intent?.type === 'website') {
    const siteBrief = buildStructuredSiteBrief(intent.query);
    const fetchedImages = await searchLoidImagesAndTextures(intent.query, 'site').catch(() => []);
    const imagesBlock =
      fetchedImages.length > 0
        ? `MÍDIAS CURADAS COM RELEVÂNCIA SEMÂNTICA VERIFICADA (use com referrerpolicy="no-referrer" e fallback SVG caso falhe; NÃO force outras URLs nem misture segmentos):\n${fetchedImages
            .slice(0, 6)
            .map(
              (img, i) =>
                `  ${i + 1}. [papel: ${img.role || 'gallery'} | fonte: ${img.source}] ${img.url} — "${img.title}"`
            )
            .join('\n')}`
        : 'Nenhuma foto externa atingiu relevância mínima — NÃO invente URLs de terceiros: crie composições SVG inline e blocos tipográficos autorais alinhados à marca.';

    return {
      preferWebsiteCodingChain: true,
      fetchedAssets: fetchedImages,
      rawQuery: intent.query,
      injectedContext: [
        'REGRA Nº1 (CRÍTICA, o provedor corta a resposta em poucos tokens): responda SOMENTE com os blocos de código, começando IMEDIATAMENTE no primeiro caractere com ```html:index.html. Proibido escrever qualquer frase de introdução, explicação, resumo ou comentário fora do código (nada de "Aqui está...", "Vou criar...", "Abaixo..."). Cada caractere gasto em texto solto é código que não cabe.',
        '[LOID WEBSITE BUILDER 2.1 — BRIEF ESTRUTURADO & DIREÇÃO DE ARTE AUTORAL]',
        `Segmento: ${siteBrief.segment} | Marca sugerida: ${siteBrief.businessName} | Objetivo: ${siteBrief.primaryGoal}`,
        `Público-alvo: ${siteBrief.targetAudience}`,
        `Direção visual obrigatória (${siteBrief.palette.mode} / arquétipo ${siteBrief.heroArchetype}): fundo ${siteBrief.palette.bg}, superfície ${siteBrief.palette.surface}, texto ${siteBrief.palette.text}, acento ${siteBrief.palette.accent}. Evite copiar layout genérico: respeite exatamente a paleta e o tom deste nicho!`,
        `Seções planejadas: ${siteBrief.sectionsOrder.join(' → ')}`,
        'Economize tokens: entregue UM ÚNICO arquivo ```html:index.html completo e autossuficiente (CSS dentro de `<style>` e JS dentro de `<script>` no mesmo arquivo, sem arquivos externos, SEM "// ...").',
        'Regras técnicas: `<meta name="viewport" content="width=device-width, initial-scale=1.0">`, CSS base imediato sem flash branco/preto incompatível com o tema, sem overflow horizontal em 360px/390px.',
        imagesBlock,
      ].join('\n'),
    };
  }

  if (intent?.type === 'help') {
    return {
      handledDirectly: [
        '### Habilidades integradas do LOID AI',
        '',
        '- **Sites Completos com Domínio /s/** — Peça *"cria um site de cafeteria artesanal"* ou abra o **LOID Studios**',
        '- **Jogos 2D, 3D & Pixel Art ao vivo** — Peça *"cria um jogo 3D de corrida"* ou *"faz um jogo pixel art"* para jogar direto no chat',
        '- **Filmes & Séries ao vivo (Streaming)** — Peça *"pesquisa o filme Avatar"* ou *"assista a série Stranger Things S01E01"*',
        '- **Músicas em MP3 / M4A** — Peça *"me dá a música Believer"* ou *"baixe a música..."*',
        '- **Imagens com Nano Banana** — Peça *"cria uma imagem de um samurai futurista"*',
        '- **Vídeos com Veo IA** — Peça *"gera um vídeo de uma galáxia vermelha girando"*',
        '- **Clima, Wikipédia, GitHub, Dicionário e YouTube** — Pergunte naturalmente em português sem precisar usar barra (`/`)',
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

function deriveConversationSessionKey(conversationId?: string): string {
  const cleaned = String(conversationId || 'default')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  return `loid_chat_${cleaned || 'default'}`;
}

function toAdapterTarget(spec: BuiltinAiModelSpec | RegisteredAiModel): AdapterModelTarget {
  return {
    id: spec.id,
    canonicalId: spec.canonicalId,
    name: spec.name,
    model: spec.model,
    origin: spec.origin || 'neural',
    kind: spec.kind,
    providerId: spec.providerId || (spec.origin === 'core' ? 'omegatech-core' : 'obitotech-neural'),
    adapterId: spec.adapterId || spec.kind,
    endpoint: spec.endpoint,
    queryParam: spec.queryParam,
    systemParam: spec.systemParam,
    extraParams: spec.extraParams,
    preferFallbackFirst: spec.preferFallbackFirst,
    fallbackGetEndpoint: spec.fallbackGetEndpoint,
    fallbackQueryParam: spec.fallbackQueryParam,
    supportsVision: spec.supportsVision,
    supportsFileReading: spec.supportsFileReading,
    supportsReasoning: spec.supportsReasoning,
    supportsSessionMemory: spec.supportsSessionMemory,
    supportsStructuredOutput: spec.supportsStructuredOutput,
  };
}

async function callSingleAiModel(
  spec: BuiltinAiModelSpec | RegisteredAiModel,
  messages: NormalizedMessage[],
  systemInstruction: string,
  primaryImageUrl?: string,
  signal?: AbortSignal,
  timeoutMsOverride?: number,
  skipSecondaryGetFallback = false,
  conversationId?: string,
  visionPreEnriched = false
): Promise<{ ok: boolean; text: string; providerId: string; adapterId: string; error?: string }> {
  const coreFastTimeout =
    spec.origin === 'core' && isCoreUpstreamKnownUnavailable() ? 2600 : undefined;
  const effectiveTimeout = timeoutMsOverride || coreFastTimeout || 12000;
  const hasFileAttachments = messages.some((m) => m.files.length > 0);
  const target = toAdapterTarget(spec);

  const res = await executeWithModelAdapter(target, {
    messages: messages.map((m) => ({ role: m.role, content: m.enrichedContent })),
    systemInstruction,
    primaryImageUrl,
    visionPreEnriched,
    hasFileAttachments,
    conversationId,
    timeoutMs: effectiveTimeout,
    skipSecondaryGetFallback,
    signal,
  });

  const normalizedText = typeof res.text === 'string' ? res.text.trim() : '';
  const effectiveOk = Boolean(res.ok && normalizedText.length > 0);
  const effectiveError = effectiveOk
    ? undefined
    : res.error || (res.ok ? `${spec.name} retornou resposta vazia.` : 'Falha ao consultar provedor.');

  recordMeasuredModelOutcome(spec.id, {
    ok: effectiveOk,
    latencyMs: res.latencyMs,
    degraded: effectiveOk && res.latencyMs > 5500,
    reason: effectiveOk ? `Respondido ao vivo (${res.latencyMs}ms).` : effectiveError,
  });

  return {
    ok: effectiveOk,
    text: effectiveOk ? normalizedText : '',
    providerId: res.providerId,
    adapterId: res.adapterId,
    error: effectiveError,
  };
}

export async function invokeBuiltinModelWithTelemetry(params: {
  modelId: string;
  prompt: string;
  systemInstruction?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{
  ok: boolean;
  text: string;
  latencyMs: number;
  usedModelId: string;
  usedModelName: string;
  providerId?: string;
  adapterId?: string;
  fallbackUsed: boolean;
  error?: string;
}> {
  const started = Date.now();
  const strict = resolveExecutableModelStrict(params.modelId);
  if (!strict.ok) {
    return {
      ok: false,
      text: '',
      latencyMs: 0,
      usedModelId: params.modelId,
      usedModelName: params.modelId,
      fallbackUsed: false,
      error: strict.error,
    };
  }

  const msg: NormalizedMessage = {
    role: 'user',
    rawContent: params.prompt,
    enrichedContent: params.prompt,
    images: [],
    files: [],
  };
  const sys =
    params.systemInstruction ||
    `${LOID_CORE_IDENTITY}\nResponda de forma precisa, objetiva e direta no idioma do pedido.`;

  const res = await callSingleAiModel(
    strict.model,
    [msg],
    sys,
    undefined,
    params.signal,
    params.timeoutMs ?? 12000,
    false
  );
  if (res.ok && !isBrokenAiResponse(res.text)) {
    return {
      ok: true,
      text: res.text,
      latencyMs: Date.now() - started,
      usedModelId: strict.model.id,
      usedModelName: strict.model.name,
      providerId: res.providerId,
      adapterId: res.adapterId,
      fallbackUsed: strict.resolvedViaAlias,
    };
  }

  return {
    ok: false,
    text: '',
    latencyMs: Date.now() - started,
    usedModelId: strict.model.id,
    usedModelName: strict.model.name,
    providerId: res.providerId,
    adapterId: res.adapterId,
    fallbackUsed: strict.resolvedViaAlias,
    error: res.error || `${strict.model.name} indisponível ou excedeu o tempo limite.`,
  };
}

export async function runObitoTechChat(params: {
  modelId?: string;
  mode?: string;
  messages: NormalizedMessage[];
  systemInstruction: string;
  conversationId?: string;
  signal?: AbortSignal;
}): Promise<
  | {
      ok: true;
      text: string;
      usedModelId: string;
      usedModelName: string;
      requestedModelId: string;
      requestedModelName: string;
      providerId: string;
      adapterId: string;
      fallbackUsed: boolean;
      fallbackReason?: string;
      orchestrationSteps?: OrchestrationStepSummary[];
    }
  | { ok: false; error: string }
> {
  const requestedRawId = (params.modelId || '').trim();
  const snapshot = await getUnifiedModelsSnapshot({ customModels: [], forceRefresh: false }).catch(() => null);
  const poolModels = snapshot?.models || getAllAvailableModels();

  let primary: RegisteredAiModel;
  let resolvedViaAlias = false;
  let aliasSource: string | undefined;

  if (requestedRawId) {
    const strict = resolveExecutableModelStrict(requestedRawId, poolModels);
    if (!strict.ok) {
      return {
        ok: false,
        error: strict.error,
      };
    }
    primary = strict.model;
    resolvedViaAlias = strict.resolvedViaAlias;
    aliasSource = strict.aliasOf;
  } else {
    primary =
      poolModels.find((m) => m.id === 'omega-gpt-4o-mini') ||
      poolModels.find((m) => m.id === 'gpt-5.4-mini') ||
      poolModels[0];
  }

  const lastMsg = params.messages[params.messages.length - 1];

  // Check direct / natural-language tool & media skills first
  const skillResult = await maybeExecuteChatSkills(lastMsg, primary.id);
  if (skillResult.handledDirectly) {
    return {
      ok: true,
      text: skillResult.handledDirectly,
      usedModelId: primary.id,
      usedModelName: skillResult.sourceLabel || primary.name,
      requestedModelId: requestedRawId || primary.id,
      requestedModelName: primary.name,
      providerId: primary.providerId,
      adapterId: primary.adapterId,
      fallbackUsed: false,
    };
  }

  // Run Real Vision Pipeline whenever user attached images!
  const hasImages = lastMsg.images.length > 0;
  const visionEnriched = await enrichImagesWithRealVision(params.messages, params.signal);
  const baseMessages = visionEnriched.messages;
  const activeLast = baseMessages[baseMessages.length - 1];
  const anyVisionTextExtracted = activeLast.images.some((i) => Boolean(i.visionDescription || i.ocrText));

  // Explicit guard if user attached image to non-vision model and visual pipeline could not extract content
  if (hasImages && !primary.supportsVision && !anyVisionTextExtracted && !visionEnriched.primaryImageUrl) {
    return {
      ok: false,
      error: `O modelo "${primary.name}" não possui leitura visual nativa e o pré-processamento visual não conseguiu extrair o conteúdo da imagem. Selecione "GPT-4o Mini Vision" ou tente novamente.`,
    };
  }

  const visionFallbackNotice =
    hasImages && !primary.supportsVision && anyVisionTextExtracted
      ? `Leitura visual pré-processada via GPT-4o Mini Vision (modelo ${primary.name} não possui entrada visual nativa).`
      : undefined;

  const effectiveMessages = skillResult.injectedContext
    ? [
        ...baseMessages.slice(0, -1),
        {
          ...activeLast,
          enrichedContent: `${activeLast.enrichedContent}\n\n${skillResult.injectedContext}`,
        },
      ]
    : baseMessages;

  const isCodingForge = Boolean(skillResult.preferGameCodingChain || skillResult.preferWebsiteCodingChain);

  // Prioritize SSL-valid verified endpoints (api.omegatech.app Gpt-4-mini) so TLS/526 issues on
  // secondary neural hosts fail over fast without ever weakening certificate validation.
  const fallbackIds = isCodingForge
    ? [
        'omega-gpt-4o-mini',
        'gpt-5.4-mini',
        'claude-haiku-5-5',
        'qwen-coder',
        'gpt-oss-120b',
        'qwen3.8-27b',
      ]
    : [
        'omega-gpt-4o-mini',
        'gpt-5.4-mini',
        'claude-haiku-5-5',
        'qwen3.8-27b',
        'gpt-oss-120b',
        'qwen-coder',
        'gpt-oss-20b',
        'compound',
        'ai-chat-unified',
        'warmgpt-normal',
        'omega-claude',
        'omega-qwen3-80b',
      ];

  const candidates: RegisteredAiModel[] = [];
  if (isCodingForge) {
    if (
      [
        'gpt-5.4-mini',
        'claude-haiku-5-5',
        'qwen-coder',
        'gpt-oss-120b',
        'omega-gpt-4o-mini',
        'omega-claude',
        'omega-qwen3-coder',
      ].includes(primary.id)
    ) {
      candidates.push(primary);
    }
  } else if (primary.kind !== 'imagine' && primary.kind !== 'video') {
    candidates.push(primary);
  }
  for (const id of fallbackIds) {
    const spec = poolModels.find((m) => m.id === id);
    if (spec && !candidates.some((c) => c.id === spec.id)) {
      candidates.push(spec);
    }
  }

  const maxCandidates = isCodingForge ? candidates.slice(0, 4) : candidates;
  const codingAssets = skillResult.fetchedAssets || [];
  const taskClassification = classifyRequestComplexity({
    prompt: lastMsg.rawContent,
    mode: params.mode,
    hasToolSkill: Boolean(skillResult.injectedContext),
    preferWebsiteCodingChain: skillResult.preferWebsiteCodingChain,
    preferGameCodingChain: skillResult.preferGameCodingChain,
  });

  // Use Modular DAG Orchestrator Engine for complex multi-agent turns (when not inside Website/Game Forge chains)
  if (taskClassification.strategy === 'multi-agent' && !isCodingForge && !params.signal?.aborted) {
    const orchReport = await runMultiAgentOrchestration({
      prompt: activeLast.enrichedContent,
      mode: params.mode,
      models: poolModels,
      requestedModelId: primary.id,
      requestedModelName: primary.name,
      baseSystemInstruction: params.systemInstruction,
      hasFileAttachments: activeLast.files.length > 0,
      trackInTaskCenter: true,
      signal: params.signal,
    });
    if (orchReport.ok && orchReport.finalOutput.trim()) {
      const fbReason = orchReport.fallbackReason || visionFallbackNotice;
      return {
        ok: true,
        text: orchReport.finalOutput,
        usedModelId: orchReport.usedModelId,
        usedModelName: orchReport.usedModelName,
        requestedModelId: requestedRawId || primary.id,
        requestedModelName: primary.name,
        providerId: orchReport.providerId,
        adapterId: orchReport.adapterId,
        fallbackUsed: orchReport.fallbackUsed || Boolean(visionFallbackNotice) || resolvedViaAlias,
        ...(fbReason ? { fallbackReason: fbReason } : {}),
        orchestrationSteps: orchReport.steps,
      };
    }
    if (params.signal?.aborted) {
      return { ok: false, error: 'Execução cancelada pelo usuário.' };
    }
  }

  const orchestrationSteps: OrchestrationStepSummary[] = [];
  let effectiveSystemInstruction = params.systemInstruction;

  for (const candidate of maxCandidates) {
    if (params.signal?.aborted) break;
    const candidateStart = Date.now();
    const callRes = await callSingleAiModel(
      candidate,
      effectiveMessages,
      effectiveSystemInstruction,
      candidate.supportsVision ? visionEnriched.primaryImageUrl : undefined,
      params.signal,
      isCodingForge ? 26000 : undefined,
      false,
      params.conversationId,
      anyVisionTextExtracted
    );
    if (isCodingForge) {
      console.error(
        `[forge-diag] candidate=${candidate.id} ok=${callRes.ok} len=${callRes.text?.length || 0} ` +
          `broken=${callRes.ok ? isBrokenAiResponse(callRes.text) : 'n/a'} err=${callRes.error || ''} ` +
          `snippet=${JSON.stringify((callRes.text || '').slice(0, 180))}`
      );
    }
    if (!callRes.ok || isBrokenAiResponse(callRes.text)) continue;
    const text = callRes.text;

    if (skillResult.preferGameCodingChain) {
      let validCandidateText = isValidGameForgeResponse(text)
        ? normalizeGameForgeResponse(text, codingAssets)
        : '';
      if (!validCandidateText) {
        const hasBodyAndCanvas =
          text.length >= 1000 &&
          /<body\b/i.test(text) &&
          /<canvas\b|\bTHREE\./i.test(text) &&
          !/assistente\s+do\s+free\.ai|não\s+posso\s+assumir\s+a\s+identidade/i.test(text);
        if (hasBodyAndCanvas) {
          const repaired = normalizeGameForgeResponse(text, codingAssets);
          if (isValidGameForgeResponse(repaired)) validCandidateText = repaired;
        }
      }
      if (!validCandidateText || !isValidGameForgeResponse(validCandidateText)) {
        console.error(`[forge-diag] candidate=${candidate.id} FALHOU validação de jogo (len=${text.length})`);
        continue;
      }

      orchestrationSteps.push(
        buildOperationalStepSummary({
          agent: 'DEVELOPER',
          roleLabel: 'Engenharia Game Forge',
          modelName: candidate.name,
          status: 'completed',
          durationMs: Date.now() - candidateStart,
          summary: 'Motor do jogo gerado com loop e controles integrados.',
        })
      );

      let attributionNote = '';
      const reviewer = maxCandidates.find((c) => c.id !== candidate.id);
      if (reviewer && !params.signal?.aborted) {
        const revStart = Date.now();
        const revCall = await callSingleAiModel(
          reviewer,
          [
            {
              role: 'user',
              rawContent: `Revise rapidamente este código de jogo HTML5/JS:\n${validCandidateText.slice(0, 6500)}\nResponda APENAS "APPROVED" se jogável sem erros críticos de sintaxe/loop/mobile, ou "DEFECT: <curto>" se houver bug claro.`,
              enrichedContent: `Revise rapidamente este código de jogo HTML5/JS:\n${validCandidateText.slice(0, 6500)}\nResponda APENAS "APPROVED" se jogável sem erros críticos de sintaxe/loop/mobile, ou "DEFECT: <curto>" se houver bug claro.`,
              images: [],
              files: [],
            },
          ],
          'Você é um revisor técnico estrito de Game Forge HTML5/JS.',
          undefined,
          params.signal,
          6500,
          false
        ).catch(() => null);

        if (revCall?.ok && /\bAPPROVED\b/i.test(revCall.text)) {
          attributionNote = ` · Revisado por ${reviewer.name}`;
          orchestrationSteps.push(
            buildOperationalStepSummary({
              agent: 'VERIFIER',
              roleLabel: 'Auditoria de Jogabilidade',
              modelName: reviewer.name,
              status: 'completed',
              durationMs: Date.now() - revStart,
              summary: 'Sintaxe JS, loop de quadros e controles móveis aprovados.',
            })
          );
        } else if (revCall?.ok && /\bDEFECT:/i.test(revCall.text)) {
          continue;
        }
      }

      const fallbackUsed = candidate.id !== primary.id || Boolean(visionFallbackNotice) || resolvedViaAlias;
      const fallbackReason =
        candidate.id !== primary.id
          ? `${primary.name} indisponível ou reprovado na validação Game Forge; alternado para ${candidate.name}.`
          : visionFallbackNotice;

      return {
        ok: true,
        text: validCandidateText,
        usedModelId: candidate.id,
        usedModelName: `${candidate.name} · Game Forge${attributionNote}`,
        requestedModelId: requestedRawId || primary.id,
        requestedModelName: primary.name,
        providerId: callRes.providerId,
        adapterId: callRes.adapterId,
        fallbackUsed,
        ...(fallbackReason ? { fallbackReason } : {}),
        orchestrationSteps,
      };
    }

    if (skillResult.preferWebsiteCodingChain) {
      let validCandidateText = isValidWebsiteBuilderResponse(text)
        ? normalizeWebsiteBuilderResponse(text, codingAssets)
        : '';
      if (!validCandidateText) {
        const hasBodyStructure =
          text.length >= 950 &&
          /<body\b/i.test(text) &&
          /<(?:h1|section|header|main|div|nav)\b/i.test(text) &&
          !/assistente\s+do\s+free\.ai|não\s+posso\s+assumir\s+a\s+identidade/i.test(text);
        if (hasBodyStructure) {
          const repaired = normalizeWebsiteBuilderResponse(text, codingAssets);
          if (isValidWebsiteBuilderResponse(repaired)) validCandidateText = repaired;
        }
      }
      if (!validCandidateText || !isValidWebsiteBuilderResponse(validCandidateText)) {
        console.error(`[forge-diag] candidate=${candidate.id} FALHOU validação de site (len=${text.length})`);
        continue;
      }

      orchestrationSteps.push(
        buildOperationalStepSummary({
          agent: 'DEVELOPER',
          roleLabel: 'Construção Web',
          modelName: candidate.name,
          status: 'completed',
          durationMs: Date.now() - candidateStart,
          summary: 'Layout responsivo e ativos visuais estruturados.',
        })
      );

      const siteBrief = buildStructuredSiteBrief(skillResult.rawQuery || lastMsg.rawContent);
      let attributionNote = '';
      const reviewer = maxCandidates.find((c) => c.id !== candidate.id);
      if (reviewer && !params.signal?.aborted) {
        const revStart = Date.now();
        const reviewPrompt = `Audite rapidamente se este HTML respeita o segmento "${siteBrief.segment}" (marca "${siteBrief.businessName}") sem misturar produtos de outro nicho, sem links quebrados e responsivo em 360px:\n${validCandidateText.slice(0, 6500)}\nResponda APENAS "APPROVED" ou "DEFECT: <curto>".`;
        const revCall = await callSingleAiModel(
          reviewer,
          [
            {
              role: 'user',
              rawContent: reviewPrompt,
              enrichedContent: reviewPrompt,
              images: [],
              files: [],
            },
          ],
          'Você é um Diretor de Arte e Revisor Front-End rigoroso.',
          undefined,
          params.signal,
          6500,
          false
        ).catch(() => null);

        if (revCall?.ok && /\bAPPROVED\b/i.test(revCall.text)) {
          attributionNote = ` · Revisado por ${reviewer.name}`;
          orchestrationSteps.push(
            buildOperationalStepSummary({
              agent: 'VERIFIER',
              roleLabel: 'QA & Direção Visual',
              modelName: reviewer.name,
              status: 'completed',
              durationMs: Date.now() - revStart,
              summary: 'Coerência de nicho, links e responsividade aprovados.',
            })
          );
        } else if (revCall?.ok && /\bDEFECT:/i.test(revCall.text)) {
          continue;
        }
      }

      const fallbackUsed = candidate.id !== primary.id || Boolean(visionFallbackNotice) || resolvedViaAlias;
      const fallbackReason =
        candidate.id !== primary.id
          ? `${primary.name} indisponível ou reprovado na auditoria Web; alternado para ${candidate.name}.`
          : visionFallbackNotice;

      return {
        ok: true,
        text: validCandidateText,
        usedModelId: candidate.id,
        usedModelName: `${candidate.name} · Site Builder${attributionNote}`,
        requestedModelId: requestedRawId || primary.id,
        requestedModelName: primary.name,
        providerId: callRes.providerId,
        adapterId: callRes.adapterId,
        fallbackUsed,
        ...(fallbackReason ? { fallbackReason } : {}),
        orchestrationSteps,
      };
    }

    const fallbackUsed = candidate.id !== primary.id || Boolean(visionFallbackNotice) || resolvedViaAlias;
    let fallbackReason = visionFallbackNotice;
    if (candidate.id !== primary.id) {
      fallbackReason = `${primary.name} indisponível ou falhou; alternado automaticamente para ${candidate.name}.`;
    } else if (resolvedViaAlias && aliasSource) {
      fallbackReason = `Alias "${aliasSource}" resolvido para "${candidate.name}".`;
    }

    return {
      ok: true,
      text,
      usedModelId: candidate.id,
      usedModelName: candidate.name,
      requestedModelId: requestedRawId || primary.id,
      requestedModelName: primary.name,
      providerId: callRes.providerId,
      adapterId: callRes.adapterId,
      fallbackUsed,
      ...(fallbackReason ? { fallbackReason } : {}),
      ...(orchestrationSteps.length > 0 ? { orchestrationSteps } : {}),
    };
  }

  // Deterministic resilient fallback so Website Builder & Game Forge NEVER fail with empty/incomplete code
  if (skillResult.preferWebsiteCodingChain) {
    const projectFiles = buildResilientWebsiteFiles(
      skillResult.rawQuery || lastMsg.rawContent,
      codingAssets
    );
    const fencedOutput = projectFiles
      .map((f) => `\`\`\`${f.type}:${f.path}\n${f.content}\n\`\`\``)
      .join('\n\n');
    return {
      ok: true,
      text: `Site criado com direção visual adaptada ao segmento${codingAssets.length ? ' e imagens selecionadas' : ''}. Use o preview abaixo para testar e publicar em /s/. \n\n${fencedOutput}`,
      usedModelId: 'gpt-5.4-mini',
      usedModelName: 'LOID Website Forge',
      requestedModelId: requestedRawId || primary.id,
      requestedModelName: primary.name,
      providerId: 'loid-deterministic-forge',
      adapterId: 'website-forge-fallback',
      fallbackUsed: true,
      fallbackReason: 'Gerado diretamente pelo motor visual do LOID.',
      orchestrationSteps: [
        ...orchestrationSteps,
        buildOperationalStepSummary({
          agent: 'DEVELOPER',
          roleLabel: 'Website Forge Resiliente',
          modelName: 'LOID Website Forge',
          status: 'completed',
          durationMs: 120,
          summary: `Gerados ${projectFiles.length} arquivos estruturados com fallback garantido.`,
        }),
      ],
    };
  }

  if (skillResult.preferGameCodingChain) {
    const gameFiles = buildModularGameFiles(skillResult.rawQuery || lastMsg.rawContent);
    const fencedGame = gameFiles
      .map((f) => `\`\`\`${f.type === 'js' ? 'js' : f.type}:${f.path}\n${f.content}\n\`\`\``)
      .join('\n\n');
    return {
      ok: true,
      text: `Jogo pronto para jogar! Use os controles na tela ou no teclado e toque em **Jogar Ao Vivo**.\n\n${fencedGame}`,
      usedModelId: 'gpt-5.4-mini',
      usedModelName: 'LOID Game Forge Modular',
      requestedModelId: requestedRawId || primary.id,
      requestedModelName: primary.name,
      providerId: 'loid-deterministic-forge',
      adapterId: 'game-forge-fallback',
      fallbackUsed: true,
      fallbackReason: 'Modelos LLM indisponíveis; gerado via LOID Game Forge modular determinístico.',
      orchestrationSteps: [
        ...orchestrationSteps,
        buildOperationalStepSummary({
          agent: 'DEVELOPER',
          roleLabel: 'Game Forge Modular',
          modelName: 'LOID Game Forge Modular',
          status: 'completed',
          durationMs: 110,
          summary: `Gerados ${gameFiles.length} arquivos modulares de jogo.`,
        }),
      ],
    };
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

function parseEncodedFileParam(raw: unknown): {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
} | null {
  if (!raw) return null;
  try {
    let filename = 'upload.bin';
    let mimeType = 'application/octet-stream';
    let b64 = '';

    if (typeof raw === 'string') {
      const s = raw.trim();
      if (s.startsWith('{')) {
        const obj = JSON.parse(s) as { filename?: string; mimeType?: string; base64?: string };
        filename = String(obj.filename || filename);
        mimeType = String(obj.mimeType || mimeType);
        b64 = String(obj.base64 || '');
      } else {
        b64 = s;
      }
    } else if (typeof raw === 'object') {
      const obj = raw as { filename?: string; mimeType?: string; base64?: string };
      filename = String(obj.filename || filename);
      mimeType = String(obj.mimeType || mimeType);
      b64 = String(obj.base64 || '');
    }

    if (b64.startsWith('data:')) {
      const m = /^data:([^;,]+)(?:;[^,]*)?,(.*)$/i.exec(b64);
      if (m) {
        mimeType = m[1] || mimeType;
        b64 = m[2] || '';
      }
    }

    if (!b64) return null;
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (!bytes.byteLength) return null;
    return { filename, mimeType, bytes };
  } catch {
    return null;
  }
}

function redactSensitiveSoraTokens(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return payload;
  if (Array.isArray(payload)) return payload.map(redactSensitiveSoraTokens);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
    if (/^(?:token|upstreamToken|jwt|accessToken|apiKey|secret)$/i.test(k)) {
      out[k] = '[gerenciado_no_servidor]';
    } else if (typeof v === 'object' && v !== null) {
      out[k] = redactSensitiveSoraTokens(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function executeObitoTechCatalogEndpoint(
  endpointPath: string,
  paramsInput: Record<string, string> = {},
  methodOverride?: string,
  sourceHint?: 'obitotech' | 'omegatech' | 'core' | 'neural'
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

  const normalizedHint: 'obitotech' | 'omegatech' | undefined =
    sourceHint === 'core'
      ? 'omegatech'
      : sourceHint === 'neural'
        ? 'obitotech'
        : sourceHint;

  const catalogMatch =
    UNIFIED_CATALOG_ITEMS.find(
      (e) => e.path === cleanPath && (!normalizedHint || e.source === normalizedHint)
    ) || UNIFIED_CATALOG_ITEMS.find((e) => e.path === cleanPath);

  const resolvedSource =
    normalizedHint ||
    catalogMatch?.source ||
    (cleanPath.startsWith('/api/') && cleanPath !== '/api/search' ? 'omegatech' : 'obitotech');

  const baseUrl = resolvedSource === 'omegatech' ? OMEGATECH_BASE_URL : OBITOTECH_BASE_URL;
  const method = (methodOverride || catalogMatch?.method || 'GET').toUpperCase();

  let resolvedPath = cleanPath;
  const remainingQuery: Record<string, string> = {};
  let uploadedFileParam: { fieldName: string; file: { filename: string; mimeType: string; bytes: Uint8Array } } | null = null;

  for (const [k, rawVal] of Object.entries(paramsInput || {})) {
    const val = String(rawVal ?? '').trim();
    if (!val) continue;

    // Detect base64 file uploads for multipart endpoints
    const paramMeta = catalogMatch?.params.find((p) => p.n === k);
    if (
      k === '__file__' ||
      paramMeta?.t === 'file' ||
      (val.startsWith('data:') && /;base64,/i.test(val) && /(file|audio|image|media)/i.test(k))
    ) {
      const parsedFile = parseEncodedFileParam(val);
      if (parsedFile) {
        const fieldName =
          k !== '__file__'
            ? k
            : cleanPath.includes('whisper')
              ? 'audio'
              : cleanPath.includes('analyze') || cleanPath.includes('similarimage')
                ? 'image'
                : 'file';
        uploadedFileParam = { fieldName, file: parsedFile };
        continue;
      }
    }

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

  const effectiveMethod = uploadedFileParam ? 'POST' : method;
  const targetUrl = new URL(`${baseUrl}${resolvedPath}`);
  let fetchOpts: RequestInit = {
    method: effectiveMethod,
    signal: AbortSignal.timeout(25000),
  };

  if (uploadedFileParam) {
    const fd = new FormData();
    const fileCopy = new Uint8Array(uploadedFileParam.file.bytes);
    fd.append(
      uploadedFileParam.fieldName,
      new Blob([fileCopy], { type: uploadedFileParam.file.mimeType }),
      uploadedFileParam.file.filename
    );
    for (const [k, v] of Object.entries(remainingQuery)) {
      if (k === 'style' || k === 'action' || k === 'q' || k === 'resolution') {
        targetUrl.searchParams.set(k, v);
      } else {
        fd.append(k, v);
      }
    }
    fetchOpts = {
      ...fetchOpts,
      method: 'POST',
      body: fd,
    };
  } else if (effectiveMethod === 'POST' && cleanPath === '/v1/duck/chat/completions') {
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
  } else if (effectiveMethod === 'POST' && resolvedSource === 'omegatech') {
    fetchOpts = {
      ...fetchOpts,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(remainingQuery),
    };
  } else if (effectiveMethod === 'POST') {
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
    if (ct.startsWith('image/') || ct.startsWith('audio/') || ct.startsWith('video/')) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 8192) {
        bin += String.fromCharCode(...buf.subarray(i, i + 8192));
      }
      return {
        ok: resp.ok,
        status: resp.status,
        url: resolvedPath,
        contentType: ct,
        binaryBase64: `data:${ct.split(';')[0]};base64,${btoa(bin)}`,
      };
    }
    const text = await resp.text();
    const trimmed = text.trim();
    if (
      ct.toLowerCase().includes('text/html') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html') ||
      /error code:\s*1000/i.test(trimmed)
    ) {
      return {
        ok: false,
        status: resp.status && resp.status >= 400 ? resp.status : 502,
        url: resolvedPath,
        contentType: 'application/json',
        error: `Provedor temporariamente indisponível nesta rota (HTTP ${resp.status || 502}).`,
      };
    }

    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
      if (cleanPath.toLowerCase().includes('sora')) {
        parsed = redactSensitiveSoraTokens(parsed);
      }
    } catch {
      // plain text
    }

    const upstreamErr =
      parsed &&
      typeof parsed === 'object' &&
      ((parsed as { status?: unknown }).status === false ||
        (parsed as { success?: unknown }).success === false)
        ? String((parsed as { error?: unknown }).error || '')
        : '';

    return {
      ok: resp.ok && !upstreamErr,
      status: resp.status,
      url: resolvedPath,
      contentType: ct,
      data: parsed,
      ...(upstreamErr ? { error: upstreamErr.replace(/\b(?:omegatech|obitotech|dave tech)\b/gi, 'LOID') } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      url: resolvedPath,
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

export type ConnectorActionAuthStatus =
  | 'disconnected'
  | 'pending'
  | 'configured_untested'
  | 'verified'
  | 'error';

export async function executeConnectorAction(input: {
  connectorId?: string;
  action?: 'test' | 'send';
  fields?: Record<string, string>;
  message?: string;
  confirmed?: boolean;
}): Promise<{
  ok: boolean;
  status: number;
  authStatus: ConnectorActionAuthStatus;
  requiresConfirmation?: boolean;
  message: string;
  details?: Record<string, unknown>;
}> {
  const id = String(input?.connectorId || '').trim().toLowerCase();
  const action = input?.action === 'send' ? 'send' : 'test';
  const confirmed = Boolean(input?.confirmed);
  const fields: Record<string, string> = {};
  if (input?.fields && typeof input.fields === 'object') {
    for (const [k, v] of Object.entries(input.fields)) {
      if (typeof v === 'string') {
        fields[k] = v.trim().slice(0, 1200);
      }
    }
  }
  const msgText =
    (typeof input?.message === 'string' ? input.message.trim() : '') ||
    'Teste de conexão enviado com sucesso pelo LOID AI.';

  const assertSafeExternalUrl = (raw: string, label: string): string | null => {
    const clean = (raw || '').trim();
    if (!clean) return null;
    if (!isAllowedMediaProxyTarget(clean)) {
      throw new Error(`URL bloqueada por segurança (${label}): endereços locais ou privados não são permitidos.`);
    }
    return clean;
  };

  try {
    if (id === 'github') {
      const repoRaw = (fields.repo || '')
        .replace(/^https?:\/\/github\.com\//i, '')
        .replace(/\.git$/i, '')
        .replace(/^\/+|\/+$/g, '');
      const user = (fields.username || '').replace(/^@/, '');
      const token = fields.token || fields.oauthAccessToken || '';
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'LOID-AI-Connector/1.0',
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const apiUrl = repoRaw.includes('/')
        ? `https://api.github.com/repos/${repoRaw}`
        : user
          ? `https://api.github.com/users/${encodeURIComponent(user)}`
          : token
            ? 'https://api.github.com/user'
            : '';
      if (!apiUrl) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe usuário, repositório (usuario/projeto) ou conecte via OAuth GitHub.',
        };
      }
      const resp = await fetch(apiUrl, { headers, signal: AbortSignal.timeout(9000) });
      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status,
          authStatus: 'error',
          message: String(data?.message || `GitHub retornou HTTP ${resp.status}`),
        };
      }
      return {
        ok: true,
        status: 200,
        authStatus: 'verified',
        message: repoRaw.includes('/')
          ? `Repositório ${String(data?.full_name || repoRaw)} verificado (${String(data?.default_branch || 'main')}).`
          : `Conta GitHub @${String(data?.login || user)} verificada${token ? ' (autenticada)' : ' (perfil público)'}.`,
        details: {
          name: data?.full_name || data?.login,
          stars: data?.stargazers_count,
          branch: data?.default_branch,
          publicRepos: data?.public_repos,
          authenticated: Boolean(token),
        },
      };
    }

    if (id === 'gitlab') {
      const host = assertSafeExternalUrl(fields.host || 'https://gitlab.com', 'Host GitLab') || 'https://gitlab.com';
      const project = fields.project || '';
      const token = fields.token || fields.oauthAccessToken || '';
      if (!project && !token) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe o projeto GitLab (grupo/projeto) ou conecte via OAuth/Token.',
        };
      }
      const cleanHost = host.replace(/\/+$/, '');
      const apiUrl = project
        ? `${cleanHost}/api/v4/projects/${encodeURIComponent(project)}`
        : `${cleanHost}/api/v4/user`;
      const headers: Record<string, string> = { 'User-Agent': 'LOID-AI-Connector/1.0' };
      if (fields.oauthAccessToken) {
        headers.Authorization = `Bearer ${fields.oauthAccessToken}`;
      } else if (token) {
        headers['PRIVATE-TOKEN'] = token;
      }
      const resp = await fetch(apiUrl, { headers, signal: AbortSignal.timeout(9000) });
      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status,
          authStatus: 'error',
          message: `GitLab retornou HTTP ${resp.status}.`,
        };
      }
      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      return {
        ok: true,
        status: 200,
        authStatus: 'verified',
        message: project
          ? `GitLab "${String(data?.path_with_namespace || project)}" verificado.`
          : `Conta GitLab @${String(data?.username || 'usuário')} verificada.`,
        details: { defaultBranch: data?.default_branch, webUrl: data?.web_url },
      };
    }

    if (id === 'gitea') {
      const base = assertSafeExternalUrl(fields.baseUrl, 'URL do servidor Git');
      const repo = fields.repo || '';
      if (!base || !repo || !repo.includes('/')) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe a URL do servidor Git e o repositório (dono/repo).',
        };
      }
      const cleanBase = base.replace(/\/+$/, '');
      const subtype = (fields.providerSubtype || '').toLowerCase();
      const isBitbucket = subtype === 'bitbucket' || /bitbucket\.org/i.test(cleanBase);
      const apiUrl = isBitbucket
        ? `https://api.bitbucket.org/2.0/repositories/${repo}`
        : `${cleanBase}/api/v1/repos/${repo}`;
      const headers: Record<string, string> = { 'User-Agent': 'LOID-AI-Connector/1.0' };
      if (fields.token) headers.Authorization = isBitbucket ? `Bearer ${fields.token}` : `token ${fields.token}`;
      const resp = await fetch(apiUrl, { headers, signal: AbortSignal.timeout(9000) });
      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status,
          authStatus: 'error',
          message: `${isBitbucket ? 'Bitbucket' : 'Gitea/Forgejo'} retornou HTTP ${resp.status}.`,
        };
      }
      return {
        ok: true,
        status: 200,
        authStatus: 'verified',
        message: `Repositório "${repo}" verificado em ${isBitbucket ? 'Bitbucket' : 'Gitea/Forgejo'}.`,
      };
    }

    if (id === 'whatsapp') {
      const digits = (fields.phone || '').replace(/[^\d]/g, '');
      if (digits.length < 8 || digits.length > 15) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe um número de WhatsApp válido com DDI + DDD (8 a 15 dígitos).',
        };
      }
      const webhook = fields.webhookUrl ? assertSafeExternalUrl(fields.webhookUrl, 'Webhook WhatsApp') : null;
      if (action === 'send' && webhook) {
        if (!confirmed) {
          return {
            ok: false,
            status: 409,
            authStatus: 'configured_untested',
            requiresConfirmation: true,
            message: `Confirme antes de enviar mensagem via gateway WhatsApp para +${digits}.`,
          };
        }
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (fields.apiToken) headers.Authorization = `Bearer ${fields.apiToken}`;
        const wr = await fetch(webhook, {
          method: 'POST',
          headers,
          body: JSON.stringify({ phone: digits, message: msgText, source: 'LOID AI' }),
          signal: AbortSignal.timeout(9000),
        });
        return {
          ok: wr.ok,
          status: wr.status,
          authStatus: wr.ok ? 'verified' : 'error',
          message: wr.ok ? 'Mensagem enviada ao gateway WhatsApp.' : `Webhook retornou HTTP ${wr.status}.`,
        };
      }
      const wu = new URL(`${OMEGATECH_BASE_URL}/api/tools/whatsapp-profile`);
      wu.searchParams.set('number', digits);
      const wr = await fetch(wu.toString(), { signal: AbortSignal.timeout(9000) }).catch(() => null);
      const wd = wr?.ok ? ((await wr.json().catch(() => null)) as Record<string, unknown> | null) : null;
      return {
        ok: true,
        status: 200,
        authStatus: webhook || fields.apiToken ? 'configured_untested' : 'configured_untested',
        message: webhook
          ? `Atalho wa.me/+${digits} e gateway salvos (confirme envio para testar disparo).`
          : `Atalho wa.me/+${digits} salvo (link direto — sem automação Cloud API configurada).`,
        details: wd ? { profile: wd, mode: 'wa-me' } : { waMe: `https://wa.me/${digits}`, mode: 'wa-me' },
      };
    }

    if (id === 'email') {
      const address = fields.to || fields.address || '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address)) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe um endereço de e-mail válido.',
        };
      }
      const rawHook = fields.webhookUrl || fields.smtpWebhook || '';
      const smtpWebhook = rawHook ? assertSafeExternalUrl(rawHook, 'Webhook de E-mail') : null;
      if (smtpWebhook && action === 'send') {
        if (!confirmed) {
          return {
            ok: false,
            status: 409,
            authStatus: 'configured_untested',
            requiresConfirmation: true,
            message: `Confirme antes de disparar e-mail para ${address} via webhook SMTP.`,
          };
        }
        const er = await fetch(smtpWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: address,
            fromName: fields.senderName || 'LOID AI',
            subject: fields.subject || 'Mensagem do LOID AI',
            text: msgText,
          }),
          signal: AbortSignal.timeout(9000),
        });
        return {
          ok: er.ok,
          status: er.status,
          authStatus: er.ok ? 'verified' : 'error',
          message: er.ok ? `E-mail encaminhado via webhook para ${address}.` : `Webhook retornou HTTP ${er.status}.`,
        };
      }
      return {
        ok: true,
        status: 200,
        authStatus: 'configured_untested',
        message: smtpWebhook
          ? `Destinatário ${address} e webhook SMTP salvos no cofre do servidor (pronto para disparo com confirmação).`
          : `Atalho mailto:${address} configurado (abre seu app de e-mail local; sem API SMTP conectada).`,
      };
    }

    if (id === 'discord') {
      const token = fields.oauthAccessToken || '';
      const rawHook = fields.webhookUrl || '';
      if (!rawHook && token) {
        const dr = await fetch('https://discord.com/api/users/@me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(9000),
        });
        const data = (await dr.json().catch(() => null)) as Record<string, unknown> | null;
        return {
          ok: dr.ok,
          status: dr.status,
          authStatus: dr.ok ? 'verified' : 'error',
          message: dr.ok
            ? `Conta Discord @${String(data?.username || 'usuário')} verificada via OAuth.`
            : `Discord OAuth retornou HTTP ${dr.status}.`,
        };
      }
      const hook = assertSafeExternalUrl(rawHook, 'Webhook Discord');
      if (!hook || !/^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\//i.test(hook)) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Cole uma URL HTTPS válida de Webhook do Discord (ou conecte via OAuth).',
        };
      }
      if (action === 'send') {
        if (!confirmed) {
          return {
            ok: false,
            status: 409,
            authStatus: 'verified',
            requiresConfirmation: true,
            message: 'Confirme o envio desta mensagem para o canal do Discord.',
          };
        }
        const dr = await fetch(hook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: fields.botName || fields.username || 'LOID AI',
            content: msgText.slice(0, 1900),
          }),
          signal: AbortSignal.timeout(9000),
        });
        return {
          ok: dr.ok,
          status: dr.status,
          authStatus: dr.ok ? 'verified' : 'error',
          message: dr.ok ? 'Mensagem entregue no canal do Discord!' : `Discord retornou HTTP ${dr.status}.`,
        };
      }
      const info = await fetch(hook, { signal: AbortSignal.timeout(9000) });
      const data = (await info.json().catch(() => null)) as Record<string, unknown> | null;
      return {
        ok: info.ok,
        status: info.status,
        authStatus: info.ok ? 'verified' : 'error',
        message: info.ok
          ? `Webhook Discord "${String(data?.name || 'Canal')}" verificado (sem enviar mensagem).`
          : `Discord retornou HTTP ${info.status}.`,
      };
    }

    if (id === 'telegram') {
      const token = fields.botToken || '';
      if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Token do Bot Telegram inválido.',
        };
      }
      if (action === 'send') {
        if (!fields.chatId) {
          return { ok: false, status: 400, authStatus: 'error', message: 'Informe o Chat ID do Telegram para enviar.' };
        }
        if (!confirmed) {
          return {
            ok: false,
            status: 409,
            authStatus: 'configured_untested',
            requiresConfirmation: true,
            message: `Confirme antes de enviar mensagem ao chat ${fields.chatId} no Telegram.`,
          };
        }
        const tr = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: fields.chatId, text: msgText.slice(0, 4000) }),
          signal: AbortSignal.timeout(9000),
        });
        const td = (await tr.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
        return {
          ok: Boolean(tr.ok && td?.ok),
          status: tr.status,
          authStatus: tr.ok && td?.ok ? 'verified' : 'error',
          message: td?.ok ? 'Mensagem enviada no Telegram!' : td?.description || `Erro Telegram HTTP ${tr.status}`,
        };
      }
      const tr = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(9000) });
      const td = (await tr.json().catch(() => null)) as { ok?: boolean; result?: { username?: string } } | null;
      return {
        ok: Boolean(tr.ok && td?.ok),
        status: tr.status,
        authStatus: tr.ok && td?.ok ? 'verified' : 'error',
        message: td?.ok
          ? `Bot @${td.result?.username || 'telegram'} verificado via getMe.`
          : `Falha ao validar bot Telegram (HTTP ${tr.status}).`,
      };
    }

    if (id === 'slack') {
      const oauthToken = fields.oauthAccessToken || '';
      const rawHook = fields.webhookUrl || '';
      if (oauthToken) {
        const sr = await fetch('https://slack.com/api/auth.test', {
          headers: { Authorization: `Bearer ${oauthToken}` },
          signal: AbortSignal.timeout(9000),
        });
        const sd = (await sr.json().catch(() => null)) as { ok?: boolean; team?: string; user?: string; error?: string } | null;
        return {
          ok: Boolean(sr.ok && sd?.ok),
          status: sr.status,
          authStatus: sr.ok && sd?.ok ? 'verified' : 'error',
          message: sd?.ok
            ? `Workspace Slack "${sd.team || 'Slack'}" verificado (@${sd.user || 'app'}).`
            : `Slack retornou erro: ${sd?.error || `HTTP ${sr.status}`}.`,
        };
      }
      const hook = assertSafeExternalUrl(rawHook, 'Webhook Slack');
      if (!hook || !/^https:\/\/hooks\.slack\.com\/services\//i.test(hook)) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe uma URL HTTPS válida (https://hooks.slack.com/services/…) ou conecte via OAuth Slack.',
        };
      }
      if (action === 'test') {
        return {
          ok: true,
          status: 200,
          authStatus: 'configured_untested',
          message: 'Webhook Slack salvo no servidor (Incoming Webhooks não têm leitura sem envio; use "Enviar no Slack" para testar entrega real).',
        };
      }
      if (!confirmed) {
        return {
          ok: false,
          status: 409,
          authStatus: 'configured_untested',
          requiresConfirmation: true,
          message: 'Confirme o envio desta mensagem no canal do Slack.',
        };
      }
      const sr = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msgText }),
        signal: AbortSignal.timeout(9000),
      });
      return {
        ok: sr.ok,
        status: sr.status,
        authStatus: sr.ok ? 'verified' : 'error',
        message: sr.ok ? 'Mensagem entregue no Slack!' : `Slack retornou HTTP ${sr.status}.`,
      };
    }

    if (id === 'google-drive') {
      const token = fields.oauthAccessToken || '';
      if (token) {
        const gr = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(9000),
        });
        const gd = (await gr.json().catch(() => null)) as { user?: { displayName?: string; emailAddress?: string } } | null;
        return {
          ok: gr.ok,
          status: gr.status,
          authStatus: gr.ok ? 'verified' : 'error',
          message: gr.ok
            ? `Google Drive verificado (${gd?.user?.emailAddress || gd?.user?.displayName || 'OAuth'}).`
            : `Google Drive retornou HTTP ${gr.status}.`,
        };
      }
      const folderUrl = assertSafeExternalUrl(fields.folderUrl, 'Link Google Drive');
      if (!folderUrl || !/^https:\/\/(?:drive|docs)\.google\.com\//i.test(folderUrl)) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe um link válido do Google Drive/Docs ou autentique via OAuth Google.',
        };
      }
      return {
        ok: true,
        status: 200,
        authStatus: 'configured_untested',
        message: 'Pasta do Google Drive salva como referência no workspace (conecte via OAuth para ler arquivos pela API).',
      };
    }

    if (id === 'notion') {
      const token = fields.token || fields.oauthAccessToken || '';
      if (!token) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe o token de integração do Notion ou conecte via OAuth Notion.',
        };
      }
      const headers = {
        Authorization: `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
      };
      const nr = await fetch('https://api.notion.com/v1/users/me', {
        headers,
        signal: AbortSignal.timeout(9000),
      });
      const nd = (await nr.json().catch(() => null)) as { name?: string; message?: string } | null;
      return {
        ok: nr.ok,
        status: nr.status,
        authStatus: nr.ok ? 'verified' : 'error',
        message: nr.ok ? `Notion verificado (${nd?.name || 'Integração'}).` : nd?.message || `Notion retornou HTTP ${nr.status}.`,
      };
    }

    if (id === 'trello') {
      const subtype = (fields.providerSubtype || '').toLowerCase();
      const token = fields.token || fields.oauthAccessToken || '';
      const apiKey = fields.apiKey || '';
      const boardUrl = fields.boardUrl ? assertSafeExternalUrl(fields.boardUrl, 'URL Trello/Linear') : null;
      const looksLinear = subtype === 'linear' || (boardUrl && /linear\.app/i.test(boardUrl)) || token.startsWith('lin_api_');

      if (looksLinear && token) {
        const lr = await fetch('https://api.linear.app/graphql', {
          method: 'POST',
          headers: { Authorization: token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: '{ viewer { id name email } }' }),
          signal: AbortSignal.timeout(9000),
        });
        const ld = (await lr.json().catch(() => null)) as {
          data?: { viewer?: { name?: string; email?: string } };
          errors?: Array<{ message?: string }>;
        } | null;
        const ok = Boolean(lr.ok && ld?.data?.viewer);
        return {
          ok,
          status: lr.status,
          authStatus: ok ? 'verified' : 'error',
          message: ok
            ? `Linear verificado (${ld?.data?.viewer?.name || ld?.data?.viewer?.email}).`
            : ld?.errors?.[0]?.message || `Linear retornou HTTP ${lr.status}.`,
        };
      }

      if (apiKey && token) {
        const u = new URL('https://api.trello.com/1/members/me');
        u.searchParams.set('fields', 'username,fullName');
        u.searchParams.set('key', apiKey);
        u.searchParams.set('token', token);
        const tr = await fetch(u.toString(), { signal: AbortSignal.timeout(9000) });
        const td = (await tr.json().catch(() => null)) as { username?: string; fullName?: string } | null;
        return {
          ok: tr.ok,
          status: tr.status,
          authStatus: tr.ok ? 'verified' : 'error',
          message: tr.ok
            ? `Trello verificado (@${td?.username || td?.fullName || 'membro'}).`
            : `Trello retornou HTTP ${tr.status}.`,
        };
      }

      if (!boardUrl || !/^https:\/\/(?:trello\.com|linear\.app)\//i.test(boardUrl)) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe uma URL válida de Trello/Linear ou forneça credenciais da API.',
        };
      }
      return {
        ok: true,
        status: 200,
        authStatus: 'configured_untested',
        message: 'Quadro salvo como referência (adicione API Key/Token ou use OAuth para sincronizar cards/issues).',
      };
    }

    if (id === 'cloudflare') {
      const workerUrl = assertSafeExternalUrl(fields.workerUrl, 'URL Cloudflare Worker');
      if (!workerUrl) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe a URL do Worker (ex.: https://app.workers.dev).',
        };
      }
      const healthUrl = `${workerUrl.replace(/\/+$/, '')}/api/health`;
      const cr = await fetch(healthUrl, { signal: AbortSignal.timeout(9000) });
      return {
        ok: cr.ok,
        status: cr.status,
        authStatus: cr.ok ? 'verified' : 'error',
        message: cr.ok
          ? `Cloudflare Worker verificado em ${healthUrl} (HTTP ${cr.status}).`
          : `Worker retornou HTTP ${cr.status}.`,
      };
    }

    if (id === 'vercel-netlify') {
      const oauthToken = fields.oauthAccessToken || '';
      const rawHook = fields.hookUrl || fields.deployHookUrl || '';
      if (action === 'test' && oauthToken && !rawHook) {
        const vr = await fetch('https://api.vercel.com/v2/user', {
          headers: { Authorization: `Bearer ${oauthToken}` },
          signal: AbortSignal.timeout(9000),
        });
        const vd = (await vr.json().catch(() => null)) as { user?: { username?: string } } | null;
        return {
          ok: vr.ok,
          status: vr.status,
          authStatus: vr.ok ? 'verified' : 'error',
          message: vr.ok
            ? `Conta Vercel @${vd?.user?.username || 'usuário'} verificada via OAuth.`
            : `Vercel retornou HTTP ${vr.status}.`,
        };
      }

      const hook = assertSafeExternalUrl(rawHook, 'Deploy Hook');
      if (!hook) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe a URL do Deploy Hook da Vercel/Netlify ou conecte via OAuth Vercel.',
        };
      }
      if (action === 'send') {
        if (!confirmed) {
          return {
            ok: false,
            status: 409,
            authStatus: 'configured_untested',
            requiresConfirmation: true,
            message: 'Confirme antes de disparar um novo build/deploy na nuvem.',
          };
        }
        const dr = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(9000) });
        return {
          ok: dr.ok,
          status: dr.status,
          authStatus: dr.ok ? 'verified' : 'error',
          message: dr.ok ? 'Deploy disparado na nuvem!' : `Deploy hook retornou HTTP ${dr.status}.`,
        };
      }
      const isKnownDeployHost = /^https:\/\/(?:api\.vercel\.com|api\.netlify\.com)\//i.test(hook);
      return {
        ok: true,
        status: 200,
        authStatus: isKnownDeployHost ? 'configured_untested' : 'configured_untested',
        message: 'Deploy Hook validado e salvo no cofre do servidor (use "Disparar Deploy" com confirmação para publicar).',
      };
    }

    if (id === 'firebase') {
      const alias = (fields.projectAlias || '').trim();
      if (!alias) {
        return {
          ok: false,
          status: 400,
          authStatus: 'error',
          message: 'Informe o nome/alias do ambiente Firebase (ex.: LOID Cloud Sync).',
        };
      }
      return {
        ok: true,
        status: 200,
        authStatus: 'configured_untested',
        message: `Ambiente "${alias}" configurado; a autenticação de usuário ocorre no login Google/E-mail do LOID.`,
      };
    }

    if (id === 'http-webhook') {
      const rawUrl = fields.url || fields.webhookUrl;
      const url = assertSafeExternalUrl(rawUrl, 'Webhook URL');
      if (!url) {
        return { ok: false, status: 400, authStatus: 'error', message: 'Informe a URL do webhook.' };
      }
      const method = (fields.method || 'POST').toUpperCase() === 'GET' ? 'GET' : 'POST';
      if (method === 'POST' && (action === 'send' || !confirmed)) {
        if (!confirmed) {
          return {
            ok: action === 'test',
            status: action === 'test' ? 200 : 409,
            authStatus: 'configured_untested',
            requiresConfirmation: action === 'send',
            message:
              action === 'test'
                ? 'Endpoint HTTPS validado e salvo no cofre do servidor. Clique em "Testar / Disparar" e confirme para enviar POST real.'
                : `Confirme o disparo POST para ${new URL(url).hostname}.`,
          };
        }
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (fields.authHeader) headers.Authorization = fields.authHeader;
      const wr = await fetch(url, {
        method,
        headers,
        ...(method === 'POST' ? { body: JSON.stringify({ event: 'loid_connector', message: msgText }) } : {}),
        signal: AbortSignal.timeout(9000),
      });
      return {
        ok: wr.ok,
        status: wr.status,
        authStatus: wr.ok ? 'verified' : 'error',
        message: wr.ok ? `Endpoint ${method} respondeu HTTP ${wr.status}.` : `Endpoint retornou HTTP ${wr.status}.`,
      };
    }

    return {
      ok: false,
      status: 404,
      authStatus: 'error',
      message: 'Conector desconhecido.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 400,
      authStatus: 'error',
      message: err instanceof Error ? err.message : 'Erro ao executar conector.',
    };
  }
}
