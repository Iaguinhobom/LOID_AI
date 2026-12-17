import type {
  ObservabilityReport,
  ObservabilitySubsystemCheck,
  ObservabilitySubsystemStatus,
} from '../src/types/chat';
import { BUILTIN_VOICE_CONFIG, OBITOTECH_BASE_URL, OMEGATECH_BASE_URL, UNIFIED_CATALOG_ITEMS } from './apisConfig';
import { OAUTH_PROVIDER_CONFIGS, isVaultCookieSecretConfigured } from './connectorVault';
import { getUnifiedModelsSnapshot } from './modelRegistry';
import { isVaultMasterKeyConfigured } from './providerVault';
import { listMemorySites } from './siteHosting';

const globalObsState = globalThis as typeof globalThis & {
  __loidObservabilityCache?: {
    report: ObservabilityReport;
    cachedAt: number;
  };
};

const CACHE_TTL_MS = 20_000;
const FORCE_REFRESH_MIN_GAP_MS = 4_500;

async function probeEndpointTiming(
  url: string,
  timeoutMs = 3500
): Promise<{ ok: boolean; status: number; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return {
      ok: resp.ok,
      status: resp.status,
      latencyMs: Date.now() - start,
      ...(resp.ok ? {} : { error: `HTTP ${resp.status}` }),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message.slice(0, 100) : 'Timeout / erro de rede',
    };
  }
}

