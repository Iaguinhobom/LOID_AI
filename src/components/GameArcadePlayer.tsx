import { adminFetch } from '../utils/adminFetch';
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Download,
  ExternalLink,
  Gamepad2,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { detectGameDimensionTag, injectArcadeBridgeHtml } from '../utils/gameArcade';
import {
  buildProjectManifest,
  bundleProjectForSrcDoc,
  createProjectZipBlob,
  inferProjectFileType,
  type ProjectFileEntry,
} from '../utils/projectSchema';
import { notifySitesUpdated, sanitizeClientSlug, saveStoredPublishedSite } from '../utils/siteStorage';

interface GameArcadePlayerProps {
  filename: string;
  code: string;
  projectFiles?: ProjectFileEntry[];
  compact?: boolean;
  onShowCode?: () => void;
  onDownload?: () => void;
  onPublished?: (site: { slug: string; title: string; url: string }) => void;
}

const TOUCH_KEYS = {
  up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  actionA: { key: ' ', code: 'Space', keyCode: 32 },
  actionB: { key: 'Enter', code: 'Enter', keyCode: 13 },
} as const;

export function GameArcadePlayer({
  filename,
  code,
  projectFiles,
  compact = false,
  onShowCode,
  onDownload,
  onPublished,
}: GameArcadePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const modalIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [resetSeed, setResetSeed] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [touchPadOpen, setTouchPadOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);

  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const effectiveFiles = useMemo<ProjectFileEntry[]>(() => {
    if (projectFiles && projectFiles.length > 0) return projectFiles;
    return [
      {
        path: filename || 'loid_game.html',
        content: code,
        type: inferProjectFileType(filename || 'loid_game.html'),
      },
    ];
  }, [projectFiles, filename, code]);

  const dimensionTag = useMemo(
    () => detectGameDimensionTag(code, filename, effectiveFiles),
    [code, filename, effectiveFiles]
  );

  const bridgedHtml = useMemo(() => {
    const rawHtml =
      effectiveFiles.length > 1
        ? bundleProjectForSrcDoc(effectiveFiles, filename) || code
        : code;
    return injectArcadeBridgeHtml(rawHtml);
  }, [effectiveFiles, filename, code]);

  useEffect(() => {
    setRuntimeError(null);
  }, [bridgedHtml, resetSeed]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const d = ev?.data as { source?: string; type?: string; error?: string } | null;
      if (d?.source === 'loid-preview' && d.type === 'runtime-error' && d.error) {
        setRuntimeError(String(d.error).slice(0, 180));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const postToActiveFrame = useCallback(
    (payload: Record<string, unknown>) => {
      const activeFrame = fullscreen ? modalIframeRef.current : iframeRef.current;
      activeFrame?.contentWindow?.postMessage(payload, '*');
    },
    [fullscreen]
  );

  // Auto-pause when tab is hidden
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        postToActiveFrame({ source: 'loid-arcade-pad', type: 'pause' });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [postToActiveFrame]);

  // Auto-pause inline canvas when scrolled offscreen on mobile
  useEffect(() => {
    if (fullscreen || typeof IntersectionObserver === 'undefined') return;
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) {
          iframeRef.current?.contentWindow?.postMessage(
            { source: 'loid-arcade-pad', type: 'pause' },
            '*'
          );
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [fullscreen]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const sendVirtualKey = (
    spec: { key: string; code: string; keyCode: number },
    eventType: 'keydown' | 'keyup'
  ) => {
    postToActiveFrame({
      source: 'loid-arcade-pad',
      type: 'key',
      event: eventType,
      key: spec.key,
      code: spec.code,
      keyCode: spec.keyCode,
    });
  };

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    postToActiveFrame({
      source: 'loid-arcade-pad',
      type: next ? 'pause' : 'resume',
    });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    postToActiveFrame({
      source: 'loid-arcade-pad',
      type: next ? 'mute' : 'unmute',
    });
  };

  const handleDownloadZip = () => {
    const slug = sanitizeClientSlug(filename.replace(/\.(html?|txt)$/i, '')) || 'loid-game';
    const manifest = buildProjectManifest({
      name: filename.replace(/\.(html?|txt)$/i, '') || 'LOID Game',
      slug,
      projectType: 'game',
      framework: 'static',
      entrypoint: effectiveFiles.find((f) => f.type === 'html')?.path || 'loid_game.html',
      files: effectiveFiles,
    });
    const zipBlob = createProjectZipBlob(manifest);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handlePublishGame = async () => {
    if (publishing) return;
    setPublishing(true);
    const desiredSlug = sanitizeClientSlug(`jogo-${filename.replace(/\.(html?|txt)$/i, '')}`) || 'loid-game';
    try {
      const resp = await adminFetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: desiredSlug,
          title: `LOID Game · ${dimensionTag}`,
          html: bridgedHtml,
          files: effectiveFiles,
          projectType: 'game',
          framework: 'static',
          entrypoint: effectiveFiles.find((f) => f.type === 'html')?.path || 'loid_game.html',
        }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        site?: { slug: string; title: string; url: string; durable?: boolean; storageBackend?: string };
      } | null;
      if (resp.ok && json?.ok && json.site?.url) {
        setPublishedUrl(json.site.url);
        saveStoredPublishedSite({
          slug: json.site.slug,
          title: json.site.title,
          html: bridgedHtml,
          url: json.site.url,
          files: effectiveFiles,
          durable: json.site.durable,
          storageBackend: json.site.storageBackend,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        notifySitesUpdated();
        onPublished?.({
          slug: json.site.slug,
          title: json.site.title,
          url: json.site.url,
        });
      }
    } catch {
      // ignore
    } finally {
      setPublishing(false);
    }
  };

  const renderTouchGamepad = () => (
    <div className="flex items-center justify-between gap-3 border-t border-white/[0.09] bg-[#0B0B11] px-3.5 py-2.5 select-none">
      {/* D-Pad */}
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Direcional do jogo">
        <span />
        <button
          type="button"
          aria-label="Mover para cima"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.up, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.up, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.up, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.up, 'keyup')}
          className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <span />
        <button
          type="button"
          aria-label="Mover para esquerda"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.left, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.left, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.left, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.left, 'keyup')}
          className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Mover para baixo"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.down, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.down, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.down, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.down, 'keyup')}
          className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Mover para direita"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.right, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.right, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.right, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.right, 'keyup')}
          className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.14] bg-[#191923] text-[#F3F2F4] active:bg-[#C83249]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Action Buttons A / B */}
      <div className="flex items-center gap-2.5" role="group" aria-label="Botões de ação">
        <button
          type="button"
          aria-label="Botão B ou Confirmar"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.actionB, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.actionB, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.actionB, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.actionB, 'keyup')}
          className="grid h-12 w-12 place-items-center rounded-full border border-white/[0.16] bg-[#191923] text-xs font-bold text-[#D8D8E0] active:bg-white/20"
        >
          B
        </button>
        <button
          type="button"
          aria-label="Botão A ou Pular e Atirar"
          onPointerDown={(e) => {
            e.preventDefault();
            sendVirtualKey(TOUCH_KEYS.actionA, 'keydown');
          }}
          onPointerUp={() => sendVirtualKey(TOUCH_KEYS.actionA, 'keyup')}
          onPointerLeave={() => sendVirtualKey(TOUCH_KEYS.actionA, 'keyup')}
          onPointerCancel={() => sendVirtualKey(TOUCH_KEYS.actionA, 'keyup')}
          className="grid h-14 w-14 place-items-center rounded-full bg-[#C83249] text-sm font-bold text-white shadow-lg active:bg-[#E05267]"
        >
          A
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div ref={containerRef} className="overflow-hidden rounded-b-xl bg-[#08080C]">
        {/* Arcade Controls Strip — zero backdrop-filter to avoid WebGL/Canvas stall */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101018] px-3 py-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#C83249]/20 px-2 py-0.5 font-semibold text-[#E05267]">
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>{dimensionTag}</span>
            </span>
            <span className="hidden text-[11px] text-[#9693A0] sm:inline">
              Toque na tela para jogar ou use P para pausar
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={togglePause}
              aria-label={paused ? 'Retomar jogo' : 'Pausar jogo'}
              className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
            >
              {paused ? <Play className="h-3 w-3 text-[#E05267]" /> : <Pause className="h-3 w-3" />}
              <span>{paused ? 'Retomar' : 'Pausar'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ativar som' : 'Silenciar som'}
              className="loid-liquid-btn grid h-8 w-8 place-items-center rounded-lg text-[#D8D8E0] hover:text-white"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-[#E05267]" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setPaused(false);
                setResetSeed((s) => s + 1);
              }}
              aria-label="Reiniciar jogo"
              className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-[#F3F2F4]"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reiniciar</span>
            </button>

            <button
              type="button"
              onClick={() => setTouchPadOpen((v) => !v)}
              aria-pressed={touchPadOpen}
              aria-label="Alternar controle touch"
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium transition-colors ${
                touchPadOpen
                  ? 'loid-liquid-accent text-[#F3F2F4]'
                  : 'loid-liquid-btn text-[#D8D8E0] hover:text-white'
              }`}
            >
              <Smartphone className="h-3 w-3 text-[#E05267]" />
              <span>Touch</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadZip}
              title="Baixar ZIP do Jogo"
              aria-label="Baixar ZIP do jogo"
              className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
            >
              <Archive className="h-3 w-3 text-[#E05267]" />
              <span className="hidden sm:inline">ZIP</span>
            </button>

            <button
              type="button"
              onClick={handlePublishGame}
              disabled={publishing}
              title="Publicar jogo no domínio /s/"
              className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white disabled:opacity-50"
            >
              {publishing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Rocket className="h-3 w-3 text-[#E05267]" />}
              <span>Publicar</span>
            </button>

            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Abrir jogo em tela cheia"
              className="loid-liquid-accent inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Tela Cheia</span>
            </button>

            {onShowCode && (
              <button
                type="button"
                onClick={onShowCode}
                aria-label="Ver código do jogo"
                className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#D8D8E0] hover:text-white"
              >
                <Code2 className="h-3 w-3" />
                <span className="hidden sm:inline">Código</span>
              </button>
            )}
          </div>
        </div>

        {publishedUrl && (
          <div className="flex items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs">
            <span className="truncate font-mono text-emerald-300">
              Jogo online em <strong className="text-white">{publishedUrl}</strong>
            </span>
            <a
              href={publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="loid-liquid-accent inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold text-white"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Abrir</span>
            </a>
          </div>
        )}

        {runtimeError && (
          <div className="border-b border-[#C83249]/45 bg-[#C83249]/15 px-3 py-1.5 text-[11px] text-[#F8B4BF]">
            Erro em execução: {runtimeError}
          </div>
        )}

        {/* Adaptive Live Game Viewport */}
        <div
          className={`relative w-full bg-black ${
            compact ? 'h-[260px]' : 'h-[min(60dvh,430px)] min-h-[280px]'
          }`}
        >
          <iframe
            key={`inline-${resetSeed}`}
            ref={iframeRef}
            title={`LOID Arcade · ${filename}`}
            sandbox="allow-scripts allow-pointer-lock"
            srcDoc={bridgedHtml}
            className="h-full w-full border-0 bg-black"
          />
        </div>

        {touchPadOpen && renderTouchGamepad()}
      </div>

      {/* Fullscreen Theater Mode (portaled to body so glass ancestors never clip) */}
      {fullscreen &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Jogando ${filename}`}
                className="fixed inset-0 z-[70] flex flex-col bg-[#08080C]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101018] px-3 py-2 sm:px-5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Gamepad2 className="h-4 w-4 shrink-0 text-[#E05267]" />
                    <span className="truncate text-xs font-semibold text-[#F3F2F4] sm:text-sm">
                      {filename}
                    </span>
                    <span className="rounded bg-[#C83249]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E05267]">
                      {dimensionTag}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="loid-liquid-btn inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#F3F2F4]"
                    >
                      {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      <span className="hidden sm:inline">{paused ? 'Retomar' : 'Pausar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={muted ? 'Ativar som' : 'Silenciar som'}
                      className="loid-liquid-btn grid h-9 w-9 place-items-center rounded-lg text-[#F3F2F4]"
                    >
                      {muted ? <VolumeX className="h-3.5 w-3.5 text-[#E05267]" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaused(false);
                        setResetSeed((s) => s + 1);
                      }}
                      className="loid-liquid-btn inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#F3F2F4]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Reiniciar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTouchPadOpen((v) => !v)}
                      className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
                        touchPadOpen
                          ? 'loid-liquid-accent text-white'
                          : 'loid-liquid-btn text-[#D8D8E0]'
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Controle</span>
                    </button>
                    {onDownload && (
                      <button
                        type="button"
                        onClick={onDownload}
                        className="loid-liquid-btn inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#F3F2F4]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#E05267]" />
                        <span className="hidden sm:inline">Baixar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFullscreen(false)}
                      aria-label="Sair da tela cheia"
                      className="loid-liquid-accent inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-white"
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>Fechar</span>
                    </button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 bg-black">
                  <iframe
                    key={`modal-${resetSeed}`}
                    ref={modalIframeRef}
                    title={`LOID Arcade Tela Cheia · ${filename}`}
                    sandbox="allow-scripts allow-pointer-lock"
                    srcDoc={bridgedHtml}
                    className="h-full w-full border-0 bg-black"
                  />
                </div>

                {touchPadOpen && renderTouchGamepad()}
              </div>,
              document.body
            )
          : null)}
    </>
  );
}
