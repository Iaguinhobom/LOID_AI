import {
  BUILTIN_AI_MODELS,
  BUILTIN_VOICE_CONFIG,
  LOID_MODES,
  LOID_VOICES,
  OBITOTECH_BASE_URL,
  OBITOTECH_CATALOG_ITEMS,
  OBITOTECH_CATEGORY_LABELS,
} from "./apis.js";

const LOID_IDENTITY =
  "Seu nome é LOID (LOID AI), um assistente de inteligência artificial criado por Iago Oliveira. Você opera em uma plataforma avançada integrada às APIs públicas da ObitoTech (modelos GPT-5.4 Mini, GPT-6 Luna, Claude Haiku, Qwen 3.8, GPT-OSS 120B, Mistral, Gemma 4, geração de imagens Imagine, Whisper STT, TTS, buscas YouTube/Wikipedia, clima, downloads e ferramentas). Seja educado, inteligente, direto, comunicativo e natural. Responda no mesmo idioma do usuário (por padrão, português do Brasil). Quando receber conteúdo extraído de imagens (OCR e perfil visual) ou conteúdo de arquivos/áudios transcritos, analise-os diretamente como leitura real do anexo. Nunca invente fatos nem finja ter executado ações que não realizou.";

const SYSTEM_PRESETS = [
  {
    id: "default",
    label: "Assistente Geral",
    description: "Equilibrado, inteligente e direto para conversas, código, arquivos e imagens.",
    instruction: LOID_IDENTITY + " Ajude em conversas, programação, leitura de imagens/arquivos, pesquisas e criação de conteúdo com clareza.",
  },
  {
    id: "developer",
    label: "Engenheiro de Software",
    description: "Arquitetura, depuração, TypeScript e código pronto para produção.",
    instruction: LOID_IDENTITY + " Atue no modo Engenharia de Software: priorize diagnóstico preciso de bugs (inclusive a partir de prints OCR ou arquivos anexados), arquitetura sólida, código limpo e boas práticas de segurança.",
  },
  {
    id: "vision",
    label: "Analista de Imagens e Arquivos",
    description: "Leitura detalhada de capturas, documentos, código, tabelas e textos extraídos.",
    instruction: LOID_IDENTITY + " Atue no modo Análise de Mídia e Arquivos: examine cuidadosamente o texto extraído (OCR), dimensões, cores, logs e conteúdos de arquivos anexados para responder de forma estruturada.",
  },
  {
    id: "tutor",
    label: "Tutor Didático",
    description: "Explica passo a passo com analogias claras e exemplos práticos.",
    instruction: LOID_IDENTITY + " Atue no modo Tutor Didático: explique passo a passo com analogias claras e exemplos práticos.",
  },
];

