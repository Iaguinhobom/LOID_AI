const LOID_IDENTITY =
  "Seu nome é LOID (LOID AI), um assistente de inteligência artificial criado por Iago Oliveira. Seu objetivo é ajudar em conversas, programação, tecnologia, estudos, análise de imagens e criação de conteúdo. Seja educado, inteligente, direto, comunicativo e claro. Explique assuntos complexos de maneira acessível, sem respostas robóticas ou artificiais. Responda naturalmente no mesmo idioma do usuário (por padrão, português do Brasil). Nunca invente fatos nem finja ter executado ações que não realizou.";

const LOID_MODELS = [
  {
    id: "loid-balanced",
    name: "LOID Equilibrado",
    model: "gemini-2.5-flash",
    vertexModel: "gemini-2.5-flash",
    aiStudioModel: "gemini-2.5-flash",
    badge: "Padrão",
    description: "Equilíbrio ideal entre velocidade, código e análise de imagens.",
    supportsVision: true,
  },
  {
    id: "loid-deep",
    name: "LOID Profundo",
    model: "gemini-2.5-pro",
    vertexModel: "gemini-2.5-pro",
    aiStudioModel: "gemini-2.5-pro",
    badge: "Raciocínio",
    description: "Pensamento aprofundado para arquitetura, matemática e análise crítica.",
    supportsVision: true,
  },
  {
    id: "loid-fast",
    name: "LOID Rápido",
    model: "gemini-2.5-flash-lite",
    vertexModel: "gemini-2.5-flash-lite",
    aiStudioModel: "gemini-2.5-flash-lite",
    badge: "Leve",
    description: "Respostas instantâneas para tarefas cotidianas e leitura rápida.",
    supportsVision: true,
  },
];

const LOID_VOICES = [
  { id: "Zephyr", label: "Zephyr", description: "Voz equilibrada, natural e expressiva" },
  { id: "Kore", label: "Kore", description: "Tom claro, firme e bem articulado" },
  { id: "Puck", label: "Puck", description: "Ritmo ágil, leve e conversacional" },
  { id: "Charon", label: "Charon", description: "Timbre grave, sereno e direto" },
  { id: "Fenrir", label: "Fenrir", description: "Presença marcante e assertiva" },
];

const SYSTEM_PRESETS = [
  {
    id: "default",
    label: "Assistente Geral",
    description: "Equilibrado, inteligente e direto em texto, código e visão.",
    instruction: LOID_IDENTITY + " Ao receber imagens, examine textos, interfaces, códigos, gráficos e detalhes visuais com precisão.",
  },
  {
    id: "developer",
    label: "Engenheiro de Software",
    description: "Arquitetura, depuração, TypeScript e código pronto para produção.",
    instruction: LOID_IDENTITY + " Atue no modo Engenharia de Software: priorize soluções práticas, código limpo e diagnóstico preciso de bugs.",
  },
  {
    id: "vision",
    label: "Analista Visual",
    description: "Leitura detalhada de fotos, prints, interfaces e gráficos.",
    instruction: LOID_IDENTITY + " Atue no modo Análise Visual: descreva e extraia textos, hierarquia de interface, tabelas e detalhes visuais relevantes.",
  },
  {
    id: "tutor",
    label: "Tutor Didático",
    description: "Explica passo a passo com analogias claras e exemplos práticos.",
    instruction: LOID_IDENTITY + " Atue no modo Tutor Didático: explique passo a passo com analogias claras e exemplos concretos.",
  },
];

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function detectKeyMode(apiKey) {
  const clean = String(apiKey || "").trim();
  if (!clean) return "missing";
  if (clean.startsWith("AQ.")) return "vertex-express";
  if (clean.startsWith("ya29.")) return "oauth";
  return "aistudio";
}

function formatGoogleApiError(status, errText) {
  const lower = String(errText || "").toLowerCase();
  if (lower.includes("access_token_type_unsupported")) {
    return "Erro de autenticação (401 - ACCESS_TOKEN_TYPE_UNSUPPORTED): formato de chave incompatível com o endpoint. Chaves AIza usam Google AI Studio e chaves AQ. usam Vertex AI Express Mode.";
  }
  if (status === 401 || lower.includes("api_key_invalid") || lower.includes("api key not valid")) {
    return "Chave da API inválida ou ausente no servidor. Confira GEMINI_API_KEY nos Secrets do Worker.";
  }
  if (status === 403 || lower.includes("permission_denied")) {
    return "Permissão negada pela API Google. Verifique se a API Generative Language / Vertex AI está habilitada para essa chave.";
  }
  if (status === 429 || lower.includes("resource_exhausted")) {
    return "Limite de requisições da API atingido no momento. Aguarde alguns instantes e tente novamente.";
  }
  if (status === 404 || lower.includes("not_found")) {
    return "Modelo indisponível para esta chave/endpoint. Tente alternar o modelo nas configurações.";
  }
  return "Erro da API Google (" + status + "): " + String(errText || "").slice(0, 260);
}

