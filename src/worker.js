const LOID_MODELS = [
  {
    id: "loid-balanced",
    name: "LOID Equilibrado",
    model: "gemini-4-hydrogen",
    badge: "Padrão",
    description: "Equilíbrio ideal entre velocidade, código e análise de imagens.",
    supportsVision: true,
    thinkingLevel: "LOW",
  },
  {
    id: "loid-deep",
    name: "LOID Profundo",
    model: "gemini-4-hydrogen",
    badge: "Raciocínio",
    description: "Pensamento aprofundado para arquitetura, matemática e análise crítica.",
    supportsVision: true,
    thinkingLevel: "HIGH",
  },
  {
    id: "loid-fast",
    name: "LOID Rápido",
    model: "gemini-3.5-flash-lite",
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

function buildContents(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const contents = [];
  for (const msg of messages.slice(-24)) {
    if (!msg || (msg.role !== "user" && msg.role !== "assistant")) continue;
    const text = typeof msg.content === "string" ? msg.content.trim() : "";
    const parts = [];
    if (Array.isArray(msg.images)) {
      for (const img of msg.images.slice(0, 4)) {
        if (!img || typeof img.data !== "string") continue;
        let mime = String(img.mimeType || "").toLowerCase();
        if (mime === "image/jpg") mime = "image/jpeg";
        if (!ALLOWED_MIMES.has(mime)) continue;
        parts.push({ inlineData: { mimeType: mime, data: img.data } });
      }
    }
    if (text) parts.push({ text });
    else if (parts.length > 0 && msg.role === "user") {
      parts.push({ text: "Analise esta imagem em detalhes." });
    }
    if (parts.length > 0) {
      contents.push({ role: msg.role === "assistant" ? "model" : "user", parts });
    }
  }
  if (!contents.length || contents[contents.length - 1].role !== "user") return null;
  return contents;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "loid-ai",
        configured: Boolean(String(env.GEMINI_API_KEY || "").trim()),
      });
    }

    if (path === "/api/models" && request.method === "GET") {
      return json({
        models: LOID_MODELS.map(({ id, name, model, badge, description, supportsVision }) => ({
          id,
          name,
          model,
          badge,
          description,
          supportsVision,
        })),
        presets: SYSTEM_PRESETS.map(({ id, label, description }) => ({
          id,
          label,
          description,
        })),
      });
    }

    if (path === "/api/chat" && request.method === "POST") {
      const apiKey = String(env.GEMINI_API_KEY || "").trim();
      if (!apiKey) {
        return json({ error: "GEMINI_API_KEY não configurada nos Secrets do Cloudflare Worker." }, 500);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Corpo da requisição inválido." }, 400);
      }

      const contents = buildContents(body?.messages);
      if (!contents) {
        return json({ error: "Envie uma mensagem válida com texto ou imagem." }, 400);
      }

      const modelCfg = LOID_MODELS.find((m) => m.id === body?.model) || LOID_MODELS[0];
      const preset = SYSTEM_PRESETS.find((p) => p.id === body?.preset) || SYSTEM_PRESETS[0];
      const custom = typeof body?.customInstruction === "string" ? body.customInstruction.trim().slice(0, 2000) : "";
      const systemInstruction = custom ? preset.instruction + "\n\n" + custom : preset.instruction;

      const geminiBody = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        ...(modelCfg.thinkingLevel
          ? { generationConfig: { thinkingConfig: { thinkingLevel: modelCfg.thinkingLevel } } }
          : {}),
      };

      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(modelCfg.model) +
        ":streamGenerateContent?alt=sse";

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
        return json({ error: "Falha ao conectar na API Gemini: " + String(err) }, 502);
      }

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => "");
        return json(
          { error: "Erro da API Gemini (" + upstream.status + "): " + errText.slice(0, 240) },
          upstream.status === 429 ? 429 : 400
        );
      }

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
              if (!raw) continue;
              try {
                const parsed = JSON.parse(raw);
                const parts = parsed?.candidates?.[0]?.content?.parts || [];
                const text = parts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("");
                if (text) {
                  sentText += text;
                  await writer.write(encoder.encode("data: " + JSON.stringify({ type: "chunk", text }) + "\n\n"));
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
              encoder.encode("data: " + JSON.stringify({ type: "done", model: modelCfg.id }) + "\n\n")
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

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("LOID AI Worker", { status: 200 });
  },
};
