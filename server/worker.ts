import {
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  sanitizePublicCatalogEndpoint,
  UNIFIED_CATALOG_ITEMS,
  UNIFIED_CATEGORY_LABELS,
} from './apisConfig';
import {
  SYSTEM_PRESETS,
  assembleHlsAudioStream,
  buildAnthropicMessages,
  buildOpenAIMessages,
  executeConnectorAction,
  executeObitoTechCatalogEndpoint,
  extractObitoTechReply,
  fetchMediaWithSafeRedirects,
  getAllAvailableModels,
  getDynamicChatModelsSnapshot,
  isAllowedMediaProxyTarget,
  parseCustomProviders,
  resolveSystemInstruction,
  runObitoTechChat,
  searchLoidImagesAndTextures,
  synthesizeWithObitoTechTts,
  transcribeWithWhisper,
  validateAndNormalizeMessages,
} from './aiService';
import {
  LLMS_TXT_CONTENT,
  ROBOTS_TXT_CONTENT,
  buildAriManifestJson,
  buildSitemapXml,
} from './seoAssets';
import {
  checkSoraVideoStatus,
  memorySoraJobStore,
  startSoraVideoGeneration,
  toPublicSoraJob,
  type SoraJobStore,
  type StoredSoraJob,
} from './soraService';
import { checkAdmin } from './adminAuth';
import {
  HOSTED_SITE_SECURITY_HEADERS,
  MAX_SITE_VERSIONS,
  buildHostedSiteZipBytes,
  createSiteVersionSnapshot,
  deleteMemorySite,
  extractSiteRouteParts,
  getMemorySite,
  listMemorySites,
  normalizeHostedRecord,
  renderSiteNotFoundHtml,
  resolveHostedAssetResponse,
  sanitizeSiteSlug,
  saveMemorySite,
  toHostedSiteSummary,
  validateIncomingHostedPayload,
  type HostedSiteRecord,
  type HostedSiteSummary,
  type HostedStorageBackend,
} from './siteHosting';
import {
  CONNECTOR_SESSION_COOKIE,
  OAUTH_PROVIDER_CONFIGS,
  OAUTH_STATE_NONCE_COOKIE,
  completeOAuthCodeExchange,
  consumePendingOAuthState,
  createOAuthAuthorizationRequest,
  discoverConnectorResources,
  getExistingVaultSession,
  getMergedFieldsWithVaultSecrets,
  getPublicConnectorsSnapshotMap,
  parseCookieHeader,
  removeConnectorFromVault,
  renderOAuthCallbackHtml,
  resolveVaultSession,
  saveConnectorCredentialsToVault,
  updateConnectorVerificationInVault,
  type OAuthProviderId,
} from './connectorVault';
import { SKILL_REGISTRY } from './intelligenceCore';
import { probeRegisteredModel } from './modelRegistry';
import { getOrchestratorCapabilitiesSummary } from './orchestrator/orchestratorService';
import { getSystemObservabilityReport } from './observabilityService';
import {
  EVAL_PROMPT_PRESETS,
  getEvalLeaderboardByCategory,
  listEvalHistory,
  runParallelModelEvaluation,
  voteEvalRun,
} from './evalLabService';
import {
  cancelTaskRecord,
  createTaskRecord,
  deleteTaskRecord,
  listUnifiedTasks,
  updateTaskRecord,
} from './taskCenterService';
import {
  approveWorkflowRun,
  cancelWorkflowRun,
  createCustomWorkflow,
  listWorkflowRuns,
  listWorkflows,
  startWorkflowRun,
} from './workflowEngine';

interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

interface R2ObjectBodyLike {
  text(): Promise<string>;
}

interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  put(key: string, value: string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  delete(key: string): Promise<void>;
}

interface WorkerEnv {
  APP_ACCESS_PASSWORD?: string;
  ASSETS: AssetsFetcher;
  PROVIDERS_JSON?: string;
  LOID_VAULT_MASTER_KEY?: string;
  SESSION_SECRET?: string;
  APP_URL?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITLAB_CLIENT_ID?: string;
  GITLAB_CLIENT_SECRET?: string;
  DISCORD_CLIENT_ID?: string;
  DISCORD_CLIENT_SECRET?: string;
  SLACK_CLIENT_ID?: string;
  SLACK_CLIENT_SECRET?: string;
  NOTION_CLIENT_ID?: string;
  NOTION_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  LINEAR_CLIENT_ID?: string;
  LINEAR_CLIENT_SECRET?: string;
  VERCEL_CLIENT_ID?: string;
  VERCEL_CLIENT_SECRET?: string;
  LOID_SITES_KV?: KvNamespaceLike;
  LOID_SITES_R2?: R2BucketLike;
}

const WORKER_SYNC_ENV_KEYS = [
  'LOID_VAULT_MASTER_KEY',
  'SESSION_SECRET',
  'APP_URL',
  'PROVIDERS_JSON',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITLAB_CLIENT_ID',
  'GITLAB_CLIENT_SECRET',
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'SLACK_CLIENT_ID',
  'SLACK_CLIENT_SECRET',
  'NOTION_CLIENT_ID',
  'NOTION_CLIENT_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'LINEAR_CLIENT_ID',
  'LINEAR_CLIENT_SECRET',
  'VERCEL_CLIENT_ID',
  'VERCEL_CLIENT_SECRET',
] as const;

function syncWorkerEnvToProcess(env: WorkerEnv, origin: string): void {
  if (typeof process === 'undefined' || !process.env) return;
  for (const key of WORKER_SYNC_ENV_KEYS) {
    const val = env[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      process.env[key] = val.trim();
    }
  }
  if (!process.env['APP_URL'] && origin) {
    process.env['APP_URL'] = origin;
  }
}

function buildWorkerReqShim(request: Request, url: URL) {
  return {
    headers: {
      host: url.host,
      'x-forwarded-host': request.headers.get('x-forwarded-host') || url.host,
      'x-forwarded-proto': request.headers.get('x-forwarded-proto') || url.protocol.replace(':', ''),
      cookie: request.headers.get('cookie') || undefined,
    },
    protocol: url.protocol.replace(':', ''),
  };
}

const WORKER_CACHE_ORIGIN = 'https://loid-sites.internal';
const WORKER_SITES_INDEX_KEY = '__index__';

function getWorkerStorageMeta(env: WorkerEnv): {
  durable: boolean;
  storageBackend: HostedStorageBackend;
} {
  if (env.LOID_SITES_R2 && env.LOID_SITES_KV) {
    return { durable: true, storageBackend: 'r2+kv' };
  }
  if (env.LOID_SITES_KV) {
    return { durable: true, storageBackend: 'kv' };
  }
  if (env.LOID_SITES_R2) {
    return { durable: true, storageBackend: 'r2' };
  }
  return { durable: false, storageBackend: 'edge-cache-ephemeral' };
}

function getWorkerEdgeCache(): Cache | null {
  try {
    const cacheStorage = caches as unknown as { default?: Cache };
    return cacheStorage?.default ?? null;
  } catch {
    return null;
  }
}