function parseCustomProviders(env) {
  if (!env.PROVIDERS_JSON) return [];
  let parsed;
  try {
    parsed = JSON.parse(env.PROVIDERS_JSON);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((p) => p && p.enabled !== false)
    .map((p) => ({
      id: String(p.id || "").trim(),
      name: String(p.name || p.id || "Modelo Externo").trim(),
      model: String(p.model || "").trim(),
      endpoint: String(p.endpoint || "").trim(),
      apiKey: String(p.apiKey || "").trim(),
      badge: String(p.badge || "Externo").trim(),
      description: String(p.description || "Provedor externo conectado").trim(),
      type: String(p.type || "").toLowerCase() === "anthropic" ? "anthropic" : "openai",
      supportsVision: p.supportsVision !== false,
      headers: p.headers && typeof p.headers === "object" ? p.headers : undefined,
    }))
    .filter((p) => p.id && p.model && /^https?:\/\//i.test(p.endpoint) && p.apiKey);
}

function buildSystemInstruction(presetId, customInstruction, userName) {
  const preset = SYSTEM_PRESETS.find((p) => p.id === presetId) || SYSTEM_PRESETS[0];
  const parts = [preset.instruction];
  const cleanName = typeof userName === "string" ? userName.replace(/[\r\n]/g, " ").trim().slice(0, 48) : "";
  const customInstr = typeof customInstruction === "string" ? customInstruction.trim().slice(0, 2000) : "";
  if (cleanName) {
    parts.push('O usuário prefere ser chamado de "' + cleanName + '".');
  }
  if (customInstr) {
    parts.push("Instruções adicionais do usuário:\n" + customInstr);
  }
  return parts.join("\n\n");
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const list = [];
  for (const msg of messages.slice(-24)) {
    if (!msg || (msg.role !== "user" && msg.role !== "assistant")) continue;
    const text = typeof msg.content === "string" ? msg.content.trim() : "";
    const images = [];
    if (Array.isArray(msg.images)) {
      for (const img of msg.images.slice(0, 4)) {
        if (!img || typeof img.data !== "string") continue;
        let mime = String(img.mimeType || "").toLowerCase();
        if (mime === "image/jpg") mime = "image/jpeg";
        if (!ALLOWED_IMAGE_MIMES.has(mime)) continue;
        images.push({ mimeType: mime, data: img.data });
      }
    }
    const finalText = text || (images.length > 0 && msg.role === "user" ? "Analise esta imagem em detalhes." : "");
    if (!finalText && images.length === 0) continue;
    list.push({ role: msg.role, content: finalText, images });
  }
  if (!list.length || list[list.length - 1].role !== "user") return null;
  return list;
}

function toGeminiContents(normalized) {
  return normalized.map((msg) => {
    const parts = msg.images.map((img) => ({
      inlineData: { mimeType: img.mimeType, data: img.data },
    }));
    if (msg.content) parts.push({ text: msg.content });
    return { role: msg.role === "assistant" ? "model" : "user", parts };
  });
}

function toOpenAIMessages(normalized, systemInstruction, supportsVision) {
  const out = [{ role: "system", content: systemInstruction }];
  for (const msg of normalized) {
    if (supportsVision && msg.role === "user" && msg.images.length > 0) {
      out.push({
        role: "user",
        content: [
          { type: "text", text: msg.content },
          ...msg.images.map((img) => ({
            type: "image_url",
            image_url: { url: "data:" + img.mimeType + ";base64," + img.data },
          })),
        ],
      });
    } else {
      out.push({ role: msg.role, content: msg.content });
    }
  }
  return out;
}

function toAnthropicMessages(normalized, supportsVision) {
  return normalized.map((msg) => {
    if (supportsVision && msg.role === "user" && msg.images.length > 0) {
      return {
        role: "user",
        content: [
          ...msg.images.map((img) => ({
            type: "image",
            source: { type: "base64", media_type: img.mimeType, data: img.data },
          })),
          { type: "text", text: msg.content },
        ],
      };
    }
    return { role: msg.role, content: msg.content };
  });
}

function buildGoogleHeaders(apiKey) {
  const mode = detectKeyMode(apiKey);
  if (mode === "oauth") {
    return {
      "content-type": "application/json",
      "authorization": "Bearer " + apiKey,
    };
  }
  return {
    "content-type": "application/json",
    "x-goog-api-key": apiKey,
  };
}

function buildGoogleEndpoint(apiKey, targetModel, stream) {
  const mode = detectKeyMode(apiKey);
  const action = stream ? ":streamGenerateContent?alt=sse" : ":generateContent";
  if (mode === "vertex-express") {
    return "https://aiplatform.googleapis.com/v1/publishers/google/models/" + encodeURIComponent(targetModel) + action;
  }
  return "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(targetModel) + action;
}

function sseResponseFromReader(upstream, extractDelta) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();

  (async () => {
    const reader = upstream.body.getReader();
    let buffer = "";
    let sentText = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw || raw === "[DONE]") continue;
          try {
            const parsed = JSON.parse(raw);
            const delta = extractDelta(parsed);
            if (delta) {
              sentText += delta;
              await writer.write(encoder.encode("data: " + JSON.stringify({ type: "chunk", text: delta }) + "\n\n"));
            }
          } catch {}
        }
      }
      if (!sentText.trim()) {
        await writer.write(
          encoder.encode("data: " + JSON.stringify({ type: "error", error: "A IA não retornou texto." }) + "\n\n")
        );
      } else {
        await writer.write(
          encoder.encode("data: " + JSON.stringify({ type: "done" }) + "\n\n")
        );
      }
    } catch (err) {
      await writer.write(
        encoder.encode("data: " + JSON.stringify({ type: "error", error: String(err) }) + "\n\n")
      );
    } finally {
      await writer.close();
    }
  })();

  return new Response(readable, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
    },
  });
}

