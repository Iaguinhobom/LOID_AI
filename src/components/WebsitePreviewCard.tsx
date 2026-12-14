import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  Pencil,
  Rocket,
  Smartphone,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildPreviewSrcDoc,
  getStoredPublishedSite,
  notifySitesUpdated,
  sanitizeClientSlug,
  saveStoredPublishedSite,
} from '../utils/siteStorage';

interface WebsitePreviewCardProps {
  filename: string;
  code: string;
  compact?: boolean;
  onShowCode?: () => void;
  onOpenInStudio?: () => void;
  onPublished?: (site: { slug: string; title: string; url: string }) => void;
}

function suggestSlugFromFilenameOrHtml(filename: string, code: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(code);
  const raw =
    (titleMatch?.[1] && titleMatch[1].trim()) ||
    filename.replace(/\.(html?|txt)$/i, '').replace(/index/i, '') ||
    'meu-site';
  const slug = sanitizeClientSlug(raw).slice(0, 38);
  return slug.length >= 2 ? slug : 'meu-site';
}

function extractTitleFromHtmlClient(code: string, fallback: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(code || '');
  if (m?.[1]?.trim()) return m[1].replace(/\s+/g, ' ').trim().slice(0, 72);
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(code || '');
  if (h1?.[1]) {
    const clean = h1[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 72);
    if (clean) return clean;
  }
  return fallback;
}