async function readWorkerSiteIndex(env: WorkerEnv): Promise<HostedSiteSummary[]> {
  const storageMeta = getWorkerStorageMeta(env);
  const bySlug = new Map<string, HostedSiteSummary>();
  for (const s of listMemorySites()) {
    bySlug.set(s.slug, toHostedSiteSummary(s, storageMeta));
  }

  try {
    const rawKv = env.LOID_SITES_KV ? await env.LOID_SITES_KV.get(WORKER_SITES_INDEX_KEY) : null;
    if (rawKv) {
      const parsed = JSON.parse(rawKv) as HostedSiteSummary[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.slug && (!bySlug.has(item.slug) || (item.updatedAt || 0) > (bySlug.get(item.slug)?.updatedAt || 0))) {
            bySlug.set(item.slug, { ...item, ...storageMeta });
          }
        }
      }
    }
  } catch {
    // ignore kv read issues
  }

  if (env.LOID_SITES_R2) {
    try {
      const obj = await env.LOID_SITES_R2.get('sites/__index__.json');
      if (obj) {
        const parsed = JSON.parse(await obj.text()) as HostedSiteSummary[];
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item?.slug && (!bySlug.has(item.slug) || (item.updatedAt || 0) > (bySlug.get(item.slug)?.updatedAt || 0))) {
              bySlug.set(item.slug, { ...item, ...storageMeta });
            }
          }
        }
      }
    } catch {
      // ignore r2 index errors
    }
  }

  const cache = getWorkerEdgeCache();
  if (cache) {
    try {
      const matched = await cache.match(new Request(`${WORKER_CACHE_ORIGIN}/sites-index`));
      if (matched) {
        const parsed = (await matched.json().catch(() => null)) as HostedSiteSummary[] | null;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item?.slug && (!bySlug.has(item.slug) || (item.updatedAt || 0) > (bySlug.get(item.slug)?.updatedAt || 0))) {
              bySlug.set(item.slug, { ...item, ...storageMeta });
            }
          }
        }
      }
    } catch {
      // ignore cache read errors
    }
  }

  return Array.from(bySlug.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

async function writeWorkerSiteIndex(env: WorkerEnv, items: HostedSiteSummary[]): Promise<void> {
  const payload = JSON.stringify(items.slice(0, 80));
  if (env.LOID_SITES_KV) {
    await env.LOID_SITES_KV.put(WORKER_SITES_INDEX_KEY, payload).catch(() => null);
  }
  if (env.LOID_SITES_R2) {
    await env.LOID_SITES_R2
      .put('sites/__index__.json', payload, { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
      .catch(() => null);
  }
  const cache = getWorkerEdgeCache();
  if (cache) {
    await cache
      .put(
        new Request(`${WORKER_CACHE_ORIGIN}/sites-index`),
        new Response(payload, {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000',
          },
        })
      )
      .catch(() => null);
  }
}

async function saveWorkerSite(env: WorkerEnv, record: HostedSiteRecord): Promise<HostedSiteRecord> {
  const norm = saveMemorySite(record);
  const serialized = JSON.stringify(norm);
  const storageMeta = getWorkerStorageMeta(env);

  if (env.LOID_SITES_KV) {
    await env.LOID_SITES_KV.put(`site:${norm.slug}`, serialized).catch(() => null);
  }
  if (env.LOID_SITES_R2) {
    await env.LOID_SITES_R2
      .put(`sites/${norm.slug}/manifest.json`, serialized, {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      })
      .catch(() => null);
    for (const file of norm.files || []) {
      await env.LOID_SITES_R2
        .put(`sites/${norm.slug}/files/${file.path}`, file.content)
        .catch(() => null);
    }
  }
  const cache = getWorkerEdgeCache();
  if (cache) {
    await cache
      .put(
        new Request(`${WORKER_CACHE_ORIGIN}/site/${norm.slug}`),
        new Response(serialized, {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000',
          },
        })
      )
      .catch(() => null);
  }

  const current = await readWorkerSiteIndex(env);
  const next = [
    toHostedSiteSummary(norm, storageMeta),
    ...current.filter((item) => item.slug !== norm.slug),
  ].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  await writeWorkerSiteIndex(env, next);
  return norm;
}

async function getWorkerSite(env: WorkerEnv, rawSlug: string): Promise<HostedSiteRecord | null> {
  const slug = sanitizeSiteSlug(rawSlug, '');
  if (!slug) return null;

  const mem = getMemorySite(slug);
  if (mem) return mem;

  if (env.LOID_SITES_KV) {
    try {
      const rawKv = await env.LOID_SITES_KV.get(`site:${slug}`);
      if (rawKv) {
        const parsed = JSON.parse(rawKv) as HostedSiteRecord;
        if (parsed?.slug && typeof parsed.html === 'string') {
          return saveMemorySite(parsed);
        }
      }
    } catch {
      // ignore
    }
  }

  if (env.LOID_SITES_R2) {
    try {
      const obj = await env.LOID_SITES_R2.get(`sites/${slug}/manifest.json`);
      if (obj) {
        const parsed = JSON.parse(await obj.text()) as HostedSiteRecord;
        if (parsed?.slug && typeof parsed.html === 'string') {
          return saveMemorySite(parsed);
        }
      }
    } catch {
      // ignore
    }
  }

  const cache = getWorkerEdgeCache();
  if (cache) {
    try {
      const matched = await cache.match(new Request(`${WORKER_CACHE_ORIGIN}/site/${slug}`));
      if (matched) {
        const parsed = (await matched.json().catch(() => null)) as HostedSiteRecord | null;
        if (parsed?.slug && typeof parsed.html === 'string') {
          return saveMemorySite(parsed);
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

async function deleteWorkerSite(env: WorkerEnv, rawSlug: string): Promise<boolean> {
  const slug = sanitizeSiteSlug(rawSlug, '');
  if (!slug) return false;
  const existing = await getWorkerSite(env, slug);
  const memDeleted = deleteMemorySite(slug);
  let persistedDeleted = memDeleted;

  if (env.LOID_SITES_KV) {
    await env.LOID_SITES_KV.delete(`site:${slug}`).catch(() => null);
    persistedDeleted = true;
  }
  if (env.LOID_SITES_R2) {
    await env.LOID_SITES_R2.delete(`sites/${slug}/manifest.json`).catch(() => null);
    for (const f of existing?.files || []) {
      await env.LOID_SITES_R2.delete(`sites/${slug}/files/${f.path}`).catch(() => null);
    }
    persistedDeleted = true;
  }
  const cache = getWorkerEdgeCache();
  if (cache) {
    const removed = await cache.delete(new Request(`${WORKER_CACHE_ORIGIN}/site/${slug}`)).catch(() => false);
    if (removed) persistedDeleted = true;
  }

  const current = await readWorkerSiteIndex(env);
  const next = current.filter((item) => item.slug !== slug);
  if (next.length !== current.length) {
    await writeWorkerSiteIndex(env, next);
    persistedDeleted = true;
  }
  return persistedDeleted;
}

function jsonResponse(payload: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

function sanitizeDownloadFilename(raw: string, fallback = 'loid-media'): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n"\\\/]+/g, '_')
    .replace(/[^a-zA-Z0-9À-ÿ._ -]+/g, '_')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

async function readJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function createWorkerSoraStore(env: WorkerEnv): SoraJobStore {
  return {
    async get(loidTaskId: string) {
      const mem = await memorySoraJobStore.get(loidTaskId);
      if (mem) return mem;

      if (env.LOID_SITES_KV) {
        try {
          const raw = await env.LOID_SITES_KV.get(`sora-job:${loidTaskId}`);
          if (raw) {
            const parsed = JSON.parse(raw) as StoredSoraJob;
            if (parsed?.loidTaskId) {
              await memorySoraJobStore.put(parsed);
              return parsed;
            }
          }
        } catch {
          // ignore
        }
      }

      if (env.LOID_SITES_R2) {
        try {
          const obj = await env.LOID_SITES_R2.get(`sora-jobs/${loidTaskId}.json`);
          if (obj) {
            const parsed = JSON.parse(await obj.text()) as StoredSoraJob;
            if (parsed?.loidTaskId) {
              await memorySoraJobStore.put(parsed);
              return parsed;
            }
          }
        } catch {
          // ignore
        }
      }

      const cache = getWorkerEdgeCache();
      if (cache) {
        try {
          const matched = await cache.match(new Request(`${WORKER_CACHE_ORIGIN}/sora/${loidTaskId}`));
          if (matched) {
            const parsed = (await matched.json().catch(() => null)) as StoredSoraJob | null;
            if (parsed?.loidTaskId) {
              await memorySoraJobStore.put(parsed);
              return parsed;
            }
          }
        } catch {
          // ignore
        }
      }

      return null;
    },
    async put(job: StoredSoraJob) {
      await memorySoraJobStore.put(job);
      const serialized = JSON.stringify(job);
      if (env.LOID_SITES_KV) {
        await env.LOID_SITES_KV.put(`sora-job:${job.loidTaskId}`, serialized).catch(() => null);
      }
      if (env.LOID_SITES_R2) {
        await env.LOID_SITES_R2
          .put(`sora-jobs/${job.loidTaskId}.json`, serialized, {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
          })
          .catch(() => null);
      }
      const cache = getWorkerEdgeCache();
      if (cache) {
        await cache
          .put(
            new Request(`${WORKER_CACHE_ORIGIN}/sora/${job.loidTaskId}`),
            new Response(serialized, {
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'public, max-age=86400',
              },
            })
          )
          .catch(() => null);
      }
    },
    async list() {
      return memorySoraJobStore.list();
    },
    async delete(loidTaskId: string) {
      await memorySoraJobStore.delete?.(loidTaskId);
      if (env.LOID_SITES_KV) {
        await env.LOID_SITES_KV.delete(`sora-job:${loidTaskId}`).catch(() => null);
      }
      if (env.LOID_SITES_R2) {
        await env.LOID_SITES_R2.delete(`sora-jobs/${loidTaskId}.json`).catch(() => null);
      }
      const cache = getWorkerEdgeCache();
      if (cache) {
        await cache.delete(new Request(`${WORKER_CACHE_ORIGIN}/sora/${loidTaskId}`)).catch(() => null);
      }
    },
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    syncWorkerEnvToProcess(env, url.origin);
    const { pathname } = url;

    if (pathname === '/robots.txt' && request.method === 'GET') {
      return new Response(ROBOTS_TXT_CONTENT, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (pathname === '/llms.txt' && request.method === 'GET') {
      return new Response(LLMS_TXT_CONTENT, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (pathname === '/sitemap.xml' && request.method === 'GET') {
      return new Response(buildSitemapXml(url.origin), {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (pathname === '/.well-known/ari.json' && request.method === 'GET') {
      return new Response(buildAriManifestJson(url.origin), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    if (pathname === '/api/health' && request.method === 'GET') {
      const customProviders = parseCustomProviders(env.PROVIDERS_JSON);
      const storageMeta = getWorkerStorageMeta(env);
      return jsonResponse({
        ok: true,
        service: 'loid-ai',
        configured: true,
        engine: 'loid-unified-core',
        keyMode: 'none',
        customProvidersCount: customProviders.length,
        totalCatalogEndpoints: UNIFIED_CATALOG_ITEMS.length,
        voiceLiveAvailable: false,
        voiceTurnAvailable: true,
        hostingPersistence: storageMeta,
      });
    }

    if (pathname === '/api/models' && request.method === 'GET') {
      const snapshot = await getDynamicChatModelsSnapshot(env.PROVIDERS_JSON, false).catch(() => null);
      return jsonResponse({
        models: snapshot ? snapshot.models : getAllAvailableModels(env.PROVIDERS_JSON),
        mediaTools: snapshot?.mediaTools || [],
        discoverySummary: snapshot?.discoverySummary || null,
        modes: LOID_MODES.map(({ id, label, description }) => ({ id, label, description })),
        presets: SYSTEM_PRESETS.map(({ id, label, description }) => ({ id, label, description })),
        voices: LOID_VOICES.map(({ id, label, description, gender }) => ({
          id,
          label,
          description,
          gender,
        })),
      });
    }

    if (pathname === '/api/models/refresh' && request.method === 'POST') {
      const snapshot = await getDynamicChatModelsSnapshot(env.PROVIDERS_JSON, true);
      return jsonResponse({
        ok: true,
        models: snapshot.models,
        mediaTools: snapshot.mediaTools,
        discoverySummary: snapshot.discoverySummary,
      });
    }

    if (
      pathname.startsWith('/api/models/') &&
      pathname.endsWith('/probe') &&
      request.method === 'POST'
    ) {
      const rawId = pathname.slice('/api/models/'.length, -'/probe'.length);
      const modelId = decodeURIComponent(rawId).trim();
      if (!modelId) {
        return jsonResponse({ ok: false, error: 'modelId obrigatório.' }, 400);
      }
      const probe = await probeRegisteredModel(modelId, getAllAvailableModels(env.PROVIDERS_JSON));
      if (!probe.ok) {
        return jsonResponse(
          { ok: false, code: probe.code, error: probe.error },
          probe.code === 'MODEL_NOT_FOUND' ? 404 : 400
        );
      }
      return jsonResponse({ ok: true, probe });
    }

    if (pathname === '/api/orchestrator/capabilities' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        ...getOrchestratorCapabilitiesSummary(),
      });
    }

    if (pathname === '/api/sora/generate' && request.method === 'POST') {
      const body = await readJsonBody<{ prompt?: string; mode?: 'sora' | 'video' }>(request);
      const store = createWorkerSoraStore(env);
      const result = await startSoraVideoGeneration({
        prompt: body?.prompt || '',
        mode: body?.mode === 'video' ? 'video' : 'sora',
        store,
      });
      if (!result.ok) {
        return jsonResponse({ ok: false, error: result.error }, result.status);
      }
      return jsonResponse({ ok: true, job: result.job });
    }

    if (pathname.startsWith('/api/sora/status/') && request.method === 'GET') {
      const loidTaskId = decodeURIComponent(pathname.slice('/api/sora/status/'.length));
      const store = createWorkerSoraStore(env);
      const result = await checkSoraVideoStatus({ loidTaskId, store });
      if (!result.ok) {
        return jsonResponse({ ok: false, error: result.error }, result.status);
      }
      return jsonResponse({ ok: true, job: result.job });
    }

    if (pathname === '/api/sora/history' && request.method === 'GET') {
      const store = createWorkerSoraStore(env);
      const jobs = await store.list();
      return jsonResponse({ ok: true, jobs: jobs.slice(0, 20).map(toPublicSoraJob) });
    }

    if (pathname.startsWith('/api/sora/history/') && request.method === 'DELETE') {
      const loidTaskId = decodeURIComponent(pathname.slice('/api/sora/history/'.length));
      const store = createWorkerSoraStore(env);
      if (loidTaskId && store.delete) {
        await store.delete(loidTaskId);
      }
      return jsonResponse({ ok: true });
    }

    if (pathname === '/api/tts/voices' && request.method === 'GET') {
      return jsonResponse({
        builtin: {
          enabled: BUILTIN_VOICE_CONFIG.enabled,
          providerName: BUILTIN_VOICE_CONFIG.providerName,
          defaultVoice: BUILTIN_VOICE_CONFIG.defaultVoice,
        },
        voices: LOID_VOICES.map(({ id, label, description, gender }) => ({
          id,
          label,
          description,
          gender,
        })),
      });
    }

    if (pathname === '/api/tts' && request.method === 'POST') {
      const body = await readJsonBody<{ text?: string; voiceName?: string }>(request);
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      if (!text) {
        return jsonResponse({ error: 'Texto ausente para síntese de voz.' }, 400);
      }
      const voice = LOID_VOICES.some((v) => v.id === body?.voiceName)
        ? String(body?.voiceName)
        : BUILTIN_VOICE_CONFIG.defaultVoice;
      const tts = await synthesizeWithObitoTechTts(text, voice);
      if (!tts) {
        return jsonResponse({ error: 'Serviço de voz TTS temporariamente indisponível.' }, 502);
      }
      return jsonResponse(tts);
    }

    if (pathname === '/api/whisper' && request.method === 'POST') {
      const body = await readJsonBody<{ audioBase64?: string; mimeType?: string; model?: string }>(
        request
      );
      const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64) {
        return jsonResponse({ error: 'Envie áudio em base64 para transcrição.' }, 400);
      }
      const result = await transcribeWithWhisper(
        audioBase64,
        body?.mimeType || 'audio/webm',
        body?.model
      );
      if (!result.ok) {
        return jsonResponse({ error: result.error }, 502);
      }
      return jsonResponse(result);
    }

    if (pathname === '/api/media/proxy' && request.method === 'GET') {
      const target = (url.searchParams.get('url') || '').trim();
      if (!target || !isAllowedMediaProxyTarget(target)) {
        return jsonResponse({ error: 'URL de mídia inválida.' }, 400);
      }

      const wantDownload =
        url.searchParams.get('download') === '1' || url.searchParams.get('download') === 'true';
      const safeFilename = sanitizeDownloadFilename(
        url.searchParams.get('filename') || 'loid-media'
      );

      try {
        const forwardHeaders: Record<string, string> = {};
        const range = request.headers.get('range');
        if (range) forwardHeaders.Range = range;

        const connectController = new AbortController();
        const connectTimer = setTimeout(() => connectController.abort(), 22000);
        let fetchResult;
        try {
          fetchResult = await fetchMediaWithSafeRedirects(target, {
            headers: forwardHeaders,
            signal: connectController.signal,
          });
        } finally {
          clearTimeout(connectTimer);
        }

        if (!fetchResult.ok) {
          return jsonResponse({ error: fetchResult.error }, fetchResult.status);
        }

        const { response: upstream, finalUrl } = fetchResult;
        const rawCt = (upstream.headers.get('content-type') || '').toLowerCase();

        if (
          (!upstream.ok && upstream.status !== 206) ||
          rawCt.startsWith('text/html') ||
          rawCt.startsWith('application/json') ||
          rawCt.startsWith('text/plain') ||
          rawCt.startsWith('application/xml')
        ) {
          const status = upstream.ok ? 502 : upstream.status;
          if (wantDownload && !rawCt.startsWith('text/html') && !rawCt.startsWith('application/json') && isAllowedMediaProxyTarget(finalUrl)) {
            return Response.redirect(finalUrl, 302);
          }
          return jsonResponse({ error: `Fonte de mídia indisponível (${upstream.status}).` }, status);
        }

        let ct = upstream.headers.get('content-type') || 'application/octet-stream';
        if (ct.includes('octet-stream') || wantDownload) {
          if (/\.mp4(\?|$)/i.test(finalUrl) || safeFilename.toLowerCase().endsWith('.mp4')) {
            ct = 'video/mp4';
          } else if (/\.m4a(\?|$)/i.test(finalUrl) || safeFilename.toLowerCase().endsWith('.m4a')) {
            ct = 'audio/mp4';
          } else if (/\.mp3(\?|$)/i.test(finalUrl) || safeFilename.toLowerCase().endsWith('.mp3')) {
            ct = 'audio/mpeg';
          }
        }

        const headers = new Headers();
        headers.set('Content-Type', ct);
        headers.set('Cache-Control', 'public, max-age=1800');
        headers.set('Access-Control-Allow-Origin', '*');
        headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
        const cl = upstream.headers.get('content-length');
        const cr = upstream.headers.get('content-range');
        const ar = upstream.headers.get('accept-ranges');
        if (cl) headers.set('Content-Length', cl);
        if (cr) headers.set('Content-Range', cr);
        if (ar) headers.set('Accept-Ranges', ar);
        if (wantDownload) {
          headers.set('Content-Disposition', `attachment; filename="${safeFilename}"`);
        }

        return new Response(upstream.body, { status: upstream.status, headers });
      } catch (err) {
        return jsonResponse(
          { error: `Falha ao transferir mídia: ${String(err).slice(0, 140)}` },
          502
        );
      }
    }

    if (pathname === '/api/media/hls-audio' && request.method === 'GET') {
      const target = (url.searchParams.get('url') || '').trim();
      if (!target || !isAllowedMediaProxyTarget(target)) {
        return jsonResponse({ error: 'Playlist de áudio inválida.' }, 400);
      }

      const wantDownload =
        url.searchParams.get('download') === '1' || url.searchParams.get('download') === 'true';
      const rawFilename = sanitizeDownloadFilename(
        url.searchParams.get('filename') || 'loid-musica.m4a',
        'loid-musica.m4a'
      );
      const safeFilename = /\.(?:m4a|mp4|mp3)$/i.test(rawFilename) ? rawFilename : `${rawFilename}.m4a`;

      const assembled = await assembleHlsAudioStream(target);
      if (!assembled.ok) {
        return jsonResponse({ error: assembled.error }, assembled.status);
      }

      const headers = new Headers();
      headers.set('Content-Type', assembled.contentType);
      headers.set('Content-Length', String(assembled.bytes.byteLength));
      headers.set('Accept-Ranges', 'none');
      headers.set('Cache-Control', 'public, max-age=1800');
      headers.set('Access-Control-Allow-Origin', '*');
      if (wantDownload) {
        headers.set('Content-Disposition', `attachment; filename="${safeFilename}"`);
      }
      return new Response(assembled.bytes.slice().buffer, { status: 200, headers });
    }

    if (pathname === '/api/studio/images' && request.method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      const kind = url.searchParams.get('kind') === 'game' ? 'game' : 'site';
      if (!q) return jsonResponse({ error: 'Informe um termo para buscar imagens.' }, 400);
      try {
        const images = await searchLoidImagesAndTextures(q, kind);
        return jsonResponse({ query: q, kind, images });
      } catch (err) {
        return jsonResponse({ error: `Erro ao buscar imagens: ${String(err).slice(0, 120)}` }, 502);
      }
    }

    // Alterar ou apagar sites publicados exige senha.
    if (
      pathname.startsWith('/api/sites/') &&
      (request.method === 'PATCH' || request.method === 'DELETE' || request.method === 'POST')
    ) {
      const auth = await checkAdmin(request, env.APP_ACCESS_PASSWORD as string | undefined);
      if (auth.ok === false) return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }

    if (pathname === '/api/sites' && request.method === 'GET') {
      const storageMeta = getWorkerStorageMeta(env);
      const sites = await readWorkerSiteIndex(env);
      return jsonResponse({ sites, ...storageMeta });
    }

    if (pathname.startsWith('/api/sites/') && pathname.endsWith('/zip') && request.method === 'GET') {
      const rawSlug = pathname.slice('/api/sites/'.length, -'/zip'.length);
      const slug = sanitizeSiteSlug(rawSlug, '');
      const site = slug ? await getWorkerSite(env, slug) : null;
      if (!site) {
        return jsonResponse({ ok: false, error: 'Site não encontrado.' }, 404);
      }
      const zipBytes = buildHostedSiteZipBytes(site);
      return new Response(new Uint8Array(zipBytes).buffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${site.slug}.zip"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (pathname.startsWith('/api/sites/') && request.method === 'GET') {
      const slug = sanitizeSiteSlug(pathname.slice('/api/sites/'.length), '');
      const site = slug ? await getWorkerSite(env, slug) : null;
      if (!site) {
        return jsonResponse({ ok: false, error: 'Site não encontrado.' }, 404);
      }
      const norm = normalizeHostedRecord(site);
      const storageMeta = getWorkerStorageMeta(env);
      return jsonResponse({
        ok: true,
        site: {
          ...norm,
          url: `/s/${norm.slug}`,
          fileCount: norm.files?.length || 1,
          ...storageMeta,
        },
      });
    }

    if (pathname === '/api/sites' && request.method === 'POST') {
      const body = await readJsonBody<Record<string, unknown>>(request);
      const validated = validateIncomingHostedPayload(body || {});
      if (!validated.ok) {
        return jsonResponse({ error: validated.error }, 400);
      }
      const now = Date.now();
      const existing = await getWorkerSite(env, validated.slug);
      if (existing) {
        const auth = await checkAdmin(request, env.APP_ACCESS_PASSWORD as string | undefined);
        if (auth.ok === false) return jsonResponse({ error: auth.error }, auth.status);
      }
      const nextVersions = existing
        ? [createSiteVersionSnapshot(existing), ...(existing.versions || [])].slice(0, MAX_SITE_VERSIONS)
        : [];
      const saved = await saveWorkerSite(env, {
        slug: validated.slug,
        title: validated.title,
        projectType: validated.projectType,
        framework: validated.framework,
        entrypoint: validated.entrypoint,
        html: validated.html,
        files: validated.files,
        versions: nextVersions,
        qaScore: validated.qaReport?.score,
        qaIssuesCount: validated.qaReport?.issues.length ?? 0,
        qaAutoFixes: validated.qaReport?.autoFixesApplied ?? [],
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      return jsonResponse({
        ok: true,
        site: toHostedSiteSummary(saved, getWorkerStorageMeta(env)),
      });
    }

    if (pathname.startsWith('/api/sites/') && request.method === 'PATCH') {
      const slug = sanitizeSiteSlug(pathname.slice('/api/sites/'.length), '');
      const existing = slug ? await getWorkerSite(env, slug) : null;
      if (!existing) {
        return jsonResponse({ ok: false, error: 'Site não encontrado.' }, 404);
      }
      const body = await readJsonBody<{ title?: string; entrypoint?: string }>(request);
      const nextTitle =
        typeof body?.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 72)
          : existing.title;
      const saved = await saveWorkerSite(env, {
        ...existing,
        title: nextTitle,
        entrypoint:
          typeof body?.entrypoint === 'string' && body.entrypoint.trim()
            ? body.entrypoint.trim()
            : existing.entrypoint,
        updatedAt: Date.now(),
      });
      return jsonResponse({ ok: true, site: toHostedSiteSummary(saved, getWorkerStorageMeta(env)) });
    }

    if (pathname.startsWith('/api/sites/') && pathname.endsWith('/restore') && request.method === 'POST') {
      const rawSlug = pathname.slice('/api/sites/'.length, -'/restore'.length);
      const slug = sanitizeSiteSlug(rawSlug, '');
      const existing = slug ? await getWorkerSite(env, slug) : null;
      if (!existing) {
        return jsonResponse({ ok: false, error: 'Site não encontrado.' }, 404);
      }
      const body = await readJsonBody<{ versionId?: string }>(request);
      const versionId = String(body?.versionId || '').trim();
      const target = (existing.versions || []).find((v) => v.versionId === versionId);
      if (!target) {
        return jsonResponse({ ok: false, error: 'Versão solicitada não encontrada.' }, 404);
      }
      const snapshot = createSiteVersionSnapshot(existing);
      const nextVersions = [
        snapshot,
        ...(existing.versions || []).filter((v) => v.versionId !== versionId),
      ].slice(0, MAX_SITE_VERSIONS);
      const saved = await saveWorkerSite(env, {
        ...existing,
        title: target.title,
        entrypoint: target.entrypoint,
        html: target.html,
        files: target.files,
        versions: nextVersions,
        updatedAt: Date.now(),
      });
      return jsonResponse({ ok: true, site: toHostedSiteSummary(saved, getWorkerStorageMeta(env)) });
    }

    if (pathname.startsWith('/api/sites/') && request.method === 'DELETE') {
      const slug = pathname.slice('/api/sites/'.length);
      return jsonResponse({ ok: await deleteWorkerSite(env, slug) });
    }

    if ((pathname.startsWith('/s/') || pathname === '/s') && request.method === 'GET') {
      const parts = extractSiteRouteParts(pathname);
      if (!parts) {
        return new Response(renderSiteNotFoundHtml('meu-site'), {
          status: 404,
          headers: { 'Content-Type': 'text/html; charset=utf-8', ...HOSTED_SITE_SECURITY_HEADERS },
        });
      }
      if (parts.unsafe) {
        return jsonResponse({ error: 'Caminho de arquivo inválido.' }, 400);
      }
      if (!parts.subPath && !pathname.endsWith('/')) {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `/s/${parts.slug}/${url.search || ''}`,
            ...HOSTED_SITE_SECURITY_HEADERS,
          },
        });
      }
      const site = await getWorkerSite(env, parts.slug);
      if (!site) {
        return new Response(renderSiteNotFoundHtml(parts.slug), {
          status: 404,
          headers: { 'Content-Type': 'text/html; charset=utf-8', ...HOSTED_SITE_SECURITY_HEADERS },
        });
      }
      const resolved = resolveHostedAssetResponse(site, parts.subPath);
      if (!resolved) {
        return new Response(renderSiteNotFoundHtml(parts.slug), {
          status: 404,
          headers: { 'Content-Type': 'text/html; charset=utf-8', ...HOSTED_SITE_SECURITY_HEADERS },
        });
      }
      return new Response(resolved.content, {
        status: 200,
        headers: { 'Content-Type': resolved.contentType, ...HOSTED_SITE_SECURITY_HEADERS },
      });
    }

    if (pathname === '/api/skills' && request.method === 'GET') {
      return jsonResponse({ ok: true, skills: SKILL_REGISTRY });
    }

    if (pathname === '/api/observability' && request.method === 'GET') {
      const storageMeta = getWorkerStorageMeta(env);
      const report = await getSystemObservabilityReport({
        forceRefresh: url.searchParams.get('refresh') === '1',
        storageBackend: storageMeta.storageBackend,
        storageDurable: storageMeta.durable,
        firebaseConfigured: true,
      });
      return jsonResponse({ ok: true, report });
    }

    if (pathname === '/api/eval/history' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        presets: EVAL_PROMPT_PRESETS,
        runs: listEvalHistory(),
        leaderboard: getEvalLeaderboardByCategory(),
      });
    }

    if (pathname === '/api/eval/leaderboard' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        leaderboard: getEvalLeaderboardByCategory(),
      });
    }

    if (pathname === '/api/eval/run' && request.method === 'POST') {
      const body = await readJsonBody<{ category?: string; prompt?: string; modelIds?: string[] }>(request);
      const task = createTaskRecord({
        kind: 'eval',
        title: `Eval Comparativo (${Array.isArray(body?.modelIds) ? body?.modelIds.length : 3} modelos)`,
        stageLabel: 'Executando comparação em paralelo',
        cancellable: true,
      });
      const result = await runParallelModelEvaluation({
        category: body?.category,
        prompt: body?.prompt || '',
        modelIds: body?.modelIds,
      });
      if (!result.ok) {
        updateTaskRecord(task.id, { status: 'failed', stageLabel: 'Erro no Eval', error: result.error, cancellable: false });
        return jsonResponse({ ok: false, error: result.error }, 400);
      }
      const okCount = result.run.outcomes.filter((o) => o.status === 'ok').length;
      const totalCount = result.run.outcomes.length;
      const taskStatus = okCount === 0 ? 'failed' : okCount < totalCount ? 'partial' : 'completed';
      const stageLabel =
        taskStatus === 'completed'
          ? `Concluído (${okCount}/${totalCount} modelos)`
          : taskStatus === 'partial'
            ? `Parcial (${okCount}/${totalCount} responderam)`
            : `Falhou (0/${totalCount} modelos)`;
      updateTaskRecord(task.id, {
        status: taskStatus,
        stageLabel,
        resultTab: 'eval',
        resultRefId: result.run.id,
        cancellable: false,
      });
      return jsonResponse({ ok: true, run: result.run, taskId: task.id, taskStatus });
    }

    if (pathname === '/api/eval/vote' && request.method === 'POST') {
      const body = await readJsonBody<{ runId?: string; preferredModelId?: string }>(request);
      const updated = voteEvalRun(String(body?.runId || ''), String(body?.preferredModelId || ''));
      if (!updated) {
        return jsonResponse({ ok: false, error: 'Execução de avaliação não encontrada.' }, 404);
      }
      return jsonResponse({ ok: true, run: updated });
    }

    if (pathname === '/api/tasks' && request.method === 'GET') {
      const store = createWorkerSoraStore(env);
      const tasks = await listUnifiedTasks(store);
      return jsonResponse({ ok: true, tasks });
    }

    if (pathname.startsWith('/api/tasks/') && pathname.endsWith('/cancel') && request.method === 'POST') {
      const id = decodeURIComponent(pathname.slice('/api/tasks/'.length, -'/cancel'.length)).trim();
      if (!id) return jsonResponse({ ok: false, error: 'ID obrigatório.' }, 400);
      if (id.startsWith('wfrun_')) cancelWorkflowRun(id);
      const task = cancelTaskRecord(id);
      return jsonResponse({ ok: true, task });
    }

    if (pathname.startsWith('/api/tasks/') && request.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/tasks/'.length)).trim();
      return jsonResponse({ ok: id ? deleteTaskRecord(id) : false });
    }

    if (pathname === '/api/workflows' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        workflows: listWorkflows(),
        runs: listWorkflowRuns(),
      });
    }

    if (pathname === '/api/workflows' && request.method === 'POST') {
      const body = await readJsonBody<{ name?: string; description?: string; steps?: Array<Record<string, unknown>> }>(request);
      const created = createCustomWorkflow({
        name: String(body?.name || ''),
        description: body?.description,
        steps: Array.isArray(body?.steps) ? (body.steps as never) : [],
      });
      if (!created.ok) return jsonResponse({ ok: false, error: created.error }, 400);
      return jsonResponse({ ok: true, workflow: created.workflow });
    }

    if (pathname === '/api/workflows/run' && request.method === 'POST') {
      const body = await readJsonBody<{ workflowId?: string; inputText?: string; connectorOverride?: string }>(request);
      const vault = getExistingVaultSession(request.headers.get('cookie') || undefined);
      const result = await startWorkflowRun({
        workflowId: String(body?.workflowId || ''),
        inputText: String(body?.inputText || ''),
        connectorOverride: body?.connectorOverride,
        vaultSessionId: vault?.sessionId,
      });
      if (!result.ok) return jsonResponse({ ok: false, error: result.error }, result.status);
      return jsonResponse({ ok: true, run: result.run });
    }

    if (
      pathname.startsWith('/api/workflows/runs/') &&
      pathname.endsWith('/approve') &&
      request.method === 'POST'
    ) {
      const runId = decodeURIComponent(pathname.slice('/api/workflows/runs/'.length, -'/approve'.length)).trim();
      const vault = getExistingVaultSession(request.headers.get('cookie') || undefined);
      const result = await approveWorkflowRun(runId, vault?.sessionId);
      if (!result.ok) return jsonResponse({ ok: false, error: result.error }, result.status);
      return jsonResponse({ ok: true, run: result.run });
    }

    if (
      pathname.startsWith('/api/workflows/runs/') &&
      pathname.endsWith('/cancel') &&
      request.method === 'POST'
    ) {
      const runId = decodeURIComponent(pathname.slice('/api/workflows/runs/'.length, -'/cancel'.length)).trim();
      const cancelled = cancelWorkflowRun(runId);
      if (!cancelled) return jsonResponse({ ok: false, error: 'Execução não encontrada.' }, 404);
      return jsonResponse({ ok: true, run: cancelled });
    }

    if (
      (pathname === '/api/catalog' || pathname === '/api/obitotech/catalog') &&
      request.method === 'GET'
    ) {
      return jsonResponse({
        categories: UNIFIED_CATEGORY_LABELS,
        endpoints: UNIFIED_CATALOG_ITEMS.map(sanitizePublicCatalogEndpoint),
      });
    }

    if (
      (pathname === '/api/apis/run' || pathname === '/api/obitotech/run') &&
      request.method === 'POST'
    ) {
      const body = await readJsonBody<{
        path?: string;
        method?: string;
        params?: Record<string, string>;
        source?: 'obitotech' | 'omegatech' | 'core' | 'neural';
      }>(request);
      const result = await executeObitoTechCatalogEndpoint(
        body?.path || '',
        body?.params || {},
        body?.method,
        body?.source
      );
      return jsonResponse(result, result.ok ? 200 : result.status || 502);
    }

    if (pathname === '/api/connectors/status' && request.method === 'GET') {
      const vault = resolveVaultSession(request.headers.get('cookie') || undefined);
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (vault.isNew) {
        headers.set(
          'Set-Cookie',
          `${CONNECTOR_SESSION_COOKIE}=${encodeURIComponent(vault.signedCookieValue)}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=604800`
        );
      }
      return new Response(
        JSON.stringify({ ok: true, connectors: getPublicConnectorsSnapshotMap(vault.sessionId) }),
        { status: 200, headers }
      );
    }

    if (pathname === '/api/connectors/credentials' && request.method === 'POST') {
      const body = await readJsonBody<{
        connectorId?: string;
        fields?: Record<string, string>;
        enabled?: boolean;
        clearSecrets?: string[];
      }>(request);
      const id = String(body?.connectorId || '').trim().toLowerCase();
      if (!id) return jsonResponse({ ok: false, error: 'connectorId obrigatório.' }, 400);
      const vault = resolveVaultSession(request.headers.get('cookie') || undefined);
      const snapshot = saveConnectorCredentialsToVault(vault.sessionId, {
        connectorId: id,
        fields: body?.fields,
        enabled: body?.enabled,
        clearSecrets: body?.clearSecrets,
      });
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (vault.isNew) {
        headers.set(
          'Set-Cookie',
          `${CONNECTOR_SESSION_COOKIE}=${encodeURIComponent(vault.signedCookieValue)}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=604800`
        );
      }
      return new Response(JSON.stringify({ ok: true, connector: snapshot }), { status: 200, headers });
    }

    if (pathname.startsWith('/api/connectors/oauth/') && pathname.endsWith('/url') && request.method === 'GET') {
      const provider = pathname
        .slice('/api/connectors/oauth/'.length, -'/url'.length)
        .trim()
        .toLowerCase() as OAuthProviderId;
      if (!(provider in OAUTH_PROVIDER_CONFIGS)) {
        return jsonResponse({ ok: false, oauthConfigured: false, message: 'Provedor OAuth não suportado.' }, 400);
      }
      const reqShim = buildWorkerReqShim(request, url);
      const vault = resolveVaultSession(request.headers.get('cookie') || undefined);
      const oauthReq = createOAuthAuthorizationRequest(provider, vault.sessionId, reqShim);
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (vault.isNew) {
        headers.append(
          'Set-Cookie',
          `${CONNECTOR_SESSION_COOKIE}=${encodeURIComponent(vault.signedCookieValue)}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=604800`
        );
      }
      if (!oauthReq.ok) {
        return new Response(JSON.stringify(oauthReq), { status: 400, headers });
      }
      headers.append(
        'Set-Cookie',
        `${OAUTH_STATE_NONCE_COOKIE}=${encodeURIComponent(oauthReq.nonce)}; Path=/auth/callback; HttpOnly; Secure; SameSite=None; Max-Age=600`
      );
      return new Response(
        JSON.stringify({
          ok: true,
          oauthConfigured: true,
          url: oauthReq.url,
          callbackUrl: oauthReq.callbackUrl,
        }),
        { status: 200, headers }
      );
    }

    if ((pathname === '/auth/callback' || pathname === '/auth/callback/') && request.method === 'GET') {
      const error = url.searchParams.get('error') || undefined;
      const code = url.searchParams.get('code') || undefined;
      const state = url.searchParams.get('state') || undefined;
      const cookies = parseCookieHeader(request.headers.get('cookie') || undefined);
      const nonce = cookies[OAUTH_STATE_NONCE_COOKIE];
      const clearNonce = `${OAUTH_STATE_NONCE_COOKIE}=; Path=/auth/callback; HttpOnly; Secure; SameSite=None; Max-Age=0`;

      const pending = error || !code ? null : consumePendingOAuthState(state, nonce);
      if (!pending || !code) {
        return new Response(
          renderOAuthCallbackHtml(false, undefined, error || 'Estado OAuth inválido ou expirado.'),
          {
            status: 400,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Set-Cookie': clearNonce,
              'Cache-Control': 'no-store',
            },
          }
        );
      }

      try {
        const exchanged = await completeOAuthCodeExchange({
          pending,
          code,
          req: buildWorkerReqShim(request, url),
        });
        if (!exchanged.ok) {
          return new Response(renderOAuthCallbackHtml(false, pending.connectorId, exchanged.error), {
            status: 400,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Set-Cookie': clearNonce,
              'Cache-Control': 'no-store',
            },
          });
        }
        return new Response(renderOAuthCallbackHtml(true, exchanged.connectorId), {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Set-Cookie': clearNonce,
            'Cache-Control': 'no-store',
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro interno ao trocar token OAuth.';
        return new Response(renderOAuthCallbackHtml(false, pending.connectorId, msg), {
          status: 500,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Set-Cookie': clearNonce,
            'Cache-Control': 'no-store',
          },
        });
      }
    }

    if (pathname.startsWith('/api/connectors/') && request.method === 'DELETE') {
      const id = pathname.slice('/api/connectors/'.length).trim().toLowerCase();
      const existing = getExistingVaultSession(request.headers.get('cookie') || undefined);
      if (existing && id) {
        removeConnectorFromVault(existing.sessionId, id);
      }
      return jsonResponse({ ok: true });
    }

    if (pathname === '/api/connectors/execute' && request.method === 'POST') {
      const body = await readJsonBody<{
        connectorId?: string;
        action?: 'test' | 'send';
        fields?: Record<string, string>;
        message?: string;
        confirmed?: boolean;
      }>(request);
      const id = String(body?.connectorId || '').trim().toLowerCase();
      const vault = resolveVaultSession(request.headers.get('cookie') || undefined);
      if (id && body?.fields) {
        saveConnectorCredentialsToVault(vault.sessionId, {
          connectorId: id,
          fields: body.fields,
          enabled: true,
        });
      }
      const mergedFields = id
        ? getMergedFieldsWithVaultSecrets(vault.sessionId, id, body?.fields)
        : body?.fields;
      const result = await executeConnectorAction({
        connectorId: id,
        action: body?.action,
        fields: mergedFields,
        message: body?.message,
        confirmed: Boolean(body?.confirmed),
      });
      let snapshot = null;
      if (id && !result.requiresConfirmation) {
        const accessToken = mergedFields?.oauthAccessToken || mergedFields?.token || '';
        const discovered =
          result.ok && result.authStatus === 'verified' && accessToken
            ? await discoverConnectorResources(id, accessToken, mergedFields).catch(() => null)
            : null;
        snapshot = updateConnectorVerificationInVault(vault.sessionId, id, {
          connected: Boolean(result.ok),
          enabled: Boolean(result.ok),
          authStatus: result.authStatus,
          lastStatusText: result.message,
          accountInfo: discovered?.accountInfo,
          discoveredResources: discovered?.resources,
        });
      }
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (vault.isNew) {
        headers.set(
          'Set-Cookie',
          `${CONNECTOR_SESSION_COOKIE}=${encodeURIComponent(vault.signedCookieValue)}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=604800`
        );
      }
      return new Response(JSON.stringify({ ...result, connector: snapshot }), {
        status: result.status || (result.ok ? 200 : 502),
        headers,
      });
    }

    if (pathname === '/api/voice/turn' && request.method === 'POST') {
      const body = await readJsonBody<{
        audioBase64?: string;
        mimeType?: string;
        text?: string;
        model?: string;
        mode?: string;
        preset?: string;
        customInstruction?: string;
        userName?: string;
        voiceName?: string;
      }>(request);

      const rawAudio = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime = String(body?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      let spokenText = typeof body?.text === 'string' ? body.text.trim() : '';

      if (!rawAudio && !spokenText) {
        return jsonResponse(
          { error: 'Envie áudio gravado ou digite uma fala para conversar com o LOID.' },
          400
        );
      }

      if (rawAudio && !spokenText) {
        const whisperRes = await transcribeWithWhisper(rawAudio, rawMime);
        if (!whisperRes.ok) {
          return jsonResponse({ error: whisperRes.error }, 502);
        }
        spokenText = whisperRes.text;
      }

      const systemInstruction =
        resolveSystemInstruction(body?.preset, body?.mode, body?.customInstruction, body?.userName) +
        '\n\nVocê está em uma conversa por voz em tempo real. Responda de forma natural, falada, clara e concisa, sem blocos de código longos ou marcações Markdown pesadas.';

      const chatRes = await runObitoTechChat({
        modelId: body?.model || 'gpt-5.4-mini',
        messages: [
          {
            role: 'user',
            rawContent: spokenText,
            enrichedContent: spokenText,
            images: [],
            files: [],
          },
        ],
        systemInstruction,
      });

      if (!chatRes.ok) {
        return jsonResponse({ error: chatRes.error }, 502);
      }

      const voiceName = LOID_VOICES.some((v) => v.id === body?.voiceName)
        ? String(body?.voiceName)
        : BUILTIN_VOICE_CONFIG.defaultVoice;
      const ttsAudio = await synthesizeWithObitoTechTts(chatRes.text, voiceName);

      return jsonResponse({
        transcript: spokenText,
        reply: chatRes.text,
        usedModelName: chatRes.usedModelName,
        audioBase64: ttsAudio?.audioBase64 || null,
        audioMimeType: ttsAudio?.audioMimeType || null,
        audioUrl: ttsAudio?.audioUrl || null,
        engine: 'loid-voice-male',
      });
    }

    if (pathname === '/api/chat' && request.method === 'POST') {
      const body = await readJsonBody<{
        model?: string;
        mode?: string;
        preset?: string;
        customInstruction?: string;
        userName?: string;
        conversationId?: string;
        messages?: unknown;
        stream?: boolean;
      }>(request);

      const validated = validateAndNormalizeMessages(body?.messages);
      if (!validated.ok) {
        return jsonResponse({ error: validated.error }, 400);
      }

      const systemInstruction = resolveSystemInstruction(
        body?.preset,
        body?.mode,
        body?.customInstruction,
        body?.userName
      );
      const customProviders = parseCustomProviders(env.PROVIDERS_JSON);
      const customProvider = customProviders.find((p) => p.id === body?.model);
      const wantStream = body?.stream !== false;

      if (customProvider) {
        let replyText = '';
        try {
          if (customProvider.type === 'get-prompt') {
            const last = validated.messages[validated.messages.length - 1];
            const targetUrl = new URL(customProvider.endpoint);
            targetUrl.searchParams.set(customProvider.queryParam || 'prompt', last.enrichedContent);
            const upstream = await fetch(targetUrl.toString(), {
              method: 'GET',
              headers: customProvider.headers || {},
              signal: request.signal,
            });
            if (upstream.ok) {
              const data = await upstream.json().catch(() => null);
              replyText = extractObitoTechReply(data);
            }
          } else if (customProvider.type === 'anthropic') {
            const upstream = await fetch(customProvider.endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': customProvider.apiKey,
                'anthropic-version': '2023-06-01',
                ...(customProvider.headers || {}),
              },
              body: JSON.stringify({
                model: customProvider.model,
                max_tokens: 4096,
                system: systemInstruction,
                messages: buildAnthropicMessages(validated.messages),
              }),
              signal: request.signal,
            });
            if (upstream.ok) {
              const data = (await upstream.json().catch(() => null)) as {
                content?: Array<{ text?: string }>;
              } | null;
              replyText =
                data?.content?.map((c) => c?.text || '').join('') || extractObitoTechReply(data);
            }
          } else {
            const upstream = await fetch(customProvider.endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${customProvider.apiKey}`,
                ...(customProvider.headers || {}),
              },
              body: JSON.stringify({
                model: customProvider.model,
                messages: buildOpenAIMessages(validated.messages, systemInstruction),
                temperature: 0.7,
              }),
              signal: request.signal,
            });
            if (upstream.ok) {
              const data = await upstream.json().catch(() => null);
              replyText = extractObitoTechReply(data);
            }
          }
        } catch {
          replyText = '';
        }

        if (replyText) {
          if (!wantStream) {
            return jsonResponse({
              id: crypto.randomUUID(),
              model: customProvider.id,
              modelName: customProvider.name,
              content: replyText,
              usage: null,
            });
          }
          const sse = [
            `data: ${JSON.stringify({ type: 'chunk', text: replyText })}\n\n`,
            `data: ${JSON.stringify({ type: 'done', model: customProvider.id, modelName: customProvider.name })}\n\n`,
          ].join('');
          return new Response(sse, {
            headers: {
              'Content-Type': 'text/event-stream; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
            },
          });
        }
      }

      const result = await runObitoTechChat({
        modelId: body?.model,
        mode: body?.mode,
        messages: validated.messages,
        systemInstruction,
        conversationId: body?.conversationId,
        signal: request.signal,
      });

      if (!wantStream) {
        if (!result.ok) {
          return jsonResponse({ error: result.error }, 502);
        }
        return jsonResponse({
          id: crypto.randomUUID(),
          model: result.usedModelId,
          modelName: result.usedModelName,
          requestedModel: result.requestedModelId,
          requestedModelName: result.requestedModelName,
          providerId: result.providerId,
          adapterId: result.adapterId,
          fallbackUsed: result.fallbackUsed,
          ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}),
          orchestrationSteps: result.orchestrationSteps || [],
          content: result.text,
          usage: null,
        });
      }

      if (!result.ok) {
        const errSse = `data: ${JSON.stringify({ type: 'error', status: 502, error: result.error })}\n\n`;
        return new Response(errSse, {
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
          },
        });
      }

      const okSse = [
        `data: ${JSON.stringify({ type: 'chunk', text: result.text })}\n\n`,
        `data: ${JSON.stringify({
          type: 'done',
          model: result.usedModelId,
          modelName: result.usedModelName,
          requestedModel: result.requestedModelId,
          requestedModelName: result.requestedModelName,
          providerId: result.providerId,
          adapterId: result.adapterId,
          fallbackUsed: result.fallbackUsed,
          ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}),
          orchestrationSteps: result.orchestrationSteps || [],
        })}\n\n`,
      ].join('');
      return new Response(okSse, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Rota não encontrada.' }, 404);
    }

    const assetResp = await env.ASSETS.fetch(request);
    if (pathname.startsWith('/assets/') && assetResp.ok) {
      const cachedHeaders = new Headers(assetResp.headers);
      cachedHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
      return new Response(assetResp.body, {
        status: assetResp.status,
        statusText: assetResp.statusText,
        headers: cachedHeaders,
      });
    }
    return assetResp;
  },
};
