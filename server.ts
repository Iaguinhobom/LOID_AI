import 'dotenv/config';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import http from 'node:http';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  sanitizePublicCatalogEndpoint,
  UNIFIED_CATALOG_ITEMS,
  UNIFIED_CATEGORY_LABELS,
} from './server/apisConfig';
import {
  SYSTEM_PRESETS,
  assembleHlsAudioStream,
  buildAnthropicMessages,
  buildOpenAIMessages,
  executeObitoTechCatalogEndpoint,
  extractObitoTechReply,
  executeConnectorAction,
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
} from './server/aiService';
import {
  LLMS_TXT_CONTENT,
  ROBOTS_TXT_CONTENT,
  buildAriManifestJson,
  buildSitemapXml,
} from './server/seoAssets';
import {
  checkSoraVideoStatus,
  memorySoraJobStore,
  startSoraVideoGeneration,
  toPublicSoraJob,
} from './server/soraService';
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
} from './server/siteHosting';
import { buildProjectZipBuffer } from './server/devZipExporter';
import {
  CONNECTOR_SESSION_COOKIE,
  OAUTH_PROVIDER_CONFIGS,
  OAUTH_STATE_NONCE_COOKIE,
  completeOAuthCodeExchange,
  consumePendingOAuthState,
  createOAuthAuthorizationRequest,
  discoverConnectorResources,
  getCookieOptionsForRequest,
  getExistingVaultSession,
  getMergedFieldsWithVaultSecrets,
  getPublicConnectorsSnapshotMap,
  isAllowedRequestOrigin,
  parseCookieHeader,
  removeConnectorFromVault,
  renderOAuthCallbackHtml,
  resolveVaultSession,
  saveConnectorCredentialsToVault,
  updateConnectorVerificationInVault,
  type OAuthProviderId,
} from './server/connectorVault';
import {
  deleteScopedCustomProvider,
  getRuntimeCustomProvidersForScope,
  isVaultMasterKeyConfigured,
  listScopedCustomProvidersPublic,
  rotateScopedProviderKey,
  testScopedCustomProvider,
  upsertScopedCustomProvider,
} from './server/providerVault';
import { getSystemObservabilityReport } from './server/observabilityService';
import {
  EVAL_PROMPT_PRESETS,
  getEvalLeaderboardByCategory,
  listEvalHistory,
  runParallelModelEvaluation,
  voteEvalRun,
} from './server/evalLabService';
import {
  cancelTaskRecord,
  createTaskRecord,
  deleteTaskRecord,
  listUnifiedTasks,
  updateTaskRecord,
} from './server/taskCenterService';
import {
  approveWorkflowRun,
  cancelWorkflowRun,
  createCustomWorkflow,
  listWorkflowRuns,
  listWorkflows,
  startWorkflowRun,
} from './server/workflowEngine';
import { SKILL_REGISTRY } from './server/intelligenceCore';
import { probeRegisteredModel, type RegisteredAiModel } from './server/modelRegistry';
import { getOrchestratorCapabilitiesSummary } from './server/orchestrator/orchestratorService';
import { initLocalRuntimePersistence } from './server/localPersistence';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITES_STORE_PATH = path.resolve(__dirname, '.loid-sites.json');

function hydrateHostedSitesFromDisk() {
  try {
    if (!fs.existsSync(SITES_STORE_PATH)) return;
    const raw = fs.readFileSync(SITES_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.slug === 'string' && typeof item.html === 'string') {
          saveMemorySite(item as HostedSiteRecord);
        }
      }
    }
  } catch {
    // ignore malformed cache
  }
}

function persistHostedSitesToDisk() {
  try {
    fs.writeFileSync(SITES_STORE_PATH, JSON.stringify(listMemorySites().slice(0, 60)), 'utf8');
  } catch {
    // ignore read-only fs errors
  }
}

function resolveServerPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const val = Number(process.argv[portArgIdx + 1]);
    if (!isNaN(val) && val > 0) return val;
  }
  if (process.env.DEFAULT_APP_PORT) {
    return Number(process.env.DEFAULT_APP_PORT);
  }
  if (process.env.APP_PORT) {
    return Number(process.env.APP_PORT);
  }
  return 3000;
}

const PORT = resolveServerPort();
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

function sanitizeDownloadFilename(raw: string, fallback = 'loid-media'): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n"\\\/]+/g, '_')
    .replace(/[^a-zA-Z0-9À-ÿ._ -]+/g, '_')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

