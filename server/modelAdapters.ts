import { OBITOTECH_BASE_URL, OMEGATECH_BASE_URL, type BuiltinAiModelSpec } from './apisConfig';
import {
  buildCompactTranscriptFromTurns,
  deriveConversationSessionKey,
  extractObitoTechReply,
  isBrokenAiResponse,
  type NormalizedTranscriptTurn,
} from './upstreamResponse';
import type { ModelAvailability } from '../src/types/chat';

/**
 * Worker-safe Model Adapters Layer (Phase 2)
 * ------------------------------------------
 * Every provider/protocol registered in Model Registry 2.0 dispatches through a typed adapter
 * returning normalized output, latency, provider/adapter telemetry, and explicit capability guards.
 * Zero dependency on node:fs so both Node/Express and Cloudflare Workers run identical logic.
 */

export interface AdapterModelTarget {
  id: string;
  canonicalId?: string;
  name: string;
  model: string;
  origin: 'neural' | 'core' | 'custom';
  kind?: BuiltinAiModelSpec['kind'] | 'custom';
  providerId?: string;
  adapterId?: string;
  endpoint?: string;
  queryParam?: string;
  systemParam?: string;
  extraParams?: Record<string, string>;
  preferFallbackFirst?: boolean;
  fallbackGetEndpoint?: string;
  fallbackQueryParam?: string;
  supportsVision: boolean;
  supportsFileReading?: boolean;
  supportsReasoning?: boolean;
  supportsSessionMemory?: boolean;
  supportsStructuredOutput?: boolean;
  apiKey?: string;
  customType?: 'openai' | 'anthropic' | 'get-prompt';
}

export interface NormalizedChatInput {
  messages: NormalizedTranscriptTurn[];
  systemInstruction: string;
  primaryImageUrl?: string;
  /** True only when image content was already converted via OCR/Vision pre-enrichment. */
  visionPreEnriched?: boolean;
  /** True when user attached files requiring file reading capability. */
  hasFileAttachments?: boolean;
  conversationId?: string;
  structuredJson?: boolean;
  timeoutMs?: number;
  skipSecondaryGetFallback?: boolean;
  allowDestructiveAgentActions?: boolean;
  signal?: AbortSignal;
}

export type AdapterErrorCode =
  | 'UNSUPPORTED_CAPABILITY'
  | 'UPSTREAM_HTTP'
  | 'UPSTREAM_BROKEN_BODY'
  | 'TLS_HOST_MISMATCH'
  | 'NETWORK_OR_TIMEOUT'
  | 'SSRF_BLOCKED'
  | 'APPROVAL_REQUIRED'
  | 'NO_ENDPOINT';

export interface ClassifiedUpstreamError {
  code: AdapterErrorCode;
  isTlsError: boolean;
  isHttp526: boolean;
  message: string;
  remediation?: string;
}

export function classifyUpstreamError(err: unknown, status?: number): ClassifiedUpstreamError {
  const cause = (err && typeof err === 'object' && 'cause' in err ? (err as { cause?: unknown }).cause : undefined) as
    | { code?: string; message?: string }
    | undefined;
  const rawParts = [
    err instanceof Error ? err.message : String(err || ''),
    cause?.code || '',
    cause?.message || '',
  ]
    .filter(Boolean)
    .join(' | ');

  if (status === 526) {
    return {
      code: 'TLS_HOST_MISMATCH',
      isTlsError: true,
      isHttp526: true,
      message: 'HTTP 526: certificado TLS inválido ou incompatível com o domínio de origem.',
      remediation:
        'A origem deve corrigir o certificado SSL/SAN para corresponder ao domínio ou usar um hostname HTTPS válido. TLS não deve ser desativado.',
    };
  }

  const tlsPattern =
    /ERR_TLS_CERT_ALTNAME_INVALID|HOSTNAME\/IP does not match|no alternative certificate subject name|unable to verify the first certificate|self[- ]signed certificate|certificate has expired|CERT_HAS_EXPIRED|DEPTH_ZERO_SELF_SIGNED_CERT|SSL certificate|ssl_error|tls.*handshake/i;
  if (tlsPattern.test(rawParts)) {
    return {
      code: 'TLS_HOST_MISMATCH',
      isTlsError: true,
      isHttp526: false,
      message: `Falha de validação TLS/SSL (sem bypass): ${rawParts.slice(0, 140)}`,
      remediation:
        'O certificado do servidor de origem não corresponde ao hostname acessado (ex.: erro 526 no Cloudflare). Corrija o certificado na origem ou utilize um provedor com HTTPS válido.',
    };
  }

  if (typeof status === 'number' && status >= 400) {
    return {
      code: 'UPSTREAM_HTTP',
      isTlsError: false,
      isHttp526: false,
      message: `Origem retornou HTTP ${status}.`,
    };
  }

  return {
    code: 'NETWORK_OR_TIMEOUT',
    isTlsError: false,
    isHttp526: false,
    message: rawParts ? rawParts.slice(0, 160) : 'Timeout ou erro de rede no provedor.',
  };
}

