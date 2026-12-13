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
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface WebsitePreviewCardProps {
  filename: string;
  code: string;
  compact?: boolean;
  onShowCode?: () => void;
  onOpenInStudio?: () => void;
}

function suggestSlugFromFilenameOrHtml(filename: string, code: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(code);
  const raw =
    (titleMatch?.[1] && titleMatch[1].trim()) ||
    filename.replace(/\.(html?|txt)$/i, '').replace(/index/i, '') ||
    'meu-site';
  const slug = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38);
  return slug.length >= 2 ? slug : 'meu-site';
}

export function WebsitePreviewCard({
  filename,
  code,
  compact = false,
  onShowCode,
  onOpenInStudio,
}: WebsitePreviewCardProps) {
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [fullscreen, setFullscreen] = useState(false);
  const [slugInput, setSlugInput] = useState(() => suggestSlugFromFilenameOrHtml(filename, code));
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [publishError, setPublishError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setSlugInput(suggestSlugFromFilenameOrHtml(filename, code));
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
    try {
      const resp = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: slugInput.trim() || undefined,
          html: code,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        site?: { slug: string; url: string };
      };
      if (!resp.ok || !json.ok || !json.site?.url) {
        setPublishError(json.error || 'Erro ao publicar site.');
      } else {
        setSlugInput(json.site.slug);
        setPublishedUrl(json.site.url);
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101018]/90 px-2.5 py-2 sm:px-3">
      {/* Domain Bar */}
      <div className="flex w-full basis-full min-w-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#08080C]/90 px-2.5 py-1.5 text-xs sm:w-auto sm:basis-auto sm:flex-1">
        <Globe className="h-3.5 w-3.5 shrink-0 text-[#E05267]" />
        <span className="text-[#9693A0]">/s/</span>
        <input
          type="text"
          aria-label="Domínio personalizado do site no LOID"
          value={slugInput}
          onChange={(e) => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
          placeholder="meu-site"
          className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[#F3F2F4] focus:outline-none"
        />
        <button
          type="button"
          onClick={handlePublish}
          disabled={publishing}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#C83249] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#D84158] disabled:opacity-50"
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
          className="flex items-center rounded-lg border border-white/[0.1] bg-[#08080C] p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewportMode('mobile')}
            title="Pré-visualizar Celular"
            aria-label="Modo Celular"
            className={`grid h-7 w-7 place-items-center rounded-md transition-colors ${
              viewportMode === 'mobile' ? 'bg-[#C83249] text-white' : 'text-[#9693A0] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('desktop')}
            title="Pré-visualizar Computador"
            aria-label="Modo Computador"
            className={`grid h-7 w-7 place-items-center rounded-md transition-colors ${
              viewportMode === 'desktop' ? 'bg-[#C83249] text-white' : 'text-[#9693A0] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          title="Baixar HTML"
          aria-label="Baixar HTML"
          className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.1] bg-[#191923] text-[#D8D8E0] hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
        </button>

        {onShowCode && (
          <button
            type="button"
            onClick={onShowCode}
            title="Ver código"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#191923] px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Código</span>
          </button>
        )}

        {onOpenInStudio && !isModal && (
          <button
            type="button"
            onClick={onOpenInStudio}
            title="Abrir no LOID Studios"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#191923] px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5 text-[#E05267]" />
            <span className="hidden sm:inline">Studio</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label={isModal ? 'Sair da tela cheia' : 'Tela cheia'}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#191923] px-2 text-[11px] font-medium text-[#F3F2F4] hover:border-[#C83249]/50"
        >
          {isModal ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  const renderLiveStatusBanner = () => (
    <>
      {publishedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs">
          <span className="truncate font-mono text-emerald-300">
            Online no LOID: <strong className="text-white">{publishedUrl}</strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyPublishedUrl}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.12] bg-[#08080C]/80 px-2 text-[11px] text-[#F3F2F4]"
            >
              {copiedUrl ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copiedUrl ? 'Copiado' : 'Copiar URL'}</span>
            </button>
            <a
              href={publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[#C83249] px-2.5 text-[11px] font-semibold text-white hover:bg-[#D84158]"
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
        className={`h-full overflow-hidden rounded-xl border border-white/[0.1] bg-white shadow-2xl transition-all duration-300 ${
          viewportMode === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'
        }`}
      >
        <iframe
          title={`Site Preview · ${filename}`}
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={code}
          className="h-full w-full border-0 bg-white"
        />
      </div>
    </div>
  );

  return (
    <>
      <div className="overflow-hidden rounded-b-xl bg-[#08080C]">
        {renderBrowserToolbar(false)}
        {renderLiveStatusBanner()}
        {renderIframeBody(compact ? 'h-[320px]' : 'h-[min(60dvh,460px)]')}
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
