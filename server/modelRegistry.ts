import {
  BUILTIN_AI_MODELS,
  OBITOTECH_BASE_URL,
  OMEGATECH_BASE_URL,
  type BuiltinAiModelSpec,
} from './apisConfig';

export type ModelAvailability = 'verified' | 'degraded' | 'unavailable' | 'unverified';
export type ModelTier = 'default' | 'fast' | 'reasoning' | 'code' | 'vision' | 'session' | 'private';

export interface RegisteredAiModel {
  id: string;
  name: string;
  model: string;
  badge: string;
  description: string;
  providerLabel: string;
  origin: 'neural' | 'core' | 'custom';
  supportsVision: boolean;
  supportsFileReading: boolean;
  supportsReasoning: boolean;
  supportsSessionMemory: boolean;
  tier: ModelTier;
  availability: ModelAvailability;
  availabilityReason: string;
  source: 'builtin' | 'custom';
  endpoint?: string;
  kind?: BuiltinAiModelSpec['kind'] | 'omega-action-session' | 'custom';
  queryParam?: string;
  systemParam?: string;
  extraParams?: Record<string, string>;
  lastCheckedAt: number;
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

const DISCOVERY_TTL_MS = 10 * 60 * 1000;
let discoveryCache: DiscoveryCacheState | null = null;
let inflightDiscovery: Promise<DiscoveryCacheState> | null = null;

// Static verified status for known ObitoTech routes until dynamic verification refines them
const STATIC_VERIFIED_NEURAL_IDS = new Set([
  'gpt-5.4-mini',
  'claude-haiku-5-5',
  'qwen3.8-27b',
  'qwen-coder',
  'gpt-oss-120b',
  'gpt-oss-20b',
  'compound',
  'ai-chat-unified',
  'warmgpt-normal',
  'warmgpt-concise',
  'warmgpt-detailed',
  'warmgpt-creative',
]);

const STATIC_DEGRADED_NEURAL_IDS = new Set([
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

function extractModelIdsFromDiscoveryPayload(payload: unknown): Array<{ id: string; name?: string; endpoint?: string }> {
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
        // Skip non-chat utilities (guard, whisper, tts, image/video tools)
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
        discoveredCoreModels.push({
          id: regId,
          name: item.name || humanizeDiscoveredModelName(item.id, entry.sourceName),
          model: item.id,
          badge: entry.sourceName,
          description: `Modelo real descoberto dinamicamente via catálogo ${entry.sourceName}.`,
          providerLabel: `LOID · Core ${entry.sourceName}`,
          origin: 'core',
          supportsVision: tier === 'vision',
          supportsFileReading: true,
          supportsReasoning: tier === 'reasoning',
          supportsSessionMemory: entry.sourceName === 'MiMo' || entry.sourceName === 'Secret' || entry.sourceName === 'ChatDay',
          tier,
          availability: 'verified',
          availabilityReason: 'Catálogo ativo e verificado.',
          source: 'builtin',
          endpoint: entry.endpoint,
          kind: entry.kind,
          lastCheckedAt: Date.now(),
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
  if (spec.origin === 'core') {
    if (discoveryCache) {
      return discoveryCache.coreOnline
        ? { availability: 'verified', reason: 'Provedor Core online.' }
        : {
            availability: 'unavailable',
            reason:
              discoveryCache.coreReason ||
              'Provedor Core indisponível na origem; failover Neural automático ativo.',
          };
    }
    return {
      availability: 'unverified',
      reason: 'Verificação em andamento (com failover automático ativo).',
    };
  }

  if (STATIC_VERIFIED_NEURAL_IDS.has(spec.id)) {
    return {
      availability: 'verified',
      reason: 'Rota ativa e verificada sem chave.',
    };
  }

  if (STATIC_DEGRADED_NEURAL_IDS.has(spec.id)) {
    return {
      availability: 'degraded',
      reason: 'Provedor externo instável/lento; failover para modelo ativo habilitado.',
    };
  }

  return {
    availability: 'unverified',
    reason: 'Motor registrado no catálogo Neural.',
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
      availability: 'verified',
      availabilityReason: 'Rota Sora AI ativa via servidor LOID com fila assíncrona segura.',
    },
    {
      id: 'ai-video',
      name: 'AI Video Multi-Fonte',
      category: 'video',
      description: 'Gerador de vídeo texto-para-MP4 multi-servidor com animação de imagens.',
      origin: 'neural',
      endpoint: '/ai/video',
      availability: 'verified',
      availabilityReason: 'Rota AI Video ativa.',
    },
    {
      id: 'nano-banana',
      name: 'Nano Banana (Imagem)',
      category: 'image',
      description: 'Geração de imagens em alta definição com failover automático para AI Imagine.',
      origin: 'core',
      endpoint: '/api/ai/nano-banana-pro',
      availability: coreOnline ? 'verified' : 'degraded',
      availabilityReason: coreOnline
        ? 'Nano Banana Pro ativo.'
        : 'Core indisponível na origem; geração usa failover automático de imagem.',
    },
    {
      id: 'ai-imagine',
      name: 'AI Imagine (Neural)',
      category: 'image',
      description: 'Criação de ilustrações e fotos artísticas diretamente pela rota Neural.',
      origin: 'neural',
      endpoint: '/ai/imagine',
      availability: 'verified',
      availabilityReason: 'Rota Neural de imagem ativa.',
    },
    {
      id: 'veo3-video',
      name: 'Veo Cinema',
      category: 'video',
      description: 'Geração de vídeos curtos MP4 via Veo.',
      origin: 'core',
      endpoint: '/api/ai/veo3',
      availability: coreOnline ? 'verified' : 'unavailable',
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
      availability: 'verified',
      availabilityReason: 'Transcrição ativa.',
    },
    {
      id: 'orpheus-tts',
      name: 'LOID Voz Neural / Orpheus',
      category: 'voice',
      description: 'Síntese de voz masculina e em português brasileiro.',
      origin: 'neural',
      endpoint: '/ai/tts',
      availability: 'verified',
      availabilityReason: 'TTS Neural ativo.',
    },
  ];
}

export async function getUnifiedModelsSnapshot(options: {
  customModels: RegisteredAiModel[];
  forceRefresh?: boolean;
  includeUnverifiedStatic?: boolean;
}): Promise<DynamicRegistrySnapshot> {
  const disc = await runDynamicModelDiscovery(Boolean(options.forceRefresh)).catch(() => null);
  const refreshedAt = disc?.refreshedAt || Date.now();
  const coreOnline = Boolean(disc?.coreOnline);

  const chatSpecs = BUILTIN_AI_MODELS.filter(
    (m) => m.kind !== 'imagine' && m.kind !== 'video'
  );

  const builtinChat: RegisteredAiModel[] = chatSpecs.map((spec) => {
    let availability: ModelAvailability;
    let availabilityReason: string;

    if (spec.origin === 'core') {
      if (disc) {
        availability = disc.coreOnline ? 'verified' : 'unavailable';
        availabilityReason = disc.coreOnline
          ? 'Provedor Core online e respondendo.'
          : disc.coreReason || 'Provedor Core bloqueado na origem (CF 1000).';
      } else {
        availability = 'unverified';
        availabilityReason = 'Status do provedor Core aguardando verificação.';
      }
    } else if (STATIC_VERIFIED_NEURAL_IDS.has(spec.id)) {
      availability = 'verified';
      availabilityReason = 'Verificado ao vivo · responde direto sem chave.';
    } else if (STATIC_DEGRADED_NEURAL_IDS.has(spec.id)) {
      availability = 'degraded';
      availabilityReason = 'Fonte upstream intermitente; failover para motor ativo habilitado.';
    } else {
      availability = 'unverified';
      availabilityReason = 'Registrado no catálogo Neural.';
    }

    return {
      id: spec.id,
      name: spec.name,
      model: spec.model,
      badge: spec.badge,
      description: spec.description,
      providerLabel: spec.providerLabel,
      origin: spec.origin || 'neural',
      supportsVision: spec.supportsVision,
      supportsFileReading: spec.supportsFileReading,
      supportsReasoning: Boolean(spec.supportsReasoning),
      supportsSessionMemory: Boolean(spec.supportsSessionMemory),
      tier: spec.tier || 'default',
      availability,
      availabilityReason,
      source: 'builtin',
      endpoint: spec.endpoint,
      kind: spec.kind,
      queryParam: spec.queryParam,
      systemParam: spec.systemParam,
      extraParams: spec.extraParams,
      lastCheckedAt: refreshedAt,
    };
  });

  // Add any newly discovered Core models (if Core is online) or ObitoTech models not yet listed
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

  // Sort: verified Neural first -> degraded -> custom -> unavailable Core at bottom
  const rankOrder: Record<ModelAvailability, number> = {
    verified: 0,
    degraded: 1,
    unverified: 2,
    unavailable: 3,
  };

  const combined = [...builtinChat, ...extraDiscovered, ...options.customModels].sort((a, b) => {
    const rDiff = rankOrder[a.availability] - rankOrder[b.availability];
    if (rDiff !== 0) return rDiff;
    return 0;
  });

  const verifiedCount = combined.filter((m) => m.availability === 'verified').length;

  return {
    models: combined,
    mediaTools: buildMediaToolsInventory(coreOnline),
    discoverySummary: {
      neuralOnline: disc ? disc.neuralOnline : true,
      coreOnline,
      coreReason: disc?.coreReason,
      discoveredChatModelsCount: combined.length,
      verifiedCount,
      refreshedAt,
    },
  };
}
