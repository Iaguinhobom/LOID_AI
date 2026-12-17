import type { ProjectFileEntry, ProjectFramework, ProjectKind } from './projectSchema';

export interface SiteVersionSummary {
  versionId: string;
  createdAt: number;
  title: string;
  fileCount: number;
  diffSummary?: string;
}

export interface LocalPublishedSite {
  slug: string;
  title: string;
  html: string;
  url: string;
  projectType?: ProjectKind;
  framework?: ProjectFramework;
  entrypoint?: string;
  files?: ProjectFileEntry[];
  versions?: SiteVersionSummary[];
  durable?: boolean;
  storageBackend?: string;
  qaScore?: number;
  qaIssuesCount?: number;
  qaAutoFixes?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MergedPublishedSiteItem {
  slug: string;
  title: string;
  url: string;
  createdAt?: number;
  updatedAt: number;
  html?: string;
  projectType?: ProjectKind;
  framework?: ProjectFramework;
  entrypoint?: string;
  fileCount?: number;
  files?: ProjectFileEntry[];
  versionsCount?: number;
  versions?: SiteVersionSummary[];
  durable?: boolean;
  storageBackend?: string;
  qaScore?: number;
  qaIssuesCount?: number;
  qaAutoFixes?: string[];
}

export const PUBLISHED_SITES_STORAGE_KEY = 'loid_published_sites_v1';
export const SITES_UPDATED_EVENT = 'loid:sites-updated';

export function buildPreviewSrcDoc(rawHtml: string): string {
  const html = String(rawHtml || '').trim();
  if (!html) return '';
  if (html.includes('loid-preview-anti-flash')) return html;

  const antiFlash =
    '<style id="loid-preview-anti-flash">html{background:#09090d}body:not([class*="bg-white"]):not([class*="bg-stone"]):not([class*="bg-slate-50"]):not([class*="bg-zinc-50"]){background-color:#09090d;color:#f4f4f6}</style>';

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>\n${antiFlash}`);
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1>\n<head>${antiFlash}</head>`);
  }
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>${antiFlash}</head><body>${html}</body></html>`;
}

export function sanitizeClientSlug(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52);
}

export function parseStoredPublishedSites(raw: string | null): LocalPublishedSite[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LocalPublishedSite =>
          Boolean(item) &&
          typeof item.slug === 'string' &&
          typeof item.html === 'string' &&
          item.slug.length >= 2
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function getStoredPublishedSites(): LocalPublishedSite[] {
  if (typeof localStorage === 'undefined') return [];
  return parseStoredPublishedSites(localStorage.getItem(PUBLISHED_SITES_STORAGE_KEY));
}

export function getStoredPublishedSite(slug: string): LocalPublishedSite | null {
  const target = sanitizeClientSlug(slug);
  if (!target) return null;
  return getStoredPublishedSites().find((s) => s.slug === target) || null;
}

export function saveStoredPublishedSite(site: LocalPublishedSite): LocalPublishedSite[] {
  const existing = getStoredPublishedSites().filter((s) => s.slug !== site.slug);
  const next = [site, ...existing].slice(0, 18);
  if (typeof localStorage !== 'undefined') {
    let candidate = next;
    while (candidate.length > 0) {
      try {
        localStorage.setItem(PUBLISHED_SITES_STORAGE_KEY, JSON.stringify(candidate));
        break;
      } catch {
        candidate = candidate.slice(0, candidate.length - 1);
      }
    }
  }
  return next;
}

export function deleteStoredPublishedSite(slug: string): LocalPublishedSite[] {
  const target = sanitizeClientSlug(slug);
  const next = getStoredPublishedSites().filter((s) => s.slug !== target);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PUBLISHED_SITES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }
  return next;
}

export function mergePublishedSiteLists(
  serverSites: MergedPublishedSiteItem[],
  localSites: LocalPublishedSite[]
): MergedPublishedSiteItem[] {
  const bySlug = new Map<string, MergedPublishedSiteItem>();

  for (const s of localSites) {
    bySlug.set(s.slug, {
      slug: s.slug,
      title: s.title,
      url: s.url || `/s/${s.slug}`,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      html: s.html,
      projectType: s.projectType,
      framework: s.framework,
      entrypoint: s.entrypoint,
      files: s.files,
      fileCount: s.files?.length || 1,
      versions: s.versions,
      versionsCount: s.versions?.length || 0,
      durable: s.durable,
      storageBackend: s.storageBackend,
    });
  }

  for (const s of serverSites) {
    const prev = bySlug.get(s.slug);
    if (!prev || (s.updatedAt || 0) >= (prev.updatedAt || 0)) {
      bySlug.set(s.slug, {
        ...prev,
        ...s,
        url: s.url || `/s/${s.slug}`,
      });
    }
  }

  return Array.from(bySlug.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function notifySitesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SITES_UPDATED_EVENT));
  }
}
