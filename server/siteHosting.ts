import {
  createProjectZipBytes,
  getMimeTypeForProjectPath,
  inferProjectFileType,
  normalizeProjectFilePath,
  sanitizeProjectFiles,
  type ProjectFileEntry,
  type ProjectFramework,
  type ProjectKind,
} from '../src/utils/projectSchema';

import {
  computeSiteVersionDiff,
  runSiteQaAudit,
  type SiteQaReport,
  type SiteVersionDiffSummary,
} from './siteQaEngine';

export type HostedStorageBackend = 'r2+kv' | 'kv' | 'r2' | 'local-disk' | 'edge-cache-ephemeral';

export interface HostedSiteVersion {
  versionId: string;
  createdAt: number;
  title: string;
  entrypoint: string;
  fileCount: number;
  html: string;
  files: ProjectFileEntry[];
}

export interface HostedSiteVersionSummary {
  versionId: string;
  createdAt: number;
  title: string;
  fileCount: number;
  diffSummary?: string;
}

export interface HostedSiteRecord {
  slug: string;
  title: string;
  projectType?: ProjectKind;
  framework?: ProjectFramework;
  entrypoint?: string;
  html: string;
  files?: ProjectFileEntry[];
  versions?: HostedSiteVersion[];
  qaScore?: number;
  qaIssuesCount?: number;
  qaAutoFixes?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface HostedSiteSummary {
  slug: string;
  title: string;
  url: string;
  projectType: ProjectKind;
  framework: ProjectFramework;
  entrypoint: string;
  fileCount: number;
  versionsCount: number;
  versions?: HostedSiteVersionSummary[];
  qaScore?: number;
  qaIssuesCount?: number;
  qaAutoFixes?: string[];
  durable?: boolean;
  storageBackend?: HostedStorageBackend;
  createdAt: number;
  updatedAt: number;
}

export const MAX_SITE_VERSIONS = 5;
export type { SiteQaReport, SiteVersionDiffSummary };

export function sanitizeSiteSlug(raw: string, fallback = 'meu-site'): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52);

  if (cleaned.length >= 2) return cleaned;
  return fallback;
}

export function extractSiteSlugFromPath(pathname: string): string | null {
  const parts = extractSiteRouteParts(pathname);
  return parts ? parts.slug : null;
}