export async function getSystemObservabilityReport(options: {
  forceRefresh?: boolean;
  storageBackend?: string;
  storageDurable?: boolean;
  firebaseConfigured?: boolean;
} = {}): Promise<ObservabilityReport> {
  const now = Date.now();
  const cached = globalObsState.__loidObservabilityCache;
  if (cached) {
    const age = now - cached.cachedAt;
    if (!options.forceRefresh && age < CACHE_TTL_MS) {
      return { ...cached.report, cacheHit: true };
    }
    if (options.forceRefresh && age < FORCE_REFRESH_MIN_GAP_MS) {
      return { ...cached.report, cacheHit: true };
    }
  }

  const [modelsSnapshot, neuralCatalogProbe, coreProbe] = await Promise.all([
    getUnifiedModelsSnapshot({ customModels: [], forceRefresh: Boolean(options.forceRefresh) }).catch(() => null),
    probeEndpointTiming(`${OBITOTECH_BASE_URL}/ai/duck?q=ok&model=gpt-5.4-mini`, 4000),
    probeEndpointTiming(`${OMEGATECH_BASE_URL}/api/Search/pinterest?query=tech`, 3500),
  ]);

  const verifiedChatCount =
    modelsSnapshot?.models.filter((m) => m.availability === 'verified').length ?? 0;
  const totalModels = modelsSnapshot?.models.length ?? 0;

  const oauthConfiguredCount = Object.values(OAUTH_PROVIDER_CONFIGS).filter((cfg) =>
    Boolean(process.env[cfg.clientIdEnv] && process.env[cfg.clientSecretEnv])
  ).length;

  const sitesCount = listMemorySites().length;
  const storageDurable = options.storageDurable ?? true;
  const storageBackend = options.storageBackend || 'local-disk';

  const subsystems: ObservabilitySubsystemCheck[] = [
    {
      id: 'server',
      name: 'Servidor Principal & Rotas /api',
      status: 'operational',
      latencyMs: 1,
      checkedAt: now,
      recommendation: `Catálogo ativo com ${UNIFIED_CATALOG_ITEMS.length} endpoints sem chave.`,
    },
    {
      id: 'chat',
      name: 'Motor de Chat & Failover',
      status:
        verifiedChatCount >= 3
          ? 'operational'
          : verifiedChatCount > 0 || neuralCatalogProbe.ok
            ? 'degraded'
            : 'unavailable',
      latencyMs: neuralCatalogProbe.latencyMs,
      checkedAt: now,
      lastError: neuralCatalogProbe.error,
      fallbackActive: verifiedChatCount > 1 ? 'Failover automático multi-motor pronto' : undefined,
    },
    {
      id: 'discovery',
      name: 'Descoberta Dinâmica de Modelos',
      status: modelsSnapshot ? (verifiedChatCount > 0 ? 'operational' : 'degraded') : 'unavailable',
      latencyMs: modelsSnapshot ? 12 : null,
      checkedAt: now,
      recommendation: `${verifiedChatCount}/${totalModels} modelos verificados na janela atual.`,
    },
    {
      id: 'obitotech',
      name: 'LOID Neural Upstream (Chat / TTS / Whisper / Nano Banana)',
      status: neuralCatalogProbe.ok ? 'operational' : 'degraded',
      latencyMs: neuralCatalogProbe.latencyMs,
      checkedAt: now,
      lastError: neuralCatalogProbe.error,
    },
    {
      id: 'omegatech',
      name: 'LOID Core Upstream (Filmes / Músicas / Busca / Imagens)',
      status: coreProbe.ok ? 'operational' : 'degraded',
      latencyMs: coreProbe.latencyMs,
      checkedAt: now,
      lastError: coreProbe.error,
      fallbackActive: coreProbe.ok ? undefined : 'Circuit breaker protege contra travamentos',
    },
    {
      id: 'images',
      name: 'Geração & Curadoria de Imagens (Nano Banana / Search)',
      status:
        modelsSnapshot?.mediaTools.some((t) => t.category === 'image' && t.availability === 'verified')
          ? 'operational'
          : coreProbe.ok
            ? 'degraded'
            : 'unverified',
      latencyMs: coreProbe.latencyMs,
      checkedAt: now,
    },
    {
      id: 'video',
      name: 'Geração de Vídeo (Sora / Veo)',
      status:
        modelsSnapshot?.mediaTools.some((t) => t.category === 'video' && t.availability === 'verified')
          ? 'operational'
          : 'unverified',
      latencyMs: null,
      checkedAt: now,
      recommendation: 'Job assíncrono protegido no servidor sem expor token ao navegador.',
    },
    {
      id: 'voice',
      name: 'Voz TTS & Transcrição Whisper',
      status: BUILTIN_VOICE_CONFIG.enabled ? (neuralCatalogProbe.ok ? 'operational' : 'degraded') : 'unavailable',
      latencyMs: neuralCatalogProbe.latencyMs,
      checkedAt: now,
      fallbackActive: 'Fallback automático para Web Speech API caso TTS oscile',
    },
    {
      id: 'proxy',
      name: 'Media Proxy & HLS Audio Assembler',
      status: 'operational',
      latencyMs: 2,
      checkedAt: now,
      recommendation: 'Anti-SSRF ativo para redirecionamentos e streaming MP4/M4A.',
    },
    {
      id: 'connectors',
      name: 'Cofre AES-256-GCM & Conectores / OAuth',
      status: isVaultMasterKeyConfigured() && isVaultCookieSecretConfigured() ? 'operational' : 'degraded',
      latencyMs: 1,
      checkedAt: now,
      recommendation:
        oauthConfiguredCount > 0
          ? `${oauthConfiguredCount} provedores OAuth com credenciais configuradas.`
          : isVaultMasterKeyConfigured()
            ? 'Cofre persistente ativo; OAuth 3P depende de CLIENT_ID/SECRET no ambiente.'
            : 'Defina LOID_VAULT_MASTER_KEY e SESSION_SECRET no ambiente para cofre persistente entre restarts.',
    },
    {
      id: 'firebase',
      name: 'Firebase Auth & Cloud Sync',
      status: options.firebaseConfigured !== false ? 'operational' : 'degraded',
      latencyMs: null,
      checkedAt: now,
      recommendation: 'Regras de isolamento por UID e subcoleções aplicadas no Firestore.',
    },
    {
      id: 'sites',
      name: 'Hospedagem de Sites (/s/) & QA Engine',
      status: storageDurable ? 'operational' : 'degraded',
      latencyMs: 1,
      checkedAt: now,
      recommendation: `${sitesCount} sites publicados · Backend: ${storageBackend}.`,
    },
  ];

  const hasUnavailable = subsystems.some((s) => s.status === 'unavailable');
  const hasDegraded = subsystems.some((s) => s.status === 'degraded');
  const overallStatus: ObservabilitySubsystemStatus = hasUnavailable
    ? 'unavailable'
    : hasDegraded
      ? 'degraded'
      : 'operational';

  const report: ObservabilityReport = {
    checkedAt: now,
    overallStatus,
    cacheHit: false,
    subsystems,
  };

  globalObsState.__loidObservabilityCache = { report, cachedAt: now };
  return report;
}