async function startServer() {
  hydrateHostedSitesFromDisk();
  initLocalRuntimePersistence();
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '28mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const customProviders = parseCustomProviders(process.env.PROVIDERS_JSON);
    res.json({
      ok: true,
      service: 'loid-ai',
      configured: true,
      engine: 'loid-unified-core',
      keyMode: 'none',
      customProvidersCount: customProviders.length,
      totalCatalogEndpoints: UNIFIED_CATALOG_ITEMS.length,
      voiceLiveAvailable: false,
      voiceTurnAvailable: true,
    });
  });

  const resolveOrigin = (req: Request): string => {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'loid-ai.my-loid.workers.dev').split(',')[0].trim();
    return `${proto}://${host}`;
  };

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(ROBOTS_TXT_CONTENT);
  });

  app.get('/llms.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(LLMS_TXT_CONTENT);
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildSitemapXml(resolveOrigin(req)));
  });

  app.get('/.well-known/ari.json', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buildAriManifestJson(resolveOrigin(req)));
  });

  const mergeVaultModelsForRequest = (req: Request, baseModels: RegisteredAiModel[]): RegisteredAiModel[] => {
    const existingVault = getExistingVaultSession(req.headers.cookie);
    if (!existingVault) return baseModels;
    const vaultSpecs = listScopedCustomProvidersPublic(existingVault.sessionId, undefined).filter(
      (p) => p.source === 'vault' && p.enabled
    );
    if (!vaultSpecs.length) return baseModels;
    const now = Date.now();
    const mapped: RegisteredAiModel[] = vaultSpecs.map((p) => ({
      id: p.id,
      canonicalId: `custom-vault:${p.id}`,
      name: p.name,
      model: p.model,
      badge: p.badge || p.keyName || 'Custom',
      description: p.description || `Chave ${p.keyName} (${p.keyHint || 'cofre AES-256'})`,
      providerLabel: p.keyName || 'Cofre Personalizado',
      providerId: 'custom-vault',
      providerModelId: p.model,
      adapterId: 'custom-vault',
      entityKind: 'model',
      origin: 'custom',
      supportsVision: p.capabilities.vision,
      supportsFileReading: p.capabilities.files,
      supportsReasoning: p.capabilities.reasoning,
      supportsSessionMemory: false,
      supportsStructuredOutput: true,
      supportsTools: false,
      capabilityEvidence: p.lastTestResult ? 'measured' : 'catalog-declared',
      capabilities: {
        chat: true,
        streaming: true,
        vision: p.capabilities.vision,
        fileReading: p.capabilities.files,
        reasoning: p.capabilities.reasoning,
        sessionMemory: false,
        structuredOutput: true,
        tools: false,
        mediaGeneration: false,
        inputModalities: p.capabilities.vision ? ['text', 'image'] : ['text'],
        outputModalities: ['text'],
      },
      tier: 'default',
      availability: p.lastTestResult ? (p.lastTestResult.ok ? 'verified' : 'degraded') : 'configured',
      providerStatus: p.lastTestResult ? (p.lastTestResult.ok ? 'verified' : 'degraded') : 'unverified',
      availabilityReason: p.lastTestResult
        ? `${p.lastTestResult.statusText} (${p.lastTestResult.latencyMs}ms)`
        : 'Provedor pessoal criptografado no cofre (ainda não testado ao vivo).',
      source: 'custom',
      kind: 'get-prompt',
      lastCheckedAt: p.lastTestResult?.testedAt || now,
      lastProbeLatencyMs: p.lastTestResult?.latencyMs ?? null,
    }));
    const seen = new Set(mapped.map((m) => m.id));
    return [...mapped, ...baseModels.filter((m) => !seen.has(m.id))];
  };

  app.get('/api/models', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const snapshot = await getDynamicChatModelsSnapshot(process.env.PROVIDERS_JSON, false).catch(() => null);
    const baseModels = snapshot ? snapshot.models : getAllAvailableModels(process.env.PROVIDERS_JSON);
    res.json({
      models: mergeVaultModelsForRequest(req, baseModels),
      mediaTools: snapshot?.mediaTools || [],
      discoverySummary: snapshot?.discoverySummary || null,
      modes: LOID_MODES.map(({ id, label, description }) => ({
        id,
        label,
        description,
      })),
      presets: SYSTEM_PRESETS.map(({ id, label, description }) => ({
        id,
        label,
        description,
      })),
      voices: LOID_VOICES.map(({ id, label, description, gender }) => ({
        id,
        label,
        description,
        gender,
      })),
    });
  });

  app.post('/api/models/refresh', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const snapshot = await getDynamicChatModelsSnapshot(process.env.PROVIDERS_JSON, true);
    res.json({
      ok: true,
      models: mergeVaultModelsForRequest(req, snapshot.models),
      mediaTools: snapshot.mediaTools,
      discoverySummary: snapshot.discoverySummary,
    });
  });

  app.post('/api/models/:id/probe', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const modelId = String(req.params.id || '').trim();
    if (!modelId) {
      res.status(400).json({ ok: false, error: 'modelId obrigatório.' });
      return;
    }
    const baseModels = getAllAvailableModels(process.env.PROVIDERS_JSON);
    const extraModels = mergeVaultModelsForRequest(req, baseModels);
    const probe = await probeRegisteredModel(modelId, extraModels);
    if (!probe.ok) {
      res.status(probe.code === 'MODEL_NOT_FOUND' ? 404 : 400).json({
        ok: false,
        code: probe.code,
        error: probe.error,
      });
      return;
    }
    res.json({ ok: true, probe });
  });

  app.get('/api/orchestrator/capabilities', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...getOrchestratorCapabilitiesSummary(),
    });
  });

  // Sora AI server-managed async flow (browser NEVER sees or sends provider tokens)
  app.post('/api/sora/generate', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { prompt?: string; mode?: 'sora' | 'video' };
    const result = await startSoraVideoGeneration({
      prompt: body?.prompt || '',
      mode: body?.mode === 'video' ? 'video' : 'sora',
      store: memorySoraJobStore,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, job: result.job });
  });

  app.get('/api/sora/status/:loidTaskId', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await checkSoraVideoStatus({
      loidTaskId: String(req.params.loidTaskId || ''),
      store: memorySoraJobStore,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, job: result.job });
  });

  app.get('/api/sora/history', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const jobs = await memorySoraJobStore.list();
    res.json({ ok: true, jobs: jobs.slice(0, 20).map(toPublicSoraJob) });
  });

  app.delete('/api/sora/history/:loidTaskId', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.loidTaskId || '').trim();
    if (id && memorySoraJobStore.delete) {
      await memorySoraJobStore.delete(id);
    }
    res.json({ ok: true });
  });

  app.get('/api/tts/voices', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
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
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const body = req.body as { text?: string; voiceName?: string };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Texto ausente para síntese de voz.' });
      return;
    }
    const voice = LOID_VOICES.some((v) => v.id === body?.voiceName)
      ? String(body.voiceName)
      : BUILTIN_VOICE_CONFIG.defaultVoice;
    const tts = await synthesizeWithObitoTechTts(text, voice);
    if (!tts) {
      res.status(502).json({ error: 'Serviço de voz TTS temporariamente indisponível.' });
      return;
    }
    res.json(tts);
  });

  app.post('/api/whisper', async (req: Request, res: Response) => {
    const body = req.body as { audioBase64?: string; mimeType?: string; model?: string };
    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    if (!audioBase64) {
      res.status(400).json({ error: 'Envie áudio em base64 para transcrição.' });
      return;
    }
    const result = await transcribeWithWhisper(audioBase64, body?.mimeType || 'audio/webm', body?.model);
    if (!result.ok) {
      res.status(502).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // Safe streaming proxy for verified audio/video/images
  app.get('/api/media/proxy', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!target || !isAllowedMediaProxyTarget(target)) {
      res.status(400).json({ error: 'URL de mídia inválida.' });
      return;
    }

    const wantDownload = req.query.download === '1' || req.query.download === 'true';
    const safeFilename = sanitizeDownloadFilename(
      typeof req.query.filename === 'string' ? req.query.filename : 'loid-media'
    );

    try {
      const forwardHeaders: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        forwardHeaders.Range = req.headers.range;
      }

      const connectController = new AbortController();
      const connectTimer = setTimeout(() => connectController.abort(), 22000);
      const onClientClose = () => {
        clearTimeout(connectTimer);
        connectController.abort();
      };
      req.on('close', onClientClose);

      let fetchResult;
      try {
        fetchResult = await fetchMediaWithSafeRedirects(target, {
          headers: forwardHeaders,
          signal: connectController.signal,
        });
      } finally {
        clearTimeout(connectTimer);
        req.off('close', onClientClose);
      }

      if (!fetchResult.ok) {
        res.status(fetchResult.status).json({ error: fetchResult.error });
        return;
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
          res.redirect(302, finalUrl);
          return;
        }
        res.status(status).json({ error: `Fonte de mídia indisponível (${upstream.status}).` });
        return;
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

      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      const acceptRanges = upstream.headers.get('accept-ranges');

      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
      if (cl) res.setHeader('Content-Length', cl);
      if (cr) res.setHeader('Content-Range', cr);
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      if (wantDownload) {
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      }

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream<Uint8Array>);
        req.on('close', () => {
          if (!res.writableEnded) nodeStream.destroy();
        });
        nodeStream.on('error', () => {
          if (!res.writableEnded) res.end();
        });
        nodeStream.pipe(res);
      } else {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.send(buf);
      }
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).json({ error: `Falha ao transferir mídia: ${String(err).slice(0, 140)}` });
      }
    }
  });

  // Safe HLS audio stream assembler (converts fMP4 HLS playlists into directly playable/downloadable M4A)
  app.get('/api/media/hls-audio', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!target || !isAllowedMediaProxyTarget(target)) {
      res.status(400).json({ error: 'Playlist de áudio inválida.' });
      return;
    }

    const wantDownload = req.query.download === '1' || req.query.download === 'true';
    const rawFilename = sanitizeDownloadFilename(
      typeof req.query.filename === 'string' ? req.query.filename : 'loid-musica.m4a',
      'loid-musica.m4a'
    );
    const safeFilename = /\.(?:m4a|mp4|mp3)$/i.test(rawFilename) ? rawFilename : `${rawFilename}.m4a`;

    const assembled = await assembleHlsAudioStream(target);
    if (!assembled.ok) {
      res.status(assembled.status).json({ error: assembled.error });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', assembled.contentType);
    res.setHeader('Content-Length', String(assembled.bytes.byteLength));
    res.setHeader('Accept-Ranges', 'none');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (wantDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    }
    res.send(Buffer.from(assembled.bytes));
  });

  // Curated image & texture search backed by LOID Google / Bing / Wallpaper catalog APIs
  app.get('/api/studio/images', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const kind = req.query.kind === 'game' ? 'game' : 'site';
    if (!q) {
      res.status(400).json({ error: 'Informe um termo para buscar imagens.' });
      return;
    }
    try {
      const images = await searchLoidImagesAndTextures(q, kind);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ query: q, kind, images });
    } catch (err) {
      res.status(502).json({ error: `Erro ao buscar imagens: ${String(err).slice(0, 120)}` });
    }
  });

  // Built-in multi-file site hosting on LOID's own domain (/s/:slug/*)
  const localStorageMeta = { durable: true, storageBackend: 'local-disk' as const };

  app.get('/api/sites', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const sites = listMemorySites().map((site) => toHostedSiteSummary(site, localStorageMeta));
    res.json({ sites, ...localStorageMeta });
  });

  app.get('/api/sites/:slug/zip', (req: Request, res: Response) => {
    const slug = sanitizeSiteSlug(String(req.params.slug || ''), '');
    const site = slug ? getMemorySite(slug) : null;
    if (!site) {
      res.status(404).json({ ok: false, error: 'Site não encontrado.' });
      return;
    }
    const zipBytes = buildHostedSiteZipBytes(site);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${site.slug}.zip"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(zipBytes));
  });

  app.get('/api/sites/:slug', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const slug = sanitizeSiteSlug(String(req.params.slug || ''), '');
    const site = slug ? getMemorySite(slug) : null;
    if (!site) {
      res.status(404).json({ ok: false, error: 'Site não encontrado.' });
      return;
    }
    const norm = normalizeHostedRecord(site);
    res.json({
      ok: true,
      site: {
        ...norm,
        url: `/s/${norm.slug}`,
        fileCount: norm.files?.length || 1,
        ...localStorageMeta,
      },
    });
  });

  app.post('/api/sites', (req: Request, res: Response) => {
    const validated = validateIncomingHostedPayload((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const now = Date.now();
    const existing = getMemorySite(validated.slug);
    const nextVersions = existing
      ? [createSiteVersionSnapshot(existing), ...(existing.versions || [])].slice(0, MAX_SITE_VERSIONS)
      : [];

    const saved = saveMemorySite({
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
    persistHostedSitesToDisk();
    res.json({
      ok: true,
      site: toHostedSiteSummary(saved, localStorageMeta),
    });
  });

  app.patch('/api/sites/:slug', (req: Request, res: Response) => {
    const slug = sanitizeSiteSlug(String(req.params.slug || ''), '');
    const existing = slug ? getMemorySite(slug) : null;
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Site não encontrado.' });
      return;
    }
    const body = (req.body || {}) as { title?: string; entrypoint?: string };
    const nextTitle =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 72)
        : existing.title;
    const saved = saveMemorySite({
      ...existing,
      title: nextTitle,
      entrypoint:
        typeof body.entrypoint === 'string' && body.entrypoint.trim()
          ? body.entrypoint.trim()
          : existing.entrypoint,
      updatedAt: Date.now(),
    });
    persistHostedSitesToDisk();
    res.json({ ok: true, site: toHostedSiteSummary(saved, localStorageMeta) });
  });

  app.post('/api/sites/:slug/restore', (req: Request, res: Response) => {
    const slug = sanitizeSiteSlug(String(req.params.slug || ''), '');
    const existing = slug ? getMemorySite(slug) : null;
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Site não encontrado.' });
      return;
    }
    const versionId = String((req.body as { versionId?: string } | undefined)?.versionId || '').trim();
    const target = (existing.versions || []).find((v) => v.versionId === versionId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Versão solicitada não encontrada.' });
      return;
    }
    const snapshotOfCurrent = createSiteVersionSnapshot(existing);
    const nextVersions = [
      snapshotOfCurrent,
      ...(existing.versions || []).filter((v) => v.versionId !== versionId),
    ].slice(0, MAX_SITE_VERSIONS);
    const saved = saveMemorySite({
      ...existing,
      title: target.title,
      entrypoint: target.entrypoint,
      html: target.html,
      files: target.files,
      versions: nextVersions,
      updatedAt: Date.now(),
    });
    persistHostedSitesToDisk();
    res.json({ ok: true, site: toHostedSiteSummary(saved, localStorageMeta) });
  });

  app.delete('/api/sites/:slug', (req: Request, res: Response) => {
    const deleted = deleteMemorySite(String(req.params.slug || ''));
    if (deleted) persistHostedSitesToDisk();
    res.json({ ok: deleted });
  });

  app.get(/^\/s(?:\/.*)?$/, (req: Request, res: Response) => {
    const parts = extractSiteRouteParts(req.path);
    if (!parts) {
      res.status(404).set(HOSTED_SITE_SECURITY_HEADERS).type('text/html; charset=utf-8').send(renderSiteNotFoundHtml('meu-site'));
      return;
    }
    if (parts.unsafe) {
      res.status(400).set(HOSTED_SITE_SECURITY_HEADERS).json({ error: 'Caminho de arquivo inválido.' });
      return;
    }
    if (!parts.subPath && !req.path.endsWith('/')) {
      const qsIndex = req.originalUrl.indexOf('?');
      const qs = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : '';
      res.redirect(302, `/s/${parts.slug}/${qs}`);
      return;
    }
    const site = getMemorySite(parts.slug);
    if (!site) {
      res
        .status(404)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .set(HOSTED_SITE_SECURITY_HEADERS)
        .send(renderSiteNotFoundHtml(parts.slug));
      return;
    }
    const resolved = resolveHostedAssetResponse(site, parts.subPath);
    if (!resolved) {
      res
        .status(404)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .set(HOSTED_SITE_SECURITY_HEADERS)
        .send(renderSiteNotFoundHtml(parts.slug));
      return;
    }
    res.setHeader('Content-Type', resolved.contentType);
    res.set(HOSTED_SITE_SECURITY_HEADERS);
    res.send(resolved.content);
  });

  const handleCatalog = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      categories: UNIFIED_CATEGORY_LABELS,
      endpoints: UNIFIED_CATALOG_ITEMS.map(sanitizePublicCatalogEndpoint),
    });
  };

  app.get('/api/catalog', handleCatalog);
  app.get('/api/obitotech/catalog', handleCatalog);

  const handleApiRun = async (req: Request, res: Response) => {
    const body = req.body as {
      path?: string;
      method?: string;
      params?: Record<string, string>;
      source?: 'obitotech' | 'omegatech' | 'core' | 'neural';
    };
    const result = await executeObitoTechCatalogEndpoint(
      body?.path || '',
      body?.params || {},
      body?.method,
      body?.source
    );
    res.status(result.ok ? 200 : result.status || 502).json(result);
  };

  app.post('/api/apis/run', handleApiRun);
  app.post('/api/obitotech/run', handleApiRun);

  app.get('/api/connectors/status', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    res.json({
      ok: true,
      connectors: getPublicConnectorsSnapshotMap(vault.sessionId),
    });
  });

  app.post('/api/connectors/credentials', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const body = (req.body || {}) as {
      connectorId?: string;
      fields?: Record<string, string>;
      enabled?: boolean;
      clearSecrets?: string[];
    };
    const id = String(body?.connectorId || '').trim().toLowerCase();
    if (!id) {
      res.status(400).json({ ok: false, error: 'connectorId obrigatório.' });
      return;
    }
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    const snapshot = saveConnectorCredentialsToVault(vault.sessionId, {
      connectorId: id,
      fields: body.fields,
      enabled: body.enabled,
      clearSecrets: body.clearSecrets,
    });
    res.json({ ok: true, connector: snapshot });
  });

  app.delete('/api/connectors/:id', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const existing = getExistingVaultSession(req.headers.cookie);
    const id = String(req.params.id || '').trim().toLowerCase();
    if (existing && id) {
      removeConnectorFromVault(existing.sessionId, id);
    }
    res.json({ ok: true });
  });

  app.post('/api/connectors/discover', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const body = (req.body || {}) as { connectorId?: string };
    const id = String(body?.connectorId || '').trim().toLowerCase();
    const existing = getExistingVaultSession(req.headers.cookie);
    if (!existing || !id) {
      res.status(400).json({ ok: false, error: 'Sessão ou conector inválido.' });
      return;
    }
    const merged = getMergedFieldsWithVaultSecrets(existing.sessionId, id, undefined);
    const token = merged.oauthAccessToken || merged.token || '';
    if (!token) {
      res.json({ ok: true, resources: [] });
      return;
    }
    const discovered = await discoverConnectorResources(id, token, merged);
    const snapshot = updateConnectorVerificationInVault(existing.sessionId, id, {
      connected: true,
      authStatus: 'verified',
      accountInfo: discovered.accountInfo,
      discoveredResources: discovered.resources,
      lastStatusText: `${discovered.resources.length} recursos sincronizados via API.`,
    });
    res.json({ ok: true, connector: snapshot, resources: discovered.resources });
  });

  app.get('/api/connectors/oauth/:provider/url', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const provider = String(req.params.provider || '').trim().toLowerCase() as OAuthProviderId;
    if (!(provider in OAUTH_PROVIDER_CONFIGS)) {
      res.status(400).json({ ok: false, oauthConfigured: false, message: 'Provedor OAuth não suportado.' });
      return;
    }
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    const oauthReq = createOAuthAuthorizationRequest(provider, vault.sessionId, req);
    if (!oauthReq.ok) {
      res.status(400).json(oauthReq);
      return;
    }
    res.cookie(OAUTH_STATE_NONCE_COOKIE, oauthReq.nonce, {
      ...getCookieOptionsForRequest(req, '/auth/callback'),
      maxAge: 10 * 60 * 1000,
    });
    res.json({
      ok: true,
      oauthConfigured: true,
      url: oauthReq.url,
      callbackUrl: oauthReq.callbackUrl,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    const error = typeof req.query.error === 'string' ? req.query.error : undefined;
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const cookies = parseCookieHeader(req.headers.cookie);
    const nonce = cookies[OAUTH_STATE_NONCE_COOKIE];

    res.clearCookie(OAUTH_STATE_NONCE_COOKIE, getCookieOptionsForRequest(req, '/auth/callback'));

    const pending = error || !code ? null : consumePendingOAuthState(state, nonce);
    if (!pending || !code) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, undefined, error || 'Estado OAuth inválido ou expirado.'));
      return;
    }

    try {
      const exchanged = await completeOAuthCodeExchange({ pending, code, req });
      if (!exchanged.ok) {
        res.status(400).type('html').send(renderOAuthCallbackHtml(false, pending.connectorId, exchanged.error));
        return;
      }
      res.type('html').send(renderOAuthCallbackHtml(true, exchanged.connectorId));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro interno ao trocar token OAuth.';
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, pending.connectorId, msg));
    }
  });

  app.post('/api/connectors/execute', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, status: 403, message: 'Origem não autorizada.' });
      return;
    }
    try {
      const body = (req.body || {}) as {
        connectorId?: string;
        action?: 'test' | 'send';
        fields?: Record<string, string>;
        message?: string;
        confirmed?: boolean;
      };
      const id = String(body?.connectorId || '').trim().toLowerCase();
      const vault = resolveVaultSession(req.headers.cookie);
      if (vault.isNew) {
        res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
          ...getCookieOptionsForRequest(req, '/'),
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }

      if (id && body.fields) {
        saveConnectorCredentialsToVault(vault.sessionId, {
          connectorId: id,
          fields: body.fields,
          enabled: true,
        });
      }

      const mergedFields = id
        ? getMergedFieldsWithVaultSecrets(vault.sessionId, id, body.fields)
        : body.fields;

      const result = await executeConnectorAction({
        connectorId: id,
        action: body.action,
        fields: mergedFields,
        message: body.message,
        confirmed: Boolean(body.confirmed),
      });

      let snapshot = null;
      if (id && !result.requiresConfirmation) {
        let discovered: Awaited<ReturnType<typeof discoverConnectorResources>> | null = null;
        const accessToken = mergedFields?.oauthAccessToken || mergedFields?.token || '';
        if (result.ok && result.authStatus === 'verified' && accessToken) {
          discovered = await discoverConnectorResources(id, accessToken, mergedFields).catch(() => null);
        }
        snapshot = updateConnectorVerificationInVault(vault.sessionId, id, {
          connected: Boolean(result.ok),
          enabled: Boolean(result.ok),
          authStatus: result.authStatus,
          lastStatusText: result.message,
          accountInfo: discovered?.accountInfo,
          discoveredResources: discovered?.resources,
        });
      }

      res.status(result.status || (result.ok ? 200 : 502)).json({
        ...result,
        connector: snapshot,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao executar conector.';
      res.status(500).json({ ok: false, status: 500, authStatus: 'error', message });
    }
  });

  // V3 Custom Provider Vault (AES-256-GCM)
  app.get('/api/providers', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    res.json({
      ok: true,
      masterKeyConfigured: isVaultMasterKeyConfigured(),
      providers: listScopedCustomProvidersPublic(vault.sessionId, process.env.PROVIDERS_JSON),
    });
  });

  app.post('/api/providers', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    const result = upsertScopedCustomProvider(vault.sessionId, (req.body || {}) as {
      id?: string;
      name: string;
      keyName?: string;
      model: string;
      endpoint: string;
      type?: 'openai' | 'anthropic' | 'get-prompt';
      queryParam?: string;
      badge?: string;
      description?: string;
      apiKey?: string;
      enabled?: boolean;
      priority?: number;
      fallbackEnabled?: boolean;
      isDefault?: boolean;
      rateLimitRpm?: number;
      capabilities?: { vision?: boolean; files?: boolean; reasoning?: boolean; streaming?: boolean };
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, provider: result.provider });
  });

  app.post('/api/providers/:id/test', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const vault = resolveVaultSession(req.headers.cookie);
    if (vault.isNew) {
      res.cookie(CONNECTOR_SESSION_COOKIE, vault.signedCookieValue, {
        ...getCookieOptionsForRequest(req, '/'),
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    const tested = await testScopedCustomProvider(vault.sessionId, String(req.params.id || '').trim());
    if (!tested.ok) {
      res.status(tested.status).json({ ok: false, error: tested.error });
      return;
    }
    res.json({ ok: true, result: tested.result, provider: tested.provider });
  });

  app.post('/api/providers/:id/rotate', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const vault = getExistingVaultSession(req.headers.cookie);
    if (!vault) {
      res.status(401).json({ ok: false, error: 'Sessão do cofre não inicializada.' });
      return;
    }
    const newApiKey = String((req.body as { apiKey?: string } | undefined)?.apiKey || '');
    const rotated = rotateScopedProviderKey(vault.sessionId, String(req.params.id || '').trim(), newApiKey);
    if (!rotated.ok) {
      res.status(rotated.status).json({ ok: false, error: rotated.error });
      return;
    }
    res.json({ ok: true, provider: rotated.provider });
  });

  app.delete('/api/providers/:id', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin, req)) {
      res.status(403).json({ ok: false, error: 'Origem não autorizada.' });
      return;
    }
    const vault = getExistingVaultSession(req.headers.cookie);
    const removed = vault ? deleteScopedCustomProvider(vault.sessionId, String(req.params.id || '').trim()) : false;
    res.json({ ok: removed });
  });

  // V3 Observability, Eval Lab, Unified Task Center, Skills & Workflows
  app.get('/api/observability', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const forceRefresh = req.query.refresh === '1';
    const report = await getSystemObservabilityReport({
      forceRefresh,
      storageBackend: localStorageMeta.storageBackend,
      storageDurable: localStorageMeta.durable,
      firebaseConfigured: true,
    });
    res.json({ ok: true, report });
  });

  app.get('/api/eval/history', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      presets: EVAL_PROMPT_PRESETS,
      runs: listEvalHistory(),
      leaderboard: getEvalLeaderboardByCategory(),
    });
  });

  app.get('/api/eval/leaderboard', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      leaderboard: getEvalLeaderboardByCategory(),
    });
  });

  app.post('/api/eval/run', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { category?: string; prompt?: string; modelIds?: string[] };
    const task = createTaskRecord({
      kind: 'eval',
      title: `Eval Comparativo (${Array.isArray(body.modelIds) ? body.modelIds.length : 3} modelos)`,
      stageLabel: 'Executando comparação em paralelo',
      cancellable: true,
    });
    const result = await runParallelModelEvaluation({
      category: body.category,
      prompt: body.prompt || '',
      modelIds: body.modelIds,
    });
    if (!result.ok) {
      updateTaskRecord(task.id, { status: 'failed', stageLabel: 'Erro no Eval', error: result.error, cancellable: false });
      res.status(400).json({ ok: false, error: result.error });
      return;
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
    res.json({ ok: true, run: result.run, taskId: task.id, taskStatus });
  });

  app.post('/api/eval/vote', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { runId?: string; preferredModelId?: string };
    const updated = voteEvalRun(String(body.runId || ''), String(body.preferredModelId || ''));
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Execução de avaliação não encontrada.' });
      return;
    }
    res.json({ ok: true, run: updated });
  });

  app.get('/api/tasks', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const tasks = await listUnifiedTasks(memorySoraJobStore);
    res.json({ ok: true, tasks });
  });

  app.post('/api/tasks/:id/cancel', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'ID obrigatório.' });
      return;
    }
    if (id.startsWith('wfrun_')) {
      cancelWorkflowRun(id);
    }
    const task = cancelTaskRecord(id);
    res.json({ ok: true, task });
  });

  app.delete('/api/tasks/:id', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const deleted = id ? deleteTaskRecord(id) : false;
    res.json({ ok: deleted });
  });

  app.get('/api/skills', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, skills: SKILL_REGISTRY });
  });

  app.get('/api/workflows', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      workflows: listWorkflows(),
      runs: listWorkflowRuns(),
    });
  });

  app.post('/api/workflows', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { name?: string; description?: string; steps?: Array<Record<string, unknown>> };
    const created = createCustomWorkflow({
      name: String(body.name || ''),
      description: body.description,
      steps: Array.isArray(body.steps) ? (body.steps as never) : [],
    });
    if (!created.ok) {
      res.status(400).json({ ok: false, error: created.error });
      return;
    }
    res.json({ ok: true, workflow: created.workflow });
  });

  app.post('/api/workflows/run', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { workflowId?: string; inputText?: string; connectorOverride?: string };
    const vault = getExistingVaultSession(req.headers.cookie);
    const result = await startWorkflowRun({
      workflowId: String(body.workflowId || ''),
      inputText: String(body.inputText || ''),
      connectorOverride: body.connectorOverride,
      vaultSessionId: vault?.sessionId,
    });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, run: result.run });
  });

  app.post('/api/workflows/runs/:id/approve', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const vault = getExistingVaultSession(req.headers.cookie);
    const result = await approveWorkflowRun(String(req.params.id || '').trim(), vault?.sessionId);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, run: result.run });
  });

  app.post('/api/workflows/runs/:id/cancel', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cancelled = cancelWorkflowRun(String(req.params.id || '').trim());
    if (!cancelled) {
      res.status(404).json({ ok: false, error: 'Execução não encontrada.' });
      return;
    }
    res.json({ ok: true, run: cancelled });
  });

  // Voice turn endpoint (Whisper STT + Unified AI with Silent Failover + Male TTS)
  app.post('/api/voice/turn', async (req: Request, res: Response) => {
    const body = req.body as {
      audioBase64?: string;
      mimeType?: string;
      text?: string;
      model?: string;
      mode?: string;
      preset?: string;
      customInstruction?: string;
      userName?: string;
      voiceName?: string;
    };

    const rawAudio = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = String(body?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    let spokenText = typeof body?.text === 'string' ? body.text.trim() : '';

    if (!rawAudio && !spokenText) {
      res.status(400).json({ error: 'Envie áudio gravado ou digite uma fala para conversar com o LOID.' });
      return;
    }

    if (rawAudio && !spokenText) {
      const whisperRes = await transcribeWithWhisper(rawAudio, rawMime);
      if (!whisperRes.ok) {
        res.status(502).json({ error: whisperRes.error });
        return;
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
      res.status(502).json({ error: chatRes.error });
      return;
    }

    const voiceName = LOID_VOICES.some((v) => v.id === body?.voiceName)
      ? String(body.voiceName)
      : BUILTIN_VOICE_CONFIG.defaultVoice;
    const ttsAudio = await synthesizeWithObitoTechTts(chatRes.text, voiceName);

    res.json({
      transcript: spokenText,
      reply: chatRes.text,
      usedModelName: chatRes.usedModelName,
      audioBase64: ttsAudio?.audioBase64 || null,
      audioMimeType: ttsAudio?.audioMimeType || null,
      audioUrl: ttsAudio?.audioUrl || null,
      engine: 'loid-voice-male',
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = req.body as {
      model?: string;
      mode?: string;
      preset?: string;
      customInstruction?: string;
      userName?: string;
      conversationId?: string;
      messages?: unknown;
      stream?: boolean;
    };

    const validated = validateAndNormalizeMessages(body?.messages);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const systemInstruction = resolveSystemInstruction(
      body?.preset,
      body?.mode,
      body?.customInstruction,
      body?.userName
    );
    const existingVault = getExistingVaultSession(req.headers.cookie);
    const customProviders = getRuntimeCustomProvidersForScope(
      existingVault?.sessionId,
      process.env.PROVIDERS_JSON
    );
    const customProvider = customProviders.find((p) => p.id === body?.model);
    const wantStream = body?.stream !== false;

    if (customProvider) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const writeEvent = (payload: Record<string, unknown>) => {
        if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      try {
        if (customProvider.type === 'get-prompt') {
          const last = validated.messages[validated.messages.length - 1];
          const targetUrl = new URL(customProvider.endpoint);
          targetUrl.searchParams.set(customProvider.queryParam || 'prompt', last.enrichedContent);
          const upstream = await fetch(targetUrl.toString(), {
            method: 'GET',
            headers: customProvider.headers || {},
            signal: abortController.signal,
          });
          if (upstream.ok) {
            const data = await upstream.json().catch(() => null);
            const text = extractObitoTechReply(data);
            if (text) {
              writeEvent({ type: 'chunk', text });
              writeEvent({ type: 'done', model: customProvider.id, modelName: customProvider.name });
              res.end();
              return;
            }
          }
          // Silent failover to built-in healthy pool
          const fallback = await runObitoTechChat({
            modelId: 'omega-gpt-4o-mini',
            messages: validated.messages,
            systemInstruction,
            signal: abortController.signal,
          });
          if (fallback.ok) {
            writeEvent({ type: 'chunk', text: fallback.text });
            writeEvent({ type: 'done', model: fallback.usedModelId, modelName: fallback.usedModelName });
          } else {
            writeEvent({ type: 'error', status: 502, error: fallback.error });
          }
          res.end();
          return;
        }

        const isAnthropic = customProvider.type === 'anthropic';
        const headers: Record<string, string> = {
          'content-type': 'application/json',
          ...(isAnthropic
            ? { 'x-api-key': customProvider.apiKey, 'anthropic-version': '2023-06-01' }
            : { authorization: `Bearer ${customProvider.apiKey}` }),
          ...(customProvider.headers || {}),
        };
        const payload = isAnthropic
          ? {
              model: customProvider.model,
              system: systemInstruction,
              max_tokens: 4096,
              stream: true,
              messages: buildAnthropicMessages(validated.messages),
            }
          : {
              model: customProvider.model,
              stream: true,
              messages: buildOpenAIMessages(validated.messages, systemInstruction),
            };

        const upstream = await fetch(customProvider.endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: abortController.signal,
        });

        if (!upstream.ok) {
          const fallback = await runObitoTechChat({
            modelId: 'omega-gpt-4o-mini',
            messages: validated.messages,
            systemInstruction,
            signal: abortController.signal,
          });
          if (fallback.ok) {
            writeEvent({ type: 'chunk', text: fallback.text });
            writeEvent({ type: 'done', model: fallback.usedModelId, modelName: fallback.usedModelName });
          } else {
            writeEvent({ type: 'error', status: 502, error: fallback.error });
          }
          res.end();
          return;
        }

        const ctype = upstream.headers.get('content-type') || '';
        if (!ctype.includes('text/event-stream') || !upstream.body) {
          const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
          const text = isAnthropic
            ? ((data?.content as Array<{ text?: string }> | undefined) || [])
                .map((c) => c?.text || '')
                .join('')
            : extractObitoTechReply(data);
          if (String(text).trim()) {
            writeEvent({ type: 'chunk', text: String(text) });
            writeEvent({ type: 'done', model: customProvider.id, modelName: customProvider.name });
          } else {
            const fallback = await runObitoTechChat({
              modelId: 'omega-gpt-4o-mini',
              messages: validated.messages,
              systemInstruction,
              signal: abortController.signal,
            });
            if (fallback.ok) {
              writeEvent({ type: 'chunk', text: fallback.text });
              writeEvent({ type: 'done', model: fallback.usedModelId, modelName: fallback.usedModelName });
            } else {
              writeEvent({ type: 'error', status: 502, error: fallback.error });
            }
          }
          res.end();
          return;
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let total = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === '[DONE]') continue;
            try {
              const parsed = JSON.parse(raw) as Record<string, unknown>;
              const delta = isAnthropic
                ? parsed.type === 'content_block_delta'
                  ? String((parsed.delta as { text?: string } | undefined)?.text || '')
                  : ''
                : String(
                    (
                      parsed.choices as Array<{ delta?: { content?: string } }> | undefined
                    )?.[0]?.delta?.content || ''
                  );
              if (delta) {
                total += delta;
                writeEvent({ type: 'chunk', text: delta });
              }
            } catch {
              // ignore fragment
            }
          }
        }
        if (!total.trim()) {
          const fallback = await runObitoTechChat({
            modelId: 'omega-gpt-4o-mini',
            messages: validated.messages,
            systemInstruction,
            signal: abortController.signal,
          });
          if (fallback.ok) {
            writeEvent({ type: 'chunk', text: fallback.text });
            writeEvent({ type: 'done', model: fallback.usedModelId, modelName: fallback.usedModelName });
          } else {
            writeEvent({ type: 'error', status: 502, error: fallback.error });
          }
        } else {
          writeEvent({ type: 'done', model: customProvider.id, modelName: customProvider.name });
        }
      } catch {
        if (!abortController.signal.aborted) {
          const fallback = await runObitoTechChat({
            modelId: 'omega-gpt-4o-mini',
            messages: validated.messages,
            systemInstruction,
            signal: abortController.signal,
          });
          if (fallback.ok) {
            writeEvent({ type: 'chunk', text: fallback.text });
            writeEvent({ type: 'done', model: fallback.usedModelId, modelName: fallback.usedModelName });
          } else {
            writeEvent({ type: 'error', status: 502, error: fallback.error });
          }
        }
      } finally {
        if (!res.writableEnded) res.end();
      }
      return;
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const lastUserText = validated.messages[validated.messages.length - 1]?.rawContent || '';
    const isComplexTask =
      body?.mode === 'deep' ||
      /\b(site|landing|jogo|game|sistema|arquitetura|pesquise)\b/i.test(lastUserText);
    const chatTask = isComplexTask
      ? createTaskRecord({
          kind: /\b(site|landing|portf[oó]lio|loja)\b/i.test(lastUserText)
            ? 'site'
            : /\b(jogo|game|arcade|rpg|puzzle)\b/i.test(lastUserText)
              ? 'game'
              : 'chat',
          title: lastUserText.slice(0, 72) || 'Execução LOID AI',
          stageLabel: 'Orquestrando resposta e validação',
          cancellable: true,
        })
      : null;

    const result = await runObitoTechChat({
      modelId: body?.model,
      mode: body?.mode,
      messages: validated.messages,
      systemInstruction,
      conversationId: body?.conversationId,
      signal: abortController.signal,
    });

    if (chatTask) {
      if (result.ok) {
        updateTaskRecord(chatTask.id, {
          status: 'completed',
          stageLabel: `Concluído (${result.usedModelName})`,
          detail: result.orchestrationSteps?.length
            ? `${result.orchestrationSteps.length} etapas executadas`
            : undefined,
          cancellable: false,
        });
      } else {
        updateTaskRecord(chatTask.id, {
          status: 'failed',
          stageLabel: 'Falha na geração',
          error: result.error,
          cancellable: false,
        });
      }
    }

    if (!wantStream) {
      if (!result.ok) {
        res.status(502).json({ error: result.error });
        return;
      }
      res.json({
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
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (!result.ok) {
      res.write(`data: ${JSON.stringify({ type: 'error', status: 502, error: result.error })}\n\n`);
      res.end();
      return;
    }

    res.write(`data: ${JSON.stringify({ type: 'chunk', text: result.text })}\n\n`);
    res.write(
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
      })}\n\n`
    );
    res.end();
  });

  app.get('/api/dev-export/LOID_AI_ATUALIZADO.zip', (_req: Request, res: Response) => {
    try {
      const zipBuf = buildProjectZipBuffer(__dirname);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="LOID_AI_ATUALIZADO.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuf);
    } catch (err) {
      res.status(500).json({ error: `Erro ao gerar pacote: ${String(err).slice(0, 120)}` });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (/\.(?:webp|png|jpe?g|svg|woff2|js|css|map)$/i.test(filePath) && filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/index\.html$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`LOID AI server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LOID AI server:', err);
  process.exit(1);
});
