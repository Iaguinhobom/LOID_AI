import {
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  OBITOTECH_BASE_URL,
  OMEGATECH_BASE_URL,
  UNIFIED_CATALOG_ITEMS,
  UNIFIED_CATEGORY_LABELS,
} from './apisConfig';
import {
  SYSTEM_PRESETS,
  buildAnthropicMessages,
  buildOpenAIMessages,
  executeObitoTechCatalogEndpoint,
  extractObitoTechReply,
  getAllAvailableModels,
  parseCustomProviders,
  resolveSystemInstruction,
  runObitoTechChat,
  synthesizeWithObitoTechTts,
  transcribeWithWhisper,
  validateAndNormalizeMessages,
} from './aiService';

interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsFetcher;
  PROVIDERS_JSON?: string;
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

function isAllowedProxyTarget(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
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
        engine: 'omegatech-obitotech-unified',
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
        builtin: BUILTIN_VOICE_CONFIG,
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
      if (!target || !isAllowedProxyTarget(target)) {
        return jsonResponse({ error: 'URL de mídia inválida.' }, 400);
      }

      const wantDownload =
        url.searchParams.get('download') === '1' || url.searchParams.get('download') === 'true';
      const rawFilename = (url.searchParams.get('filename') || 'loid-media').trim();
      const safeFilename =
        rawFilename.replace(/[^a-zA-Z0-9À-ÿ._ -]+/g, '_').slice(0, 80) || 'loid-media';

      try {
        const forwardHeaders: Record<string, string> = {};
        const range = request.headers.get('range');
        if (range) forwardHeaders.Range = range;

        const upstream = await fetch(target, {
          headers: forwardHeaders,
          signal: AbortSignal.timeout(45000),
        });

        if (!upstream.ok && upstream.status !== 206) {
          return jsonResponse({ error: `Falha ao obter mídia (${upstream.status}).` }, upstream.status);
        }

        const headers = new Headers();
        headers.set('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
        headers.set('Cache-Control', 'public, max-age=1800');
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

    if (
      (pathname === '/api/catalog' || pathname === '/api/obitotech/catalog') &&
      request.method === 'GET'
    ) {
      return jsonResponse({
        baseUrl: OMEGATECH_BASE_URL,
        gateways: {
          omegatech: OMEGATECH_BASE_URL,
          obitotech: OBITOTECH_BASE_URL,
        },
        categories: UNIFIED_CATEGORY_LABELS,
        endpoints: UNIFIED_CATALOG_ITEMS,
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
        source?: 'obitotech' | 'omegatech';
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
            const data = await upstream.json().catch(() => null);
            replyText = extractObitoTechReply(data);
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
            const data = (await upstream.json().catch(() => null)) as {
              content?: Array<{ text?: string }>;
            } | null;
            replyText =
              data?.content?.map((c) => c?.text || '').join('') || extractObitoTechReply(data);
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
            const data = await upstream.json().catch(() => null);
            replyText = extractObitoTechReply(data);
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
