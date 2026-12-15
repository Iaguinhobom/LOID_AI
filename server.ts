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
  const app = express();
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

  app.get('/api/models', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      models: getAllAvailableModels(process.env.PROVIDERS_JSON),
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

  app.post('/api/connectors/execute', async (req: Request, res: Response) => {
    try {
      const result = await executeConnectorAction(req.body || {});
      res.status(result.status || (result.ok ? 200 : 502)).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao executar conector.';
      res.status(500).json({ ok: false, status: 500, message });
    }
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
      modelId: body?.model || 'omega-gpt-4o-mini',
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
    const customProviders = parseCustomProviders(process.env.PROVIDERS_JSON);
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

    const result = await runObitoTechChat({
      modelId: body?.model,
      messages: validated.messages,
      systemInstruction,
      signal: abortController.signal,
    });

    if (!wantStream) {
      if (!result.ok) {
        res.status(502).json({ error: result.error });
        return;
      }
      res.json({
        id: crypto.randomUUID(),
        model: result.usedModelId,
        modelName: result.usedModelName,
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
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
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
