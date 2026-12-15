import { ArrowLeft, Globe, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { bundleProjectForSrcDoc, type ProjectFileEntry } from '../utils/projectSchema';
import { buildPreviewSrcDoc, getStoredPublishedSite } from '../utils/siteStorage';

interface HostedSiteViewerProps {
  slug: string;
}

export function HostedSiteViewer({ slug }: HostedSiteViewerProps) {
  const [siteData, setSiteData] = useState<{
    title: string;
    html: string;
    files?: ProjectFileEntry[];
  } | null>(() => {
    const cached = getStoredPublishedSite(slug);
    return cached
      ? { title: cached.title, html: cached.html, files: cached.files }
      : null;
  });
  const [activePage, setActivePage] = useState('index.html');
  const [loading, setLoading] = useState(() => !getStoredPublishedSite(slug));
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/sites/${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            ok?: boolean;
            site?: { title?: string; html?: string; entrypoint?: string; files?: ProjectFileEntry[] };
          } | null
        ) => {
          if (cancelled) return;
          if (json?.ok && (json.site?.html || (json.site?.files && json.site.files.length > 0))) {
            setSiteData({
              title: json.site.title || slug,
              html: json.site.html || '',
              files: json.site.files,
            });
            setActivePage(json.site.entrypoint || 'index.html');
            setNotFound(false);
          } else if (!getStoredPublishedSite(slug)) {
            setNotFound(true);
          }
        }
      )
      .catch(() => {
        if (!cancelled && !getStoredPublishedSite(slug)) {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (siteData?.title) {
      document.title = siteData.title;
    }
  }, [siteData?.title]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const d = ev?.data as { source?: string; type?: string; page?: string } | null;
      if (!d || d.source !== 'loid-preview' || d.type !== 'navigate' || !d.page) return;
      setActivePage(d.page);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const srcDoc = useMemo(() => {
    if (!siteData) return '';
    if (siteData.files && siteData.files.length > 0) {
      const bundled = bundleProjectForSrcDoc(siteData.files, activePage);
      if (bundled) return buildPreviewSrcDoc(bundled);
    }
    return siteData.html ? buildPreviewSrcDoc(siteData.html) : '';
  }, [siteData, activePage]);

  if (srcDoc) {
    return (
      <div className="fixed inset-0 h-[100dvh] w-screen overflow-hidden bg-[#09090d]">
        <iframe
          title={siteData?.title || `Site /s/${slug}`}
          sandbox="allow-scripts allow-forms allow-modals allow-popups"
          srcDoc={srcDoc}
          className="h-full w-full border-0 bg-[#09090d]"
        />
      </div>
    );
  }

  return (
    <div className="loid-ambient-canvas grid min-h-[100dvh] place-items-center px-5 py-8 text-[#F3F2F4]">
      <div className="loid-glass-elevated w-full max-w-md rounded-3xl p-6 text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-[#C83249]/35 bg-[#C83249]/15 text-[#E05267]">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Globe className="h-5 w-5" />}
        </div>
        <div className="inline-block rounded-full border border-white/[0.1] bg-[#08080C] px-3 py-1 font-mono text-xs text-[#E05267]">
          /s/{slug}
        </div>
        {loading ? (
          <>
            <h1 className="mt-3 text-lg font-bold">Abrindo site publicado…</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9693A0]">
              Carregando a versão publicada no domínio do LOID.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-lg font-bold">
              {notFound ? 'Site ainda não publicado aqui' : 'Site indisponível'}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9693A0]">
              Abra o <strong className="text-white">LOID Studios</strong>, selecione seu site e clique em{' '}
              <strong className="text-white">Publicar</strong> para ativar este endereço.
            </p>
            <a
              href="/"
              className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#C83249] px-5 text-xs font-semibold text-white hover:bg-[#D84158]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar ao LOID Studios</span>
            </a>
          </>
        )}
      </div>
    </div>
  );
}
