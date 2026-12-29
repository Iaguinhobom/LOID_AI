export interface VideoEmbedServer {
  label: string;
  url: string;
}

/**
 * Strict sandbox for movie/series embed players:
 * allows playback & fullscreen scripts/forms while blocking popups, popunders,
 * and top-level redirects to Google or ad networks on click.
 */
export const VIDEO_EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-presentation';

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'file'; filename: string; language: string; code: string }
  | {
      type: 'audio';
      title: string;
      artist?: string;
      duration?: string;
      cover?: string;
      url: string;
      downloadUrl?: string;
      sourceUrl?: string;
      ext?: string;
    }
  | {
      type: 'video';
      title: string;
      url: string;
      downloadUrl?: string;
      directUrl?: string;
      embedUrl?: string;
      embedServers?: VideoEmbedServer[];
      source?: string;
    }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'image'; alt: string; src: string }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; href: string };

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/media/proxy?') || trimmed.startsWith('/api/media/hls-audio?')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/media/proxy?')) return true;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

function parseKeyValueLines(lines: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

function parseEmbedServers(raw?: string): VideoEmbedServer[] {
  if (!raw) return [];
  const items: VideoEmbedServer[] = [];
  for (const part of raw.split(/\s*;\s*/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const pipeIdx = trimmed.indexOf('|');
    const label = pipeIdx !== -1 ? trimmed.slice(0, pipeIdx).trim() : `Servidor ${items.length + 1}`;
    const url = pipeIdx !== -1 ? trimmed.slice(pipeIdx + 1).trim() : trimmed;
    if (isSafeHttpUrl(url) && !items.some((x) => x.url === url)) {
      items.push({ label: label || `Servidor ${items.length + 1}`, url });
    }
  }
  return items;
}

function findBalancedJsonEnd(text: string, startIdx: number): number {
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

function stripRawManifestJsonClient(segment: string): string {
  if (!segment.includes('schemaVersion')) return segment;
  let out = segment;
  let searchFrom = 0;
  while (searchFrom < out.length) {
    const idx = out.indexOf('{', searchFrom);
    if (idx === -1) break;
    const endIdx = findBalancedJsonEnd(out, idx);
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

export function sanitizeClientChatOutput(input: string): string {
  if (!input) return '';
  const parts = input.replace(/\r\n/g, '\n').split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      let s = part;
      s = s.replace(/<ElicitationsGroup\b[\s\S]*?<\/ElicitationsGroup>/gi, ' ');
      s = s.replace(/<ElicitationsGroup\b[^>]*\/?>|<Elicitation\b[^>]*\/?>|<\/ElicitationsGroup>|<\/Elicitation>/gi, ' ');
      s = s.replace(/<Carousel\b[\s\S]*?<\/Carousel>/gi, ' ');
      s = s.replace(/<Carousel\b[^>]*\/?>|<\/Carousel>/gi, ' ');
      s = s.replace(/<Video\b[^>]*component_placeholder_id=[^>]*>[\s\S]*?<\/Video>/gi, ' ');
      s = s.replace(/<Video\b[^>]*component_placeholder_id=[^>]*\/?>/gi, ' ');
      s = s.replace(/<Video\b[^>]*source=["']youtube["'][^>]*\/?>/gi, ' ');
      s = s.replace(/<Image\b[^>]*agent=[^>]*>[\s\S]*?<\/Image>/gi, ' ');
      s = s.replace(/<Image\b[^>]*agent=[^>]*\/?>|<Image\b[^>]*component_placeholder_id=[^>]*\/?>/gi, ' ');
      s = s.replace(/<\/Image>|<\/Video>/gi, ' ');
      s = s.replace(/<Expansion\b[^>]*>([\s\S]*?)<\/Expansion>/gi, '$1');
      s = s.replace(/(?:^|[\s>])term\s*=\s*["'][^"']*["']\s*>([\s\S]*?)<\/Expansion>/gi, ' $1');
      s = s.replace(/<Expansion\b[^>]*\/?>|<\/Expansion>/gi, '');
      s = s.replace(/(^|\n)\s*term\s*=\s*["'][^"']*["']\s*>/gi, '$1');
      s = stripRawManifestJsonClient(s);
      return s;
    })
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const normalized = sanitizeClientChatOutput(input);
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // Custom structured blocks: :::audio ... ::: or :::video ... :::
    const customMatch = /^:::(audio|video)\s*$/i.exec(line.trim());
    if (customMatch) {
      const kind = customMatch[1].toLowerCase() as 'audio' | 'video';
      const inner: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        inner.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const kv = parseKeyValueLines(inner);
      if (kind === 'audio' && kv.url && isSafeHttpUrl(kv.url)) {
        blocks.push({
          type: 'audio',
          title: kv.title || 'Faixa de áudio',
          artist: kv.artist,
          duration: kv.duration,
          cover: kv.cover && isSafeImageUrl(kv.cover) ? kv.cover : undefined,
          url: kv.url,
          downloadUrl: kv.downloadUrl && isSafeHttpUrl(kv.downloadUrl) ? kv.downloadUrl : kv.url,
          sourceUrl: kv.sourceUrl && isSafeHttpUrl(kv.sourceUrl) ? kv.sourceUrl : undefined,
          ext: kv.ext,
        });
      } else if (kind === 'video') {
        const safeUrl = kv.url && isSafeHttpUrl(kv.url) ? kv.url : '';
        const safeEmbed = kv.embedUrl && isSafeHttpUrl(kv.embedUrl) ? kv.embedUrl : undefined;
        const embedServers = parseEmbedServers(kv.embedServers);
        if (safeEmbed && !embedServers.some((s) => s.url === safeEmbed)) {
          embedServers.unshift({ label: 'Servidor 1', url: safeEmbed });
        }
        const effectiveEmbed = safeEmbed || embedServers[0]?.url;
        if (safeUrl || effectiveEmbed) {
          const safeDl = kv.downloadUrl && isSafeHttpUrl(kv.downloadUrl) ? kv.downloadUrl : safeUrl || undefined;
          const safeDirect = kv.directUrl && isSafeHttpUrl(kv.directUrl) ? kv.directUrl : undefined;
          blocks.push({
            type: 'video',
            title: kv.title || 'Vídeo MP4',
            url: safeUrl,
            downloadUrl: safeDl,
            directUrl: safeDirect,
            embedUrl: effectiveEmbed,
            embedServers: embedServers.length > 0 ? embedServers : undefined,
            source: kv.source,
          });
        }
      }
      continue;
    }

    // Fenced code block (supports both ```ts and named file blocks ```ts:src/app.ts or ```html:index.html)
    const fenceMatch = /^```([^\s`]*)(?:\s+(.*))?\s*$/.exec(line.trim());
    if (fenceMatch) {
      const rawLangToken = fenceMatch[1] || '';
      const extraMeta = (fenceMatch[2] || '').trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const code = codeLines.join('\n');

      // Check for lang:filename syntax OR filename=xxx meta
      let filename = '';
      let language = rawLangToken;
      const colonIdx = rawLangToken.indexOf(':');
      if (colonIdx !== -1) {
        language = rawLangToken.slice(0, colonIdx);
        filename = rawLangToken.slice(colonIdx + 1).trim();
      } else if (extraMeta) {
        const fileAttr = /(?:file(?:name)?=)?["']?([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)["']?/.exec(extraMeta);
        if (fileAttr) filename = fileAttr[1];
      }

      if (filename) {
        blocks.push({ type: 'file', filename, language: language || 'text', code });
      } else {
        blocks.push({ type: 'code', language: rawLangToken, code });
      }
      continue;
    }

    // Standalone Markdown image block ![alt](url)
    const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line.trim());
    if (imgMatch && isSafeImageUrl(imgMatch[2])) {
      blocks.push({
        type: 'image',
        alt: imgMatch[1].trim() || 'Imagem',
        src: imgMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3 | 4,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // Markdown Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(lines[i + 1])
    ) {
      const splitCells = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = splitCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitCells(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered or ordered list
    const ulMatch = /^\s*[-*•]\s+(.+)$/.exec(line);
    const olMatch = /^\s*\d+\.\s+(.+)$/.exec(line);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        const m = ordered ? /^\s*\d+\.\s+(.+)$/.exec(cur) : /^\s*[-*•]\s+(.+)$/.exec(cur);
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^:::(audio|video)\s*$/i.test(lines[i].trim()) &&
      !/^```/.test(lines[i].trim()) &&
      !/^!\[[^\]]*\]\([^)\s]+\)\s*$/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join('\n') });
  }

  return blocks;
}

export function tokenizeInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern =
    /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*[^*\n]+\*)|(\[[^\]\n]+\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|\/api\/media\/(?:proxy|hls-audio)\?[^\s)]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    const full = match[0];
    if (match[1]) {
      tokens.push({ type: 'code', value: full.slice(1, -1) });
    } else if (match[2]) {
      tokens.push({ type: 'bold', value: full.slice(2, -2) });
    } else if (match[3]) {
      tokens.push({ type: 'strike', value: full.slice(2, -2) });
    } else if (match[4]) {
      tokens.push({ type: 'italic', value: full.slice(1, -1) });
    } else if (match[5]) {
      const linkMatch = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(full);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        tokens.push({ type: 'link', label: linkMatch[1], href: linkMatch[2] });
      } else {
        tokens.push({ type: 'text', value: full });
      }
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}
