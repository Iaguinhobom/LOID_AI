import type { KnowledgeCitation, ProjectKnowledgeDoc } from '../types/chat';

export const KNOWLEDGE_STORAGE_KEY = 'loid_ai_project_knowledge_v1';

export interface KnowledgeChunk {
  docId: string;
  title: string;
  chunkIndex: number;
  text: string;
  tokens: string[];
}

function tokenizePortugueseAndCode(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9_]+/)
    .filter((w) => w.length >= 2);
}

export function chunkDocument(
  docOrText: ProjectKnowledgeDoc | string,
  chunkSizeChars = 650,
  overlapChars = 90
): KnowledgeChunk[] {
  const doc: ProjectKnowledgeDoc =
    typeof docOrText === 'string'
      ? {
          id: 'preview',
          projectId: '',
          title: 'Rascunho',
          category: 'doc',
          content: docOrText,
          createdAt: 0,
          updatedAt: 0,
        }
      : docOrText;
  const clean = String(doc.content || '').trim();
  if (!clean) return [];

  if (clean.length <= chunkSizeChars) {
    return [
      {
        docId: doc.id,
        title: doc.title,
        chunkIndex: 0,
        text: clean,
        tokens: tokenizePortugueseAndCode(`${doc.title} ${clean}`),
      },
    ];
  }

  const chunks: KnowledgeChunk[] = [];
  let start = 0;
  let idx = 0;
  const step = Math.max(200, chunkSizeChars - overlapChars);

  while (start < clean.length && idx < 30) {
    const end = Math.min(clean.length, start + chunkSizeChars);
    const slice = clean.slice(start, end).trim();
    if (slice) {
      chunks.push({
        docId: doc.id,
        title: doc.title,
        chunkIndex: idx,
        text: slice,
        tokens: tokenizePortugueseAndCode(`${doc.title} ${slice}`),
      });
    }
    if (end >= clean.length) break;
    start += step;
    idx++;
  }
  return chunks;
}

export function retrieveRelevantKnowledgeChunks(
  docs: ProjectKnowledgeDoc[],
  query: string,
  maxChunks = 4,
  maxTotalChars = 2400
): {
  citations: KnowledgeCitation[];
  contextBlock: string;
} {
  if (!Array.isArray(docs) || docs.length === 0) {
    return { citations: [], contextBlock: '' };
  }

  const queryTokens = tokenizePortugueseAndCode(query);
  const querySet = new Set(queryTokens);

  const allChunks: Array<{ chunk: KnowledgeChunk; score: number }> = [];
  for (const doc of docs) {
    if (doc.active === false) continue;
    const titleTokens = new Set(tokenizePortugueseAndCode(doc.title));
    const chunks = chunkDocument(doc);
    for (const chunk of chunks) {
      let score = 0;
      if (querySet.size === 0) {
        score = chunk.chunkIndex === 0 ? 1 : 0.1;
      } else {
        const chunkSet = new Set(chunk.tokens);
        for (const qTok of querySet) {
          if (chunkSet.has(qTok)) score += 2;
          if (titleTokens.has(qTok)) score += 3;
        }
      }
      // Small recency tie-breaker
      score += Math.min(0.4, (doc.updatedAt || 0) / 1e14);
      allChunks.push({ chunk, score });
    }
  }

  allChunks.sort((a, b) => b.score - a.score);

  const picked: KnowledgeChunk[] = [];
  const seenKey = new Set<string>();
  let totalChars = 0;

  for (const item of allChunks) {
    if (picked.length >= maxChunks) break;
    if (querySet.size > 0 && item.score < 1 && picked.length > 0) break;
    const key = `${item.chunk.docId}:${item.chunk.chunkIndex}`;
    if (seenKey.has(key)) continue;
    if (totalChars + item.chunk.text.length > maxTotalChars && picked.length > 0) continue;
    seenKey.add(key);
    picked.push(item.chunk);
    totalChars += item.chunk.text.length;
  }

  if (picked.length === 0) {
    return { citations: [], contextBlock: '' };
  }

  const citations: KnowledgeCitation[] = picked.map((c) => ({
    docId: c.docId,
    title: c.title,
    docTitle: c.title,
    chunkIndex: c.chunkIndex,
    excerpt: c.text.slice(0, 220),
  }));

  const contextBlock = picked
    .map(
      (c, idx) =>
        `[Fonte ${idx + 1}: ${c.title}]\n${c.text}`
    )
    .join('\n\n');

  return { citations, contextBlock };
}

export function parseStoredKnowledgeDocs(raw: string | null): ProjectKnowledgeDoc[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (d): d is ProjectKnowledgeDoc =>
          Boolean(d) &&
          typeof d.id === 'string' &&
          typeof d.projectId === 'string' &&
          typeof d.title === 'string' &&
          typeof d.content === 'string'
      )
      .slice(0, 80);
  } catch {
    return [];
  }
}
