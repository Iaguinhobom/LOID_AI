export type ProjectKind = 'website' | 'game';
export type ProjectFramework = 'static' | 'react-vite';
export type ProjectFileType = 'html' | 'css' | 'js' | 'json' | 'svg' | 'md' | 'txt';

export interface ProjectFileEntry {
  path: string;
  content: string;
  type: ProjectFileType;
}

export interface LoidProjectManifest {
  schemaVersion: 1;
  projectType: ProjectKind;
  name: string;
  slug: string;
  framework: ProjectFramework;
  entrypoint: string;
  files: ProjectFileEntry[];
  updatedAt?: number;
}

export const MAX_PROJECT_FILES = 48;
export const MAX_PROJECT_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_PROJECT_TOTAL_BYTES = 8 * 1024 * 1024;

export function inferProjectFileType(filepath: string): ProjectFileType {
  const lower = filepath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'js';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.md')) return 'md';
  return 'txt';
}

export function getMimeTypeForProjectPath(filepath: string): string {
  const lower = filepath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

/**
 * Strictly normalizes and validates relative project paths.
 * Rejects path traversal (..), absolute roots (/), backslashes at root, null bytes, and deep nesting.
 */
export function normalizeProjectFilePath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  let cleaned = rawPath.trim();
  if (!cleaned || cleaned.includes('\0')) return null;

  // Reject Windows drive letters or protocol prefixes
  if (/^[a-zA-Z]:/.test(cleaned) || /^[a-zA-Z]+:\/\//.test(cleaned)) return null;

  cleaned = cleaned.replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^\/+/, '');
  if (!cleaned) return null;

  const segments = cleaned.split('/').filter(Boolean);
  if (segments.length === 0 || segments.length > 6) return null;

  for (const seg of segments) {
    if (seg === '.' || seg === '..') return null;
    if (!/^[a-zA-Z0-9._-]+$/.test(seg)) return null;
  }

  const normalized = segments.join('/');
  if (normalized.length > 140) return null;
  return normalized;
}

export function sanitizeProjectFiles(
  rawFiles: Array<{ path: string; content: string; type?: ProjectFileType }>
): { ok: true; files: ProjectFileEntry[] } | { ok: false; error: string } {
  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    return { ok: false, error: 'O projeto precisa conter ao menos 1 arquivo.' };
  }
  if (rawFiles.length > MAX_PROJECT_FILES) {
    return { ok: false, error: `O projeto excede o limite de ${MAX_PROJECT_FILES} arquivos.` };
  }

  const byPath = new Map<string, ProjectFileEntry>();
  let totalBytes = 0;

  for (const item of rawFiles) {
    const safePath = normalizeProjectFilePath(item.path);
    if (!safePath) {
      return { ok: false, error: `Caminho de arquivo inválido ou inseguro: "${String(item.path).slice(0, 60)}"` };
    }
    const content = typeof item.content === 'string' ? item.content : '';
    const byteSize = new TextEncoder().encode(content).byteLength;
    if (byteSize > MAX_PROJECT_FILE_BYTES) {
      return { ok: false, error: `Arquivo "${safePath}" excede o limite de 2 MB.` };
    }
    totalBytes += byteSize;
    if (totalBytes > MAX_PROJECT_TOTAL_BYTES) {
      return { ok: false, error: 'Tamanho total do projeto excede o limite de 8 MB.' };
    }
    byPath.set(safePath, {
      path: safePath,
      content,
      type: item.type || inferProjectFileType(safePath),
    });
  }

  return { ok: true, files: Array.from(byPath.values()) };
}

