/**
 * Worker-safe shared response parsing and error detection helpers for upstream AI providers.
 * Used by both server/modelAdapters.ts and server/aiService.ts without circular dependencies.
 */

function stripBalancedJsonObjectAt(text: string, startIdx: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIdx; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

export function stripRawManifestJson(raw: string): string {
  if (!raw || !raw.includes('schemaVersion')) return raw;
  let out = raw;
  let searchFrom = 0;
  while (searchFrom < out.length) {
    const idx = out.indexOf('{', searchFrom);
    if (idx === -1) break;
    const endIdx = stripBalancedJsonObjectAt(out, idx);
    if (endIdx === -1) break;
    const candidate = out.slice(idx, endIdx);
    if (
      /"schemaVersion"\s*:\s*1\b/.test(candidate) &&
      /"(?:projectType|kind|modularArchitecture|entryFile|entry|files)"\s*:/.test(candidate)
    ) {
      out = `${out.slice(0, idx)}\n${out.slice(endIdx)}`;
      searchFrom = Math.max(0, idx);
      continue;
    }
    searchFrom = idx + 1;
  }
  return out;
}

function stripProviderXmlFromPlainSegment(segment: string): string {
  let s = segment;
  // Full structured XML blocks that should be removed completely
  s = s.replace(/<ElicitationsGroup\b[\s\S]*?<\/ElicitationsGroup>/gi, ' ');
  s = s.replace(/<ElicitationsGroup\b[^>]*\/?>/gi, ' ');
  s = s.replace(/<Elicitation\b[^>]*\/?>/gi, ' ');
  s = s.replace(/<\/ElicitationsGroup>|<\/Elicitation>/gi, ' ');

  s = s.replace(/<Carousel\b[\s\S]*?<\/Carousel>/gi, ' ');
  s = s.replace(/<Carousel\b[^>]*\/?>|<\/Carousel>/gi, ' ');
  s = s.replace(/<Video\b[^>]*component_placeholder_id=[^>]*>[\s\S]*?<\/Video>/gi, ' ');
  s = s.replace(/<Video\b[^>]*component_placeholder_id=[^>]*\/?>/gi, ' ');
  s = s.replace(/<Video\b[^>]*source=["']youtube["'][^>]*\/?>/gi, ' ');
  s = s.replace(/<Image\b[^>]*agent=[^>]*>[\s\S]*?<\/Image>/gi, ' ');
  s = s.replace(/<Image\b[^>]*agent=[^>]*\/?>/gi, ' ');
  s = s.replace(/<Image\b[^>]*component_placeholder_id=[^>]*\/?>/gi, ' ');
  s = s.replace(/<\/Image>|<\/Video>/gi, ' ');

  // Keep natural inner prose of <Expansion term="...">...</Expansion>
  s = s.replace(/<Expansion\b[^>]*>([\s\S]*?)<\/Expansion>/gi, '$1');
  // Handle orphaned/split opening tag leaks like `term="telemetria">Transmissão sem fio...</Expansion>`
  s = s.replace(/(?:^|[\s>])term\s*=\s*["'][^"']*["']\s*>([\s\S]*?)<\/Expansion>/gi, ' $1');
  s = s.replace(/<Expansion\b[^>]*\/?>/gi, '');
  s = s.replace(/<\/Expansion>/gi, '');
  // Residual standalone attribute fragment right at start of response/line
  s = s.replace(/(^|\n)\s*term\s*=\s*["'][^"']*["']\s*>/gi, '$1');

  // Strip raw un-fenced project manifest JSON
  s = stripRawManifestJson(s);

  return s;
}

export function stripProviderXmlAndArtifacts(raw: string): string {
  if (!raw) return '';
  // Preserve fenced code blocks untouched while sanitizing prose segments
  const parts = raw.split(/(```[\s\S]*?```)/g);
  const cleaned = parts
    .map((part, idx) => (idx % 2 === 1 ? part : stripProviderXmlFromPlainSegment(part)))
    .join('');

  return cleaned
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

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
    /i seem to be encountering an error/i,
    /can i try something else for you\?/i,
    /i(?:'m| am) having trouble responding/i,
    /something went wrong(?: while| on our end|\.)/i,
    /an error occurred while/i,
    /n[aã]o consigo responder agora/i,
    /ocorreu um erro ao gerar/i,
    /^502 bad gateway$/i,
    /^504 gateway timeout$/i,
  ];
  if (failurePatterns.some((re) => re.test(trimmed))) return true;

  // Reject payloads that only contained stripped provider XML/widgets
  if (!stripProviderXmlAndArtifacts(trimmed)) return true;

  return false;
}

export function normalizeUpstreamReplyText(raw: string): string {
  const unescaped = raw.replace(/-=-n--/g, '\n').replace(/-=-n/g, '\n');
  return stripProviderXmlAndArtifacts(unescaped);
}

export function extractObitoTechReply(data: unknown, echoedPromptHint?: string): string {
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed && !isBrokenAiResponse(trimmed)) {
      const normalized = normalizeUpstreamReplyText(trimmed);
      if (normalized && !isBrokenAiResponse(normalized)) return normalized;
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
      const normalized = normalizeUpstreamReplyText(content);
      if (normalized && !isBrokenAiResponse(normalized)) return normalized;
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
      if (!normalized || isBrokenAiResponse(normalized)) continue;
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