export function extractSiteRouteParts(
  pathname: string
): { slug: string; subPath: string; unsafe?: boolean } | null {
  const raw = String(pathname || '').trim();
  const match = /^\/s\/([^/?#]+)(?:\/([^?#]*))?$/i.exec(raw);
  if (!match?.[1]) return null;

  let decodedSlug = match[1];
  try {
    decodedSlug = decodeURIComponent(decodedSlug);
  } catch {
    // keep raw segment
  }
  const slug = sanitizeSiteSlug(decodedSlug, '');
  if (!slug) return null;

  const rawSub = match[2] || '';
  if (!rawSub || rawSub === '/') {
    return { slug, subPath: '' };
  }

  let decodedSub = rawSub;
  try {
    decodedSub = decodeURIComponent(rawSub);
  } catch {
    return { slug, subPath: '', unsafe: true };
  }

  if (decodedSub.includes('..') || decodedSub.includes('\0') || decodedSub.includes('\\')) {
    return { slug, subPath: '', unsafe: true };
  }

  const normalized = normalizeProjectFilePath(decodedSub);
  if (!normalized) {
    return { slug, subPath: '', unsafe: true };
  }
  return { slug, subPath: normalized };
}

export function normalizeHostedRecord(record: HostedSiteRecord): HostedSiteRecord {
  const projectType: ProjectKind = record.projectType === 'game' ? 'game' : 'website';
  const framework: ProjectFramework = record.framework === 'react-vite' ? 'react-vite' : 'static';
  const entry = normalizeProjectFilePath(record.entrypoint || 'index.html') || 'index.html';

  let files: ProjectFileEntry[] = [];
  if (Array.isArray(record.files) && record.files.length > 0) {
    const check = sanitizeProjectFiles(record.files);
    if (check.ok) {
      files = check.files;
    }
  }
  if (files.length === 0 && typeof record.html === 'string' && record.html.trim()) {
    files = [{ path: entry, content: record.html, type: 'html' }];
  }

  return {
    ...record,
    projectType,
    framework,
    entrypoint: entry,
    files,
    versions: Array.isArray(record.versions) ? record.versions.slice(0, MAX_SITE_VERSIONS) : [],
  };
}

export function createSiteVersionSnapshot(existing: HostedSiteRecord): HostedSiteVersion {
  const norm = normalizeHostedRecord(existing);
  const files = norm.files || [];
  return {
    versionId: `v_${existing.updatedAt.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: existing.updatedAt,
    title: existing.title,
    entrypoint: norm.entrypoint || 'index.html',
    fileCount: files.length || 1,
    html: existing.html,
    files,
  };
}

export function injectHostedBaseHref(html: string, slug: string): string {
  const safeSlug = sanitizeSiteSlug(slug, '');
  if (!safeSlug || !html) return html;
  if (/<base\b/i.test(html)) return html;
  const baseTag = `<base href="/s/${safeSlug}/" />`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>\n  ${baseTag}`);
  }
  return html;
}

export function resolveHostedAssetResponse(
  record: HostedSiteRecord,
  subPath: string
): { content: string; contentType: string; resolvedPath: string } | null {
  const norm = normalizeHostedRecord(record);
  const files = norm.files || [];
  const entryPath = norm.entrypoint || 'index.html';

  if (!subPath) {
    const entryFile = files.find((f) => f.path === entryPath) || files.find((f) => f.type === 'html');
    const rawHtml = entryFile ? entryFile.content : record.html;
    return {
      content: injectHostedBaseHref(rawHtml, norm.slug),
      contentType: 'text/html; charset=utf-8',
      resolvedPath: entryFile?.path || entryPath,
    };
  }

  const exact =
    files.find((f) => f.path === subPath) ||
    files.find((f) => f.path.toLowerCase() === subPath.toLowerCase());
  if (exact) {
    const ct = getMimeTypeForProjectPath(exact.path);
    return {
      content: ct.startsWith('text/html') ? injectHostedBaseHref(exact.content, norm.slug) : exact.content,
      contentType: ct,
      resolvedPath: exact.path,
    };
  }

  // Clean URL fallback: /s/slug/sobre -> sobre.html or sobre/index.html
  if (!subPath.includes('.')) {
    const htmlAlt =
      files.find((f) => f.path.toLowerCase() === `${subPath.toLowerCase()}.html`) ||
      files.find((f) => f.path.toLowerCase() === `${subPath.toLowerCase()}/index.html`);
    if (htmlAlt) {
      return {
        content: injectHostedBaseHref(htmlAlt.content, norm.slug),
        contentType: 'text/html; charset=utf-8',
        resolvedPath: htmlAlt.path,
      };
    }
  }

  return null;
}

export function validateIncomingHostedPayload(body: {
  slug?: string;
  title?: string;
  html?: string;
  projectType?: string;
  framework?: string;
  entrypoint?: string;
  files?: Array<{ path: string; content: string; type?: string }>;
}):
  | {
      ok: true;
      slug: string;
      title: string;
      projectType: ProjectKind;
      framework: ProjectFramework;
      entrypoint: string;
      html: string;
      files: ProjectFileEntry[];
      qaReport?: SiteQaReport;
    }
  | { ok: false; error: string } {
  const projectType: ProjectKind = body?.projectType === 'game' ? 'game' : 'website';
  const framework: ProjectFramework = body?.framework === 'react-vite' ? 'react-vite' : 'static';

  let files: ProjectFileEntry[] = [];
  if (Array.isArray(body?.files) && body.files.length > 0) {
    const sanitized = sanitizeProjectFiles(
      body.files.map((f) => ({
        path: String(f?.path || ''),
        content: typeof f?.content === 'string' ? f.content : '',
        type: inferProjectFileType(String(f?.path || '')),
      }))
    );
    if (!sanitized.ok) {
      return { ok: false, error: sanitized.error };
    }
    files = sanitized.files;
  }

  const rawEntry = normalizeProjectFilePath(body?.entrypoint || 'index.html') || 'index.html';
  const entryFile =
    files.find((f) => f.path === rawEntry) ||
    files.find((f) => f.type === 'html') ||
    null;

  const rawHtml =
    (typeof body?.html === 'string' && body.html.trim()) ||
    entryFile?.content?.trim() ||
    '';

  if (!rawHtml || rawHtml.length > 2 * 1024 * 1024) {
    return { ok: false, error: 'Código HTML de entrada ausente ou acima de 2 MB.' };
  }

  const inferredTitle =
    (typeof body?.title === 'string' && body.title.trim().slice(0, 72)) ||
    extractSiteTitleFromHtml(rawHtml, 'Site LOID AI');

  const preparedEntryHtml = prepareHostedSiteHtml(rawHtml, inferredTitle);
  const qaReport = projectType === 'website' ? runSiteQaAudit(preparedEntryHtml, inferredTitle) : undefined;
  const finalEntryHtml = qaReport ? qaReport.fixedHtml : preparedEntryHtml;
  const effectiveEntry = entryFile?.path || rawEntry;

  if (files.length === 0) {
    files = [{ path: effectiveEntry, content: finalEntryHtml, type: 'html' }];
  } else {
    files = files.map((f) =>
      f.path === effectiveEntry ? { ...f, content: finalEntryHtml, type: 'html' } : f
    );
  }

  const slug = sanitizeSiteSlug(
    typeof body?.slug === 'string' && body.slug.trim() ? body.slug : inferredTitle,
    `site-${Date.now().toString(36)}`
  );

  return {
    ok: true,
    slug,
    title: inferredTitle,
    projectType,
    framework,
    entrypoint: effectiveEntry,
    html: finalEntryHtml,
    files,
    qaReport,
  };
}

export function buildHostedSiteZipBytes(record: HostedSiteRecord): Uint8Array {
  const norm = normalizeHostedRecord(record);
  const files = norm.files || [{ path: 'index.html', content: norm.html, type: 'html' }];
  return createProjectZipBytes([
    ...files.map((f) => ({ path: f.path, content: f.content })),
    {
      path: 'loid.project.json',
      content: JSON.stringify(
        {
          schemaVersion: 1,
          projectType: norm.projectType || 'website',
          name: norm.title,
          slug: norm.slug,
          framework: norm.framework || 'static',
          entrypoint: norm.entrypoint || 'index.html',
          fileCount: files.length,
        },
        null,
        2
      ),
    },
  ]);
}

export function toHostedSiteSummary(
  record: HostedSiteRecord,
  storageMeta?: { durable: boolean; storageBackend: HostedStorageBackend }
): HostedSiteSummary {
  const norm = normalizeHostedRecord(record);
  const currentFiles = norm.files || [];
  const versions = Array.isArray(norm.versions) ? norm.versions : [];
  return {
    slug: norm.slug,
    title: norm.title,
    url: `/s/${norm.slug}`,
    projectType: norm.projectType || 'website',
    framework: norm.framework || 'static',
    entrypoint: norm.entrypoint || 'index.html',
    fileCount: currentFiles.length || 1,
    versionsCount: versions.length,
    versions: versions.map((v) => {
      const diff = computeSiteVersionDiff(currentFiles, v.files || []);
      return {
        versionId: v.versionId,
        createdAt: v.createdAt,
        title: v.title,
        fileCount: v.fileCount,
        diffSummary: diff.summaryText,
      };
    }),
    ...(record.qaScore !== undefined ? { qaScore: record.qaScore } : {}),
    ...(record.qaIssuesCount !== undefined ? { qaIssuesCount: record.qaIssuesCount } : {}),
    ...(record.qaAutoFixes ? { qaAutoFixes: record.qaAutoFixes } : {}),
    ...(storageMeta ? { durable: storageMeta.durable, storageBackend: storageMeta.storageBackend } : {}),
    createdAt: norm.createdAt,
    updatedAt: norm.updatedAt,
  };
}

function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

export function extractSiteTitleFromHtml(html: string, fallback = 'Site LOID AI'): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html || '');
  if (titleMatch?.[1]) {
    const clean = decodeBasicHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 72);
    if (clean) return clean;
  }
  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html || '');
  if (h1Match?.[1]) {
    const clean = decodeBasicHtmlEntities(h1Match[1].replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 72);
    if (clean) return clean;
  }
  return fallback;
}

