import {
  BUILTIN_AI_MODELS,
  MODEL_ALIAS_TARGETS,
  OBITOTECH_BASE_URL,
  OMEGATECH_BASE_URL,
  type BuiltinAiModelSpec,
} from './apisConfig';
import {
  findAdapterForModel,
  probeModelAdapterHealth,
  type AdapterModelTarget,
} from './modelAdapters';
import type {
  CapabilityEvidence,
  ModelAvailability,
  ModelCapabilitiesSpec,
  ModelEntityKind,
  ModelTier,
} from '../src/types/chat';

export type { ModelAvailability, ModelTier, ModelEntityKind, CapabilityEvidence, ModelCapabilitiesSpec };

export interface RegisteredAiModel {
  id: string;
  canonicalId: string;
  name: string;
  model: string;
  badge: string;
  description: string;
  providerLabel: string;
  providerId: string;
  providerModelId?: string;
  adapterId: string;
  entityKind: ModelEntityKind;
  aliasOf?: string;
  variantOf?: string;
  origin: 'neural' | 'core' | 'custom';
  supportsVision: boolean;
  supportsFileReading: boolean;
  supportsReasoning: boolean;
  supportsSessionMemory: boolean;
  supportsStructuredOutput?: boolean;
  supportsTools?: boolean;
  capabilityEvidence: CapabilityEvidence;
  capabilities: ModelCapabilitiesSpec;
  tier: ModelTier;
  availability: ModelAvailability;
  providerStatus: ModelAvailability;
  availabilityReason: string;
  source: 'builtin' | 'custom';
  endpoint?: string;
  kind?: BuiltinAiModelSpec['kind'] | 'custom';
  queryParam?: string;
  systemParam?: string;
  extraParams?: Record<string, string>;
  preferFallbackFirst?: boolean;
  fallbackGetEndpoint?: string;
  fallbackQueryParam?: string;
  lastCheckedAt: number;
  lastProbeLatencyMs?: number | null;
}

export interface MediaToolSpec {
  id: string;
  name: string;
  category: 'image' | 'video' | 'audio' | 'voice';
  description: string;
  origin: 'neural' | 'core';
  endpoint: string;
  availability: ModelAvailability;
  availabilityReason: string;
}

export interface DynamicRegistrySnapshot {
  models: RegisteredAiModel[];
  mediaTools: MediaToolSpec[];
  discoverySummary: {
    neuralOnline: boolean;
    coreOnline: boolean;
    coreReason?: string;
    discoveredChatModelsCount: number;
    verifiedCount: number;
    configuredCount: number;
    refreshedAt: number;
  };
}

interface DiscoveryCacheState {
  expiresAt: number;
  neuralOnline: boolean;
  coreOnline: boolean;
  coreReason?: string;
  obitoLiveModels: Set<string>;
  duckLiveModels: Set<string>;
  discoveredCoreModels: RegisteredAiModel[];
  refreshedAt: number;
}

interface MeasuredProbeEntry {
  availability: ModelAvailability;
  reason: string;
  latencyMs: number;
  checkedAt: number;
}

const DISCOVERY_TTL_MS = 10 * 60 * 1000;
const PROBE_TTL_MS = 15 * 60 * 1000;

let discoveryCache: DiscoveryCacheState | null = null;
let inflightDiscovery: Promise<DiscoveryCacheState> | null = null;
const measuredProbeStore = new Map<string, MeasuredProbeEntry>();

const STATIC_INTERMITTENT_NEURAL_IDS = new Set([
  'gpt-6-luna',
  'mistral-small-2603',
  'tinfoil/gpt-oss-120b',
  'tinfoil/gemma4-31b',
  'obi-gemini',
  'obi-deepseek',
  'obi-copilot',
]);

function inferTierFromModelId(id: string): ModelTier {
  const lower = id.toLowerCase();
  if (/coder|code|codestral|devstral/.test(lower)) return 'code';
  if (/(?:r1|o3|o4|thinking|reason|deep|80b|120b|luna|compound)/.test(lower)) return 'reasoning';
  if (/vision|4o|vl|multimodal/.test(lower)) return 'vision';
  if (/warmgpt|session/.test(lower)) return 'session';
  if (/tinfoil/.test(lower)) return 'private';
  if (/mini|flash|20b|27b|fast|lite|haiku/.test(lower)) return 'fast';
  return 'default';
}

