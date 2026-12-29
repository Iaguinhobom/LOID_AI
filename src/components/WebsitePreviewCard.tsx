import { adminFetch } from '../utils/adminFetch';
import {
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FolderTree,
  Globe,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  Pencil,
  Rocket,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildProjectManifest,
  bundleProjectForSrcDoc,
  createProjectZipBlob,
  inferProjectFileType,
  type ProjectFileEntry,
} from '../utils/projectSchema';
import {
  buildPreviewSrcDoc,
  getStoredPublishedSite,
  notifySitesUpdated,
  sanitizeClientSlug,
  saveStoredPublishedSite,
  type SiteVersionSummary,
} from '../utils/siteStorage';

interface WebsitePreviewCardProps {
  filename: string;
  code: string;
  projectFiles?: ProjectFileEntry[];
  compact?: boolean;
  onShowCode?: () => void;
  onOpenInStudio?: () => void;
  onPublished?: (site: { slug: string; title: string; url: string }) => void;
}

function suggestSlugFromFilenameOrHtml(filename: string, code: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(code);
  const rawTitle = (titleMatch?.[1] && titleMatch[1].trim().split(/\s*[—–|:]\s*/)[0]) || '';
  const raw =
    rawTitle ||
    filename.replace(/\.(html?|txt)$/i, '').replace(/index/i, '') ||
    'meu-site';
  const slug = sanitizeClientSlug(raw).slice(0, 32);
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
  projectFiles,
  compact = false,
  onShowCode,
  onOpenInStudio,
  onPublished,
}: WebsitePreviewCardProps) {
  const effectiveFiles = useMemo<ProjectFileEntry[]>(() => {
    if (projectFiles && projectFiles.length > 0) {
      const hasEntry = projectFiles.some((f) => f.path === filename);
      if (hasEntry) return projectFiles;
      return [
        { path: filename || 'index.html', content: code, type: inferProjectFileType(filename || 'index.html') },
        ...projectFiles,
      ];
    }
    return [
      {
        path: filename || 'index.html',
        content: code,
        type: inferProjectFileType(filename || 'index.html'),
      },
    ];
  }, [projectFiles, filename, code]);

  const htmlPages = useMemo(
    () => effectiveFiles.filter((f) => f.type === 'html'),
    [effectiveFiles]
  );

  const [activeHtmlPage, setActiveHtmlPage] = useState<string>(
    () => effectiveFiles.find((f) => f.path === filename)?.path || htmlPages[0]?.path || 'index.html'
  );
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop'
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [filesDrawerOpen, setFilesDrawerOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);

  const [slugInput, setSlugInput] = useState(() => suggestSlugFromFilenameOrHtml(filename, code));
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(() => {
    const initialSlug = suggestSlugFromFilenameOrHtml(filename, code);
    return getStoredPublishedSite(initialSlug)?.url || null;
  });
  const [durableState, setDurableState] = useState<{
    durable?: boolean;
    storageBackend?: string;
    versions?: SiteVersionSummary[];
    title?: string;
    qaScore?: number;
    qaAutoFixes?: string[];
  }>(() => {
    const initialSlug = suggestSlugFromFilenameOrHtml(filename, code);
    const stored = getStoredPublishedSite(initialSlug);
    return stored
      ? {
          durable: stored.durable,
          storageBackend: stored.storageBackend,
          versions: stored.versions,
          title: stored.title,
          qaScore: stored.qaScore,
          qaAutoFixes: stored.qaAutoFixes,
        }
      : {};
  });

  const [renaming, setRenaming] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [publishNotice, setPublishNotice] = useState('');
  const [publishError, setPublishError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const previewSrcDoc = useMemo(() => {
    const bundled = bundleProjectForSrcDoc(effectiveFiles, activeHtmlPage);
    return buildPreviewSrcDoc(bundled || code);
  }, [effectiveFiles, activeHtmlPage, code]);

  useEffect(() => {
    const nextEntry =
      effectiveFiles.find((f) => f.path === filename)?.path ||
      htmlPages[0]?.path ||
      'index.html';
    setActiveHtmlPage(nextEntry);
    const suggested = suggestSlugFromFilenameOrHtml(filename, code);
    setSlugInput(suggested);
    const stored = getStoredPublishedSite(suggested);
    setPublishedUrl(stored ? stored.url : null);
    setDurableState(
      stored
        ? {
            durable: stored.durable,
            storageBackend: stored.storageBackend,
            versions: stored.versions,
            title: stored.title,
          }
        : {}
    );
    setPublishNotice('');
    setPublishError('');
    setIframeLoaded(false);
  }, [filename, code]);

  // Listen to internal multi-page navigation inside srcDoc preview
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const d = ev?.data as { source?: string; type?: string; page?: string } | null;
      if (!d || d.source !== 'loid-preview' || d.type !== 'navigate' || !d.page) return;
      if (htmlPages.some((p) => p.path === d.page)) {
        setIframeLoaded(false);
        setActiveHtmlPage(d.page);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [htmlPages]);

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
      const resp = await adminFetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: desiredSlug,
          title: inferredTitle,
          html: code,
          files: effectiveFiles,
          projectType: 'website',
          framework: 'static',
          entrypoint: activeHtmlPage,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        site?: {
          slug: string;
          title?: string;
          url: string;
          durable?: boolean;
          storageBackend?: string;
          versions?: SiteVersionSummary[];
          qaScore?: number;
          qaIssuesCount?: number;
          qaAutoFixes?: string[];
          createdAt?: number;
          updatedAt?: number;
        };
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
          files: effectiveFiles,
          durable: json.site.durable,
          storageBackend: json.site.storageBackend,
          versions: json.site.versions,
          qaScore: json.site.qaScore,
          qaIssuesCount: json.site.qaIssuesCount,
          qaAutoFixes: json.site.qaAutoFixes,
          createdAt: json.site.createdAt || now,
          updatedAt: json.site.updatedAt || now,
        });
        notifySitesUpdated();

        setSlugInput(finalSlug);
        setPublishedUrl(finalUrl);
        setDurableState({
          durable: json.site.durable,
          storageBackend: json.site.storageBackend,
          versions: json.site.versions,
          title: finalTitle,
          qaScore: json.site.qaScore,
          qaAutoFixes: json.site.qaAutoFixes,
        });
        setPublishNotice(
          json.site.durable
            ? 'Publicado com persistência durável!'
            : 'Publicado (cache local + edge)'
        );
        onPublished?.({ slug: finalSlug, title: finalTitle, url: finalUrl });
      }
    } catch {
      setPublishError('Falha de conexão ao publicar.');
    } finally {
      setPublishing(false);
    }
  };

  const handleRenameTitle = async () => {
    const clean = renameInput.trim();
    if (!clean || !slugInput) return;
    try {
      const resp = await adminFetch(`/api/sites/${encodeURIComponent(slugInput)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: clean }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        site?: { title?: string; slug?: string; url?: string; durable?: boolean; storageBackend?: string; versions?: SiteVersionSummary[]; createdAt?: number; updatedAt?: number };
      } | null;
      if (resp.ok && json?.ok && json.site) {
        setDurableState((prev) => ({ ...prev, title: json.site?.title || clean }));
        const prevLocal = getStoredPublishedSite(slugInput);
        if (prevLocal) {
          saveStoredPublishedSite({
            ...prevLocal,
            title: json.site.title || clean,
            updatedAt: Date.now(),
          });
          notifySitesUpdated();
        }
        setPublishNotice('Título atualizado!');
      }
    } catch {
      // ignore
    } finally {
      setRenaming(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!slugInput || restoringVersionId) return;
    setRestoringVersionId(versionId);
    try {
      const resp = await adminFetch(`/api/sites/${encodeURIComponent(slugInput)}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionId }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        site?: {
          slug: string;
          title: string;
          html: string;
          url: string;
          files?: ProjectFileEntry[];
          durable?: boolean;
          storageBackend?: string;
          versions?: SiteVersionSummary[];
          createdAt?: number;
          updatedAt?: number;
        };
      } | null;
      if (resp.ok && json?.ok && json.site) {
        saveStoredPublishedSite({
          slug: json.site.slug,
          title: json.site.title,
          html: json.site.html,
          url: json.site.url,
          files: json.site.files,
          durable: json.site.durable,
          storageBackend: json.site.storageBackend,
          versions: json.site.versions,
          createdAt: json.site.createdAt || Date.now(),
          updatedAt: json.site.updatedAt || Date.now(),
        });
        notifySitesUpdated();
        setDurableState({
          durable: json.site.durable,
          storageBackend: json.site.storageBackend,
          versions: json.site.versions,
          title: json.site.title,
        });
        setPublishNotice('Versão restaurada!');
        setVersionsOpen(false);
      }
    } catch {
      setPublishError('Não foi possível restaurar a versão.');
    } finally {
      setRestoringVersionId(null);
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

  const handleDownloadHtml = () => {
    const activeDoc = effectiveFiles.find((f) => f.path === activeHtmlPage)?.content || code;
    const blob = new Blob([activeDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeHtmlPage.split('/').pop() || `${slugInput || 'site'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleDownloadZip = () => {
    const manifest = buildProjectManifest({
      name: extractTitleFromHtmlClient(code, slugInput || 'loid-site'),
      slug: sanitizeClientSlug(slugInput || 'loid-site') || 'loid-site',
      projectType: 'website',
      framework: 'static',
      entrypoint: activeHtmlPage,
      files: effectiveFiles,
    });
    const zipBlob = createProjectZipBlob(manifest);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${manifest.slug}.zip`;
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
          className="h-8 min-w-0 flex-1 bg-transparent font-mono text-xs text-[#F3F2F4] focus:outline-none"
        />
        <button
          type="button"
          onClick={handlePublish}
          disabled={publishing}
          className="loid-liquid-accent inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white disabled:opacity-50"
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
            className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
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
            className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              viewportMode === 'desktop' ? 'loid-liquid-accent text-white' : 'text-[#9693A0] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">PC</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {effectiveFiles.length > 1 && (
            <button
              type="button"
              onClick={() => setFilesDrawerOpen((v) => !v)}
              aria-expanded={filesDrawerOpen}
              title="Arquivos do projeto"
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium ${
                filesDrawerOpen ? 'loid-liquid-accent text-white' : 'loid-liquid-btn text-[#D8D8E0]'
              }`}
            >
              <FolderTree className="h-3.5 w-3.5" />
              <span>{effectiveFiles.length} arq.</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadZip}
            title="Baixar Projeto Completo (.zip)"
            aria-label="Baixar projeto em ZIP"
            className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
          >
            <Archive className="h-3.5 w-3.5 text-[#E05267]" />
            <span>ZIP</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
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
              <span className="hidden sm:inline">Código</span>
            </button>
          )}

          {onOpenInStudio && !isModal && (
            <button
              type="button"
              onClick={onOpenInStudio}
              title="Abrir projeto no LOID Studios"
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
            <span className="hidden sm:inline">{isModal ? 'Fechar' : 'Tela cheia'}</span>
          </button>
        </div>
      </div>

      {/* Multi-page Tabs when site has >1 HTML route */}
      {htmlPages.length > 1 && (
        <div className="flex w-full items-center gap-1.5 overflow-x-auto border-t border-white/[0.06] pt-2">
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#9693A0]">
            Páginas:
          </span>
          {htmlPages.map((page) => {
            const active = page.path === activeHtmlPage;
            return (
              <button
                key={page.path}
                type="button"
                onClick={() => {
                  setIframeLoaded(false);
                  setActiveHtmlPage(page.path);
                }}
                className={`shrink-0 rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#C83249] text-white'
                    : 'border border-white/[0.1] bg-[#08080C] text-[#D8D8E0] hover:text-white'
                }`}
              >
                /{page.path}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Project Files Tree Strip */}
      {filesDrawerOpen && (
        <div className="w-full rounded-xl border border-white/[0.08] bg-[#08080C] p-2.5 text-[11px]">
          <p className="mb-1.5 font-semibold text-[#D8D8E0]">
            Estrutura do projeto ({effectiveFiles.length} arquivos)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {effectiveFiles.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => {
                  if (f.type === 'html') {
                    setIframeLoaded(false);
                    setActiveHtmlPage(f.path);
                  } else {
                    onShowCode?.();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-[#12121A] px-2 py-1 font-mono text-[#D8D8E0] hover:border-[#C83249]/50 hover:text-white"
              >
                <span className="text-[#E05267]">{f.type}</span>
                <span>{f.path}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderLiveStatusBanner = () => (
    <>
      {publishedUrl && (
        <div className="flex flex-col gap-1.5 border-b border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 truncate">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
              <span className="truncate font-mono text-emerald-300">
                {publishNotice ? `${publishNotice} ` : 'Online: '}
                <strong className="text-white">{publishedUrl}</strong>
              </span>
              {typeof durableState.durable === 'boolean' && (
                <span
                  className={`hidden shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold sm:inline-block ${
                    durableState.durable
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {durableState.durable ? 'Durável' : 'Temporário (configure KV/R2)'}
                </span>
              )}
              {typeof durableState.qaScore === 'number' && (
                <span
                  title={durableState.qaAutoFixes?.length ? durableState.qaAutoFixes.join(' · ') : 'Site QA Engine'}
                  className={`hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold sm:inline-block ${
                    durableState.qaScore >= 85
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  QA {durableState.qaScore}/100
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRenameInput(durableState.title || extractTitleFromHtmlClient(code, slugInput));
                  setRenaming((v) => !v);
                }}
                title="Renomear título publicado"
                className="loid-liquid-btn inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-[#F3F2F4]"
              >
                <Edit3 className="h-3 w-3" />
                <span className="hidden sm:inline">Renomear</span>
              </button>

              {durableState.versions && durableState.versions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setVersionsOpen((v) => !v)}
                  title="Histórico de versões"
                  className="loid-liquid-btn inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-[#F3F2F4]"
                >
                  <History className="h-3 w-3 text-[#E05267]" />
                  <span>Versões ({durableState.versions.length})</span>
                </button>
              )}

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

          {renaming && (
            <div className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenameTitle();
                }}
                placeholder="Novo título do site"
                className="h-7 min-w-0 flex-1 rounded-md border border-white/[0.14] bg-[#08080C] px-2 text-xs text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRenameTitle}
                className="loid-liquid-accent h-7 rounded-md px-2.5 text-[11px] font-semibold text-white"
              >
                Salvar
              </button>
            </div>
          )}

          {versionsOpen && durableState.versions && durableState.versions.length > 0 && (
            <div className="flex flex-col gap-1 rounded-lg border border-white/[0.08] bg-[#08080C]/90 p-2">
              {durableState.versions.map((ver) => (
                <div key={ver.versionId} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono text-[#D8D8E0]" title={ver.diffSummary || ver.title}>
                    {ver.title} · {new Date(ver.createdAt).toLocaleTimeString()} ({ver.fileCount} arq.)
                    {ver.diffSummary ? ` · ${ver.diffSummary}` : ''}
                  </span>
                  <button
                    type="button"
                    disabled={restoringVersionId === ver.versionId}
                    onClick={() => handleRestoreVersion(ver.versionId)}
                    className="loid-liquid-btn inline-flex h-6 shrink-0 items-center gap-1 rounded px-2 text-[10px] text-white"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    <span>{restoringVersionId === ver.versionId ? 'Restaurando…' : 'Restaurar'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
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
        className={`relative h-full overflow-hidden bg-[#09090d] shadow-2xl transition-[width] duration-200 ${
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
          title={`Site Preview · ${activeHtmlPage}`}
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={previewSrcDoc}
          onLoad={() => setIframeLoaded(true)}
          className={`h-full w-full border-0 bg-[#09090d] transition-opacity duration-150 ${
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
                aria-label={`Preview em tela cheia · ${activeHtmlPage}`}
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