const ANTI_FLASH_BASE_STYLE =
  '<style id="loid-site-base">html{background:#09090d}body:not([class*="bg-white"]):not([class*="bg-stone"]):not([class*="bg-slate-50"]):not([class*="bg-zinc-50"]){background-color:#09090d;color:#f4f4f6}</style>';

export function prepareHostedSiteHtml(html: string, title: string): string {
  const trimmed = String(html || '').trim();
  if (!trimmed) {
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>${ANTI_FLASH_BASE_STYLE}<title>${title.replace(/</g, '&lt;')}</title></head><body><h1>${title.replace(/</g, '&lt;')}</h1></body></html>`;
  }

  let out = trimmed;
  if (!/<!doctype\s+html/i.test(out) && !/<html[\s>]/i.test(out)) {
    out = `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8"/>\n<meta name="viewport" content="width=device-width, initial-scale=1"/>\n${ANTI_FLASH_BASE_STYLE}\n<title>${title.replace(/</g, '&lt;')}</title>\n</head>\n<body>\n${out}\n</body>\n</html>`;
  } else {
    if (!/name=["']viewport["']/i.test(out) && /<\/head>/i.test(out)) {
      out = out.replace(
        /<\/head>/i,
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n</head>'
      );
    }
    if (!out.includes('loid-site-base') && /<head[^>]*>/i.test(out)) {
      out = out.replace(/<head([^>]*)>/i, `<head$1>\n${ANTI_FLASH_BASE_STYLE}`);
    }
  }
  return out;
}

export const HOSTED_SITE_SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
};