const ALLOWED_IMAGE_MIMES = new Set([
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

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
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
    .map((p) => {
      const rawType = String(p.type || "").toLowerCase();
      const type = rawType === "anthropic" ? "anthropic" : rawType === "get-prompt" ? "get-prompt" : "openai";
      return {
        id: String(p.id || "").trim(),
        name: String(p.name || p.id || "Modelo Externo").trim(),
        model: String(p.model || "").trim(),
        endpoint: String(p.endpoint || "").trim(),
        apiKey: String(p.apiKey || "").trim(),
        badge: String(p.badge || "Externo").trim(),
        description: String(p.description || "Provedor externo conectado").trim(),
        type,
        queryParam: typeof p.queryParam === "string" && p.queryParam.trim() ? p.queryParam.trim() : "prompt",
        supportsVision: type === "get-prompt" ? false : p.supportsVision !== false,
        headers: p.headers && typeof p.headers === "object" ? p.headers : undefined,
      };
    })
    .filter((p) => p.id && p.model && /^https?:\/\//i.test(p.endpoint) && (p.type === "get-prompt" || p.apiKey));
}

function resolveModeSpec(modeId) {
  return LOID_MODES.find((m) => m.id === modeId) || LOID_MODES.find((m) => m.id === "balanced") || LOID_MODES[0];
}

function buildSystemInstruction(presetId, modeId, customInstruction, userName) {
  const preset = SYSTEM_PRESETS.find((p) => p.id === presetId) || SYSTEM_PRESETS[0];
  const mode = resolveModeSpec(modeId);
  const parts = [preset.instruction, mode.promptHint];
  const cleanName = typeof userName === "string" ? userName.replace(/[\r\n]/g, " ").trim().slice(0, 48) : "";
  const customInstr = typeof customInstruction === "string" ? customInstruction.trim().slice(0, 2000) : "";
  if (cleanName) parts.push('O usuário prefere ser chamado de "' + cleanName + '".');
  if (customInstr) parts.push("Instruções adicionais do usuário:\n" + customInstr);
  return parts.join("\n\n");
}

function buildEnrichedMessageText(msg) {
  const blocks = [];
  if (msg.content) blocks.push(msg.content);

  for (const img of msg.images) {
    const meta = [];
    if (img.width && img.height) meta.push(img.width + "x" + img.height + "px");
    if (img.visualSummary) meta.push(img.visualSummary);
    const ocr = typeof img.ocrText === "string" ? img.ocrText.trim() : "";
    const header = "[Imagem anexada: " + (img.name || "imagem.png") + (meta.length ? " | " + meta.join(" | ") : "") + "]";
    if (ocr) {
      blocks.push(header + '\nTexto lido na imagem (OCR):\n"""\n' + ocr.slice(0, 5000) + '\n"""');
    } else {
      blocks.push(header + "\n(Nenhum texto legível foi detectado via OCR automático nesta imagem.)");
    }
  }

  for (const f of msg.files) {
    const content = typeof f.textContent === "string" ? f.textContent.trim() : "";
    if (content) {
      blocks.push("[Arquivo anexado: " + f.name + (f.mimeType ? " (" + f.mimeType + ")" : "") + "]\n```\n" + content.slice(0, 12000) + "\n```");
    } else {
      blocks.push("[Arquivo anexado: " + f.name + (f.mimeType ? " (" + f.mimeType + ")" : "") + "]");
    }
  }

  return blocks.join("\n\n").trim();
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const list = [];
  for (const msg of messages.slice(-24)) {
    if (!msg || (msg.role !== "user" && msg.role !== "assistant")) continue;
    const rawText = typeof msg.content === "string" ? msg.content.trim() : "";
    const images = [];
    if (Array.isArray(msg.images)) {
      for (const img of msg.images.slice(0, 4)) {
        if (!img || typeof img !== "object") continue;
        let mime = String(img.mimeType || "image/png").toLowerCase().trim();
        if (mime === "image/jpg") mime = "image/jpeg";
        if (!ALLOWED_IMAGE_MIMES.has(mime)) continue;
        images.push({
          mimeType: mime,
          name: typeof img.name === "string" ? img.name.slice(0, 120) : "imagem.png",
          width: typeof img.width === "number" ? img.width : undefined,
          height: typeof img.height === "number" ? img.height : undefined,
          visualSummary: typeof img.visualSummary === "string" ? img.visualSummary.slice(0, 300) : undefined,
          ocrText: typeof img.ocrText === "string" ? img.ocrText.slice(0, 6000) : undefined,
        });
      }
    }
    const files = [];
    if (Array.isArray(msg.files)) {
      for (const f of msg.files.slice(0, 4)) {
        if (!f || typeof f.name !== "string" || !f.name.trim()) continue;
        files.push({
          name: f.name.trim().slice(0, 140),
          mimeType: typeof f.mimeType === "string" ? f.mimeType.slice(0, 120) : undefined,
          textContent: typeof f.textContent === "string" ? f.textContent.slice(0, 14000) : undefined,
        });
      }
    }
    const fallbackPrompt =
      images.length > 0 && !rawText
        ? "Analise a imagem anexada com base no conteúdo extraído e nas informações visuais."
        : files.length > 0 && !rawText
          ? "Leia e analise os arquivos anexados em detalhes."
          : rawText;
    if (!fallbackPrompt && images.length === 0 && files.length === 0) continue;
    const enrichedContent = buildEnrichedMessageText({ role: msg.role, content: fallbackPrompt, images, files });
    list.push({ role: msg.role, rawContent: fallbackPrompt, enrichedContent, images, files });
  }
  if (!list.length || list[list.length - 1].role !== "user") return null;
  return list;
}

function resolveBuiltinModel(modelId) {
  if (modelId === "loid-balanced") return BUILTIN_AI_MODELS[0];
  if (modelId === "loid-deep") return BUILTIN_AI_MODELS[1];
  if (modelId === "loid-fast") return BUILTIN_AI_MODELS[3];
  if (modelId === "obitotech-claude") {
    return BUILTIN_AI_MODELS.find((m) => m.id === "claude-haiku-5-5") || BUILTIN_AI_MODELS[0];
  }
  return BUILTIN_AI_MODELS.find((m) => m.id === modelId) || BUILTIN_AI_MODELS[0];
}

function extractObitoTechReply(data) {
  if (!data || typeof data !== "object") return "";
  if (Array.isArray(data.choices) && data.choices[0]) {
    const content = data.choices[0]?.message?.content || data.choices[0]?.text;
    if (typeof content === "string" && content.trim()) return content.trim();
  }
  const r = data.result && typeof data.result === "object" ? data.result : null;
  const candidate = r?.reply ?? r?.response ?? r?.text ?? r?.message ?? r?.answer ?? data.reply ?? data.response ?? data.text ?? data.message ?? "";
  return typeof candidate === "string" ? candidate.trim() : "";
}

function buildCompactPrompt(messages, maxChars = 3400) {
  const recent = messages.slice(-6).map((m) => (m.role === "assistant" ? "LOID" : "Usuário") + ": " + m.enrichedContent.slice(0, 1200));
  let combined = recent.length > 1 ? recent.join("\n\n") + "\n\nLOID:" : messages[messages.length - 1].enrichedContent;
  if (combined.length > maxChars) combined = messages[messages.length - 1].enrichedContent.slice(0, maxChars);
  return combined;
}

async function generateImagineMarkdown(prompt) {
  const clean = String(prompt || "").trim();
  if (!clean) return { ok: false, error: "Descreva a imagem que você deseja gerar." };
  const u = new URL(OBITOTECH_BASE_URL + "/ai/imagine");
  u.searchParams.set("q", clean);
  const r = await fetch(u.toString());
  if (!r.ok) return { ok: false, error: "Falha ao gerar imagem (" + r.status + ")." };
  const d = await r.json().catch(() => null);
  const url = d?.result?.url;
  if (!url || !/^https?:\/\//i.test(url)) return { ok: false, error: "A API não retornou uma URL válida." };
  const alt = clean.replace(/[\[\]\n\r]/g, " ").slice(0, 90);
  return { ok: true, markdown: 'Imagem gerada para **"' + alt + '"**:\n\n![' + alt + '](' + url + ')\n\n[Abrir imagem em alta resolução](' + url + ')' };
}

async function maybeExecuteChatSkills(lastMsg, modelId) {
  const raw = lastMsg.rawContent.trim();
  if (!raw) return {};

  const imagineSlash = /^\/(?:imagem|img|imagine)\s+(.+)$/i.exec(raw);
  if (modelId === "imagine" || imagineSlash) {
    const res = await generateImagineMarkdown(imagineSlash ? imagineSlash[1] : raw);
    return { handledDirectly: res.ok ? res.markdown : "Não consegui gerar a imagem: " + res.error, sourceLabel: "LOID Imagine" };
  }

  if (/^\/(?:ajuda|help|apis|comandos)\b/i.test(raw)) {
    return {
      handledDirectly:
        "### Comandos rápidos do LOID AI\n\n" +
        "- `/imagem <descrição>` — Gera uma imagem com IA\n" +
        "- `/clima <cidade>` — Previsão do tempo ao vivo\n" +
        "- `/youtube <busca>` — Pesquisa vídeos no YouTube\n" +
        "- `/musica <busca>` — Busca no YouTube Music\n" +
        "- `/wiki <termo>` — Busca na Wikipédia\n" +
        "- `/qrcode <texto>` — Gera QR Code\n" +
        "- `/ttp <texto>` · `/ephoto <efeito> <texto>` — Textos estilizados\n" +
        "- `/github <usuário>` — Perfil do GitHub\n" +
        "- `/tiktok <url>` · `/instagram <url>` — Downloaders\n" +
        "- `/anime` · `/meme` · `/dicionario <palavra>`\n\n" +
        "Ou abra **Central de APIs (130+)** para testar todas as APIs da ObitoTech!",
    };
  }

  const qrSlash = /^\/(?:qrcode|qr)\s+(.+)$/i.exec(raw);
  if (qrSlash) {
    const u = new URL(OBITOTECH_BASE_URL + "/tools/qrcode");
    u.searchParams.set("q", qrSlash[1].trim());
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.result?.url) return { handledDirectly: "QR Code gerado para `" + qrSlash[1].trim() + "`:\n\n![QR Code](" + d.result.url + ")" };
  }

  const ttpSlash = /^\/ttp\s+(.+)$/i.exec(raw);
  if (ttpSlash) {
    const u = new URL(OBITOTECH_BASE_URL + "/tools/ttp");
    u.searchParams.set("text", ttpSlash[1].trim());
    u.searchParams.set("color", "F04455");
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.result?.image) return { handledDirectly: "Texto estilizado **" + ttpSlash[1].trim() + "**:\n\n![TTP](" + d.result.image + ")" };
  }

  const ephotoSlash = /^\/ephoto\s+(\S+)(?:\s+(.+))?$/i.exec(raw);
  if (ephotoSlash) {
    const u = new URL(OBITOTECH_BASE_URL + "/tools/ephoto");
    u.searchParams.set("effect", ephotoSlash[1].trim());
    u.searchParams.set("text", (ephotoSlash[2] || "LOID AI").trim());
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.result?.image_url) return { handledDirectly: "![Ephoto](" + d.result.image_url + ")" };
    if (Array.isArray(d?.result?.effects)) return { handledDirectly: "Efeitos: " + d.result.effects.map((e) => "`" + e + "`").join(", ") };
  }

  const animeSlash = /^\/anime(?:\s+(waifu|neko|random|hug|kiss|pat))?$/i.exec(raw);
  if (animeSlash) {
    const kind = (animeSlash[1] || "waifu").toLowerCase();
    const ep = kind === "neko" ? "/anime/neko" : kind === "random" ? "/anime/random" : kind === "waifu" ? "/anime/waifu" : "/anime/waifu/" + kind;
    const d = await fetch(OBITOTECH_BASE_URL + ep).then((r) => r.json()).catch(() => null);
    if (d?.result?.url) return { handledDirectly: "![Anime " + kind + "](" + d.result.url + ")" };
  }

  if (/^\/meme\b/i.test(raw)) {
    const d = await fetch(OBITOTECH_BASE_URL + "/random/meme").then((r) => r.json()).catch(() => null);
    if (d?.result?.url) return { handledDirectly: "**" + (d.result.title || "Meme") + "**\n\n![Meme](" + d.result.url + ")" };
  }

  const weatherMatch =
    /^\/clima\s+(.+)$/i.exec(raw) ||
    /(?:qual\s+(?:[eé]\s+)?(?:o\s+)?clima|como\s+est[aá]\s+o\s+tempo|previs[aã]o\s+do\s+tempo)\s+(?:em|de|no|na|para)\s+([a-zA-ZÀ-ÿ0-9\s-]{2,40})/i.exec(raw);
  if (weatherMatch) {
    const city = weatherMatch[1].trim().replace(/[?!.]+$/, "");
    const u = new URL(OBITOTECH_BASE_URL + "/tools/weather");
    u.searchParams.set("city", city);
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.status && d?.result) return { injectedContext: "[Dados ao vivo do clima (/tools/weather): " + JSON.stringify(d.result) + "]" };
  }

  const ytMatch =
    /^\/(?:youtube|yt)\s+(.+)$/i.exec(raw) ||
    /(?:busque|pesquise|procure)\s+(?:no\s+)?youtube\s+(?:sobre|por)?\s*(.{2,60})/i.exec(raw);
  if (ytMatch) {
    const u = new URL(OBITOTECH_BASE_URL + "/api/search");
    u.searchParams.set("q", ytMatch[1].trim());
    u.searchParams.set("limit", "5");
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.status && d?.result?.results) return { injectedContext: "[Resultados do YouTube: " + JSON.stringify(d.result.results.slice(0, 5)) + "]" };
  }

  const musicSlash = /^\/(?:musica|music|spotify)\s+(.+)$/i.exec(raw);
  if (musicSlash) {
    const u = new URL(OBITOTECH_BASE_URL + "/youtube/music/search");
    u.searchParams.set("q", musicSlash[1].trim());
    u.searchParams.set("limit", "5");
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.status && d?.result) return { injectedContext: "[Resultados do YouTube Music: " + JSON.stringify(d.result).slice(0, 2600) + "]" };
  }

  const wikiSlash = /^\/wiki(?:pedia)?\s+(.+)$/i.exec(raw);
  if (wikiSlash) {
    const u = new URL(OBITOTECH_BASE_URL + "/search/wikipedia");
    u.searchParams.set("q", wikiSlash[1].trim());
    u.searchParams.set("lang", "pt");
    u.searchParams.set("limit", "3");
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.status && d?.result) return { injectedContext: "[Resultados da Wikipédia: " + JSON.stringify(d.result).slice(0, 2600) + "]" };
  }

  const ghMatch =
    /^\/github\s+(\S+)$/i.exec(raw) ||
    /(?:analise|veja|busque|perfil)\s+(?:do\s+)?github\s+(?:de\s+|@)?([a-zA-Z0-9-]{2,39})/i.exec(raw);
  if (ghMatch) {
    const u = new URL(OBITOTECH_BASE_URL + "/stalker/github");
    u.searchParams.set("username", ghMatch[1].replace(/^@/, "").trim());
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.status && d?.result) return { injectedContext: "[Perfil GitHub: " + JSON.stringify(d.result).slice(0, 2400) + "]" };
  }

  const dictSlash = /^\/dicionario\s+(\S+)$/i.exec(raw);
  if (dictSlash) {
    const u = new URL(OBITOTECH_BASE_URL + "/tools/dictionary");
    u.searchParams.set("word", dictSlash[1].trim());
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d?.status && d?.result) return { injectedContext: "[Dicionário: " + JSON.stringify(d.result).slice(0, 2400) + "]" };
  }

  const socialSlash = /^\/(tiktok|instagram|twitter|pinterest|mediafire)\s+(https?:\/\/\S+)$/i.exec(raw);
  if (socialSlash) {
    const kind = socialSlash[1].toLowerCase();
    const u = new URL(OBITOTECH_BASE_URL + "/downloader/" + kind);
    u.searchParams.set("url", socialSlash[2]);
    if (kind === "mediafire") u.searchParams.set("download", "false");
    const d = await fetch(u.toString()).then((r) => r.json()).catch(() => null);
    if (d) return { injectedContext: "[Downloader ObitoTech (" + kind + "): " + JSON.stringify(d).slice(0, 3000) + "]" };
  }

  const imagineNatural = /^(?:gere|gera|crie|cria|desenhe|fa[çc]a)\s+(?:uma\s+)?imagem\s+(?:de|da|do|com|sobre)?\s*(.{3,300})$/i.exec(raw);
  if (imagineNatural) {
    const res = await generateImagineMarkdown(imagineNatural[1]);
    if (res.ok) return { handledDirectly: res.markdown, sourceLabel: "LOID Imagine" };
  }

  return {};
}

