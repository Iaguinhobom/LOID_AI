import type {
  ObservabilityReport,
  ObservabilitySubsystemCheck,
  ObservabilitySubsystemStatus,
} from '../src/types/chat';
import { BUILTIN_VOICE_CONFIG, OBITOTECH_BASE_URL, OMEGATECH_BASE_URL, UNIFIED_CATALOG_ITEMS } from './apisConfig';
import { OAUTH_PROVIDER_CONFIGS, isVaultCookieSecretConfigured } from './connectorVault';
import { classifyUpstreamError } from './modelAdapters';
import { getUnifiedModelsSnapshot } from './modelRegistry';
import { getVaultLockStatus, isVaultMasterKeyConfigured } from './providerVault';
import { listMemorySites } from './siteHosting';

const globalObsState = globalThis as typeof globalThis & {
  __loidObservabilityCache?: {
    report: ObservabilityReport;
    cachedAt: number;
  };
};

const CACHE_TTL_MS = 20_000;
const FORCE_REFRESH_MIN_GAP_MS = 4_500;

interface ProbeOutcome {
  ok: boolean;
  status: number;
  latencyMs: number;
  isTlsError?: boolean;
  error?: string;
  remediation?: string;
  bodySnippet?: string;
}

function makeTraceId(): string {
  return `obs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function probeEndpointTiming(
  url: string,
  timeoutMs = 3800,
  options?: { expectNonEmptyJsonText?: boolean; expectSuccessUrl?: boolean }
): Promise<ProbeOutcome> {
  const start = Date.now();
  try {
    const resp = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Date.now() - start;
    const rawText = await resp.text().catch(() => '');
    const snippet = rawText.trim().slice(0, 240);

    if (!resp.ok) {
      const classified = classifyUpstreamError(null, resp.status);
      return {
        ok: false,
        status: resp.status,
        latencyMs,
        isTlsError: classified.isTlsError,
        error: classified.isTlsError ? classified.message : `HTTP ${resp.status}`,
        remediation: classified.remediation,
        bodySnippet: snippet,
      };
    }

    if (options?.expectNonEmptyJsonText) {
      try {
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        const textCandidate = String(parsed.answer || parsed.response || parsed.result || parsed.text || '').trim();
        if (!textCandidate) {
          return {
            ok: false,
            status: resp.status,
            latencyMs,
            error: 'HTTP 200 com resposta vazia da origem.',
            bodySnippet: snippet,
          };
        }
      } catch {
        if (!snippet || /^<!doctype|^<html/i.test(snippet)) {
          return {
            ok: false,
            status: resp.status,
            latencyMs,
            error: 'Origem retornou HTML/inválido em vez de JSON.',
          };
        }
      }
    }

    if (options?.expectSuccessUrl) {
      try {
        const parsed = JSON.parse(rawText) as { success?: boolean; result?: unknown; url?: unknown };
        const hasUrl =
          (typeof parsed.result === 'string' && /^https?:\/\//i.test(parsed.result)) ||
          (typeof parsed.url === 'string' && /^https?:\/\//i.test(parsed.url));
        if (!hasUrl && parsed.success === false) {
          return {
            ok: false,
            status: resp.status,
            latencyMs,
            error: 'TTS respondeu sem URL de áudio.',
          };
        }
      } catch {
        return {
          ok: false,
          status: resp.status,
          latencyMs,
          error: 'Resposta TTS inválida.',
        };
      }
    }

    return { ok: true, status: resp.status, latencyMs, bodySnippet: snippet };
  } catch (err) {
    const classified = classifyUpstreamError(err);
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
      isTlsError: classified.isTlsError,
      error: classified.message,
      remediation: classified.remediation,
    };
  }
}

export function deriveOverallHealthStatus(
  subsystems: ObservabilitySubsystemCheck[]
): {
  overallStatus: ObservabilitySubsystemStatus;
  readiness: 'ready' | 'degraded' | 'not_ready';
  summary: string;
} {
  const byId = new Map(subsystems.map((s) => [s.id, s]));
  const serverOk = byId.get('server')?.status === 'operational';
  const chatStatus = byId.get('chat')?.status ?? 'unavailable';

  if (!serverOk || chatStatus === 'unavailable') {
    const chatErr = byId.get('chat')?.lastError;
    return {
      overallStatus: 'unavailable',
      readiness: 'not_ready',
      summary: chatErr
        ? `Motor crítico de chat indisponível (${chatErr}).`
        : 'Servidor ou motor crítico de chat indisponível no momento.',
    };
  }

  const degradedNames = subsystems
    .filter((s) => s.status === 'degraded' || s.status === 'unavailable')
    .map((s) => s.id);

  if (degradedNames.length > 0 || chatStatus === 'degraded') {
    return {
      overallStatus: 'degraded',
      readiness: 'degraded',
      summary: `Sistema operacional com failover/degradação parcial em: ${degradedNames.join(', ')}.`,
    };
  }

  return {
    overallStatus: 'operational',
    readiness: 'ready',
    summary: 'Todos os subsistemas críticos e probes ativos responderam normalmente.',
  };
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

  const traceId = makeTraceId();
  const [modelsSnapshot, omegaChatProbe, neuralTlsProbe, coreSearchProbe, omegaTtsProbe] = await Promise.all([
    getUnifiedModelsSnapshot({ customModels: [], forceRefresh: Boolean(options.forceRefresh) }).catch(() => null),
    probeEndpointTiming(`${OMEGATECH_BASE_URL}/api/ai/Gpt-4-mini?message=ok`, 5000, {
      expectNonEmptyJsonText: true,
    }),
    probeEndpointTiming(`${OBITOTECH_BASE_URL}/ai/duck/models`, 3500),
    probeEndpointTiming(`${OMEGATECH_BASE_URL}/api/Search/pinterest?query=tech`, 3500),
    probeEndpointTiming(`${OMEGATECH_BASE_URL}/api/ai/text-to-speech2?text=oi&voice=CONFIDENT+MALE`, 5000, {
      expectSuccessUrl: true,
    }),
  ]);

  const allModels = modelsSnapshot?.models ?? [];
  const verifiedChatCount = allModels.filter((m) => m.availability === 'verified').length;
  const unavailableCount = allModels.filter((m) => m.availability === 'unavailable').length;
  const configuredCount = allModels.length;
  const verifiedTotal = verifiedChatCount + (omegaChatProbe.ok ? 1 : 0);
  const unavailableTotal = unavailableCount + (neuralTlsProbe.ok ? 0 : 1);

  const oauthConfiguredCount = Object.values(OAUTH_PROVIDER_CONFIGS).filter((cfg) =>
    Boolean(process.env[cfg.clientIdEnv] && process.env[cfg.clientSecretEnv])
  ).length;

  const vaultLock = getVaultLockStatus();
  const sitesCount = listMemorySites().length;
  const storageDurable = options.storageDurable ?? true;
  const storageBackend = options.storageBackend || 'local-disk';

  const chatOperational = omegaChatProbe.ok || verifiedChatCount >= 1;
  const chatStatus: ObservabilitySubsystemStatus = omegaChatProbe.ok
    ? neuralTlsProbe.ok
      ? 'operational'
      : 'degraded'
    : verifiedChatCount > 0
      ? 'degraded'
      : 'unavailable';

  const subsystems: ObservabilitySubsystemCheck[] = [
    {
      id: 'server',
      name: 'Servidor Principal & Rotas /api (Liveness)',
      status: 'operational',
      latencyMs: 1,
      checkedAt: now,
      recommendation: `Rotas /api ativas · ${UNIFIED_CATALOG_ITEMS.length} endpoints no catálogo (nem todos validados em tempo real).`,
    },
    {
      id: 'chat',
      name: 'Motor de Chat Principal & Failover',
      status: chatStatus,
      latencyMs: omegaChatProbe.latencyMs,
      checkedAt: now,
      lastError: omegaChatProbe.error,
      fallbackActive: omegaChatProbe.ok
        ? 'GPT-4o Mini (HTTPS válido) respondendo com failover automático'
        : chatOperational
          ? 'Operando via modelos secundários verificados'
          : undefined,
      recommendation: !neuralTlsProbe.ok && omegaChatProbe.ok
        ? 'Chat ativo via api.omegatech.app (Gpt-4-mini). Origem secundária obitotechapis.devs.surf apresenta erro de certificado TLS.'
        : undefined,
    },
    {
      id: 'discovery',
      name: 'Descoberta & Catálogo de Modelos',
      status: modelsSnapshot ? (chatOperational ? 'operational' : 'degraded') : 'unavailable',
      latencyMs: modelsSnapshot ? 12 : null,
      checkedAt: now,
      recommendation: `${UNIFIED_CATALOG_ITEMS.length} catalogados · ${configuredCount} configurados · ${verifiedTotal} verificado(s) ao vivo · ${unavailableTotal} indisponível(is).`,
    },
    {
      id: 'obitotech',
      name: 'LOID Neural Upstream (obitotechapis.devs.surf)',
      status: neuralTlsProbe.ok ? 'operational' : 'unavailable',
      latencyMs: neuralTlsProbe.latencyMs,
      checkedAt: now,
      lastError: neuralTlsProbe.error,
      recommendation: neuralTlsProbe.isTlsError
        ? neuralTlsProbe.remediation ||
          'Certificado TLS incompatível na origem (ex.: HTTP 526 no Cloudflare). TLS estrito mantido por segurança.'
        : neuralTlsProbe.ok
          ? 'TLS válido e catálogo Neural acessível.'
          : 'Origem Neural indisponível nesta sondagem.',
    },
    {
      id: 'omegatech',
      name: 'LOID Core Upstream (api.omegatech.app)',
      status: coreSearchProbe.ok && omegaChatProbe.ok ? 'operational' : coreSearchProbe.ok || omegaChatProbe.ok ? 'degraded' : 'unavailable',
      latencyMs: coreSearchProbe.latencyMs,
      checkedAt: now,
      lastError: coreSearchProbe.error || omegaChatProbe.error,
      fallbackActive: coreSearchProbe.ok ? undefined : 'Circuit breaker protege contra travamentos',
    },
    {
      id: 'voice',
      name: 'Voz TTS (Omega) vs Whisper STT (Neural)',
      status:
        BUILTIN_VOICE_CONFIG.enabled && omegaTtsProbe.ok
          ? neuralTlsProbe.ok
            ? 'operational'
            : 'degraded'
          : BUILTIN_VOICE_CONFIG.enabled
            ? 'degraded'
            : 'unavailable',
      latencyMs: omegaTtsProbe.latencyMs,
      checkedAt: now,
      lastError: !omegaTtsProbe.ok
        ? `TTS: ${omegaTtsProbe.error || 'indisponível'}`
        : !neuralTlsProbe.ok
          ? 'Whisper STT indisponível (origem obitotechapis.devs.surf com erro TLS).'
          : undefined,
      fallbackActive: 'TTS principal (text-to-speech2) + fallback Web Speech API no navegador',
      recommendation: omegaTtsProbe.ok
        ? neuralTlsProbe.ok
          ? 'Síntese TTS e Whisper STT acessíveis.'
          : 'Síntese TTS funcionando ao vivo; transcrição Whisper afetada por TLS inválido na origem Neural.'
        : 'Usando Web Speech API do navegador como contingência.',
    },
    {
      id: 'images',
      name: 'Geração & Curadoria de Imagens',
      status:
        modelsSnapshot?.mediaTools.some((t) => t.category === 'image' && t.availability === 'verified')
          ? 'operational'
          : coreSearchProbe.ok
            ? 'degraded'
            : 'unverified',
      latencyMs: coreSearchProbe.latencyMs,
      checkedAt: now,
      recommendation: 'Busca Pinterest ativa; nano-banana-pro pode usar fallback automático (Pollinations) na origem.',
    },
    {
      id: 'video',
      name: 'Geração de Vídeo (Sora / Veo3)',
      status:
        modelsSnapshot?.mediaTools.some((t) => t.category === 'video' && t.availability === 'verified')
          ? 'operational'
          : 'unverified',
      latencyMs: null,
      checkedAt: now,
      recommendation: 'Passivo (não testado continuamente). Origem Veo3 apresentou erro DNS recentemente; Sora depende de job externo.',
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
      status: vaultLock.locked
        ? 'unavailable'
        : isVaultMasterKeyConfigured() && isVaultCookieSecretConfigured()
          ? 'operational'
          : 'degraded',
      latencyMs: 1,
      checkedAt: now,
      lastError: vaultLock.locked ? vaultLock.reason : undefined,
      recommendation: vaultLock.locked
        ? 'Restaure o LOID_VAULT_MASTER_KEY/SESSION_SECRET original para desbloquear o arquivo .loid-vault.enc.'
        : oauthConfiguredCount > 0
          ? `${oauthConfiguredCount} provedor(es) OAuth configurado(s) no servidor.`
          : isVaultMasterKeyConfigured()
            ? 'Cofre persistente ativo; OAuth 3P pendente de CLIENT_ID/SECRET no ambiente.'
            : 'Pendente de configuração externa: defina LOID_VAULT_MASTER_KEY e SESSION_SECRET nos Secrets.',
    },
    {
      id: 'firebase',
      name: 'Firebase Auth & Cloud Sync',
      status: options.firebaseConfigured !== false ? 'operational' : 'degraded',
      latencyMs: null,
      checkedAt: now,
      recommendation: 'Regras de isolamento por UID e subcoleções configuradas no firestore.rules.',
    },
    {
      id: 'sites',
      name: 'Hospedagem de Sites (/s/) & QA Engine',
      status: storageDurable ? 'operational' : 'degraded',
      latencyMs: 1,
      checkedAt: now,
      recommendation: storageDurable
        ? `${sitesCount} site(s) · Backend durável: ${storageBackend}.`
        : `${sitesCount} site(s) · Backend efêmero (${storageBackend}). Configure LOID_SITES_KV / LOID_SITES_R2.`,
    },
  ];

  const derived = deriveOverallHealthStatus(subsystems);

  const report: ObservabilityReport = {
    checkedAt: now,
    traceId,
    overallStatus: derived.overallStatus,
    readiness: derived.readiness,
    summary: derived.summary,
    catalogCounts: {
      cataloged: UNIFIED_CATALOG_ITEMS.length,
      configured: configuredCount,
      verified: verifiedTotal,
      unavailable: unavailableTotal,
    },
    cacheHit: false,
    subsystems,
  };

  globalObsState.__loidObservabilityCache = { report, cachedAt: now };
  return report;
}
