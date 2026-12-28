/**
 * Worker-safe shared response parsing and error detection helpers for upstream AI providers.
 * Used by both server/modelAdapters.ts and server/aiService.ts without circular dependencies.
 */

export function isBrokenAiResponse(rawText: string | null | undefined): boolean {
  if (typeof rawText !== 'string') return true;
  const trimmed = rawText.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('<!doctype') || lower.startsWith('<html')) return true;
  if (/^\{[\s\S]*"(?:status|error)"\s*:\s*"only paid accounts/i.test(trimmed)) return true;

  const failurePatterns = [
    /\btech\s*failed\b/i,
    /^error:\s/i,
    /^request failed with status/i,
    /unexpected server response:\s*(40|429|50)\d/i,
    /only paid accounts can use/i,
    /authentication error,\s*invalid api key/i,
    /the requested model ['"][^'"]+['"] does not exist/i,
    /failed to generate response/i,
    /service temporarily unavailable/i,
    /anonymous session not initialized/i,
    /balance is insufficient/i,
    /login credential expired/i,
    /^502 bad gateway$/i,
    /^504 gateway timeout$/i,
    // Canned English refusal/error sentences some upstream providers leak instead of a real reply.
    // These never make sense as a reply to a Portuguese chat, so treat them as broken and retry another model.
    /i\s+seem\s+to\s+be\s+encountering\s+an\s+error/i,
    /i('?m| am)\s+(currently\s+)?unable\s+to\s+(process|assist|complete|generate)/i,
    /as\s+an\s+ai\s+(language\s+)?model/i,
    /i\s+(cannot|can't)\s+assist\s+with\s+that\s+request/i,
    /an\s+error\s+occurred\s+while\s+processing/i,
    /something\s+went\s+wrong\.?\s*please\s+try\s+again/i,
    /i\s+don'?t\s+have\s+the\s+ability\s+to/i,
  ];
  if (failurePatterns.some((re) => re.test(trimmed))) return true;

  // Raw framework/tool-call artifacts (e.g. `<ElicitationsGroup><Elicitation .../></ElicitationsGroup>`)
  // that some upstream providers leak verbatim instead of rendering them normally. A reply that is mostly
  // made of these specific known tag names isn't a usable reply, so treat it as broken and retry another model.
  const leakedTagMatches = trimmed.match(KNOWN_LEAKED_TAG_RE);
  if (leakedTagMatches && leakedTagMatches.join('').length > trimmed.length * 0.3) return true;

  return false;
}

// Specific tag names observed leaking raw from some upstream agent/tool frameworks instead of being
// executed, e.g. <ElicitationsGroup>, <Elicitation label="..." query="..."/>. Kept to a known allow-list
// (rather than "any PascalCase tag") so this never misfires on generated code that defines custom elements.
const KNOWN_LEAKED_TAG_RE =
  /<\/?(?:Elicitation|ElicitationsGroup|ToolCall|ToolUse|ToolResult|FunctionCall|Observation|Thinking|AgentAction|AgentStep|SystemPrompt)\b[^>]*>/gi;

// Broader PascalCase/Upper-Kebab custom-tag cleanup used only to cosmetically strip stray leftover
// artifacts from an otherwise good reply (never used to decide whether a whole reply is broken).
const LEAKED_FRAMEWORK_TAG_RE = /<\/?[A-Z][A-Za-z0-9]*(?:[-:][A-Za-z0-9]+)*(?:\s+[\w-]+(?:="[^"]*"|='[^']*')?)*\s*\/?>/g;

export function stripLeakedFrameworkTags(text: string): string {
  if (!text) return text;
  return text
    .replace(LEAKED_FRAMEWORK_TAG_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeUpstreamReplyText(raw: string): string {
  return stripLeakedFrameworkTags(
    raw
      .replace(/-=-n--/g, '\n')
      .replace(/-=-n/g, '\n')
      .trim()
  );
}

export function extractObitoTechReply(data: unknown, echoedPromptHint?: string): string {
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed && !isBrokenAiResponse(trimmed)) {
      return normalizeUpstreamReplyText(trimmed);
    }
    return '';
  }
  if (!data || typeof data !== 'object') return '';
  const obj = data as Record<string, unknown>;

  if (obj.success === false || obj.status === false) return '';
  if (typeof obj.error === 'string' && obj.error.trim()) return '';

  const choices = obj.choices as
    | Array<{ message?: { content?: string }; text?: string }>
    | undefined;
  if (Array.isArray(choices) && choices[0]) {
    const content = choices[0].message?.content || choices[0].text;
    if (typeof content === 'string' && !isBrokenAiResponse(content)) {
      return normalizeUpstreamReplyText(content);
    }
  }

  const r =
    obj.result && typeof obj.result === 'object' ? (obj.result as Record<string, unknown>) : null;
  const d =
    obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;

  // Never include top-level obj.message because OmegaTech endpoints echo the user prompt or "Success" there.
  const candidates = [
    r?.reply,
    r?.response,
    r?.text,
    r?.answer,
    r?.content,
    d?.answer,
    d?.response,
    d?.text,
    d?.reply,
    d?.content,
    obj.answer,
    obj.reply,
    obj.response,
    obj.text,
    obj.result,
  ];

  const promptPrefix = echoedPromptHint?.trim().slice(0, 60).toLowerCase();
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && !isBrokenAiResponse(candidate)) {
      const normalized = normalizeUpstreamReplyText(candidate);
      if (normalized.startsWith('[Instruções')) continue;
      if (promptPrefix && normalized.toLowerCase() === promptPrefix) continue;
      return normalized;
    }
  }
  return '';
}

export function deriveConversationSessionKey(conversationId?: string): string {
  const cleaned = String(conversationId || 'default')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  return `loid_chat_${cleaned || 'default'}`;
}

export interface NormalizedTranscriptTurn {
  role: 'user' | 'assistant';
  content: string;
}

export function buildCompactTranscriptFromTurns(
  turns: NormalizedTranscriptTurn[],
  maxChars = 5600
): string {
  if (turns.length === 0) return '';
  const recent = turns.slice(-6).map((m) => {
    const label = m.role === 'assistant' ? 'LOID' : 'Usuário';
    return `${label}: ${m.content.slice(0, 2200)}`;
  });
  let combined =
    recent.length > 1 ? `${recent.join('\n\n')}\n\nLOID:` : turns[turns.length - 1].content;
  if (combined.length > maxChars) {
    combined = turns[turns.length - 1].content.slice(0, maxChars);
  }
  return combined;
}