function normalizeUnclosedHtml(raw: string): string {
  let cleaned = raw.trim().replace(/```+$/g, '').trim();
  if (!cleaned) return '';
  if (/<html[\s>]/i.test(cleaned) || /<!doctype\s+html/i.test(cleaned)) {
    if (!/<\/body>/i.test(cleaned) && /<body[\s>]/i.test(cleaned)) cleaned += '\n</body>';
    if (!/<\/html>/i.test(cleaned)) cleaned += '\n</html>';
  }
  return cleaned;
}

/**
 * Extracts multi-file projects (e.g. ```html:index.html, ```html:sobre.html, ```css:assets/css/styles.css,
 * ```js:assets/js/app.js) or gracefully falls back to single HTML block extraction.
 */
export function extractProjectFilesFromResponse(
  reply: string,
  options?: { projectType?: ProjectKind; defaultEntry?: string }
): ProjectFileEntry[] {
  const text = String(reply || '');
  const defaultEntry = options?.defaultEntry || 'index.html';
  const collected = new Map<string, ProjectFileEntry>();

  const fenceRegex = /```([a-zA-Z0-9_-]*)(?::([^\s`\n]+))?\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let unnamedHtmlCount = 0;

  while ((match = fenceRegex.exec(text)) !== null) {
    const lang = (match[1] || '').toLowerCase();
    const rawExplicitPath = match[2]?.trim() || '';
    const rawBody = match[3] || '';
    if (!rawBody.trim()) continue;

    let candidatePath = rawExplicitPath ? normalizeProjectFilePath(rawExplicitPath) : null;

    if (!candidatePath) {
      if (lang === 'html' || lang === 'htm') {
        candidatePath = unnamedHtmlCount === 0 ? defaultEntry : `page-${unnamedHtmlCount + 1}.html`;
        unnamedHtmlCount++;
      } else if (lang === 'css') {
        candidatePath = 'assets/css/styles.css';
      } else if (lang === 'js' || lang === 'javascript') {
        candidatePath = 'assets/js/app.js';
      } else if (lang === 'json' && /"schemaVersion"|"projectType"|"assets"/i.test(rawBody)) {
        candidatePath = 'loid.project.json';
      }
    }

    if (!candidatePath) continue;
    const type = inferProjectFileType(candidatePath);
    const content = type === 'html' ? normalizeUnclosedHtml(rawBody) : rawBody.trimEnd() + '\n';
    collected.set(candidatePath, {
      path: candidatePath,
      content,
      type,
    });
  }

  // Handle unclosed streaming fence fallback if nothing closed cleanly
  if (collected.size === 0) {
    const openFence = /```(?:html|htm)?:?([^\s`\n]+)?\n([\s\S]+)$/i.exec(text);
    if (openFence?.[2]?.trim() && /<(?:!doctype\s+html|html|body|main|section|canvas)/i.test(openFence[2])) {
      const explicit = openFence[1] ? normalizeProjectFilePath(openFence[1]) : null;
      const safePath = explicit || defaultEntry;
      collected.set(safePath, {
        path: safePath,
        content: normalizeUnclosedHtml(openFence[2]),
        type: 'html',
      });
    }
  }

  // Raw HTML fallback without fences
  if (collected.size === 0) {
    const rawHtmlIdx = text.search(/<!doctype\s+html|<html[\s>]|<body[\s>]/i);
    if (rawHtmlIdx !== -1) {
      const slice = text.slice(rawHtmlIdx);
      const endMatch = /<\/html>/i.exec(slice);
      const html = endMatch ? slice.slice(0, endMatch.index + endMatch[0].length) : normalizeUnclosedHtml(slice);
      collected.set(defaultEntry, {
        path: defaultEntry,
        content: html,
        type: 'html',
      });
    }
  }

  return Array.from(collected.values());
}

/**
 * Resolves a relative link/src path inside a multi-file project (e.g. "./assets/css/styles.css" -> "assets/css/styles.css").
 */
export function resolveRelativeProjectAsset(
  files: ProjectFileEntry[],
  refPath: string,
  fromHtmlPath = 'index.html'
): ProjectFileEntry | null {
  const cleanRef = String(refPath || '').split(/[?#]/)[0].trim();
  if (!cleanRef || /^https?:\/\//i.test(cleanRef) || cleanRef.startsWith('data:') || cleanRef.startsWith('mailto:') || cleanRef.startsWith('tel:')) {
    return null;
  }

  const baseDirParts = fromHtmlPath.includes('/') ? fromHtmlPath.split('/').slice(0, -1) : [];
  const rawParts = cleanRef.startsWith('/')
    ? cleanRef.slice(1).split('/')
    : [...baseDirParts, ...cleanRef.split('/')];

  const resolved: string[] = [];
  for (const part of rawParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }
  const target = resolved.join('/');
  return (
    files.find((f) => f.path === target) ||
    files.find((f) => f.path.toLowerCase() === target.toLowerCase()) ||
    null
  );
}

function rewriteRelativeEsModuleImports(
  code: string,
  fromFilePath: string,
  files: ProjectFileEntry[]
): string {
  const resolveSpec = (rawSpec: string): string => {
    if (!rawSpec.startsWith('./') && !rawSpec.startsWith('../') && !rawSpec.startsWith('/')) {
      return rawSpec;
    }
    const target = resolveRelativeProjectAsset(files, rawSpec, fromFilePath);
    return target ? `@loid/${target.path}` : rawSpec;
  };

  let out = code.replace(
    /(\b(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?)(["'])([^"']+)\2/g,
    (_m, prefix, q, spec) => `${prefix}${q}${resolveSpec(spec)}${q}`
  );
  out = out.replace(
    /(\bimport\s*\(\s*)(["'])([^"']+)\2(\s*\))/g,
    (_m, prefix, q, spec, suffix) => `${prefix}${q}${resolveSpec(spec)}${q}${suffix}`
  );
  return out;
}

function isEsModuleCode(code: string): boolean {
  return /^\s*(?:import|export)\s+/m.test(code);
}

/**
 * Bundles a multi-file static website or modular ES-module game into a self-contained HTML string
 * for sandboxed iframe srcDoc preview, inlining CSS/JS and resolving ES module imports via importmap.
 */
export function bundleProjectForSrcDoc(
  files: ProjectFileEntry[],
  activeHtmlPath = 'index.html'
): string {
  const htmlFiles = files.filter((f) => f.type === 'html');
  const entry =
    files.find((f) => f.path === activeHtmlPath) ||
    files.find((f) => f.path === 'index.html') ||
    htmlFiles[0];

  if (!entry) return '';

  let html = entry.content;

  // Inline matching <link rel="stylesheet" href="..."> tags from project files
  html = html.replace(/<link\b([^>]*?)href=["']([^"']+)["']([^>]*)>/gi, (full, pre, href, post) => {
    const attrs = `${pre} ${post}`;
    if (!/rel=["']?stylesheet["']?/i.test(attrs) && !href.toLowerCase().endsWith('.css')) {
      return full;
    }
    const asset = resolveRelativeProjectAsset(files, href, entry.path);
    if (!asset || asset.type !== 'css') return full;
    return `<style data-loid-file="${asset.path}">\n${asset.content}\n</style>`;
  });

  const jsFiles = files.filter((f) => f.type === 'js');
  const jsonFiles = files.filter((f) => f.type === 'json');
  const hasModuleScriptTag = /<script\b[^>]*type=["']module["'][^>]*>/i.test(html);
  const usesEsModules = hasModuleScriptTag || jsFiles.some((f) => isEsModuleCode(f.content));

  if (usesEsModules) {
    const imports: Record<string, string> = {};
    for (const jf of jsFiles) {
      const rewritten = rewriteRelativeEsModuleImports(jf.content, jf.path, files);
      imports[`@loid/${jf.path}`] = `data:text/javascript;charset=utf-8,${encodeURIComponent(rewritten)}`;
    }
    for (const jsonF of jsonFiles) {
      imports[`@loid/${jsonF.path}`] = `data:text/javascript;charset=utf-8,${encodeURIComponent(
        `export default ${jsonF.content.trim() || '{}'};`
      )}`;
    }
    const importMapTag = `<script type="importmap">\n${JSON.stringify({ imports }, null, 2).replace(/<\/script>/gi, '<\\/script>')}\n</script>`;
    if (/<head\b[^>]*>/i.test(html)) {
      html = html.replace(/<head\b([^>]*)>/i, `<head$1>\n${importMapTag}`);
    } else {
      html = `${importMapTag}\n${html}`;
    }
  }

  // Inline or rewrite <script src="..."></script> tags from project files
  html = html.replace(/<script\b([^>]*?)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (full, pre, src, post) => {
    const asset = resolveRelativeProjectAsset(files, src, entry.path);
    if (!asset || asset.type !== 'js') return full;
    const isModuleTag = /type=["']module["']/i.test(`${pre} ${post}`) || isEsModuleCode(asset.content);
    if (usesEsModules && isModuleTag) {
      return `<script type="module" data-loid-file="${asset.path}">import '@loid/${asset.path}';</script>`;
    }
    const safeJs = asset.content.replace(/<\/script>/gi, '<\\/script>');
    return `<script data-loid-file="${asset.path}">\n${safeJs}\n</script>`;
  });

  // Fallback: if project has CSS/non-module JS files that weren't referenced via tags, inject them safely
  for (const cssFile of files.filter((f) => f.type === 'css')) {
    if (!html.includes(`data-loid-file="${cssFile.path}"`) && !html.includes(cssFile.path)) {
      const styleTag = `<style data-loid-file="${cssFile.path}">\n${cssFile.content}\n</style>`;
      html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${styleTag}\n</head>`) : `${styleTag}\n${html}`;
    }
  }

  for (const jsFile of jsFiles) {
    if (usesEsModules && isEsModuleCode(jsFile.content)) continue;
    if (!html.includes(`data-loid-file="${jsFile.path}"`) && !html.includes(jsFile.path)) {
      const safeJs = jsFile.content.replace(/<\/script>/gi, '<\\/script>');
      const scriptTag = `<script data-loid-file="${jsFile.path}">\n${safeJs}\n</script>`;
      html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${scriptTag}\n</body>`) : `${html}\n${scriptTag}`;
    }
  }

  // Multi-page preview navigation bridge inside sandboxed srcDoc
  if (htmlFiles.length > 1 && !html.includes('loid-multipage-bridge')) {
    const pageListJson = JSON.stringify(htmlFiles.map((f) => f.path));
    const bridge = `<script id="loid-multipage-bridge">
(function(){
  var pages = ${pageListJson};
  document.addEventListener('click', function(ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var href = (a.getAttribute('href') || '').trim();
    if (!href || href.startsWith('#') || /^https?:\\/\\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:')) return;
    var clean = href.split(/[?#]/)[0].replace(/^\\.\\//, '').replace(/^\\//, '');
    if (!clean) clean = 'index.html';
    if (pages.indexOf(clean) !== -1 || pages.indexOf(clean + '.html') !== -1) {
      ev.preventDefault();
      var target = pages.indexOf(clean) !== -1 ? clean : clean + '.html';
      try { window.parent.postMessage({ source: 'loid-preview', type: 'navigate', page: target }, '*'); } catch(e) {}
    }
  }, true);
})();
</script>`;
    html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${bridge}\n</body>`) : `${html}\n${bridge}`;
  }

  return html;
}

export function buildProjectManifest(params: {
  name: string;
  slug: string;
  projectType?: ProjectKind;
  framework?: ProjectFramework;
  entrypoint?: string;
  files: ProjectFileEntry[];
}): LoidProjectManifest {
  const entry =
    params.entrypoint && params.files.some((f) => f.path === params.entrypoint)
      ? params.entrypoint
      : params.files.find((f) => f.type === 'html')?.path || 'index.html';

  return {
    schemaVersion: 1,
    projectType: params.projectType || 'website',
    name: params.name.trim().slice(0, 72) || params.slug,
    slug: params.slug,
    framework: params.framework || 'static',
    entrypoint: entry,
    files: params.files,
    updatedAt: Date.now(),
  };
}

// ============================================================================
// Pure-TypeScript Zero-Dependency ZIP Exporter (CRC32 + STORE method)
// ============================================================================

const ZIP_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = ZIP_CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createProjectZipBytes(
  entries: Array<{ path: string; content: string | Uint8Array }>
): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;
  let fileCount = 0;

  for (const entry of entries) {
    const safePath = normalizeProjectFilePath(entry.path);
    if (!safePath) continue;
    const nameBytes = encoder.encode(safePath);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = computeCrc32(dataBytes);

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE (0)
    lv.setUint16(10, 0, true); // time
    lv.setUint16(12, 0x5421, true); // date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localChunks.push(localHeader, dataBytes);
    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
    fileCount++;
  }

  let centralSize = 0;
  for (const c of centralChunks) centralSize += c.length;

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, fileCount, true);
  ev.setUint16(10, fileCount, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  result.set(eocd, cursor);
  return result;
}

export function createProjectZipBlob(manifest: LoidProjectManifest): Blob {
  const entries = [
    ...manifest.files.map((f) => ({ path: f.path, content: f.content })),
    {
      path: 'loid.project.json',
      content: JSON.stringify(
        {
          schemaVersion: manifest.schemaVersion,
          projectType: manifest.projectType,
          name: manifest.name,
          slug: manifest.slug,
          framework: manifest.framework,
          entrypoint: manifest.entrypoint,
          fileCount: manifest.files.length,
        },
        null,
        2
      ),
    },
  ];
  const zipBytes = createProjectZipBytes(entries);
  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  return new Blob([copy.buffer], { type: 'application/zip' });
}
