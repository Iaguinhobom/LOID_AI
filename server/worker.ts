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
  executeObitoTechCatalogEndpoint,
  extractObitoTechReply,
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
} from './aiService';
import {
  deleteMemorySite,
  extractSiteSlugFromPath,
  extractSiteTitleFromHtml,
  getMemorySite,
  listMemorySites,
  prepareHostedSiteHtml,
  renderSiteNotFoundHtml,
  sanitizeSiteSlug,
  saveMemorySite,
  toHostedSiteSummary,
  type HostedSiteRecord,
  type HostedSiteSummary,
} from './siteHosting';

interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

interface WorkerEnv {
  ASSETS: AssetsFetcher;
  PROVIDERS_JSON?: string;
  LOID_SITES_KV?: KvNamespaceLike;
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/health' && request.method === 'GET') {
      const customProviders = parseCustomProviders(env.PROVIDERS_JSON);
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
      });
    }

    if (pathname === '/api/models' && request.method === 'GET') {
      return jsonResponse({
        models: getAllAvailableModels(env.PROVIDERS_JSON),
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

const WORKER_CACHE_ORIGIN = 'https://loid-sites.internal';
const WORKER_SITES_INDEX_KEY = '__index__';

function getWorkerEdgeCache(): Cache | null {
  try {
    const cacheStorage = caches as unknown as { default?: Cache };
    return cacheStorage?.default ?? null;
  } catch {
    return null;
  }
}

async function readWorkerSiteIndex(env: WorkerEnv): Promise<HostedSiteSummary[]> {
  const bySlug = new Map<string, HostedSiteSummary>();
  for (const s of listMemorySites()) {
    bySlug.set(s.slug, toHostedSiteSummary(s));
  }

  try {
    const rawKv = env.LOID_SITES_KV ? await env.LOID_SITES_KV.get(WORKER_SITES_INDEX_KEY) : null;
    if (rawKv) {
      const parsed = JSON.parse(rawKv) as HostedSiteSummary[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.slug && (!bySlug.has(item.slug) || (item.updatedAt || 0) > (bySlug.get(item.slug)?.updatedAt || 0))) {
            bySlug.set(item.slug, item);
          }
        }
      }
    }
  } catch {
    // ignore kv read issues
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
              bySlug.set(item.slug, item);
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
  saveMemorySite(record);
  const serialized = JSON.stringify(record);

  if (env.LOID_SITES_KV) {
    await env.LOID_SITES_KV.put(`site:${record.slug}`, serialized).catch(() => null);
  }
  const cache = getWorkerEdgeCache();
  if (cache) {
    await cache
      .put(
        new Request(`${WORKER_CACHE_ORIGIN}/site/${record.slug}`),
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
    toHostedSiteSummary(record),
    ...current.filter((item) => item.slug !== record.slug),
  ].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  await writeWorkerSiteIndex(env, next);
  return record;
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
          saveMemorySite(parsed);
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
      const matched = await cache.match(new Request(`${WORKER_CACHE_ORIGIN}/site/${slug}`));
      if (matched) {
        const parsed = (await matched.json().catch(() => null)) as HostedSiteRecord | null;
        if (parsed?.slug && typeof parsed.html === 'string') {
          saveMemorySite(parsed);
          return parsed;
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
  const memDeleted = deleteMemorySite(slug);
  let persistedDeleted = memDeleted;

  if (env.LOID_SITES_KV) {
    await env.LOID_SITES_KV.delete(`site:${slug}`).catch(() => null);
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

    if (pathname === '/api/sites' && request.method === 'GET') {
      const sites = await readWorkerSiteIndex(env);
      return jsonResponse({ sites });
    }

    if (pathname.startsWith('/api/sites/') && request.method === 'GET') {
      const slug = sanitizeSiteSlug(pathname.slice('/api/sites/'.length), '');
      const site = slug ? await getWorkerSite(env, slug) : null;
      if (!site) {
        return jsonResponse({ ok: false, error: 'Site não encontrado.' }, 404);
      }
      return jsonResponse({ ok: true, site: { ...site, url: `/s/${site.slug}` } });
    }

    if (pathname === '/api/sites' && request.method === 'POST') {
      const body = await readJsonBody<{ slug?: string; title?: string; html?: string }>(request);
      const rawHtml = typeof body?.html === 'string' ? body.html.trim() : '';
      if (!rawHtml || rawHtml.length > 2 * 1024 * 1024) {
        return jsonResponse({ error: 'Código HTML inválido ou acima de 2 MB.' }, 400);
      }
      const inferredTitle =
        (typeof body?.title === 'string' && body.title.trim()) ||
        extractSiteTitleFromHtml(rawHtml, 'Site LOID AI');
      const slug = sanitizeSiteSlug(
        typeof body?.slug === 'string' && body.slug.trim() ? body.slug : inferredTitle,
        `site-${Date.now().toString(36)}`
      );
      const now = Date.now();
      const existing = await getWorkerSite(env, slug);
      const saved = await saveWorkerSite(env, {
        slug,
        title: inferredTitle,
        html: prepareHostedSiteHtml(rawHtml, inferredTitle),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      return jsonResponse({
        ok: true,
        site: {
          ...toHostedSiteSummary(saved),
        },
      });
    }

    if (pathname.startsWith('/api/sites/') && request.method === 'DELETE') {
      const slug = pathname.slice('/api/sites/'.length);
      return jsonResponse({ ok: await deleteWorkerSite(env, slug) });
    }

    if ((pathname.startsWith('/s/') || pathname === '/s') && request.method === 'GET') {
      const slug = extractSiteSlugFromPath(pathname) || 'meu-site';
      const site = await getWorkerSite(env, slug);
      if (!site) {
        return new Response(renderSiteNotFoundHtml(slug), {
          status: 404,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
      return new Response(site.html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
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
        messages: validated.messages,
        systemInstruction,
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

    return env.ASSETS.fetch(request);
  },
};