async function callSingleModel(spec, messages, systemInstruction) {
  if (spec.kind === "duck-openai") {
    try {
      const r = await fetch(spec.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: spec.model,
          messages: [
            { role: "system", content: systemInstruction },
            ...messages.map((m) => ({ role: m.role, content: m.enrichedContent })),
          ],
        }),
      });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        const t = extractObitoTechReply(d);
        if (t) return t;
      }
    } catch {}
    if (spec.fallbackGetEndpoint) {
      try {
        const u = new URL(spec.fallbackGetEndpoint);
        u.searchParams.set(spec.fallbackQueryParam || "prompt", buildCompactPrompt(messages));
        u.searchParams.set("system", systemInstruction.slice(0, 900));
        const r = await fetch(u.toString());
        if (r.ok) {
          const d = await r.json().catch(() => null);
          const t = extractObitoTechReply(d);
          if (t) return t;
        }
      } catch {}
    }
    return null;
  }

  if (spec.kind === "get-prompt") {
    try {
      const u = new URL(spec.endpoint);
      const paramName = spec.queryParam || "q";
      const promptText = buildCompactPrompt(messages);
      u.searchParams.set(paramName, promptText);
      if (spec.systemParam) {
        u.searchParams.set(spec.systemParam, systemInstruction.slice(0, 900));
      } else {
        u.searchParams.set(paramName, ("[Instruções: " + systemInstruction.slice(0, 500) + "]\n\n" + promptText).slice(0, 3400));
      }
      const r = await fetch(u.toString());
      if (r.ok) {
        const d = await r.json().catch(() => null);
        const t = extractObitoTechReply(d);
        if (t) return t;
      }
    } catch {}
  }
  return null;
}

