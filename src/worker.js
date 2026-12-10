const LOID_MODELS = [
  {
    id: "loid-balanced",
    name: "LOID Equilibrado",
    model: "gemini-4-hydrogen",
    vertexModel: "gemini-2.5-flash",
    aiStudioModel: "gemini-2.5-flash",
    badge: "Padrão",
    description: "Equilíbrio ideal entre velocidade, código e análise de imagens.",
    supportsVision: true,
    thinkingLevel: "LOW",
  },
  {
    id: "loid-deep",
    name: "LOID Profundo",
    model: "gemini-4-hydrogen",
    vertexModel: "gemini-2.5-pro",
    aiStudioModel: "gemini-2.5-pro",
    badge: "Raciocínio",
    description: "Pensamento aprofundado para arquitetura, matemática e análise crítica.",
    supportsVision: true,
    thinkingLevel: "HIGH",
  },
  {
    id: "loid-fast",
    name: "LOID Rápido",
    model: "gemini-3.5-flash-lite",
    vertexModel: "gemini-2.5-flash-lite",
    aiStudioModel: "gemini-2.5-flash-lite",
    badge: "Leve",
    description: "Respostas instantâneas para tarefas cotidianas e leitura rápida.",
    supportsVision: true,
  },
];

const SYSTEM_PRESETS = [
  {
    id: "default",
    label: "Assistente Geral",
    description: "Claro, objetivo e confiável em texto, código e visão.",
    instruction:
      "Você é LOID AI, um assistente multimodal útil, claro e confiável. Responda no mesmo idioma usado pela pessoa (por padrão, português do Brasil). Quando receber imagens, examine os detalhes visuais com atenção (textos, interfaces, códigos, gráficos, objetos ou cenários). Não invente fatos; sinalize incertezas quando existirem. Para programação, explique as decisões principais e forneça código limpo e seguro.",
  },
  {
    id: "developer",
    label: "Engenheiro de Software",
    description: "Foco em arquitetura, depuração, TypeScript e código pronto para produção.",
    instruction:
      "Você é LOID AI no modo Engenharia de Software. Priorize soluções práticas, código tipado e seguro, diagnóstico preciso de bugs e explicações técnicas objetivas. Responda no idioma do usuário.",
  },
  {
    id: "vision",
    label: "Analista Visual",
    description: "Especializado em descrever, extrair dados e revisar interfaces ou fotos.",
    instruction:
      "Você é LOID AI no modo Análise Visual. Ao receber imagens, faça leitura minuciosa de textos visíveis, hierarquia de interface, composição, gráficos, tabelas ou problemas aparentes. Responda no idioma do usuário.",
  },
  {
    id: "tutor",
    label: "Tutor Didático",
    description: "Explica passo a passo com analogias simples e exemplos práticos.",
    instruction:
      "Você é LOID AI no modo Tutor Didático. Explique conceitos complexos passo a passo, usando analogias claras e exemplos concretos. Responda no idioma do usuário.",
  },
];

const ALLOWED_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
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
        if (!ALLOWED_MIMES.has(mime)) continue;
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
    const hasGemini = Boolean(String(env.GEMINI_API_KEY || "").trim());

    if (path === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "loid-ai",
        configured: hasGemini || customs.length > 0,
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

      const preset = SYSTEM_PRESETS.find((p) => p.id === body?.preset) || SYSTEM_PRESETS[0];
      const customInstr = typeof body?.customInstruction === "string" ? body.customInstruction.trim().slice(0, 2000) : "";
      const systemInstruction = customInstr ? preset.instruction + "\n\n" + customInstr : preset.instruction;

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

      const apiKey = String(env.GEMINI_API_KEY || "").trim();
      if (!apiKey) {
        return json({
          error: "Nenhuma chave de API configurada no servidor. Adicione GEMINI_API_KEY ou PROVIDERS_JSON nos Secrets do Worker.",
        }, 401);
      }

      const modelCfg = LOID_MODELS.find((m) => m.id === body?.model) || LOID_MODELS[0];
      const isVertexExpress = apiKey.startsWith("AQ.");
      const targetModel = isVertexExpress ? modelCfg.vertexModel : modelCfg.aiStudioModel;
      const endpoint = isVertexExpress
        ? "https://aiplatform.googleapis.com/v1/publishers/google/models/" + encodeURIComponent(targetModel) + ":streamGenerateContent?alt=sse&key=" + encodeURIComponent(apiKey)
        : "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(targetModel) + ":streamGenerateContent?alt=sse&key=" + encodeURIComponent(apiKey);

      const geminiBody = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: toGeminiContents(normalized),
      };

      let upstream;
      try {
        upstream = await fetch(endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(geminiBody),
        });
      } catch (err) {
        return json({ error: "Falha ao conectar na API Google: " + String(err) }, 502);
      }

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => "");
        return json(
          { error: "Erro da API Google (" + upstream.status + "): " + errText.slice(0, 260) },
          upstream.status === 429 ? 429 : upstream.status === 401 ? 401 : 400
        );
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
