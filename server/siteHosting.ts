export interface HostedSiteRecord {
  slug: string;
  title: string;
  html: string;
  createdAt: number;
  updatedAt: number;
}

export interface HostedSiteSummary {
  slug: string;
  title: string;
  url: string;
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

export function extractSiteSlugFromPath(pathname: string): string | null {
  const match = /^\/s\/([^/?#]+)/i.exec(String(pathname || '').trim());
  if (!match?.[1]) return null;
  let decoded = match[1];
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // keep raw segment
  }
  const slug = sanitizeSiteSlug(decoded, '');
  return slug || null;
}

export function toHostedSiteSummary(record: Pick<HostedSiteRecord, 'slug' | 'title' | 'createdAt' | 'updatedAt'>): HostedSiteSummary {
  return {
    slug: record.slug,
    title: record.title,
    url: `/s/${record.slug}`,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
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
  memorySites.set(record.slug, record);
  return record;
}

export function deleteMemorySite(slug: string): boolean {
  return memorySites.delete(sanitizeSiteSlug(slug));
}