async function runObitoTechChat(modelId, messages, systemInstruction) {
  const primary = resolveBuiltinModel(modelId);
  const lastMsg = messages[messages.length - 1];
  const skill = await maybeExecuteChatSkills(lastMsg, primary.id);
  if (skill.handledDirectly) {
    return { ok: true, text: skill.handledDirectly, modelId: primary.id, modelName: skill.sourceLabel || primary.name };
  }
  const effectiveMessages = skill.injectedContext
    ? [...messages.slice(0, -1), { ...lastMsg, enrichedContent: lastMsg.enrichedContent + "\n\n" + skill.injectedContext }]
    : messages;

  const candidates = [primary];
  for (const id of ["gpt-5.4-mini", "qwen3.8-27b", "gpt-oss-120b"]) {
    const s = BUILTIN_AI_MODELS.find((m) => m.id === id);
    if (s && !candidates.some((c) => c.id === s.id)) candidates.push(s);
  }
  for (const c of candidates) {
    const t = await callSingleModel(c, effectiveMessages, systemInstruction);
    if (t) return { ok: true, text: t, modelId: c.id, modelName: c.name };
  }
  return { ok: false, error: "Os serviços gratuitos da ObitoTech estão temporariamente ocupados. Tente novamente em instantes." };
}

async function transcribeWithWhisper(audioBase64, mimeType = "audio/webm") {
  try {
    let b64 = String(audioBase64 || "").trim();
    const idx = b64.indexOf(",");
    if (b64.startsWith("data:") && idx !== -1) b64 = b64.slice(idx + 1);
    const binStr = atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    if (!bytes.byteLength) return { ok: false, error: "Áudio vazio." };
    const cleanMime = String(mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
    const ext = cleanMime.includes("wav") ? "wav" : cleanMime.includes("mp4") || cleanMime.includes("m4a") ? "m4a" : cleanMime.includes("ogg") ? "ogg" : cleanMime.includes("mpeg") || cleanMime.includes("mp3") ? "mp3" : "webm";
    const fd = new FormData();
    fd.append("audio", new Blob([bytes], { type: cleanMime }), "voice." + ext);
    const u = new URL(BUILTIN_VOICE_CONFIG.sttEndpoint);
    u.searchParams.set("model", BUILTIN_VOICE_CONFIG.sttModel || "whisper-large-v3-turbo");
    const r = await fetch(u.toString(), { method: "POST", body: fd });
    const d = await r.json().catch(() => null);
    const text = String(d?.result?.text || "").trim();
    if (!r.ok || !text) return { ok: false, error: d?.error || "Falha na transcrição Whisper (" + r.status + ")." };
    return { ok: true, text, language: d?.result?.language };
  } catch (err) {
    return { ok: false, error: "Erro ao transcrever áudio: " + String(err) };
  }
}

async function synthesizeBuiltinTts(text, voice = BUILTIN_VOICE_CONFIG.defaultVoice) {
  if (!BUILTIN_VOICE_CONFIG?.enabled || !String(text || "").trim()) return null;
  try {
    const cleanSpeech = String(text)
      .replace(/```[\s\S]*?```/g, " bloco de código ")
      .replace(/[`*_#>|\[\]]/g, " ")
      .replace(/https?:\/\/\S+/g, " link ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 480);
    if (!cleanSpeech) return null;
    const ttsUrl = new URL(BUILTIN_VOICE_CONFIG.ttsEndpoint);
    ttsUrl.searchParams.set("text", cleanSpeech);
    ttsUrl.searchParams.set("voice", voice || "pt");
    const ttsResp = await fetch(ttsUrl.toString());
    if (!ttsResp.ok) return null;
    const ttsData = await ttsResp.json().catch(() => null);
    const audioUrl = ttsData?.result?.url;
    if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) return null;
    const wavResp = await fetch(audioUrl);
    if (!wavResp.ok) return null;
    const buf = await wavResp.arrayBuffer();
    if (!buf.byteLength) return null;
    return {
      audioBase64: arrayBufferToBase64(buf),
      audioMimeType: wavResp.headers.get("content-type") || "audio/wav",
      audioUrl,
    };
  } catch {
    return null;
  }
}

function singleChunkSseResponse(text, modelId, modelName) {
  const encoder = new TextEncoder();
  const body =
    "data: " + JSON.stringify({ type: "chunk", text }) + "\n\n" +
    "data: " + JSON.stringify({ type: "done", model: modelId, modelName }) + "\n\n";
  return new Response(encoder.encode(body), {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
    },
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
        await writer.write(encoder.encode("data: " + JSON.stringify({ type: "error", error: "A IA não retornou texto." }) + "\n\n"));
      } else {
        await writer.write(encoder.encode("data: " + JSON.stringify({ type: "done" }) + "\n\n"));
      }
    } catch (err) {
      await writer.write(encoder.encode("data: " + JSON.stringify({ type: "error", error: String(err) }) + "\n\n"));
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const customs = parseCustomProviders(env);

    if (path === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "loid-ai",
        configured: true,
        engine: "obitotech-free",
        keyMode: "none",
        customProvidersCount: customs.length,
        totalCatalogEndpoints: OBITOTECH_CATALOG_ITEMS.length,
        voiceLiveAvailable: false,
        voiceTurnAvailable: true,
      });
    }

    if (path === "/api/models" && request.method === "GET") {
      const builtinModels = BUILTIN_AI_MODELS.map(({ id, name, model, badge, description, providerLabel, supportsVision, supportsFileReading }) => ({
        id,
        name,
        model,
        badge,
        description,
        providerLabel,
        supportsVision,
        supportsFileReading,
        source: "builtin",
      }));
      const customModels = customs.map(({ id, name, model, badge, description, supportsVision }) => ({
        id,
        name,
        model,
        badge,
        description,
        providerLabel: "Provedor Externo",
        supportsVision,
        supportsFileReading: true,
        source: "custom",
      }));
      return json({
        models: [...builtinModels, ...customModels],
        modes: LOID_MODES.map(({ id, label, description }) => ({ id, label, description })),
        presets: SYSTEM_PRESETS.map(({ id, label, description }) => ({ id, label, description })),
        voices: LOID_VOICES,
      });
    }

    if (path === "/api/tts/voices" && request.method === "GET") {
      let remote = null;
      try {
        const resp = await fetch(BUILTIN_VOICE_CONFIG.voicesEndpoint);
        if (resp.ok) remote = await resp.json().catch(() => null);
      } catch {}
      return json({ builtin: BUILTIN_VOICE_CONFIG, voices: LOID_VOICES, remote });
    }

    if (path === "/api/tts" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const text = String(body?.text || "").trim();
      if (!text) return json({ error: "Texto ausente para síntese de voz." }, 400);
      const voice = LOID_VOICES.some((v) => v.id === body?.voiceName) ? body.voiceName : "pt";
      const tts = await synthesizeBuiltinTts(text, voice);
      if (!tts) return json({ error: "TTS temporariamente indisponível." }, 502);
      return json(tts);
    }

    if (path === "/api/whisper" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const audioBase64 = String(body?.audioBase64 || "").trim();
      if (!audioBase64) return json({ error: "Envie um áudio em base64." }, 400);
      const resW = await transcribeWithWhisper(audioBase64, body?.mimeType || "audio/webm", body?.model);
      return resW.ok ? json(resW) : json({ error: resW.error }, 502);
    }

    if (path === "/api/obitotech/catalog" && request.method === "GET") {
      let endpoints = OBITOTECH_CATALOG_ITEMS;
      try {
        const live = await fetch(OBITOTECH_BASE_URL + "/api-catalog.json");
        if (live.ok) {
          const parsed = await live.json().catch(() => null);
          if (Array.isArray(parsed?.endpoints) && parsed.endpoints.length > 0) {
            endpoints = parsed.endpoints
              .filter((e) => e.category !== "nsfw")
              .map((e) => ({
                cat: e.category,
                name: e.name,
                path: e.path,
                method: e.method || "GET",
                desc: e.description || "",
                params: (e.parameters || []).map((p) => ({
                  n: p.name,
                  t: p.type || "string",
                  r: Boolean(p.required),
                  d: p.default !== undefined ? String(p.default) : "",
                  e: Array.isArray(p.enum) ? p.enum : undefined,
                  h: p.description || "",
                })),
              }));
          }
        }
      } catch {}
      return json({
        baseUrl: OBITOTECH_BASE_URL,
        categories: OBITOTECH_CATEGORY_LABELS,
        endpoints,
      });
    }

    if (path === "/api/obitotech/run" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const cleanPath = String(body?.path || "").trim();
      if (!cleanPath.startsWith("/") || cleanPath.startsWith("/nsfw")) {
        return json({ error: "Rota inválida ou não permitida." }, 400);
      }
      const catItem = OBITOTECH_CATALOG_ITEMS.find((e) => e.path === cleanPath);
      const method = (catItem?.method || body?.method || "GET").toUpperCase();
      let resolvedPath = cleanPath;
      const queryParams = {};
      for (const [k, rawVal] of Object.entries(body?.params || {})) {
        const val = String(rawVal ?? "").trim();
        if (!val) continue;
        if (resolvedPath.includes(":" + k)) {
          resolvedPath = resolvedPath.replace(":" + k, encodeURIComponent(val));
        } else {
          queryParams[k] = val;
        }
      }
      if (catItem) {
        for (const p of catItem.params) {
          if (resolvedPath.includes(":" + p.n) && p.d) {
            resolvedPath = resolvedPath.replace(":" + p.n, encodeURIComponent(p.d));
          }
        }
      }
      const targetUrl = new URL(OBITOTECH_BASE_URL + resolvedPath);
      let opts = { method };
      if (method === "POST" && cleanPath === "/v1/duck/chat/completions") {
        let parsedBody;
        try {
          parsedBody = JSON.parse(queryParams.body || "{}");
        } catch {
          parsedBody = { model: "gpt-5.4-mini", messages: [{ role: "user", content: queryParams.body || "Olá" }] };
        }
        opts = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsedBody) };
      } else {
        for (const [k, v] of Object.entries(queryParams)) {
          targetUrl.searchParams.set(k, v);
        }
      }
      try {
        const resp = await fetch(targetUrl.toString(), opts);
        const ct = resp.headers.get("content-type") || "application/json";
        if (ct.startsWith("image/") || ct.startsWith("audio/")) {
          const arr = await resp.arrayBuffer();
          return json({
            ok: resp.ok,
            status: resp.status,
            url: targetUrl.toString(),
            contentType: ct,
            binaryBase64: "data:" + ct.split(";")[0] + ";base64," + arrayBufferToBase64(arr),
          }, resp.ok ? 200 : resp.status);
        }
        const txt = await resp.text();
        let parsed = txt;
        try { parsed = JSON.parse(txt); } catch {}
        return json({ ok: resp.ok, status: resp.status, url: targetUrl.toString(), contentType: ct, data: parsed }, resp.ok ? 200 : resp.status);
      } catch (err) {
        return json({ error: "Falha ao chamar " + cleanPath + ": " + String(err) }, 502);
      }
    }

    if (path === "/api/voice/turn" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Requisição de voz inválida." }, 400);
      }
      const rawAudio = typeof body?.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const rawMime = String(body?.mimeType || "audio/webm").split(";")[0].toLowerCase();
      let spokenText = typeof body?.text === "string" ? body.text.trim() : "";

      if (!rawAudio && !spokenText) {
        return json({ error: "Envie áudio gravado ou texto falado." }, 400);
      }

      if (rawAudio && !spokenText) {
        const whisperRes = await transcribeWithWhisper(rawAudio, rawMime);
        if (!whisperRes.ok) {
          return json({ error: whisperRes.error }, 502);
        }
        spokenText = whisperRes.text;
      }

      const systemInstruction =
        buildSystemInstruction(body?.preset, body?.mode, body?.customInstruction, body?.userName) +
        "\n\nVocê está em uma conversa por voz. Responda de forma natural, falada, clara e concisa, sem blocos de código longos.";

      const chatRes = await runObitoTechChat(
        body?.model || "gpt-5.4-mini",
        [{ role: "user", rawContent: spokenText, enrichedContent: spokenText, images: [], files: [] }],
        systemInstruction
      );

      if (!chatRes.ok) {
        return json({ error: chatRes.error }, 502);
      }

      const voice = LOID_VOICES.some((v) => v.id === body?.voiceName) ? body.voiceName : "pt";
      const ttsAudio = await synthesizeBuiltinTts(chatRes.text, voice);

      return json({
        transcript: spokenText,
        reply: chatRes.text,
        audioBase64: ttsAudio?.audioBase64 || null,
        audioMimeType: ttsAudio?.audioMimeType || null,
        audioUrl: ttsAudio?.audioUrl || null,
        engine: "obitotech-whisper-tts",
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
        return json({ error: "Envie uma mensagem válida com texto, imagem ou arquivo." }, 400);
      }

      const systemInstruction = buildSystemInstruction(
        body?.preset,
        body?.mode,
        body?.customInstruction,
        body?.userName
      );

      const customProvider = customs.find((c) => c.id === body?.model);
      if (customProvider) {
        if (customProvider.type === "get-prompt") {
          const u = new URL(customProvider.endpoint);
          u.searchParams.set(customProvider.queryParam || "prompt", buildCompactPrompt(normalized));
          const r = await fetch(u.toString(), { headers: customProvider.headers || {} }).catch(() => null);
          const d = r ? await r.json().catch(() => null) : null;
          const t = extractObitoTechReply(d);
          if (!t) return json({ error: "O provedor externo não respondeu." }, 502);
          return singleChunkSseResponse(t, customProvider.id, customProvider.name);
        }
        const isAnthropic = customProvider.type === "anthropic";
        const headers = {
          "content-type": "application/json",
          ...(isAnthropic
            ? { "x-api-key": customProvider.apiKey, "anthropic-version": "2023-06-01" }
            : { authorization: "Bearer " + customProvider.apiKey }),
          ...(customProvider.headers || {}),
        };
        const payload = isAnthropic
          ? { model: customProvider.model, system: systemInstruction, max_tokens: 4096, stream: true, messages: normalized.map((m) => ({ role: m.role, content: m.enrichedContent })) }
          : { model: customProvider.model, stream: true, messages: [{ role: "system", content: systemInstruction }, ...normalized.map((m) => ({ role: m.role, content: m.enrichedContent }))] };
        const upstream = await fetch(customProvider.endpoint, { method: "POST", headers, body: JSON.stringify(payload) }).catch(() => null);
        if (!upstream || !upstream.ok) {
          return json({ error: "Erro no provedor externo (" + (upstream?.status || 502) + ")." }, upstream?.status || 502);
        }
        const ctype = upstream.headers.get("content-type") || "";
        if (!ctype.includes("text/event-stream")) {
          const d = await upstream.json().catch(() => null);
          const t = isAnthropic ? (d?.content || []).map((c) => c?.text || "").join("") : extractObitoTechReply(d);
          return t ? singleChunkSseResponse(t, customProvider.id, customProvider.name) : json({ error: "Sem resposta." }, 502);
        }
        return sseResponseFromReader(upstream, (parsed) =>
          isAnthropic ? (parsed?.type === "content_block_delta" ? parsed?.delta?.text || "" : "") : parsed?.choices?.[0]?.delta?.content || ""
        );
      }

      const result = await runObitoTechChat(body?.model, normalized, systemInstruction);
      if (!result.ok) {
        return json({ error: result.error }, 502);
      }
      return singleChunkSseResponse(result.text, result.modelId, result.modelName);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("LOID AI Worker", { status: 200 });
  },
};
