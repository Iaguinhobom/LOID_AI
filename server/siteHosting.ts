export interface HostedSiteRecord {
  slug: string;
  title: string;
  html: string;
  createdAt: number;
  updatedAt: number;
}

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

export function extractSiteTitleFromHtml(html: string, fallback = 'Site LOID AI'): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html || '');
  if (titleMatch?.[1]) {
    const clean = titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 72);
    if (clean) return clean;
  }
  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html || '');
  if (h1Match?.[1]) {
    const clean = h1Match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 72);
    if (clean) return clean;
  }
  return fallback;
}

export function prepareHostedSiteHtml(html: string, title: string): string {
  const trimmed = String(html || '').trim();
  if (!trimmed) {
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${title.replace(/</g, '&lt;')}</title></head><body><h1>${title.replace(/</g, '&lt;')}</h1></body></html>`;
  }

  let out = trimmed;
  if (!/<!doctype\s+html/i.test(out) && !/<html[\s>]/i.test(out)) {
    out = `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8"/>\n<meta name="viewport" content="width=device-width, initial-scale=1"/>\n<title>${title.replace(/</g, '&lt;')}</title>\n</head>\n<body>\n${out}\n</body>\n</html>`;
  } else if (!/name=["']viewport["']/i.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(
      /<\/head>/i,
      '<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n</head>'
    );
  }
  return out;
}

const memorySites = new Map<string, HostedSiteRecord>();

export function listMemorySites(): HostedSiteRecord[] {
  return Array.from(memorySites.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getMemorySite(slug: string): HostedSiteRecord | null {
  return memorySites.get(sanitizeSiteSlug(slug)) || null;
}

export function saveMemorySite(record: HostedSiteRecord): HostedSiteRecord {
  memorySites.set(record.slug, record);
  return record;
}

export function deleteMemorySite(slug: string): boolean {
  return memorySites.delete(sanitizeSiteSlug(slug));
}