export interface NormalizedAdapterResponse {
  ok: boolean;
  text: string;
  latencyMs: number;
  providerId: string;
  adapterId: string;
  modelId: string;
  statusCode?: number;
  errorCode?: AdapterErrorCode;
  error?: string;
}

export interface AdapterHealthProbeResult {
  ok: boolean;
  availability: ModelAvailability;
  latencyMs: number;
  reason: string;
  measuredAt: number;
  statusCode?: number;
  providerId: string;
  adapterId: string;
}

export interface ModelAdapter {
  adapterId: string;
  providerId: string;
  supportedKinds: string[];
  description: string;
  invokeChat(
    target: AdapterModelTarget,
    input: NormalizedChatInput,
    fetchImpl?: typeof fetch
  ): Promise<NormalizedAdapterResponse>;
  healthCheck(
    target: AdapterModelTarget,
    fetchImpl?: typeof fetch
  ): Promise<AdapterHealthProbeResult>;
}

const ALLOWED_BUILTIN_HOSTS = new Set([
  new URL(OBITOTECH_BASE_URL).hostname.toLowerCase(),
  new URL(OMEGATECH_BASE_URL).hostname.toLowerCase(),
]);

export function isAllowedAdapterEndpoint(
  rawUrl: string | undefined,
  allowCustomPublicHttps = false
): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    if (ALLOWED_BUILTIN_HOSTS.has(host)) return true;
    return allowCustomPublicHttps && parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateModelCapabilitiesForInput(
  target: AdapterModelTarget,
  input: NormalizedChatInput
): { ok: true } | { ok: false; error: string } {
  if (input.primaryImageUrl && !input.visionPreEnriched && !target.supportsVision) {
    return {
      ok: false,
      error: `O modelo "${target.name}" não suporta leitura visual direta de imagens.`,
    };
  }
  if (input.hasFileAttachments && target.supportsFileReading === false) {
    return {
      ok: false,
      error: `O modelo "${target.name}" não suporta leitura de documentos anexados.`,
    };
  }
  return { ok: true };
}

function buildEffectiveSignal(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSig = AbortSignal.timeout(Math.max(1200, Math.min(45000, timeoutMs)));
  if (!externalSignal) return timeoutSig;
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([externalSignal, timeoutSig]);
  }
  return externalSignal;
}

async function fetchJsonSafe(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch
): Promise<{
  ok: boolean;
  status: number;
  data: unknown;
  rawText: string;
  isCfBlocked: boolean;
}> {
  const resp = await fetchImpl(url, init);
  const rawText = await resp.text();
  const trimmed = rawText.trim();
  const isCfBlocked =
    resp.status === 403 &&
    /error code:\s*1000|cloudflare|prohibited ip|<!doctype html/i.test(trimmed);
  if (!resp.ok || /^<!doctype|^<html/i.test(trimmed)) {
    return { ok: false, status: resp.status, data: null, rawText: trimmed, isCfBlocked };
  }
  try {
    return { ok: true, status: resp.status, data: JSON.parse(trimmed), rawText: trimmed, isCfBlocked: false };
  } catch {
    return { ok: true, status: resp.status, data: trimmed, rawText: trimmed, isCfBlocked: false };
  }
}

