import 'dotenv/config';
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
  OBITOTECH_BASE_URL,
  OMEGATECH_BASE_URL,
  UNIFIED_CATALOG_ITEMS,
  UNIFIED_CATEGORY_LABELS,
} from './server/apisConfig';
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
} from './server/aiService';
import { buildProjectZipBuffer } from './server/devZipExporter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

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

async function startServer() {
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
      engine: 'omegatech-obitotech-unified',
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
      builtin: BUILTIN_VOICE_CONFIG,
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

  // Safe streaming proxy for generated audio/video/YouTube MP3 downloads
  app.get('/api/media/proxy', async (req: Request, res: Response) => {
    const target = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!target || !isAllowedProxyTarget(target)) {
      res.status(400).json({ error: 'URL de mídia inválida.' });
      return;
    }

    const wantDownload = req.query.download === '1' || req.query.download === 'true';
    const rawFilename =
      typeof req.query.filename === 'string' ? req.query.filename.trim() : 'loid-media';
    const safeFilename =
      rawFilename.replace(/[^a-zA-Z0-9À-ÿ._ -]+/g, '_').slice(0, 80) || 'loid-media';

    try {
      const forwardHeaders: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        forwardHeaders.Range = req.headers.range;
      }

      const upstream = await fetch(target, {
        headers: forwardHeaders,
        signal: AbortSignal.timeout(45000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        if (wantDownload) {
          res.redirect(target);
          return;
        }
        res.status(upstream.status).json({ error: `Falha ao obter mídia (${upstream.status}).` });
        return;
      }

      let ct = upstream.headers.get('content-type') || 'application/octet-stream';
      if (wantDownload) {
        if (/\.mp4(\?|$)/i.test(target) || safeFilename.endsWith('.mp4')) {
          ct = 'video/mp4';
        } else if (/\.mp3(\?|$)/i.test(target) || safeFilename.endsWith('.mp3')) {
          ct = 'audio/mpeg';
        }
      }
      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      const acceptRanges = upstream.headers.get('accept-ranges');

      res.status(upstream.status);
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=1800');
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
        if (wantDownload) {
          res.redirect(target);
          return;
        }
        res.status(502).json({ error: `Falha ao transferir mídia: ${String(err).slice(0, 140)}` });
      }
    }
  });

  const handleCatalog = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      baseUrl: OMEGATECH_BASE_URL,
      gateways: {
        omegatech: OMEGATECH_BASE_URL,
        obitotech: OBITOTECH_BASE_URL,
      },
      categories: UNIFIED_CATEGORY_LABELS,
      endpoints: UNIFIED_CATALOG_ITEMS,
    });
  };

  app.get('/api/catalog', handleCatalog);
  app.get('/api/obitotech/catalog', handleCatalog);

  const handleApiRun = async (req: Request, res: Response) => {
    const body = req.body as {
      path?: string;
      method?: string;
      params?: Record<string, string>;
      source?: 'obitotech' | 'omegatech';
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

  if (!isProd) {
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
