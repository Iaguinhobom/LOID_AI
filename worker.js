const COOKIE_NAME = "loid_ai_session";
const SESSION_SECONDS = 60 * 60 * 8;
const MAX_BODY_BYTES = 96 * 1024;
const MAX_MESSAGES = 32;
const MAX_MESSAGE_CHARS = 16000;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

function getCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }
  return "";
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}

function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

async function issueSession(secret) {
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })));
  const signature = toBase64Url(await sign(payload, secret));
  return `${payload}.${signature}`;
}

async function verifySession(token, secret) {
  if (!token || !secret || token.length > 1024) return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  try {
    const expected = await sign(payload, secret);
    const provided = fromBase64Url(signature);
    if (!equalBytes(expected, provided)) return false;
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return Number.isFinite(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";

function getGeminiProvider(env) {
  const apiKey = String(env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  return {
    id: "gemini",
    name: "Google Gemini",
    model: String(env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL).trim(),
    endpoint: GEMINI_ENDPOINT,
    apiKey,
    description: "Google Gemini API",
  };
}

// PROVIDERS_JSON é opcional: só adiciona provedores extras além do Gemini.
function getExtraProviders(env) {
  if (!env.PROVIDERS_JSON) return [];
  let parsed;
  try {
    parsed = JSON.parse(env.PROVIDERS_JSON);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((provider) => provider && provider.enabled !== false)
    .map((provider) => ({
      id: String(provider.id || "").trim(),
      name: String(provider.name || provider.id || "Modelo").trim(),
      model: String(provider.model || "").trim(),
      endpoint: String(provider.endpoint || "").trim(),
      apiKey: String(provider.apiKey || "").trim(),
      description: String(provider.description || "Modelo conectado ao LOID AI").trim(),
    }))
    .filter((provider) => provider.id && provider.model && /^https:\/\//i.test(provider.endpoint) && provider.apiKey);
}

function getProviders(env) {
  const gemini = getGeminiProvider(env);
  const extras = getExtraProviders(env).filter((provider) => !gemini || provider.id !== gemini.id);
  return gemini ? [gemini, ...extras] : extras;
}

// SESSION_SECRET é opcional: sem ele, a chave de sessão é derivada da senha de acesso.
// Trocar a senha invalida todas as sessões abertas.
async function sessionSecret(env) {
  const explicit = String(env.SESSION_SECRET || "");
  if (explicit.length >= 32) return explicit;
  const password = String(env.APP_ACCESS_PASSWORD || "");
  if (!password) return "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`loid-ai-session:${password}`));
  return toBase64Url(new Uint8Array(digest));
}

// APP_ACCESS_PASSWORD é opcional: sem ele o site fica aberto, sem tela de login.
function passwordRequired(env) {
  return String(env.APP_ACCESS_PASSWORD || "").length > 0;
}

function configured(env) {
  return getProviders(env).length > 0;
}

function missingConfig(env) {
  return configured(env) ? [] : ["GEMINI_API_KEY"];
}

async function isAuthenticated(request, env) {
  if (!passwordRequired(env)) return true;
  return verifySession(getCookie(request, COOKIE_NAME), await sessionSecret(env));
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; }
  catch { return false; }
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) throw new Error("A solicitação é muito grande.");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) throw new Error("A solicitação é muito grande.");
  try { return JSON.parse(text); }
  catch { throw new Error("O corpo da solicitação não é um JSON válido."); }
}

function cookieHeader(token, secure) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure ? "; Secure" : ""}`;
}

function clearCookie(secure) {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

function extractText(content) {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part.text === "string") return part.text;
      return "";
    }).filter(Boolean).join("\n").trim();
  }
  return "";
}

async function handleChat(request, env) {
  if (!sameOrigin(request)) return json({ error: "Origem não autorizada." }, 403);
  if (!(await isAuthenticated(request, env))) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);

  let body;
  try { body = await readJson(request); }
  catch (error) { return json({ error: error.message }, 400); }

  const modelId = String(body.model || "").trim();
  const provider = getProviders(env).find((item) => item.id === modelId);
  if (!provider) return json({ error: "Modelo não encontrado ou ainda não configurado." }, 400);
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES) {
    return json({ error: `Envie entre 1 e ${MAX_MESSAGES} mensagens.` }, 400);
  }

  const messages = [];
  for (const item of body.messages) {
    if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") continue;
    const content = item.content.trim();
    if (!content || content.length > MAX_MESSAGE_CHARS) return json({ error: "Uma mensagem está vazia ou ultrapassa o limite permitido." }, 400);
    messages.push({ role: item.role, content });
  }
  if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "A última mensagem precisa ser do usuário." }, 400);

  const payload = {
    model: provider.model,
    messages: [
      { role: "system", content: "Você é LOID AI, um assistente útil, claro e confiável. Responda no idioma usado pela pessoa. Não invente fatos; sinalize incertezas. Para programação, explique decisões e produza código seguro e utilizável." },
      ...messages,
    ],
    max_tokens: 1200,
    stream: false,
  };

  let upstream;
  try {
    upstream = await fetch(provider.endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${provider.apiKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(55000),
    });
  } catch (error) {
    const message = error?.name === "TimeoutError"
      ? "O provedor demorou demais para responder. Tente novamente mais tarde."
      : "Não foi possível alcançar o provedor de IA. Verifique a disponibilidade da API.";
    return json({ error: message }, 502);
  }

  const raw = await upstream.text();
  let data;
  try { data = JSON.parse(raw); }
  catch { return json({ error: `O provedor retornou uma resposta inesperada (HTTP ${upstream.status}).` }, 502); }

  if (!upstream.ok) {
    const status = upstream.status === 429 ? 429 : 502;
    const providerMessage = data?.error?.message || data?.message || `HTTP ${upstream.status}`;
    const message = upstream.status === 429
      ? "O provedor informou que atingiu o limite de uso. Isso vem da API, não do LOID AI."
      : `O provedor recusou a solicitação: ${String(providerMessage).slice(0, 240)}`;
    return json({ error: message, providerStatus: upstream.status }, status);
  }

  const choice = data?.choices?.[0];
  const answer = extractText(choice?.message?.content) || extractText(choice?.text);
  if (!answer) {
    // Não expomos campos de reasoning/pensamento interno como resposta final.
    return json({ error: "O modelo respondeu sem fornecer conteúdo final em 'content'. A resposta não foi exibida." }, 502);
  }

  return json({
    id: String(data?.id || crypto.randomUUID()),
    model: provider.model,
    provider: provider.name,
    content: answer,
    usage: data?.usage ? {
      prompt_tokens: Number(data.usage.prompt_tokens || 0),
      completion_tokens: Number(data.usage.completion_tokens || 0),
    } : null,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const secure = url.protocol === "https:";

    if (path.startsWith("/api/")) {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { allow: "GET, POST, OPTIONS" } });
      if (path === "/api/health" && request.method === "GET") {
        return json({ ok: true, service: "loid-ai", configured: configured(env), passwordProtected: passwordRequired(env), missing: missingConfig(env) });
      }
      if (path === "/api/session" && request.method === "GET") {
        const ready = configured(env);
        const authenticated = ready && await isAuthenticated(request, env);
        return json({ configured: ready, authenticated, models: authenticated ? getProviders(env).map(({ id, name, model, description }) => ({ id, name, model, description })) : [] });
      }
      if (path === "/api/login" && request.method === "POST") {
        if (!sameOrigin(request)) return json({ error: "Origem não autorizada." }, 403);
        if (!configured(env)) return json({ error: "O ambiente ainda não foi configurado no servidor." }, 503);
        let body;
        try { body = await readJson(request); }
        catch (error) { return json({ error: error.message }, 400); }
        const supplied = String(body.password || "");
        if (!passwordRequired(env)) return json({ ok: true });
        if (!supplied || supplied !== env.APP_ACCESS_PASSWORD) return json({ error: "Senha de acesso incorreta." }, 401);
        const token = await issueSession(await sessionSecret(env));
        return json({ ok: true }, 200, { "set-cookie": cookieHeader(token, secure) });
      }
      if (path === "/api/logout" && request.method === "POST") {
        if (!sameOrigin(request)) return json({ error: "Origem não autorizada." }, 403);
        return json({ ok: true }, 200, { "set-cookie": clearCookie(secure) });
      }
      if (path === "/api/models" && request.method === "GET") {
        const authenticated = await isAuthenticated(request, env);
        if (!authenticated) return json({ error: "Entre para consultar os modelos." }, 401);
        return json({ models: getProviders(env).map(({ id, name, model, description }) => ({ id, name, model, description })) });
      }
      if (path === "/api/chat" && request.method === "POST") return handleChat(request, env);
      return json({ error: "Rota não encontrada." }, 404);
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("LOID AI", { headers: { "content-type": "text/plain; charset=utf-8" } });
  },
};