export function WebsitePreviewCard({
  filename,
  code,
  compact = false,
  onShowCode,
  onOpenInStudio,
  onPublished,
}: WebsitePreviewCardProps) {
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop'
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [slugInput, setSlugInput] = useState(() => suggestSlugFromFilenameOrHtml(filename, code));
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(() => {
    const initialSlug = suggestSlugFromFilenameOrHtml(filename, code);
    return getStoredPublishedSite(initialSlug)?.url || null;
  });
  const [publishNotice, setPublishNotice] = useState('');
  const [publishError, setPublishError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const previewSrcDoc = useMemo(() => buildPreviewSrcDoc(code), [code]);

  useEffect(() => {
    const suggested = suggestSlugFromFilenameOrHtml(filename, code);
    setSlugInput(suggested);
    const stored = getStoredPublishedSite(suggested);
    setPublishedUrl(stored ? stored.url : null);
    setPublishNotice('');
    setPublishError('');
    setIframeLoaded(false);
  }, [filename, code]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    setPublishError('');
    setPublishNotice('');
    const desiredSlug = sanitizeClientSlug(slugInput) || suggestSlugFromFilenameOrHtml(filename, code);
    const inferredTitle = extractTitleFromHtmlClient(code, desiredSlug);

    try {
      const resp = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: desiredSlug,
          title: inferredTitle,
          html: code,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        site?: { slug: string; title?: string; url: string; createdAt?: number; updatedAt?: number };
      };
      if (!resp.ok || !json.ok || !json.site?.url) {
        setPublishError(json.error || 'Erro ao publicar site.');
      } else {
        const now = Date.now();
        const finalSlug = json.site.slug;
        const finalTitle = json.site.title || inferredTitle;
        const finalUrl = json.site.url;

        saveStoredPublishedSite({
          slug: finalSlug,
          title: finalTitle,
          html: previewSrcDoc,
          url: finalUrl,
          createdAt: json.site.createdAt || now,
          updatedAt: json.site.updatedAt || now,
        });
        notifySitesUpdated();

        setSlugInput(finalSlug);
        setPublishedUrl(finalUrl);
        setPublishNotice('Publicado no domínio do LOID!');
        onPublished?.({ slug: finalSlug, title: finalTitle, url: finalUrl });
      }
    } catch {
      setPublishError('Falha de conexão ao publicar.');
    } finally {
      setPublishing(false);
    }
  };

  const fullPublicUrl =
    publishedUrl && typeof window !== 'undefined'
      ? `${window.location.origin}${publishedUrl}`
      : publishedUrl;

  const handleCopyPublishedUrl = async () => {
    if (!fullPublicUrl) return;
    try {
      await navigator.clipboard.writeText(fullPublicUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.html') ? filename : `${slugInput || 'site'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const renderBrowserToolbar = (isModal = false) => (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0e0e16]/95 px-2.5 py-2 sm:px-3">
      {/* Domain Bar */}
      <div className="flex w-full basis-full min-w-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#07070b] px-2.5 py-1 text-xs sm:w-auto sm:basis-auto sm:flex-1">
        <Globe className="h-3.5 w-3.5 shrink-0 text-[#E05267]" />
        <span className="shrink-0 font-mono text-[#9693A0]">/s/</span>
        <input
          type="text"
          aria-label="Domínio personalizado do site no LOID"
          value={slugInput}
          onChange={(e) => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
          placeholder="meu-site"
          className="h-7 min-w-0 flex-1 bg-transparent font-mono text-xs text-[#F3F2F4] focus:outline-none"
        />
        <button
          type="button"
          onClick={handlePublish}
          disabled={publishing}
          className="loid-liquid-accent inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white disabled:opacity-50"
        >
          {publishing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Rocket className="h-3 w-3" />}
          <span>{publishedUrl ? 'Atualizar' : 'Publicar'}</span>
        </button>
      </div>

      {/* Viewport & Actions */}
      <div className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end">
        <div
          role="group"
          aria-label="Tamanho da tela"
          className="loid-glass flex items-center rounded-lg p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewportMode('mobile')}
            title="Pré-visualizar Celular"
            aria-label="Modo Celular"
            aria-pressed={viewportMode === 'mobile'}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              viewportMode === 'mobile' ? 'loid-liquid-accent text-white' : 'text-[#9693A0] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">Celular</span>
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('desktop')}
            title="Pré-visualizar Computador"
            aria-label="Modo Computador"
            aria-pressed={viewportMode === 'desktop'}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              viewportMode === 'desktop' ? 'loid-liquid-accent text-white' : 'text-[#9693A0] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">PC</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownload}
            title="Baixar HTML"
            aria-label="Baixar HTML"
            className="loid-liquid-btn grid h-8 w-8 place-items-center rounded-lg text-[#D8D8E0] hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          {onShowCode && (
            <button
              type="button"
              onClick={onShowCode}
              title="Ver código"
              aria-label="Ver código HTML"
              className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Código</span>
            </button>
          )}

          {onOpenInStudio && !isModal && (
            <button
              type="button"
              onClick={onOpenInStudio}
              title="Abrir no LOID Studios"
              className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
            >
              <Pencil className="h-3.5 w-3.5 text-[#E05267]" />
              <span>Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            aria-label={isModal ? 'Sair da tela cheia' : 'Abrir preview em tela cheia'}
            className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium text-[#F3F2F4]"
          >
            {isModal ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{isModal ? 'Fechar' : 'Tela cheia'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  const renderLiveStatusBanner = () => (
    <>
      {publishedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-2 truncate">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
            <span className="truncate font-mono text-emerald-300">
              {publishNotice ? `${publishNotice} ` : 'Online no LOID: '}
              <strong className="text-white">{publishedUrl}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyPublishedUrl}
              className="loid-liquid-btn inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-[#F3F2F4]"
            >
              {copiedUrl ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copiedUrl ? 'Copiado' : 'Copiar'}</span>
            </button>
            <a
              href={publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="loid-liquid-accent inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold text-white"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Abrir Site</span>
            </a>
          </div>
        </div>
      )}
      {publishError && (
        <div className="border-b border-[#C83249]/35 bg-[#C83249]/15 px-3 py-1.5 text-xs text-[#E05267]">
          {publishError}
        </div>
      )}
    </>
  );

  const renderIframeBody = (heightClass: string) => (
    <div className={`flex justify-center overflow-hidden bg-[#06060A] p-2 sm:p-3 ${heightClass}`}>
      <div
        className={`relative h-full overflow-hidden bg-[#09090d] shadow-2xl transition-[width] duration-300 ${
          viewportMode === 'mobile'
            ? 'w-[min(390px,100%)] rounded-2xl border border-white/[0.14]'
            : 'w-full rounded-xl border border-white/[0.1]'
        }`}
      >
        {!iframeLoaded && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#09090d]">
            <div className="flex items-center gap-2 text-xs text-[#9693A0]">
              <Loader2 className="h-4 w-4 animate-spin text-[#E05267]" />
              <span>Preparando visualização…</span>
            </div>
          </div>
        )}
        <iframe
          title={`Site Preview · ${filename}`}
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={previewSrcDoc}
          onLoad={() => setIframeLoaded(true)}
          className={`h-full w-full border-0 bg-[#09090d] transition-opacity duration-200 ${
            iframeLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    </div>
  );

  return (
    <>
      <div className="flex h-full flex-col overflow-hidden rounded-xl bg-[#08080C]">
        {renderBrowserToolbar(false)}
        {renderLiveStatusBanner()}
        {renderIframeBody(compact ? 'h-[340px]' : 'min-h-[440px] flex-1 h-[min(68dvh,600px)]')}
      </div>

      {fullscreen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Preview em tela cheia · ${filename}`}
                className="fixed inset-0 z-[70] flex flex-col bg-[#08080C]"
              >
                {renderBrowserToolbar(true)}
                {renderLiveStatusBanner()}
                <div className="min-h-0 flex-1 flex flex-col">
                  {renderIframeBody('flex-1')}
                </div>
              </div>,
              document.body
            )
          : null)}
    </>
  );
}