async function runGetProbe(
  url: string,
  adapterId: string,
  providerId: string,
  fetchImpl: typeof fetch
): Promise<AdapterHealthProbeResult> {
  const started = Date.now();
  if (!isAllowedAdapterEndpoint(url, true)) {
    return {
      ok: false,
      availability: 'unsupported',
      latencyMs: 0,
      reason: 'Endpoint bloqueado pela política de segurança.',
      measuredAt: Date.now(),
      providerId,
      adapterId,
    };
  }
  try {
    const resp = await fetchImpl(url, {
      method: 'GET',
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json, text/plain, */*' },
    });
    const latencyMs = Date.now() - started;
    const text = await resp.text();
    const isCf = resp.status === 403 && /error code:\s*1000|cloudflare|prohibited ip/i.test(text);
    if (!resp.ok) {
      const classified = classifyUpstreamError(null, resp.status);
      return {
        ok: false,
        availability: isCf || resp.status >= 500 || classified.isTlsError ? 'unavailable' : 'degraded',
        latencyMs,
        statusCode: resp.status,
        reason: classified.isTlsError
          ? classified.message
          : isCf
            ? `Provedor bloqueado na origem (HTTP ${resp.status} / CF).`
            : `Probe retornou HTTP ${resp.status}.`,
        measuredAt: Date.now(),
        providerId,
        adapterId,
      };
    }
    if (isBrokenAiResponse(text)) {
      return {
        ok: false,
        availability: 'degraded',
        latencyMs,
        statusCode: resp.status,
        reason: 'Resposta de erro/indisponibilidade detectada no probe.',
        measuredAt: Date.now(),
        providerId,
        adapterId,
      };
    }
    return {
      ok: true,
      availability: latencyMs > 4000 ? 'degraded' : 'verified',
      latencyMs,
      statusCode: resp.status,
      reason: latencyMs > 4000 ? `Verificado ao vivo com latência elevada (${latencyMs}ms).` : `Verificado ao vivo (${latencyMs}ms).`,
      measuredAt: Date.now(),
      providerId,
      adapterId,
    };
  } catch (err) {
    const classified = classifyUpstreamError(err);
    return {
      ok: false,
      availability: 'unavailable',
      latencyMs: Date.now() - started,
      reason: classified.isTlsError ? classified.message : `Falha de rede no probe: ${classified.message}`,
      measuredAt: Date.now(),
      providerId,
      adapterId,
    };
  }
}

export const duckOpenAiAdapter: ModelAdapter = {
  adapterId: 'duck-openai',
  providerId: 'obitotech-neural',
  supportedKinds: ['duck-openai'],
  description: 'Adapter Duck.ai OpenAI-compatible POST com failover GET verificado quando configurado.',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const timeoutMs = input.timeoutMs ?? 12000;
    const providerId = target.providerId || 'obitotech-neural';

    const tryFallbackGet = async (): Promise<NormalizedAdapterResponse | null> => {
      if (!target.fallbackGetEndpoint || input.skipSecondaryGetFallback) return null;
      if (!isAllowedAdapterEndpoint(target.fallbackGetEndpoint)) return null;
      try {
        const u = new URL(target.fallbackGetEndpoint);
        const promptText = buildCompactTranscriptFromTurns(input.messages);
        const paramName = target.fallbackQueryParam || 'prompt';
        for (const [ek, ev] of Object.entries(target.extraParams || {})) {
          u.searchParams.set(ek, ev);
        }
        u.searchParams.set(
          paramName,
          target.fallbackGetEndpoint.includes('/ai/openai')
            ? `[Instruções: ${input.systemInstruction.slice(0, 450)}]\n\n${promptText}`.slice(0, 3600)
            : promptText
        );
        if (!target.fallbackGetEndpoint.includes('/ai/openai')) {
          u.searchParams.set('system', input.systemInstruction.slice(0, 900));
        }
        const res = await fetchJsonSafe(
          u.toString(),
          { signal: buildEffectiveSignal(Math.min(timeoutMs, 9500), input.signal) },
          fetchImpl
        );
        const reply = extractObitoTechReply(res.data);
        if (res.ok && reply && !isBrokenAiResponse(reply)) {
          return {
            ok: true,
            text: reply,
            latencyMs: Date.now() - started,
            providerId,
            adapterId: 'duck-openai',
            modelId: target.id,
            statusCode: res.status,
          };
        }
      } catch {
        // continue to POST
      }
      return null;
    };

    if (target.preferFallbackFirst) {
      const quick = await tryFallbackGet();
      if (quick) return quick;
    }

    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'duck-openai',
        modelId: target.id,
        errorCode: 'NO_ENDPOINT',
        error: 'Endpoint Duck OpenAI inválido ou ausente.',
      };
    }

    try {
      const res = await fetchJsonSafe(
        target.endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: target.model,
            messages: [
              { role: 'system', content: input.systemInstruction },
              ...input.messages.map((m) => ({ role: m.role, content: m.content })),
            ],
          }),
          signal: buildEffectiveSignal(Math.min(timeoutMs, 9000), input.signal),
        },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId,
          adapterId: 'duck-openai',
          modelId: target.id,
          statusCode: res.status,
        };
      }
    } catch {
      // fall through
    }

    if (!target.preferFallbackFirst) {
      const second = await tryFallbackGet();
      if (second) return second;
    }

    return {
      ok: false,
      text: '',
      latencyMs: Date.now() - started,
      providerId,
      adapterId: 'duck-openai',
      modelId: target.id,
      errorCode: 'UPSTREAM_BROKEN_BODY',
      error: `${target.name} não retornou resposta válida via Duck/Neural.`,
    };
  },
  async healthCheck(_target, fetchImpl = fetch) {
    return runGetProbe(`${OBITOTECH_BASE_URL}/ai/duck/models`, 'duck-openai', 'obitotech-neural', fetchImpl);
  },
};

export const getPromptAdapter: ModelAdapter = {
  adapterId: 'get-prompt',
  providerId: 'obitotech-neural',
  supportedKinds: ['get-prompt'],
  description: 'Adapter GET estruturado para rotas /ai/qwen, /ai/groq, /ai/compound, /ai/chat e afins.',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const providerId = target.providerId || 'obitotech-neural';
    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'get-prompt',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint inválido ou bloqueado.',
      };
    }

    try {
      const u = new URL(target.endpoint);
      const paramName = target.queryParam || 'q';
      const promptText = buildCompactTranscriptFromTurns(input.messages);
      for (const [ek, ev] of Object.entries(target.extraParams || {})) {
        u.searchParams.set(ek, ev);
      }
      if (target.systemParam) {
        u.searchParams.set(paramName, promptText);
        u.searchParams.set(target.systemParam, input.systemInstruction.slice(0, 900));
      } else {
        u.searchParams.set(
          paramName,
          `[Instruções: ${input.systemInstruction.slice(0, 500)}]\n\n${promptText}`.slice(0, 3600)
        );
      }
      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, promptText);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId,
          adapterId: 'get-prompt',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'get-prompt',
        modelId: target.id,
        statusCode: res.status,
        errorCode: res.status === 526 ? 'TLS_HOST_MISMATCH' : res.ok ? 'UPSTREAM_BROKEN_BODY' : 'UPSTREAM_HTTP',
        error:
          res.status === 526
            ? `${target.name} falhou por erro TLS/SSL (HTTP 526).`
            : `${target.name} respondeu vazio ou com erro (${res.status}).`,
      };
    } catch (err) {
      const classified = classifyUpstreamError(err);
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'get-prompt',
        modelId: target.id,
        errorCode: classified.code,
        error: classified.message,
      };
    }
  },
  async healthCheck(target, fetchImpl = fetch) {
    return runGetProbe(
      `${OBITOTECH_BASE_URL}/ai/models`,
      'get-prompt',
      target.providerId || 'obitotech-neural',
      fetchImpl
    );
  },
};

export const warmGptSessionAdapter: ModelAdapter = {
  adapterId: 'warmgpt-session',
  providerId: 'obitotech-neural',
  supportedKinds: ['warmgpt-session'],
  description: 'Adapter WarmGPT com session key isolada por conversa e persona.',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const providerId = target.providerId || 'obitotech-neural';
    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId,
        adapterId: 'warmgpt-session',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint inválido.',
      };
    }
    try {
      const u = new URL(target.endpoint);
      const latest = input.messages[input.messages.length - 1];
      const promptBody =
        input.messages.length <= 1
          ? `[Instruções: ${input.systemInstruction.slice(0, 500)}]\n\n${latest?.content || ''}`.slice(0, 3800)
          : String(latest?.content || buildCompactTranscriptFromTurns(input.messages)).slice(0, 3800);
      u.searchParams.set(target.queryParam || 'prompt', promptBody);
      u.searchParams.set('session', deriveConversationSessionKey(input.conversationId));
      for (const [ek, ev] of Object.entries(target.extraParams || {})) {
        u.searchParams.set(ek, ev);
      }
      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, promptBody);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId,
          adapterId: 'warmgpt-session',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'warmgpt-session',
        modelId: target.id,
        statusCode: res.status,
        errorCode: 'UPSTREAM_BROKEN_BODY',
        error: `${target.name} não retornou resposta válida.`,
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'warmgpt-session',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Timeout WarmGPT.',
      };
    }
  },
  async healthCheck(target, fetchImpl = fetch) {
    const url = new URL(target.endpoint || `${OBITOTECH_BASE_URL}/ai/warmgpt`);
    url.searchParams.set('prompt', 'Diga apenas: OK');
    url.searchParams.set('session', 'loid_health_probe');
    url.searchParams.set('persona', target.extraParams?.persona || 'concise');
    return runGetProbe(url.toString(), 'warmgpt-session', 'obitotech-neural', fetchImpl);
  },
};

export const omegaVisionAdapter: ModelAdapter = {
  adapterId: 'omega-vision',
  providerId: 'omegatech-core',
  supportedKinds: ['omega-vision'],
  description: 'Adapter GPT-4o Mini Vision com suporte nativo a imageUrl.',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const providerId = target.providerId || 'omegatech-core';
    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId,
        adapterId: 'omega-vision',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint inválido.',
      };
    }
    try {
      const u = new URL(target.endpoint);
      const compact = buildCompactTranscriptFromTurns(input.messages);
      const fullMsg = `[Instruções do sistema: ${input.systemInstruction.slice(0, 1200)}]\n\n${compact}`.slice(0, 6200);
      u.searchParams.set(target.queryParam || 'message', fullMsg);
      if (input.primaryImageUrl) {
        u.searchParams.set('imageUrl', input.primaryImageUrl);
      }
      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, compact);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId,
          adapterId: 'omega-vision',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'omega-vision',
        modelId: target.id,
        statusCode: res.status,
        errorCode: res.isCfBlocked ? 'UPSTREAM_HTTP' : 'UPSTREAM_BROKEN_BODY',
        error: res.isCfBlocked
          ? 'OmegaTech Core indisponível (HTTP 403 / CF).'
          : `${target.name} indisponível (${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'omega-vision',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Timeout no OmegaTech Vision.',
      };
    }
  },
  async healthCheck(target, fetchImpl = fetch) {
    const u = new URL(target.endpoint || `${OMEGATECH_BASE_URL}/api/ai/Gpt-4-mini`);
    u.searchParams.set('message', 'Responda apenas OK');
    return runGetProbe(u.toString(), 'omega-vision', 'omegatech-core', fetchImpl);
  },
};

export const omegaChatAdapter: ModelAdapter = {
  adapterId: 'omega-chat',
  providerId: 'omegatech-core',
  supportedKinds: ['omega-chat'],
  description: 'Adapter para rotas GET OmegaTech Core (DeepSeek, Qwen-Claude-Haiku, Qwen3-coder, Gemini2).',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const providerId = target.providerId || 'omegatech-core';
    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId,
        adapterId: 'omega-chat',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint inválido.',
      };
    }
    try {
      const u = new URL(target.endpoint);
      const compact = buildCompactTranscriptFromTurns(input.messages);
      if (target.systemParam) {
        u.searchParams.set(target.queryParam || 'message', compact.slice(0, 5200));
        u.searchParams.set(target.systemParam, input.systemInstruction.slice(0, 1400));
        if (target.endpoint.includes('Qwen-Claude-Haiku')) {
          u.searchParams.set('maxTokens', '6000');
        }
      } else {
        const fullPrompt = `[Instruções: ${input.systemInstruction.slice(0, 1100)}]\n\n${compact}`.slice(0, 6200);
        u.searchParams.set(target.queryParam || 'message', fullPrompt);
      }
      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, compact);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId,
          adapterId: 'omega-chat',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'omega-chat',
        modelId: target.id,
        statusCode: res.status,
        errorCode: res.isCfBlocked ? 'UPSTREAM_HTTP' : 'UPSTREAM_BROKEN_BODY',
        error: `${target.name} indisponível (${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'omega-chat',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Timeout no provedor Core.',
      };
    }
  },
  async healthCheck(target, fetchImpl = fetch) {
    const u = new URL(target.endpoint || `${OMEGATECH_BASE_URL}/api/ai/Deepseek`);
    u.searchParams.set(target.queryParam || 'message', 'Diga OK');
    return runGetProbe(u.toString(), 'omega-chat', 'omegatech-core', fetchImpl);
  },
};

export const omegaActionSessionAdapter: ModelAdapter = {
  adapterId: 'omega-action-session',
  providerId: 'omegatech-core',
  supportedKinds: ['omega-action-session'],
  description: 'Adapter real para modelos descobertos via Aicli, Mimo, chatday e Secret usando contratos exatos de action.',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const providerId = target.providerId || 'omegatech-core';
    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId,
        adapterId: 'omega-action-session',
        modelId: target.id,
        errorCode: 'NO_ENDPOINT',
        error: 'Endpoint action-session ausente ou bloqueado.',
      };
    }

    try {
      const u = new URL(target.endpoint);
      const lowerPath = u.pathname.toLowerCase();
      const compact = buildCompactTranscriptFromTurns(input.messages);
      const sessionKey = deriveConversationSessionKey(input.conversationId);

      if (lowerPath.endsWith('/aicli')) {
        u.searchParams.set('action', 'chat');
        u.searchParams.set('model', target.model);
        u.searchParams.set(
          'query',
          `[Instruções: ${input.systemInstruction.slice(0, 600)}]\n\n${compact}`.slice(0, 4800)
        );
      } else if (lowerPath.endsWith('/mimo')) {
        u.searchParams.set('action', 'chat');
        u.searchParams.set('model', target.model || 'xiaomi/mimo-v2.5-pro');
        u.searchParams.set(
          'message',
          `[Instruções: ${input.systemInstruction.slice(0, 600)}]\n\n${compact}`.slice(0, 4800)
        );
        if (input.conversationId) {
          u.searchParams.set('sessionId', sessionKey);
        }
      } else if (lowerPath.endsWith('/chatday')) {
        u.searchParams.set('action', 'chat');
        u.searchParams.set('model', target.model);
        u.searchParams.set('message', compact.slice(0, 4800));
        u.searchParams.set('systemPrompt', input.systemInstruction.slice(0, 1200));
        if (input.conversationId) {
          u.searchParams.set('conversationId', sessionKey);
        }
      } else if (lowerPath.endsWith('/secret')) {
        u.searchParams.set('action', 'chat');
        u.searchParams.set('model', target.model || 'claude-fable-5');
        u.searchParams.set('message', compact.slice(0, 4800));
        u.searchParams.set('systemPrompt', input.systemInstruction.slice(0, 1200));
        if (input.conversationId) {
          u.searchParams.set('sessionId', sessionKey);
        }
      } else {
        u.searchParams.set('action', 'chat');
        u.searchParams.set('model', target.model);
        u.searchParams.set('message', compact.slice(0, 4800));
      }

      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, compact);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId,
          adapterId: 'omega-action-session',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'omega-action-session',
        modelId: target.id,
        statusCode: res.status,
        errorCode: res.ok ? 'UPSTREAM_BROKEN_BODY' : 'UPSTREAM_HTTP',
        error: `${target.name} falhou no endpoint ${u.pathname} (HTTP ${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId,
        adapterId: 'omega-action-session',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Timeout no endpoint action-session.',
      };
    }
  },
  async healthCheck(target, fetchImpl = fetch) {
    if (!target.endpoint) {
      return {
        ok: false,
        availability: 'unsupported',
        latencyMs: 0,
        reason: 'Endpoint action-session ausente.',
        measuredAt: Date.now(),
        providerId: 'omegatech-core',
        adapterId: 'omega-action-session',
      };
    }
    const u = new URL(target.endpoint);
    u.searchParams.set('action', 'models');
    const catalogProbe = await runGetProbe(u.toString(), 'omega-action-session', 'omegatech-core', fetchImpl);
    // Catalog listing returning 200 confirms provider metadata endpoint is up, not chat inference itself
    if (catalogProbe.ok) {
      return {
        ...catalogProbe,
        availability: 'configured',
        reason: `Catálogo ${u.pathname} respondeu (${catalogProbe.latencyMs}ms); execução real aguardando turno.`,
      };
    }
    return catalogProbe;
  },
};

export const omegaAgentsAdapter: ModelAdapter = {
  adapterId: 'omega-agents',
  providerId: 'omegatech-core',
  supportedKinds: ['omega-agents'],
  description: 'Adapter para /api/ai/Agents com auto_approve=false obrigatório.',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const endpoint = target.endpoint || `${OMEGATECH_BASE_URL}/api/ai/Agents`;
    if (!isAllowedAdapterEndpoint(endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId: 'omegatech-core',
        adapterId: 'omega-agents',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint Agents bloqueado.',
      };
    }
    try {
      const u = new URL(endpoint);
      const compact = buildCompactTranscriptFromTurns(input.messages);
      u.searchParams.set('action', target.extraParams?.action || 'chat');
      if (target.model) u.searchParams.set('model', target.model);
      u.searchParams.set('prompt', compact.slice(0, 4800));
      u.searchParams.set('systemPrompt', input.systemInstruction.slice(0, 1200));
      // Security gate: NEVER auto-approve destructive remote agent actions
      u.searchParams.set('auto_approve', 'false');

      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, compact);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId: 'omegatech-core',
          adapterId: 'omega-agents',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId: 'omegatech-core',
        adapterId: 'omega-agents',
        modelId: target.id,
        statusCode: res.status,
        errorCode: 'UPSTREAM_BROKEN_BODY',
        error: `OmegaTech Agents indisponível (${res.status}).`,
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId: 'omegatech-core',
        adapterId: 'omega-agents',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Timeout no OmegaTech Agents.',
      };
    }
  },
  async healthCheck(_target, fetchImpl = fetch) {
    return runGetProbe(
      `${OMEGATECH_BASE_URL}/api/ai/Agents?action=models`,
      'omega-agents',
      'omegatech-core',
      fetchImpl
    );
  },
};

export const omegaAitoolAdapter: ModelAdapter = {
  adapterId: 'omega-aitool',
  providerId: 'omegatech-core',
  supportedKinds: ['omega-aitool'],
  description: 'Adapter para /api/ai/Aitool (chat assíncrono/síncrono).',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    const endpoint = target.endpoint || `${OMEGATECH_BASE_URL}/api/ai/Aitool`;
    if (!isAllowedAdapterEndpoint(endpoint)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId: 'omegatech-core',
        adapterId: 'omega-aitool',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint bloqueado.',
      };
    }
    try {
      const u = new URL(endpoint);
      const compact = buildCompactTranscriptFromTurns(input.messages);
      u.searchParams.set('action', 'chat');
      if (target.model) u.searchParams.set('model', target.model);
      u.searchParams.set('text', `[Instruções: ${input.systemInstruction.slice(0, 500)}]\n\n${compact}`.slice(0, 4800));
      if (input.conversationId) u.searchParams.set('chatId', deriveConversationSessionKey(input.conversationId));
      const res = await fetchJsonSafe(
        u.toString(),
        { signal: buildEffectiveSignal(input.timeoutMs ?? 12000, input.signal) },
        fetchImpl
      );
      const reply = extractObitoTechReply(res.data, compact);
      if (res.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId: 'omegatech-core',
          adapterId: 'omega-aitool',
          modelId: target.id,
          statusCode: res.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId: 'omegatech-core',
        adapterId: 'omega-aitool',
        modelId: target.id,
        statusCode: res.status,
        errorCode: 'UPSTREAM_BROKEN_BODY',
        error: 'Aitool não retornou resposta válida.',
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId: 'omegatech-core',
        adapterId: 'omega-aitool',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Timeout Aitool.',
      };
    }
  },
  async healthCheck(_target, fetchImpl = fetch) {
    return runGetProbe(
      `${OMEGATECH_BASE_URL}/api/ai/Aitool?action=models`,
      'omega-aitool',
      'omegatech-core',
      fetchImpl
    );
  },
};

export const omegaManusAdapter: ModelAdapter = {
  adapterId: 'omega-manus',
  providerId: 'omegatech-core',
  supportedKinds: ['omega-manus'],
  description: 'Adapter agent-service para Manus (com bloqueio de ações autônomas sem aprovação explícita).',
  async invokeChat(target, input) {
    if (!input.allowDestructiveAgentActions) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId: 'omegatech-core',
        adapterId: 'omega-manus',
        modelId: target.id,
        errorCode: 'APPROVAL_REQUIRED',
        error: 'Manus é um serviço agent-service externo e requer aprovação explícita do usuário antes de criar sessões remotas.',
      };
    }
    return {
      ok: false,
      text: '',
      latencyMs: 0,
      providerId: 'omegatech-core',
      adapterId: 'omega-manus',
      modelId: target.id,
      errorCode: 'UNSUPPORTED_CAPABILITY',
      error: 'Execução síncrona de chat não é suportada pelo serviço Manus.',
    };
  },
  async healthCheck(_target, fetchImpl = fetch) {
    // IMPORTANT: /api/ai/Manus does NOT support action=models (returns 400); use action=list!
    return runGetProbe(
      `${OMEGATECH_BASE_URL}/api/ai/Manus?action=list`,
      'omega-manus',
      'omegatech-core',
      fetchImpl
    );
  },
};

export const omegaMediaAsyncAdapter: ModelAdapter = {
  adapterId: 'omega-media-async',
  providerId: 'omegatech-media',
  supportedKinds: ['omega-media-async', 'imagine', 'video'],
  description: 'Adapter para ferramentas de mídia assíncrona (probes nunca geram mídia faturável/pesada).',
  async invokeChat(target) {
    return {
      ok: false,
      text: '',
      latencyMs: 0,
      providerId: 'omegatech-media',
      adapterId: 'omega-media-async',
      modelId: target.id,
      errorCode: 'UNSUPPORTED_CAPABILITY',
      error: `${target.name} é uma ferramenta de mídia (${target.kind}), não um modelo de chat síncrono.`,
    };
  },
  async healthCheck(target) {
    return {
      ok: false,
      availability: 'configured',
      latencyMs: 0,
      reason: `Ferramenta de mídia (${target.kind}); probe sintético desativado para evitar geração desnecessária.`,
      measuredAt: Date.now(),
      providerId: 'omegatech-media',
      adapterId: 'omega-media-async',
    };
  },
};

export const customVaultAdapter: ModelAdapter = {
  adapterId: 'custom-vault',
  providerId: 'custom-vault',
  supportedKinds: ['custom'],
  description: 'Adapter BYOK criptografado (OpenAI, Anthropic ou GET prompt).',
  async invokeChat(target, input, fetchImpl = fetch) {
    const started = Date.now();
    if (!target.endpoint || !isAllowedAdapterEndpoint(target.endpoint, true)) {
      return {
        ok: false,
        text: '',
        latencyMs: 0,
        providerId: target.providerId || 'custom-vault',
        adapterId: 'custom-vault',
        modelId: target.id,
        errorCode: 'SSRF_BLOCKED',
        error: 'Endpoint customizado inválido ou bloqueado.',
      };
    }

    const customType = target.customType || 'openai';
    const signal = buildEffectiveSignal(input.timeoutMs ?? 15000, input.signal);

    try {
      if (customType === 'anthropic') {
        const resp = await fetchImpl(target.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': target.apiKey || '',
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: target.model,
            max_tokens: 2048,
            system: input.systemInstruction,
            messages: input.messages.map((m) => ({ role: m.role, content: m.content })),
          }),
          signal,
        });
        const data = (await resp.json().catch(() => null)) as {
          content?: Array<{ text?: string }>;
          error?: { message?: string };
        } | null;
        const text = data?.content?.map((c) => c.text || '').join('').trim() || '';
        if (resp.ok && text) {
          return {
            ok: true,
            text,
            latencyMs: Date.now() - started,
            providerId: 'custom-vault',
            adapterId: 'custom-vault',
            modelId: target.id,
            statusCode: resp.status,
          };
        }
        return {
          ok: false,
          text: '',
          latencyMs: Date.now() - started,
          providerId: 'custom-vault',
          adapterId: 'custom-vault',
          modelId: target.id,
          statusCode: resp.status,
          errorCode: 'UPSTREAM_HTTP',
          error: data?.error?.message || `Anthropic custom retornou HTTP ${resp.status}.`,
        };
      }

      if (customType === 'get-prompt') {
        const u = new URL(target.endpoint);
        u.searchParams.set(target.queryParam || 'prompt', buildCompactTranscriptFromTurns(input.messages));
        const res = await fetchJsonSafe(u.toString(), { signal }, fetchImpl);
        const reply = extractObitoTechReply(res.data);
        if (res.ok && reply && !isBrokenAiResponse(reply)) {
          return {
            ok: true,
            text: reply,
            latencyMs: Date.now() - started,
            providerId: 'custom-vault',
            adapterId: 'custom-vault',
            modelId: target.id,
            statusCode: res.status,
          };
        }
        return {
          ok: false,
          text: '',
          latencyMs: Date.now() - started,
          providerId: 'custom-vault',
          adapterId: 'custom-vault',
          modelId: target.id,
          statusCode: res.status,
          errorCode: 'UPSTREAM_BROKEN_BODY',
          error: `Endpoint custom GET falhou (${res.status}).`,
        };
      }

      // OpenAI-compatible POST
      const resp = await fetchImpl(target.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(target.apiKey ? { Authorization: `Bearer ${target.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: target.model,
          messages: [
            { role: 'system', content: input.systemInstruction },
            ...input.messages.map((m) => ({ role: m.role, content: m.content })),
          ],
        }),
        signal,
      });
      const data = await resp.json().catch(() => null);
      const reply = extractObitoTechReply(data);
      if (resp.ok && reply && !isBrokenAiResponse(reply)) {
        return {
          ok: true,
          text: reply,
          latencyMs: Date.now() - started,
          providerId: 'custom-vault',
          adapterId: 'custom-vault',
          modelId: target.id,
          statusCode: resp.status,
        };
      }
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId: 'custom-vault',
        adapterId: 'custom-vault',
        modelId: target.id,
        statusCode: resp.status,
        errorCode: 'UPSTREAM_HTTP',
        error: `Provedor custom OpenAI retornou HTTP ${resp.status}.`,
      };
    } catch (err) {
      return {
        ok: false,
        text: '',
        latencyMs: Date.now() - started,
        providerId: 'custom-vault',
        adapterId: 'custom-vault',
        modelId: target.id,
        errorCode: 'NETWORK_OR_TIMEOUT',
        error: err instanceof Error ? err.message : 'Falha no provedor customizado.',
      };
    }
  },
  async healthCheck(target, fetchImpl = fetch) {
    if (!target.endpoint) {
      return {
        ok: false,
        availability: 'unavailable',
        latencyMs: 0,
        reason: 'Endpoint customizado não configurado.',
        measuredAt: Date.now(),
        providerId: 'custom-vault',
        adapterId: 'custom-vault',
      };
    }
    const result = await customVaultAdapter.invokeChat(
      target,
      {
        messages: [{ role: 'user', content: 'Responda apenas: OK' }],
        systemInstruction: 'Responda apenas OK.',
        timeoutMs: 6500,
      },
      fetchImpl
    );
    return {
      ok: result.ok,
      availability: result.ok ? 'verified' : 'unavailable',
      latencyMs: result.latencyMs,
      reason: result.ok ? `Provedor customizado verificado (${result.latencyMs}ms).` : result.error || 'Falha na validação.',
      measuredAt: Date.now(),
      statusCode: result.statusCode,
      providerId: 'custom-vault',
      adapterId: 'custom-vault',
    };
  },
};

export const ADAPTER_REGISTRY: ModelAdapter[] = [
  duckOpenAiAdapter,
  getPromptAdapter,
  warmGptSessionAdapter,
  omegaVisionAdapter,
  omegaChatAdapter,
  omegaActionSessionAdapter,
  omegaAgentsAdapter,
  omegaAitoolAdapter,
  omegaManusAdapter,
  omegaMediaAsyncAdapter,
  customVaultAdapter,
];

export function findAdapterForModel(target: Pick<AdapterModelTarget, 'kind' | 'adapterId' | 'origin'>): ModelAdapter | undefined {
  if (target.adapterId) {
    const byId = ADAPTER_REGISTRY.find((a) => a.adapterId === target.adapterId);
    if (byId) return byId;
  }
  const kind = target.kind || (target.origin === 'custom' ? 'custom' : '');
  if (!kind) return undefined;
  return ADAPTER_REGISTRY.find((a) => a.supportedKinds.includes(kind));
}

export async function executeWithModelAdapter(
  target: AdapterModelTarget,
  input: NormalizedChatInput,
  fetchImpl: typeof fetch = fetch
): Promise<NormalizedAdapterResponse> {
  const capCheck = validateModelCapabilitiesForInput(target, input);
  if (!capCheck.ok) {
    return {
      ok: false,
      text: '',
      latencyMs: 0,
      providerId: target.providerId || target.origin || 'unknown',
      adapterId: target.adapterId || String(target.kind || 'none'),
      modelId: target.id,
      errorCode: 'UNSUPPORTED_CAPABILITY',
      error: capCheck.error,
    };
  }

  const adapter = findAdapterForModel(target);
  if (!adapter) {
    return {
      ok: false,
      text: '',
      latencyMs: 0,
      providerId: target.providerId || target.origin || 'unknown',
      adapterId: 'none',
      modelId: target.id,
      errorCode: 'NO_ENDPOINT',
      error: `Nenhum adapter registrado para o modelo "${target.id}" (kind=${String(target.kind || 'n/a')}).`,
    };
  }

  return adapter.invokeChat(target, input, fetchImpl);
}

export async function probeModelAdapterHealth(
  target: AdapterModelTarget,
  fetchImpl: typeof fetch = fetch
): Promise<AdapterHealthProbeResult> {
  const adapter = findAdapterForModel(target);
  if (!adapter) {
    return {
      ok: false,
      availability: 'unsupported',
      latencyMs: 0,
      reason: `Modelo "${target.id}" sem adapter executável compatível.`,
      measuredAt: Date.now(),
      providerId: target.providerId || 'unknown',
      adapterId: 'none',
    };
  }
  return adapter.healthCheck(target, fetchImpl);
}

export function getRegisteredAdaptersSummary(): Array<{
  adapterId: string;
  providerId: string;
  supportedKinds: string[];
  description: string;
}> {
  return ADAPTER_REGISTRY.map((a) => ({
    adapterId: a.adapterId,
    providerId: a.providerId,
    supportedKinds: a.supportedKinds,
    description: a.description,
  }));
}