function humanizeDiscoveredModelName(rawId: string, familyPrefix: string): string {
  const base = rawId
    .replace(/^.*\//, '')
    .replace(/:free$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  const formatted = base.replace(/\b([a-z])/g, (m) => m.toUpperCase());
  return familyPrefix ? `${formatted} (${familyPrefix})` : formatted;
}

export function buildCapabilitiesSpec(spec: {
  supportsVision: boolean;
  supportsFileReading?: boolean;
  supportsSessionMemory?: boolean;
  supportsStructuredOutput?: boolean;
  supportsStreaming?: boolean;
  supportsTools?: boolean;
  maxContextChars?: number;
}): ModelCapabilitiesSpec {
  const inputModalities: ModelCapabilitiesSpec['inputModalities'] = ['text'];
  if (spec.supportsVision) inputModalities.push('image');
  if (spec.supportsFileReading !== false) inputModalities.push('file');

  return {
    inputModalities,
    outputModalities: ['text', 'code', ...(spec.supportsStructuredOutput ? (['json'] as const) : [])],
    streaming: Boolean(spec.supportsStreaming),
    structuredOutput: Boolean(spec.supportsStructuredOutput),
    sessionMemory: Boolean(spec.supportsSessionMemory),
    tools: Boolean(spec.supportsTools),
    maxContextChars: spec.maxContextChars ?? 6000,
  };
}

export function toRegisteredFromBuiltin(
  spec: BuiltinAiModelSpec,
  availability: ModelAvailability,
  providerStatus: ModelAvailability,
  availabilityReason: string,
  capabilityEvidence: CapabilityEvidence,
  lastCheckedAt: number,
  lastProbeLatencyMs: number | null = null
): RegisteredAiModel {
  return {
    id: spec.id,
    canonicalId: spec.canonicalId || `${spec.providerId || spec.origin || 'loid'}:${spec.model}`,
    name: spec.name,
    model: spec.model,
    badge: spec.badge,
    description: spec.description,
    providerLabel: spec.providerLabel,
    providerId: spec.providerId || (spec.origin === 'core' ? 'omegatech-core' : 'obitotech-neural'),
    providerModelId: spec.model,
    adapterId: spec.adapterId || spec.kind,
    entityKind: spec.entityKind || 'model',
    aliasOf: spec.aliasOf,
    variantOf: spec.variantOf,
    origin: spec.origin || 'neural',
    supportsVision: spec.supportsVision,
    supportsFileReading: spec.supportsFileReading,
    supportsReasoning: Boolean(spec.supportsReasoning),
    supportsSessionMemory: Boolean(spec.supportsSessionMemory),
    supportsStructuredOutput: spec.supportsStructuredOutput,
    supportsTools: spec.supportsTools,
    capabilityEvidence,
    capabilities: buildCapabilitiesSpec(spec),
    tier: spec.tier || 'default',
    availability,
    providerStatus,
    availabilityReason,
    source: 'builtin',
    endpoint: spec.endpoint,
    kind: spec.kind,
    queryParam: spec.queryParam,
    systemParam: spec.systemParam,
    extraParams: spec.extraParams,
    preferFallbackFirst: spec.preferFallbackFirst,
    fallbackGetEndpoint: spec.fallbackGetEndpoint,
    fallbackQueryParam: spec.fallbackQueryParam,
    lastCheckedAt,
    lastProbeLatencyMs,
  };
}

export function recordMeasuredModelOutcome(
  modelId: string,
  outcome: { ok: boolean; latencyMs: number; reason?: string; degraded?: boolean }
): void {
  const key = modelId.trim();
  if (!key) return;
  const now = Date.now();
  const latencyMs = Math.max(0, Math.round(outcome.latencyMs));
  const availability: ModelAvailability = !outcome.ok
    ? 'unavailable'
    : outcome.degraded || latencyMs > 5500
      ? 'degraded'
      : 'verified';
  const reason =
    outcome.reason ||
    (availability === 'verified'
      ? `Resposta medida ao vivo (${latencyMs}ms).`
      : availability === 'degraded'
        ? `Respondendo com latência/degradação (${latencyMs}ms).`
        : 'Falha medida na última tentativa.');
  measuredProbeStore.set(key, {
    availability,
    reason,
    latencyMs,
    checkedAt: now,
  });
}

export function clearMeasuredProbeStore(): void {
  measuredProbeStore.clear();
  discoveryCache = null;
}

export function getMeasuredProbeEntry(modelId: string): MeasuredProbeEntry | null {
  const entry = measuredProbeStore.get(modelId);
  if (!entry) return null;
  if (Date.now() - entry.checkedAt > PROBE_TTL_MS) return null;
  return entry;
}

async function probeJsonQuick(
  url: string,
  timeoutMs = 3200
): Promise<{ ok: boolean; status: number; data: unknown; isCfBlocked: boolean }> {
  try {
    const resp = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json, text/plain, */*' },
    });
    const text = await resp.text();
    const trimmed = text.trim();
    const isCf =
      resp.status === 403 &&
      /error code:\s*1000|cloudflare|prohibited ip|<!doctype html/i.test(trimmed);
    if (!resp.ok || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
      return { ok: false, status: resp.status, data: null, isCfBlocked: isCf };
    }
    try {
      return { ok: true, status: resp.status, data: JSON.parse(trimmed), isCfBlocked: false };
    } catch {
      return { ok: false, status: resp.status, data: null, isCfBlocked: false };
    }
  } catch {
    return { ok: false, status: 504, data: null, isCfBlocked: false };
  }
}

function extractModelIdsFromDiscoveryPayload(
  payload: unknown
): Array<{ id: string; name?: string; endpoint?: string }> {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  const r = obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  const d = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;

  const rawLists = [
    obj.models,
    r?.models,
    d?.models,
    Array.isArray(obj.result) ? obj.result : null,
    Array.isArray(obj.data) ? obj.data : null,
  ];

  const out: Array<{ id: string; name?: string; endpoint?: string }> = [];
  for (const list of rawLists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === 'string' && item.trim()) {
        out.push({ id: item.trim() });
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const id = String(rec.id || rec.model || rec.name || '').trim();
        if (!id) continue;
        const task = String(rec.task || rec.type || '').toLowerCase();
        if (
          /whisper|orpheus|prompt-guard|speech-to-text|text-to-speech|image|video|moderation/i.test(
            `${id} ${task}`
          )
        ) {
          continue;
        }
        out.push({
          id,
          name: typeof rec.name === 'string' ? rec.name : undefined,
          endpoint: typeof rec.endpoint === 'string' ? rec.endpoint : undefined,
        });
      }
    }
  }
  return out;
}

export async function runDynamicModelDiscovery(forceRefresh = false): Promise<DiscoveryCacheState> {
  const now = Date.now();
  if (!forceRefresh && discoveryCache && discoveryCache.expiresAt > now) {
    return discoveryCache;
  }
  if (!forceRefresh && inflightDiscovery) {
    return inflightDiscovery;
  }

  inflightDiscovery = (async (): Promise<DiscoveryCacheState> => {
    const [obitoModelsRes, duckModelsRes, aicliRes, mimoRes, chatdayRes, secretRes] =
      await Promise.all([
        probeJsonQuick(`${OBITOTECH_BASE_URL}/ai/models`, 3500),
        probeJsonQuick(`${OBITOTECH_BASE_URL}/ai/duck/models`, 3500),
        probeJsonQuick(`${OMEGATECH_BASE_URL}/api/ai/Aicli?action=models`, 2800),
        probeJsonQuick(`${OMEGATECH_BASE_URL}/api/ai/Mimo?action=models`, 2800),
        probeJsonQuick(`${OMEGATECH_BASE_URL}/api/ai/chatday?action=models`, 2800),
        probeJsonQuick(`${OMEGATECH_BASE_URL}/api/ai/Secret?action=models`, 2800),
      ]);

    const obitoLiveModels = new Set<string>();
    for (const m of extractModelIdsFromDiscoveryPayload(obitoModelsRes.data)) {
      obitoLiveModels.add(m.id);
    }

    const duckLiveModels = new Set<string>();
    for (const m of extractModelIdsFromDiscoveryPayload(duckModelsRes.data)) {
      duckLiveModels.add(m.id);
    }

    const neuralOnline = obitoModelsRes.ok || duckModelsRes.ok;

    const coreResults = [
      { sourceName: 'AICli', endpoint: `${OMEGATECH_BASE_URL}/api/ai/Aicli`, kind: 'omega-action-session' as const, res: aicliRes },
      { sourceName: 'MiMo', endpoint: `${OMEGATECH_BASE_URL}/api/ai/Mimo`, kind: 'omega-action-session' as const, res: mimoRes },
      { sourceName: 'ChatDay', endpoint: `${OMEGATECH_BASE_URL}/api/ai/chatday`, kind: 'omega-action-session' as const, res: chatdayRes },
      { sourceName: 'Secret', endpoint: `${OMEGATECH_BASE_URL}/api/ai/Secret`, kind: 'omega-action-session' as const, res: secretRes },
    ];

    const coreOnline = coreResults.some((c) => c.res.ok);
    const anyCfBlocked = coreResults.some((c) => c.res.isCfBlocked);
    const coreReason = coreOnline
      ? undefined
      : anyCfBlocked
        ? 'Provedor Core temporariamente indisponível na origem (HTTP 403 / CF 1000).'
        : 'Provedor Core sem resposta no momento.';

    const discoveredCoreModels: RegisteredAiModel[] = [];
    const seenDiscovered = new Set<string>();

    for (const entry of coreResults) {
      if (!entry.res.ok) continue;
      const items = extractModelIdsFromDiscoveryPayload(entry.res.data);
      for (const item of items.slice(0, 16)) {
        const regId = `core-${entry.sourceName.toLowerCase()}-${item.id}`
          .replace(/[^a-z0-9/_-]+/gi, '-')
          .toLowerCase();
        if (seenDiscovered.has(regId)) continue;
        seenDiscovered.add(regId);
        const tier = inferTierFromModelId(item.id);
        const measured = getMeasuredProbeEntry(regId);
        discoveredCoreModels.push({
          id: regId,
          canonicalId: `omegatech-core:${entry.sourceName.toLowerCase()}:${item.id}`,
          name: item.name || humanizeDiscoveredModelName(item.id, entry.sourceName),
          model: item.id,
          badge: entry.sourceName,
          description: `Modelo descoberto no catálogo ${entry.sourceName} com contrato action=chat.`,
          providerLabel: `LOID · Core ${entry.sourceName}`,
          providerId: 'omegatech-core',
          providerModelId: item.id,
          adapterId: 'omega-action-session',
          entityKind: 'model',
          origin: 'core',
          supportsVision: tier === 'vision',
          supportsFileReading: true,
          supportsReasoning: tier === 'reasoning',
          supportsSessionMemory:
            entry.sourceName === 'MiMo' || entry.sourceName === 'Secret' || entry.sourceName === 'ChatDay',
          capabilityEvidence: measured ? 'measured' : 'catalog-declared',
          capabilities: buildCapabilitiesSpec({
            supportsVision: tier === 'vision',
            supportsFileReading: true,
            supportsSessionMemory:
              entry.sourceName === 'MiMo' || entry.sourceName === 'Secret' || entry.sourceName === 'ChatDay',
          }),
          tier,
          // NEVER mark unprobed discovery catalog items as "verified"!
          availability: measured ? measured.availability : 'configured',
          providerStatus: 'verified',
          availabilityReason: measured
            ? measured.reason
            : `Listagem ${entry.sourceName} ativa; aguardando medição em execução real.`,
          source: 'builtin',
          endpoint: entry.endpoint,
          kind: entry.kind,
          lastCheckedAt: measured?.checkedAt || Date.now(),
          lastProbeLatencyMs: measured?.latencyMs ?? null,
        });
      }
    }

    const nextState: DiscoveryCacheState = {
      expiresAt: Date.now() + DISCOVERY_TTL_MS,
      neuralOnline,
      coreOnline,
      coreReason,
      obitoLiveModels,
      duckLiveModels,
      discoveredCoreModels,
      refreshedAt: Date.now(),
    };
    discoveryCache = nextState;
    return nextState;
  })();

  try {
    return await inflightDiscovery;
  } finally {
    inflightDiscovery = null;
  }
}

export function isCoreUpstreamKnownUnavailable(): boolean {
  if (!discoveryCache) return false;
  if (discoveryCache.expiresAt <= Date.now()) return false;
  return !discoveryCache.coreOnline;
}

export function getStaticModelAvailability(spec: BuiltinAiModelSpec): {
  availability: ModelAvailability;
  reason: string;
} {
  const measured = getMeasuredProbeEntry(spec.id);
  if (measured) {
    return { availability: measured.availability, reason: measured.reason };
  }

  if (spec.origin === 'core') {
    if (discoveryCache) {
      return discoveryCache.coreOnline
        ? {
            availability: 'unverified',
            reason: 'Provedor Core online; modelo aguardando medição ao vivo.',
          }
        : {
            availability: 'unavailable',
            reason:
              discoveryCache.coreReason ||
              'Provedor Core indisponível na origem; failover compatível ativo.',
          };
    }
    return {
      availability: 'unverified',
      reason: 'Configurado no catálogo Core; aguardando verificação ao vivo.',
    };
  }

  if (STATIC_INTERMITTENT_NEURAL_IDS.has(spec.id)) {
    return {
      availability: 'degraded',
      reason: 'Rota upstream historicamente intermitente; failover explícito habilitado.',
    };
  }

  return {
    availability: 'unverified',
    reason: 'Configurado no catálogo Neural; aguardando medição ao vivo.',
  };
}

export function buildMediaToolsInventory(coreOnline = false): MediaToolSpec[] {
  return [
    {
      id: 'sora-ai',
      name: 'Sora AI (Vídeo)',
      category: 'video',
      description: 'Geração de vídeos cinematográficos por prompt com gerenciamento automático de tarefa no servidor.',
      origin: 'neural',
      endpoint: '/ai/sora',
      availability: 'configured',
      availabilityReason: 'Rota Sora AI configurada via servidor LOID com fila assíncrona segura.',
    },
    {
      id: 'ai-video',
      name: 'AI Video Multi-Fonte',
      category: 'video',
      description: 'Gerador de vídeo texto-para-MP4 multi-servidor com animação de imagens.',
      origin: 'neural',
      endpoint: '/ai/video',
      availability: 'configured',
      availabilityReason: 'Rota AI Video configurada.',
    },
    {
      id: 'nano-banana',
      name: 'Nano Banana (Imagem)',
      category: 'image',
      description: 'Geração de imagens em alta definição com failover automático para AI Imagine.',
      origin: 'core',
      endpoint: '/api/ai/nano-banana-pro',
      availability: coreOnline ? 'configured' : 'degraded',
      availabilityReason: coreOnline
        ? 'Nano Banana Pro configurado no Core.'
        : 'Core indisponível na origem; geração usa failover explícito para AI Imagine.',
    },
    {
      id: 'ai-imagine',
      name: 'AI Imagine (Neural)',
      category: 'image',
      description: 'Criação de ilustrações e fotos artísticas diretamente pela rota Neural.',
      origin: 'neural',
      endpoint: '/ai/imagine',
      availability: 'configured',
      availabilityReason: 'Rota Neural de imagem configurada.',
    },
    {
      id: 'veo3-video',
      name: 'Veo Cinema',
      category: 'video',
      description: 'Geração de vídeos curtos MP4 via Veo.',
      origin: 'core',
      endpoint: '/api/ai/veo3',
      availability: coreOnline ? 'configured' : 'unavailable',
      availabilityReason: coreOnline
        ? 'Veo Core disponível.'
        : 'Provedor Core indisponível na origem; use Sora AI como motor principal.',
    },
    {
      id: 'whisper-stt',
      name: 'Whisper Large V3 Turbo',
      category: 'audio',
      description: 'Transcrição de áudio e fala para texto.',
      origin: 'neural',
      endpoint: '/ai/whisper',
      availability: 'configured',
      availabilityReason: 'Transcrição configurada.',
    },
    {
      id: 'orpheus-tts',
      name: 'LOID Voz Neural / Orpheus',
      category: 'voice',
      description: 'Síntese de voz masculina e em português brasileiro.',
      origin: 'neural',
      endpoint: '/ai/tts',
      availability: 'configured',
      availabilityReason: 'TTS Neural configurado.',
    },
  ];
}

export async function getUnifiedModelsSnapshot(options: {
  customModels: RegisteredAiModel[];
  forceRefresh?: boolean;
}): Promise<DynamicRegistrySnapshot> {
  const disc = await runDynamicModelDiscovery(Boolean(options.forceRefresh)).catch(() => null);
  const refreshedAt = disc?.refreshedAt || Date.now();
  const coreOnline = Boolean(disc?.coreOnline);
  const neuralOnline = disc ? disc.neuralOnline : true;

  const chatSpecs = BUILTIN_AI_MODELS.filter(
    (m) => m.kind !== 'imagine' && m.kind !== 'video'
  );

  const builtinChat: RegisteredAiModel[] = chatSpecs.map((spec) => {
    const measured = getMeasuredProbeEntry(spec.id);
    const providerStatus: ModelAvailability =
      spec.origin === 'core'
        ? disc
          ? disc.coreOnline
            ? 'verified'
            : 'unavailable'
          : 'unverified'
        : disc
          ? disc.neuralOnline
            ? 'verified'
            : 'degraded'
          : 'unverified';

    let availability: ModelAvailability;
    let availabilityReason: string;
    let capabilityEvidence: CapabilityEvidence = spec.capabilityEvidence || 'catalog-declared';

    if (measured) {
      availability = measured.availability;
      availabilityReason = measured.reason;
      capabilityEvidence = 'measured';
    } else if (spec.origin === 'core') {
      if (disc && !disc.coreOnline) {
        availability = 'unavailable';
        availabilityReason = disc.coreReason || 'Provedor Core bloqueado ou offline na origem.';
      } else {
        availability = 'configured';
        availabilityReason = 'Configurado no catálogo Core; aguardando medição em execução.';
      }
    } else if (STATIC_INTERMITTENT_NEURAL_IDS.has(spec.id)) {
      availability = 'degraded';
      availabilityReason = 'Fonte upstream intermitente; fallback compatível habilitado.';
    } else if (disc && (disc.obitoLiveModels.has(spec.model) || disc.duckLiveModels.has(spec.model))) {
      availability = 'configured';
      availabilityReason = 'Listado no catálogo Neural ativo; aguardando primeira medição real.';
    } else {
      availability = 'configured';
      availabilityReason = 'Configurado no catálogo Neural; aguardando primeira medição real.';
    }

    return toRegisteredFromBuiltin(
      spec,
      availability,
      providerStatus,
      availabilityReason,
      capabilityEvidence,
      measured?.checkedAt || refreshedAt,
      measured?.latencyMs ?? null
    );
  });

  const existingModelIds = new Set(builtinChat.map((m) => m.id));
  const extraDiscovered: RegisteredAiModel[] = [];

  if (disc?.discoveredCoreModels.length) {
    for (const dm of disc.discoveredCoreModels) {
      if (!existingModelIds.has(dm.id)) {
        existingModelIds.add(dm.id);
        extraDiscovered.push(dm);
      }
    }
  }

  const normalizedCustom: RegisteredAiModel[] = options.customModels.map((cm) => {
    const measured = getMeasuredProbeEntry(cm.id);
    return {
      ...cm,
      availability: measured ? measured.availability : cm.availability === 'verified' ? 'configured' : cm.availability,
      availabilityReason: measured ? measured.reason : cm.availabilityReason || 'Provedor personalizado configurado no cofre.',
      capabilityEvidence: measured ? 'measured' : cm.capabilityEvidence || 'catalog-declared',
      lastProbeLatencyMs: measured?.latencyMs ?? cm.lastProbeLatencyMs ?? null,
    };
  });

  const rankOrder: Record<ModelAvailability, number> = {
    verified: 0,
    configured: 1,
    probing: 2,
    unverified: 3,
    degraded: 4,
    unavailable: 5,
    unsupported: 6,
  };

  const combined = [...builtinChat, ...extraDiscovered, ...normalizedCustom].sort((a, b) => {
    const rDiff = (rankOrder[a.availability] ?? 9) - (rankOrder[b.availability] ?? 9);
    if (rDiff !== 0) return rDiff;
    return 0;
  });

  const verifiedCount = combined.filter((m) => m.availability === 'verified').length;
  const configuredCount = combined.filter((m) => m.availability === 'configured').length;

  return {
    models: combined,
    mediaTools: buildMediaToolsInventory(coreOnline),
    discoverySummary: {
      neuralOnline,
      coreOnline,
      coreReason: disc?.coreReason,
      discoveredChatModelsCount: combined.length,
      verifiedCount,
      configuredCount,
      refreshedAt,
    },
  };
}

export type StrictModelResolutionResult =
  | {
      ok: true;
      model: RegisteredAiModel;
      requestedId: string;
      canonicalId: string;
      resolvedViaAlias: boolean;
      aliasOf?: string;
    }
  | {
      ok: false;
      code: 'MODEL_NOT_FOUND' | 'NO_ADAPTER';
      requestedId: string;
      error: string;
    };

export function resolveExecutableModelStrict(
  requestedModelId: string | undefined,
  extraModels: RegisteredAiModel[] = []
): StrictModelResolutionResult {
  const raw = String(requestedModelId || '').trim();
  if (!raw) {
    return {
      ok: false,
      code: 'MODEL_NOT_FOUND',
      requestedId: '',
      error: 'Nenhum modelId informado.',
    };
  }

  const aliasTarget = MODEL_ALIAS_TARGETS[raw];
  const lookupId = aliasTarget || raw;

  const builtInPool = BUILTIN_AI_MODELS.map((spec) => {
    const measured = getMeasuredProbeEntry(spec.id);
    return toRegisteredFromBuiltin(
      spec,
      measured ? measured.availability : STATIC_INTERMITTENT_NEURAL_IDS.has(spec.id) ? 'degraded' : 'configured',
      'unverified',
      measured ? measured.reason : 'Configurado no catálogo.',
      measured ? 'measured' : spec.capabilityEvidence || 'catalog-declared',
      measured?.checkedAt || Date.now(),
      measured?.latencyMs ?? null
    );
  });

  const discovered = discoveryCache?.discoveredCoreModels || [];
  const all = [...extraModels, ...discovered, ...builtInPool];

  const found =
    all.find((m) => m.id === lookupId) ||
    all.find((m) => m.canonicalId === lookupId);

  if (!found) {
    return {
      ok: false,
      code: 'MODEL_NOT_FOUND',
      requestedId: raw,
      error: `Modelo "${raw}" não existe no catálogo nem nos provedores configurados.`,
    };
  }

  const adapter = findAdapterForModel({
    kind: found.kind,
    adapterId: found.adapterId,
    origin: found.origin,
  });

  if (!adapter) {
    return {
      ok: false,
      code: 'NO_ADAPTER',
      requestedId: raw,
      error: `Modelo "${found.id}" não possui adapter executável compatível.`,
    };
  }

  return {
    ok: true,
    model: aliasTarget ? { ...found, aliasOf: raw } : found,
    requestedId: raw,
    canonicalId: found.canonicalId,
    resolvedViaAlias: Boolean(aliasTarget),
    ...(aliasTarget ? { aliasOf: raw } : {}),
  };
}

export async function probeRegisteredModel(
  modelId: string,
  extraTargets: RegisteredAiModel[] = [],
  fetchImpl: typeof fetch = fetch
): Promise<
  | {
      ok: true;
      modelId: string;
      availability: ModelAvailability;
      latencyMs: number;
      reason: string;
      providerId: string;
      adapterId: string;
    }
  | { ok: false; code: 'MODEL_NOT_FOUND' | 'NO_ADAPTER'; error: string }
> {
  const resolved = resolveExecutableModelStrict(modelId, extraTargets);
  if (!resolved.ok) {
    return resolved;
  }
  const target: AdapterModelTarget = {
    id: resolved.model.id,
    canonicalId: resolved.model.canonicalId,
    name: resolved.model.name,
    model: resolved.model.model,
    origin: resolved.model.origin,
    kind: resolved.model.kind,
    providerId: resolved.model.providerId,
    adapterId: resolved.model.adapterId,
    endpoint: resolved.model.endpoint,
    queryParam: resolved.model.queryParam,
    systemParam: resolved.model.systemParam,
    extraParams: resolved.model.extraParams,
    preferFallbackFirst: resolved.model.preferFallbackFirst,
    fallbackGetEndpoint: resolved.model.fallbackGetEndpoint,
    fallbackQueryParam: resolved.model.fallbackQueryParam,
    supportsVision: resolved.model.supportsVision,
    supportsFileReading: resolved.model.supportsFileReading,
    supportsReasoning: resolved.model.supportsReasoning,
    supportsSessionMemory: resolved.model.supportsSessionMemory,
    supportsStructuredOutput: resolved.model.supportsStructuredOutput,
  };

  const probe = await probeModelAdapterHealth(target, fetchImpl);
  if (probe.availability === 'verified' || probe.availability === 'degraded' || probe.availability === 'unavailable') {
    recordMeasuredModelOutcome(resolved.model.id, {
      ok: probe.ok,
      degraded: probe.availability === 'degraded',
      latencyMs: probe.latencyMs,
      reason: probe.reason,
    });
  }
  return {
    ok: true,
    modelId: resolved.model.id,
    availability: probe.availability,
    latencyMs: probe.latencyMs,
    reason: probe.reason,
    providerId: probe.providerId,
    adapterId: probe.adapterId,
  };
}