export function renderSiteNotFoundHtml(slug: string): string {
  const safeSlug = sanitizeSiteSlug(slug, 'meu-site');
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Site /s/${safeSlug} · LOID AI</title>
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#08080C;color:#F3F2F4;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px">
  <div style="max-width:420px;border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:28px 24px;background:rgba(20,20,28,0.88)">
    <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(200,50,73,0.16);color:#E05267;font-size:12px;font-weight:700;margin-bottom:12px">/s/${safeSlug}</div>
    <h1 style="margin:0 0 8px;font-size:20px;color:#F3F2F4">Site ainda não publicado aqui</h1>
    <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#9693A0">Abra o LOID Studios, gere ou selecione seu site e clique em <strong style="color:#fff">Publicar</strong> para ativar este endereço.</p>
    <a href="/" style="display:inline-block;padding:10px 18px;border-radius:12px;background:#C83249;color:#fff;text-decoration:none;font-weight:700;font-size:13px">Voltar ao LOID Studios</a>
  </div>
</body>
</html>`;
}

const memorySites = new Map<string, HostedSiteRecord>();

export function listMemorySites(): HostedSiteRecord[] {
  return Array.from(memorySites.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getMemorySite(slug: string): HostedSiteRecord | null {
  return memorySites.get(sanitizeSiteSlug(slug)) || null;
}

export function saveMemorySite(record: HostedSiteRecord): HostedSiteRecord {
  const norm = normalizeHostedRecord(record);
  memorySites.set(norm.slug, norm);
  return norm;
}

export function deleteMemorySite(slug: string): boolean {
  return memorySites.delete(sanitizeSiteSlug(slug));
}
