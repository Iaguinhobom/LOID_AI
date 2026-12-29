import {
  AlertCircle,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Film,
  Gamepad2,
  Globe,
  Loader2,
  MonitorPlay,
  Music,
  Pencil,
  Play,
  ShieldCheck,
  ZoomIn,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import type { LightboxImage } from '../types/chat';
import { isPlayableGameArtifact, isWebsiteHtmlArtifact } from '../utils/gameArcade';
import { extractProjectFilesFromResponse, type ProjectFileEntry } from '../utils/projectSchema';
import {
  parseMarkdownBlocks,
  tokenizeInline,
  VIDEO_EMBED_SANDBOX,
  type VideoEmbedServer,
} from '../utils/markdown';
import { GameArcadePlayer } from './GameArcadePlayer';
import { WebsitePreviewCard } from './WebsitePreviewCard';

interface MarkdownRendererProps {
  content: string;
  onOpenLightbox?: (image: LightboxImage) => void;
  onOpenFileInWorkspace?: (filename: string, language: string, code: string) => void;
}

function triggerBrowserDownload(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function performVerifiedMediaDownload(
  downloadUrl: string,
  filename: string,
  fallbackExternalUrl?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const isSameOriginProxy = downloadUrl.startsWith('/api/media/proxy?');
  const isHlsAudio = downloadUrl.startsWith('/api/media/hls-audio?');

  if (isHlsAudio) {
    try {
      const resp = await fetch(downloadUrl);
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (!resp.ok || ct.includes('application/json') || ct.includes('text/html')) {
        const errPayload = await resp.json().catch(() => null);
        return {
          ok: false,
          error: errPayload?.error || 'Não foi possível preparar o download do áudio agora.',
        };
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      triggerBrowserDownload(objUrl, filename);
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao baixar o áudio.' };
    }
  }

  if (isSameOriginProxy) {
    try {
      const probe = await fetch(downloadUrl, {
        headers: { Range: 'bytes=0-1' },
      });
      const ct = (probe.headers.get('content-type') || '').toLowerCase();
      if ((!probe.ok && probe.status !== 206) || ct.includes('application/json') || ct.includes('text/html')) {
        const errPayload = await probe.json().catch(() => null);
        if (fallbackExternalUrl) {
          triggerBrowserDownload(fallbackExternalUrl, filename);
          return { ok: true };
        }
        return {
          ok: false,
          error: errPayload?.error || 'Link de download temporariamente indisponível na origem.',
        };
      }
      triggerBrowserDownload(downloadUrl, filename);
      return { ok: true };
    } catch {
      if (fallbackExternalUrl) {
        triggerBrowserDownload(fallbackExternalUrl, filename);
        return { ok: true };
      }
      return { ok: false, error: 'Não foi possível iniciar o download agora.' };
    }
  }

  triggerBrowserDownload(downloadUrl, filename);
  return { ok: true };
}

function InlineContent({ text }: { text: string }) {
  const tokens = tokenizeInline(text);
  return (
    <>
      {tokens.map((token, idx) => {
        switch (token.type) {
          case 'bold':
            return (
              <strong key={idx} className="font-semibold text-[#F3F2F4]">
                {token.value}
              </strong>
            );
          case 'italic':
            return (
              <em key={idx} className="italic text-[#D8D8E0]">
                {token.value}
              </em>
            );
          case 'strike':
            return (
              <del key={idx} className="text-[#9693A0] line-through">
                {token.value}
              </del>
            );
          case 'code':
            return (
              <code
                key={idx}
                className="rounded-md bg-[#191923] px-1.5 py-0.5 text-[0.86em] text-[#E05267]"
              >
                {token.value}
              </code>
            );
          case 'link':
            return (
              <a
                key={idx}
                href={token.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#E05267] underline decoration-[#C83249]/50 underline-offset-2 transition-colors hover:text-[#F3F2F4]"
              >
                {token.label}
              </a>
            );
          default:
            return <Fragment key={idx}>{token.value}</Fragment>;
        }
      })}
    </>
  );
}

function CodeBlock({
  language,
  code,
  onOpenFileInWorkspace,
}: {
  language: string;
  code: string;
  onOpenFileInWorkspace?: (filename: string, language: string, code: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  if (isPlayableGameArtifact('loid_game.html', language, code)) {
    return (
      <FileArtifactCard
        filename="loid_game.html"
        language={language || 'html'}
        code={code}
        onOpenFileInWorkspace={onOpenFileInWorkspace}
      />
    );
  }

  if (isWebsiteHtmlArtifact('index.html', language, code)) {
    return (
      <FileArtifactCard
        filename="index.html"
        language={language || 'html'}
        code={code}
        onOpenFileInWorkspace={onOpenFileInWorkspace}
      />
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/[0.08] bg-[#101017]">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#191923]/65 px-3.5 py-2">
        <span className="font-mono text-[11px] font-medium text-[#9693A0]">
          {language || 'código'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Código copiado' : 'Copiar código'}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#D8D8E0] transition-colors hover:bg-white/[0.07] hover:text-[#F3F2F4] focus-visible:outline-2 focus-visible:outline-[#C83249]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copiado</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-[#F3F2F4]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function FileArtifactCard({
  filename,
  language,
  code,
  projectFiles,
  onOpenFileInWorkspace,
}: {
  filename: string;
  language: string;
  code: string;
  projectFiles?: ProjectFileEntry[];
  onOpenFileInWorkspace?: (filename: string, language: string, code: string) => void;
}) {
  const playableGame = isPlayableGameArtifact(filename, language, code, projectFiles);
  const websiteHtml = !playableGame && isWebsiteHtmlArtifact(filename, language, code, projectFiles);
  const [viewMode, setViewMode] = useState<'play' | 'code'>(
    playableGame || websiteHtml ? 'play' : 'code'
  );
  const [copied, setCopied] = useState(false);
  const lineCount = code.split('\n').length;

  const openFullProjectInStudio = () => {
    if (!onOpenFileInWorkspace) return;
    if (projectFiles && projectFiles.length > 1) {
      const secondary = projectFiles.filter((f) => f.path !== filename);
      for (const f of secondary) {
        onOpenFileInWorkspace(f.path, f.type === 'js' ? 'javascript' : f.type, f.content);
      }
    }
    onOpenFileInWorkspace(filename, language, code);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const mime =
      language === 'html' || filename.toLowerCase().endsWith('.html')
        ? 'text/html;charset=utf-8'
        : 'text/plain;charset=utf-8';
    const blob = new Blob([code], { type: mime });
    const url = URL.createObjectURL(blob);
    triggerBrowserDownload(url, filename.split('/').pop() || filename);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  return (
    <div className="loid-glass-elevated my-3 overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#191924]/80 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#C83249]/35 bg-[#C83249]/15 text-[#E05267]">
            {playableGame ? (
              <Gamepad2 className="h-4 w-4" />
            ) : websiteHtml ? (
              <Globe className="h-4 w-4" />
            ) : (
              <FileCode2 className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-semibold text-[#F3F2F4]">{filename}</p>
            <p className="text-[11px] tabular-nums text-[#9693A0]">
              {playableGame
                ? 'LOID Game Forge'
                : websiteHtml
                  ? 'LOID Site Builder · Ao Vivo'
                  : language}{' '}
              · {lineCount} linhas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(playableGame || websiteHtml) && (
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'play' ? 'code' : 'play'))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#C83249]/45 bg-[#C83249]/15 px-2.5 text-xs font-semibold text-[#F3F2F4] hover:bg-[#C83249]/25"
            >
              {viewMode === 'play' ? (
                <>
                  <Code2 className="h-3.5 w-3.5 text-[#E05267]" />
                  <span>Código</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current text-[#E05267]" />
                  <span>{playableGame ? 'Jogar Ao Vivo' : 'Abrir Site'}</span>
                </>
              )}
            </button>
          )}
          {onOpenFileInWorkspace && (
            <button
              type="button"
              onClick={openFullProjectInStudio}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#C83249] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#D84158]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Editar</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#101017] px-2.5 text-xs font-medium text-[#D8D8E0] hover:bg-white/[0.06]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#101017] px-2.5 text-xs font-medium text-[#D8D8E0] hover:bg-white/[0.06]"
          >
            <Download className="h-3.5 w-3.5 text-[#E05267]" />
            <span>Baixar</span>
          </button>
        </div>
      </div>

      {playableGame && viewMode === 'play' ? (
        <GameArcadePlayer
          filename={filename}
          code={code}
          projectFiles={projectFiles}
          onShowCode={() => setViewMode('code')}
          onDownload={handleDownload}
        />
      ) : websiteHtml && viewMode === 'play' ? (
        <WebsitePreviewCard
          filename={filename}
          code={code}
          projectFiles={projectFiles}
          onShowCode={() => setViewMode('code')}
          onOpenInStudio={onOpenFileInWorkspace ? openFullProjectInStudio : undefined}
        />
      ) : (
        <pre className="max-h-72 overflow-auto p-3.5 text-[12.5px] leading-relaxed text-[#F3F2F4]">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
}

function AudioDeliveryCard({
  title,
  artist,
  duration,
  cover,
  url,
  downloadUrl,
  sourceUrl,
  ext,
}: {
  title: string;
  artist?: string;
  duration?: string;
  cover?: string;
  url: string;
  downloadUrl?: string;
  sourceUrl?: string;
  ext?: string;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const fileExt = (ext || (url.includes('.m4a') || url.includes('hls-audio') ? 'm4a' : 'mp3')).toUpperCase();
  const safeName = `${title.replace(/[^a-zA-Z0-9À-ÿ _-]+/g, '').trim().slice(0, 48) || 'musica'}.${fileExt.toLowerCase()}`;

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError('');
    const result = await performVerifiedMediaDownload(downloadUrl || url, safeName);
    if (!result.ok) {
      setDownloadError(result.error);
    }
    setDownloading(false);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/[0.09] bg-[#101017] p-4">
      <div className="flex flex-wrap items-center gap-3.5">
        {cover && !coverFailed ? (
          <img
            src={cover}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="h-14 w-14 shrink-0 rounded-lg border border-white/[0.1] object-cover"
          />
        ) : (
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-[#C83249]/35 bg-[#C83249]/14 text-[#E05267]">
            <Music className="h-6 w-6" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[#E05267]">
            Música · {fileExt}
          </p>
          <h4 className="truncate text-sm font-semibold text-[#F3F2F4]">{title}</h4>
          <p className="mt-0.5 truncate text-xs tabular-nums text-[#9693A0]">
            {artist || 'LOID Música'}
            {duration ? ` · ${duration}` : ''}
          </p>
        </div>

        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#C83249] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#D84158] disabled:opacity-60 whitespace-nowrap sm:flex-initial"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{downloading ? 'Baixando…' : `Baixar ${fileExt}`}</span>
          </button>

          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Abrir ${title} na fonte original`}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-[#191923] text-[#D8D8E0] transition-colors hover:bg-white/[0.08] hover:text-[#F3F2F4]"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>

      <div className="mt-3.5">
        {!audioFailed ? (
          <audio
            controls
            preload="metadata"
            src={url}
            onError={() => setAudioFailed(true)}
            className="h-10 w-full"
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C83249]/35 bg-[#C83249]/10 px-3 py-2 text-xs text-[#F3F2F4]">
            <span className="flex items-center gap-1.5 text-[#E05267]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Player direto indisponível neste navegador.</span>
            </span>
            {sourceUrl && (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#F3F2F4] underline hover:text-[#E05267]"
              >
                Abrir faixa original
              </a>
            )}
          </div>
        )}

        {downloadError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[#E05267]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{downloadError}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function VideoDeliveryCard({
  title,
  url,
  downloadUrl,
  directUrl,
  embedUrl,
  embedServers,
  source,
}: {
  title: string;
  url: string;
  downloadUrl?: string;
  directUrl?: string;
  embedUrl?: string;
  embedServers?: VideoEmbedServer[];
  source?: string;
}) {
  const servers: VideoEmbedServer[] =
    embedServers && embedServers.length > 0
      ? embedServers
      : embedUrl
        ? [{ label: 'Streaming 1', url: embedUrl }]
        : [];
  const [selectedServerIdx, setSelectedServerIdx] = useState(0);
  const currentEmbed = servers[selectedServerIdx]?.url || embedUrl;

  const [activeSrc, setActiveSrc] = useState(url || directUrl || '');
  const [triedDirectFallback, setTriedDirectFallback] = useState(false);
  const [playerMode, setPlayerMode] = useState<'video' | 'embed'>(
    url || directUrl ? 'video' : 'embed'
  );
  const [videoFailed, setVideoFailed] = useState(false);
  const [unblockSandbox, setUnblockSandbox] = useState(false);

  const handleVideoError = () => {
    if (!triedDirectFallback && directUrl && directUrl !== activeSrc) {
      setTriedDirectFallback(true);
      setActiveSrc(directUrl);
      return;
    }
    if (currentEmbed) {
      setPlayerMode('embed');
    } else {
      setVideoFailed(true);
    }
  };

  const mp4DownloadLink =
    downloadUrl ||
    (activeSrc
      ? activeSrc.includes('?')
        ? `${activeSrc}&download=1`
        : `${activeSrc}?download=1`
      : directUrl);

  return (
    <div className="loid-glass-card my-3 overflow-hidden rounded-2xl">
      {playerMode === 'embed' && currentEmbed ? (
        <div>
          <div className="relative aspect-video w-full bg-[#06060A]">
            <iframe
              key={`${currentEmbed}-${unblockSandbox ? 'open' : 'safe'}`}
              title={`Player ${title}`}
              src={currentEmbed}
              {...(unblockSandbox ? {} : { sandbox: VIDEO_EMBED_SANDBOX })}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="no-referrer"
              className="h-full w-full border-0 bg-[#06060A]"
            />
          </div>
          <div className="space-y-1.5 border-t border-white/[0.08] bg-[#0B0B11] px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="shrink-0 text-[11px] font-medium text-[#9693A0]">Servidores:</span>
                {servers.slice(0, 6).map((srv, idx) => (
                  <button
                    key={srv.url}
                    type="button"
                    onClick={() => setSelectedServerIdx(idx)}
                    className={`min-h-[32px] shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedServerIdx === idx
                        ? 'bg-[#C83249] text-white'
                        : 'loid-liquid-btn text-[#D8D8E0] hover:text-white'
                    }`}
                  >
                    {srv.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setUnblockSandbox((prev) => !prev)}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  unblockSandbox
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{unblockSandbox ? 'Player Destravado' : 'Desbloquear Player'}</span>
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-[#9693A0]">
              {unblockSandbox
                ? 'Modo compatível ativo (sem sandbox). Caso abra propaganda, toque novamente para ativar proteção ou troque de servidor.'
                : 'Apareceu "Sandbox Not Allowed" ou não iniciou? Toque em Desbloquear Player ao lado ou troque de servidor.'}
            </p>
          </div>
        </div>
      ) : activeSrc && !videoFailed ? (
        <video
          key={activeSrc}
          controls
          playsInline
          preload="metadata"
          src={activeSrc}
          onError={handleVideoError}
          className="max-h-[420px] w-full bg-black"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 bg-[#08080C] px-4 py-8 text-center">
          <AlertCircle className="h-6 w-6 text-[#E05267]" />
          <p className="text-xs text-[#9693A0]">
            O player direto não carregou neste navegador. Use os servidores abaixo para assistir.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {currentEmbed && (
              <button
                type="button"
                onClick={() => setPlayerMode('embed')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C83249] px-3.5 text-xs font-semibold text-white hover:bg-[#D84158]"
              >
                <MonitorPlay className="h-3.5 w-3.5" />
                <span>Abrir Servidores</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#161622]/80 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-[#E05267]" />
          <div className="min-w-0">
            <span className="block truncate text-xs font-semibold text-[#F3F2F4]">
              {title}
            </span>
            {source && (
              <span className="block truncate text-[11px] text-[#9693A0]">{source}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mp4DownloadLink && (
            <a
              href={mp4DownloadLink}
              download={`${title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'loid_filme'}.mp4`}
              className="loid-liquid-accent inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Baixar MP4</span>
            </a>
          )}
          {currentEmbed && (
            <a
              href={currentEmbed}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#101017] px-2.5 text-xs font-medium text-[#D8D8E0] hover:bg-white/[0.08]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#E05267]" />
              <span>Player Externo</span>
            </a>
          )}
          {currentEmbed && (activeSrc || directUrl) && (
            <button
              type="button"
              onClick={() => {
                setVideoFailed(false);
                setPlayerMode((m) => (m === 'video' ? 'embed' : 'video'));
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#101017] px-2.5 text-xs font-medium text-[#D8D8E0] hover:bg-white/[0.08]"
            >
              <MonitorPlay className="h-3.5 w-3.5 text-[#E05267]" />
              <span>{playerMode === 'embed' ? 'Player MP4' : `Servidores (${servers.length})`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function isProjectManifestBlock(
  block: { type: 'code'; language: string; code: string } | { type: 'file'; filename: string; language: string; code: string }
): boolean {
  if (block.type === 'file') {
    const base = block.filename.split('/').pop()?.toLowerCase() || '';
    if (base === 'loid.project.json') return true;
  }
  const lang = (block.language || '').toLowerCase();
  if (lang === 'json' || block.type === 'file') {
    const code = block.code || '';
    if (
      /"schemaVersion"\s*:\s*1\b/.test(code) &&
      /"(?:projectType|kind|modularArchitecture|entryFile|entry|files)"\s*:/.test(code)
    ) {
      return true;
    }
  }
  return false;
}

export function MarkdownRenderer({
  content,
  onOpenLightbox,
  onOpenFileInWorkspace,
}: MarkdownRendererProps) {
  const [showSecondaryFiles, setShowSecondaryFiles] = useState(false);
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);
  const extractedProjectFiles = useMemo(
    () => extractProjectFilesFromResponse(content),
    [content]
  );
  const primaryProjectEntry = useMemo(() => {
    if (extractedProjectFiles.length <= 1) return null;
    return (
      extractedProjectFiles.find((f) => f.path === 'index.html')?.path ||
      extractedProjectFiles.find((f) => f.path === 'loid_game.html')?.path ||
      extractedProjectFiles.find((f) => f.type === 'html')?.path ||
      null
    );
  }, [extractedProjectFiles]);

  const secondaryFileBlocks = useMemo(() => {
    if (!primaryProjectEntry) return [];
    return blocks.filter(
      (b): b is { type: 'file'; filename: string; language: string; code: string } =>
        b.type === 'file' &&
        !isProjectManifestBlock(b) &&
        b.filename !== primaryProjectEntry &&
        /\.(?:css|js|mjs|ts|tsx|jsx|html|htm)$/i.test(b.filename)
    );
  }, [blocks, primaryProjectEntry]);

  const secondaryFileSet = useMemo(
    () => new Set(secondaryFileBlocks.map((b) => b.filename)),
    [secondaryFileBlocks]
  );
  const firstSecondaryIdx = useMemo(() => {
    if (secondaryFileBlocks.length === 0) return -1;
    return blocks.findIndex(
      (b) => b.type === 'file' && secondaryFileSet.has(b.filename)
    );
  }, [blocks, secondaryFileBlocks.length, secondaryFileSet]);

  return (
    <div className="space-y-3 text-[15px] leading-[1.68] text-[#F3F2F4] break-words">
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          if (isProjectManifestBlock(block)) return null;
          return (
            <CodeBlock
              key={index}
              language={block.language}
              code={block.code}
              onOpenFileInWorkspace={onOpenFileInWorkspace}
            />
          );
        }

        if (block.type === 'file') {
          if (isProjectManifestBlock(block)) return null;
          if (primaryProjectEntry && secondaryFileSet.has(block.filename)) {
            if (index !== firstSecondaryIdx) return null;
            return (
              <div
                key={`secondary-group-${index}`}
                className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101017]/80"
              >
                <button
                  type="button"
                  aria-expanded={showSecondaryFiles}
                  onClick={() => setShowSecondaryFiles((prev) => !prev)}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-[#D8D8E0] transition-colors hover:bg-white/[0.04] hover:text-[#F3F2F4]"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileCode2 className="h-3.5 w-3.5 text-[#E05267]" />
                    <span>
                      Arquivos do projeto ({secondaryFileBlocks.length} códigos) ·{' '}
                      <span className="text-[#9693A0]">
                        {showSecondaryFiles ? 'Ocultar' : 'Ver código'}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#9693A0] transition-transform ${
                      showSecondaryFiles ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {showSecondaryFiles && (
                  <div className="space-y-2 border-t border-white/[0.07] p-2.5">
                    {secondaryFileBlocks.map((sf) => (
                      <FileArtifactCard
                        key={sf.filename}
                        filename={sf.filename}
                        language={sf.language}
                        code={sf.code}
                        onOpenFileInWorkspace={onOpenFileInWorkspace}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          }

          const isPrimaryProjectFile =
            extractedProjectFiles.length > 1 && block.filename === primaryProjectEntry;
          return (
            <FileArtifactCard
              key={index}
              filename={block.filename}
              language={block.language}
              code={block.code}
              projectFiles={isPrimaryProjectFile ? extractedProjectFiles : undefined}
              onOpenFileInWorkspace={onOpenFileInWorkspace}
            />
          );
        }

        if (block.type === 'audio') {
          return (
            <AudioDeliveryCard
              key={index}
              title={block.title}
              artist={block.artist}
              duration={block.duration}
              cover={block.cover}
              url={block.url}
              downloadUrl={block.downloadUrl}
              sourceUrl={block.sourceUrl}
              ext={block.ext}
            />
          );
        }

        if (block.type === 'video') {
          return (
            <VideoDeliveryCard
              key={index}
              title={block.title}
              url={block.url}
              downloadUrl={block.downloadUrl}
              directUrl={block.directUrl}
              embedUrl={block.embedUrl}
              embedServers={block.embedServers}
              source={block.source}
            />
          );
        }

        if (block.type === 'image') {
          return (
            <div
              key={index}
              className="group relative my-3 inline-block max-w-full overflow-hidden rounded-xl border border-white/[0.09] bg-[#101017]"
            >
              <button
                type="button"
                onClick={() => onOpenLightbox?.({ src: block.src, name: block.alt })}
                aria-label={`Ampliar imagem: ${block.alt}`}
                className="block max-w-full focus-visible:outline-2 focus-visible:outline-[#C83249]"
              >
                <img
                  src={block.src}
                  alt={block.alt}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-auto max-w-full object-contain"
                />
              </button>
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] bg-[#191923]/75 px-3 py-2 text-xs text-[#9693A0]">
                <span className="truncate text-[#D8D8E0]">{block.alt}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {onOpenLightbox && (
                    <button
                      type="button"
                      onClick={() => onOpenLightbox({ src: block.src, name: block.alt })}
                      aria-label="Ampliar imagem"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#101017] px-2.5 text-[11px] font-medium text-[#F3F2F4] hover:bg-white/[0.08]"
                    >
                      <ZoomIn className="h-3 w-3" />
                      <span>Ampliar</span>
                    </button>
                  )}
                  <a
                    href={block.src}
                    download={`${block.alt.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40) || 'loid-imagem'}.png`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#C83249] px-2.5 text-[11px] font-semibold text-white hover:bg-[#D84158]"
                  >
                    <Download className="h-3 w-3" />
                    <span>Baixar</span>
                  </a>
                </div>
              </div>
            </div>
          );
        }

        if (block.type === 'hr') {
          return <hr key={index} className="my-4 border-white/[0.08]" />;
        }

        if (block.type === 'heading') {
          const sizes = {
            1: 'text-xl font-bold text-[#F3F2F4] mt-4 mb-1',
            2: 'text-lg font-semibold text-[#F3F2F4] mt-3.5 mb-1',
            3: 'text-base font-semibold text-[#F3F2F4] mt-3 mb-1',
            4: 'text-sm font-semibold text-[#D8D8E0] mt-2.5 mb-0.5',
          };
          const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4';
          return (
            <Tag key={index} className={sizes[block.level]}>
              <InlineContent text={block.text} />
            </Tag>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={index}
              className="rounded-xl border border-white/[0.08] bg-[#101017] px-4 py-2.5 text-[14px] text-[#D8D8E0]"
            >
              {block.lines.map((line, i) => (
                <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
                  <InlineContent text={line} />
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={index}
              className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-[#E05267]`}
            >
              {block.items.map((item, i) => (
                <li key={i} className="pl-1">
                  <InlineContent text={item} />
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={index} className="my-3 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101017]">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-white/[0.08] bg-[#191923]">
                  <tr>
                    {block.headers.map((h, i) => (
                      <th key={i} className="px-3.5 py-2.5 font-semibold text-[#F3F2F4]">
                        <InlineContent text={h} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-white/[0.02]">
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 text-[#D8D8E0] tabular-nums">
                          <InlineContent text={row[cIdx] ?? ''} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const lines = block.text.split('\n');
        return (
          <p key={index}>
            {lines.map((line, lIdx) => (
              <Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                <InlineContent text={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