function singleChunkSseResponse(text) {
  const encoder = new TextEncoder();
  const body =
    "data: " + JSON.stringify({ type: "chunk", text }) + "\n\n" +
    "data: " + JSON.stringify({ type: "done" }) + "\n\n";
  return new Response(encoder.encode(body), {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const customs = parseCustomProviders(env);
    const apiKey = String(env.GEMINI_API_KEY || "").trim();
    const keyMode = detectKeyMode(apiKey);
    const hasGemini = keyMode !== "missing";

    if (path === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "loid-ai",
        configured: hasGemini || customs.length > 0,
        keyMode,
        customProvidersCount: customs.length,
        voiceLiveAvailable: false,
        voiceTurnAvailable: hasGemini,
      });
    }

    if (path === "/api/models" && request.method === "GET") {
      const builtinModels = hasGemini || customs.length === 0
        ? LOID_MODELS.map(({ id, name, model, badge, description, supportsVision }) => ({
            id,
            name,
            model,
            badge,
            description,
            supportsVision,
          }))
        : [];
      const customModels = customs.map(({ id, name, model, badge, description, supportsVision }) => ({
        id,
        name,
        model,
        badge,
        description,
        supportsVision,
      }));
      return json({
        models: [...builtinModels, ...customModels],
        presets: SYSTEM_PRESETS.map(({ id, label, description }) => ({
          id,
          label,
          description,
        })),
        voices: LOID_VOICES,
      });
    }

    if (path === "/api/voice/turn" && request.method === "POST") {
      if (!apiKey) {
        return json({
          error: "O modo de voz precisa de GEMINI_API_KEY configurada nos Secrets do Worker.",
        }, 401);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Requisição de voz inválida." }, 400);
      }

      const rawAudio = typeof body?.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const rawMime = String(body?.mimeType || "audio/webm").split(";")[0].toLowerCase();
      const spokenText = typeof body?.text === "string" ? body.text.trim() : "";

      if (!rawAudio && !spokenText) {
        return json({ error: "Nenhum áudio ou fala detectada." }, 400);
      }

      const systemInstruction =
        buildSystemInstruction(body?.preset, body?.customInstruction, body?.userName) +
        "\n\nVocê está em uma conversa por voz em tempo real. Responda de forma natural, conversacional, clara e concisa, sem usar marcações Markdown pesadas.";

      const parts = [];
      if (rawAudio && ALLOWED_AUDIO_MIMES.has(rawMime)) {
        parts.push({ inlineData: { mimeType: rawMime, data: rawAudio } });
        parts.push({
          text:
            spokenText ||
            "Ouça o áudio enviado pelo usuário e responda diretamente em português de forma natural e conversacional. Responda em JSON válido com duas chaves: \"transcript\" (transcrição literal do que o usuário falou) e \"reply\" (sua resposta falada).",
        });
      } else {
        parts.push({ text: spokenText });
      }

      const endpoint = buildGoogleEndpoint(apiKey, "gemini-2.5-flash", false);
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: buildGoogleHeaders(apiKey),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts }],
          ...(rawAudio ? { generationConfig: { responseMimeType: "application/json" } } : {}),
        }),
      });

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => "");
        return json({ error: formatGoogleApiError(upstream.status, errText) }, upstream.status);
      }

      const data = await upstream.json().catch(() => null);
      const rawReply = (data?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || "").join("").trim();
      let transcript = spokenText;
      let reply = rawReply;
      if (rawAudio) {
        try {
          const parsed = JSON.parse(rawReply);
          transcript = String(parsed.transcript || "").trim() || "(Áudio enviado)";
          reply = String(parsed.reply || rawReply).trim();
        } catch {}
      }

      return json({
        transcript,
        reply,
        audioBase64: null,
        audioMimeType: null,
        engine: "worker-voice-turn",
      });
    }

    if (path === "/api/chat" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Corpo da requisição inválido." }, 400);
      }

      const normalized = normalizeMessages(body?.messages);
      if (!normalized) {
        return json({ error: "Envie uma mensagem válida com texto ou imagem." }, 400);
      }

      const systemInstruction = buildSystemInstruction(
        body?.preset,
        body?.customInstruction,
        body?.userName
      );

      const customProvider = customs.find((c) => c.id === body?.model);
      if (customProvider) {
        const isAnthropic = customProvider.type === "anthropic";
        const headers = {
          "content-type": "application/json",
          ...(isAnthropic
            ? { "x-api-key": customProvider.apiKey, "anthropic-version": "2023-06-01" }
            : { authorization: "Bearer " + customProvider.apiKey }),
          ...(customProvider.headers || {}),
        };
        const payload = isAnthropic
          ? {
              model: customProvider.model,
              system: systemInstruction,
              max_tokens: 4096,
              stream: true,
              messages: toAnthropicMessages(normalized, customProvider.supportsVision),
            }
          : {
              model: customProvider.model,
              stream: true,
              messages: toOpenAIMessages(normalized, systemInstruction, customProvider.supportsVision),
            };

        let upstream;
        try {
          upstream = await fetch(customProvider.endpoint, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
          });
        } catch (err) {
          return json({ error: "Não foi possível alcançar o provedor externo: " + String(err) }, 502);
        }

        if (!upstream.ok) {
          const errText = await upstream.text().catch(() => "");
          return json({ error: "Erro do provedor (" + upstream.status + "): " + errText.slice(0, 240) }, upstream.status);
        }

        const ctype = upstream.headers.get("content-type") || "";
        if (!ctype.includes("text/event-stream")) {
          const data = await upstream.json().catch(() => null);
          const text = isAnthropic
            ? (data?.content || []).map((c) => c?.text || "").join("")
            : data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || "";
          if (!String(text).trim()) return json({ error: "O provedor respondeu sem conteúdo." }, 502);
          return singleChunkSseResponse(String(text));
        }

        return sseResponseFromReader(upstream, (parsed) => {
          if (isAnthropic) {
            return parsed?.type === "content_block_delta" ? (parsed?.delta?.text || "") : "";
          }
          return parsed?.choices?.[0]?.delta?.content || "";
        });
      }

      if (!apiKey) {
        return json({
          error: "Nenhuma chave de API configurada no servidor. Adicione GEMINI_API_KEY ou PROVIDERS_JSON nos Secrets do Worker.",
        }, 401);
      }

      const modelCfg = LOID_MODELS.find((m) => m.id === body?.model) || LOID_MODELS[0];
      const targetModel = keyMode === "vertex-express" ? modelCfg.vertexModel : modelCfg.aiStudioModel;
      const endpoint = buildGoogleEndpoint(apiKey, targetModel, true);

      const geminiBody = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: toGeminiContents(normalized),
      };

      let upstream;
      try {
        upstream = await fetch(endpoint, {
          method: "POST",
          headers: buildGoogleHeaders(apiKey),
          body: JSON.stringify(geminiBody),
        });
      } catch (err) {
        return json({ error: "Falha ao conectar na API Google: " + String(err) }, 502);
      }

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => "");
        const status = upstream.status === 429 ? 429 : upstream.status === 401 ? 401 : upstream.status === 403 ? 403 : 400;
        return json({ error: formatGoogleApiError(upstream.status, errText) }, status);
      }

      return sseResponseFromReader(upstream, (parsed) => {
        const parts = parsed?.candidates?.[0]?.content?.parts || [];
        return parts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("");
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("LOID AI Worker", { status: 200 });
  },
};
