import { Code2, Download, ExternalLink, Film, Gamepad2, Image as ImageIcon, Layers, Loader2, Music, Play } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import type { ArtifactItem, LightboxImage } from '../types/chat';
import { isPlayableGameArtifact } from '../utils/gameArcade';
import { VIDEO_EMBED_SANDBOX } from '../utils/markdown';
import { GameArcadePlayer } from './GameArcadePlayer';

interface ArtifactsViewProps {
  artifacts: ArtifactItem[];
  onOpenFile: (filename: string, language: string, content: string) => void;
  onOpenImage: (img: LightboxImage) => void;
  onOpenConversation: (convId: string) => void;
}

type FilterKind = 'all' | 'games' | 'file' | 'image' | 'video' | 'audio';

function triggerDownloadHref(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function isDirectVideoStreamUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/api/media/')) return true;
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) return true;
  if (/pixeldrain\.com\/api\/file\//i.test(url)) return true;
  return false;
}

export function ArtifactsView({
  artifacts,
  onOpenFile,
  onOpenImage,
  onOpenConversation,
}: ArtifactsViewProps) {
  const [filter, setFilter] = useState<FilterKind>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<{ id: string; message: string } | null>(null);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [unblockedVideos, setUnblockedVideos] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => {
    if (filter === 'all') return artifacts;
    if (filter === 'games') {
      return artifacts.filter(
        (a) => a.kind === 'file' && isPlayableGameArtifact(a.title, a.language || '', a.content || '')
      );
    }
    return artifacts.filter((a) => a.kind === filter);
  }, [artifacts, filter]);

  const gamesCount = useMemo(
    () =>
      artifacts.filter(
        (a) => a.kind === 'file' && isPlayableGameArtifact(a.title, a.language || '', a.content || '')
      ).length,
    [artifacts]
  );

  const tabs: Array<{ id: FilterKind; label: string }> = [
    { id: 'all', label: `Todos (${artifacts.length})` },
    { id: 'games', label: `Jogos (${gamesCount})` },
    { id: 'file', label: 'Arquivos' },
    { id: 'image', label: 'Imagens' },
    { id: 'video', label: 'Vídeos & Filmes' },
    { id: 'audio', label: 'Músicas' },
  ];

  const handleVerifiedDownload = async (art: ArtifactItem) => {
    if (!art.downloadUrl || downloadingId) return;
    const url = art.downloadUrl;
    const ext =
      art.kind === 'audio'
        ? url.includes('/api/media/hls-audio') || url.includes('.m4a')
          ? 'm4a'
          : 'mp3'
        : art.kind === 'video'
          ? 'mp4'
          : art.kind === 'image'
            ? 'png'
            : 'bin';
    const cleanName = `${art.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 48) || 'loid_midia'}.${ext}`;
    setDownloadError(null);

    if (url.startsWith('/api/media/hls-audio?')) {
      setDownloadingId(art.id);
      try {
        const resp = await fetch(url);
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (!resp.ok || ct.includes('application/json') || ct.includes('text/html')) {
          const payload = await resp.json().catch(() => null);
          setDownloadError({
            id: art.id,
            message: payload?.error || 'Áudio indisponível para download agora.',
          });
          return;
        }
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        triggerDownloadHref(objUrl, cleanName);
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      } catch {
        setDownloadError({ id: art.id, message: 'Erro de conexão ao baixar o áudio.' });
      } finally {
        setDownloadingId(null);
      }
      return;
    }

    if (url.startsWith('/api/media/proxy?')) {
      setDownloadingId(art.id);
      try {
        const probe = await fetch(url, { headers: { Range: 'bytes=0-1' } });
        const ct = (probe.headers.get('content-type') || '').toLowerCase();
        if ((!probe.ok && probe.status !== 206) || ct.includes('application/json') || ct.includes('text/html')) {
          const payload = await probe.json().catch(() => null);
          setDownloadError({
            id: art.id,
            message: payload?.error || 'Link de download temporariamente indisponível na origem.',
          });
          return;
        }
        triggerDownloadHref(url, cleanName);
      } catch {
        setDownloadError({ id: art.id, message: 'Não foi possível validar o download.' });
      } finally {
        setDownloadingId(null);
      }
      return;
    }

    triggerDownloadHref(url, cleanName);
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 loid-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#F3F2F4] sm:text-2xl">Artefatos</h2>
          <p className="mt-1 text-xs text-[#9693A0]">
            Jogos 2D/3D/Pixel Art jogáveis, sites HTML, imagens Nano Banana, filmes em streaming e músicas.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`relative h-9 rounded-xl px-3 text-xs font-medium transition-colors ${
                active
                  ? 'text-white'
                  : 'loid-liquid-btn text-[#D8D8E0] hover:text-[#F3F2F4]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="loid-artifact-filter-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="loid-liquid-accent pointer-events-none absolute inset-0 rounded-xl"
                />
              )}
              <span className="relative z-10">{t.label}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="loid-empty loid-glass-card mt-8 flex flex-col items-center rounded-2xl px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#C83249]/15 text-[#E05267]">
            <Layers className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-bold text-[#F3F2F4]">Nenhum artefato nesta categoria</h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#9693A0]">
            Peça para o LOID criar jogos 2D/3D/Pixel Art, sites HTML, imagens no Nano Banana, filmes em streaming ou músicas — tudo aparece automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((art) => {
            const isGame =
              art.kind === 'file' && isPlayableGameArtifact(art.title, art.language || '', art.content || '');
            const Icon = isGame
              ? Gamepad2
              : art.kind === 'file'
                ? Code2
                : art.kind === 'image'
                  ? ImageIcon
                  : art.kind === 'video'
                    ? Film
                    : Music;

            const directVideo = art.kind === 'video' && art.url ? isDirectVideoStreamUrl(art.url) : false;
            const canDownloadNonVideo = art.kind !== 'video' && Boolean(art.downloadUrl);
            const isPlayingInline = isGame && activeGameId === art.id;

            return (
              <div
                key={art.id}
                className={`loid-glass-card flex flex-col justify-between overflow-hidden rounded-2xl p-4 transition-colors hover:border-white/[0.18] ${
                  isPlayingInline ? 'sm:col-span-2 lg:col-span-3' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#C83249]/15 text-[#E05267]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F3F2F4]">{art.title}</p>
                        {art.subtitle && (
                          <p className="truncate text-[11px] text-[#9693A0]">
                            {isGame ? 'Jogo Interativo · LOID Game Forge' : art.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {art.kind === 'image' && art.url && (
                    <button
                      type="button"
                      onClick={() => onOpenImage({ src: art.url!, name: art.title })}
                      className="mt-3 block w-full overflow-hidden rounded-xl border border-white/[0.08] bg-black"
                    >
                      <img
                        src={art.url}
                        alt={art.title}
                        referrerPolicy="no-referrer"
                        className="h-36 w-full object-cover transition-transform hover:scale-[1.02]"
                      />
                    </button>
                  )}

                  {art.kind === 'video' && art.url && (
                    directVideo ? (
                      <video
                        controls
                        preload="metadata"
                        src={art.url}
                        className="mt-3 h-36 w-full rounded-xl border border-white/[0.08] bg-black object-cover"
                      />
                    ) : (
                      <div className="mt-3 space-y-1.5">
                        <iframe
                          src={art.url}
                          title={art.title}
                          {...(unblockedVideos[art.id] ? {} : { sandbox: VIDEO_EMBED_SANDBOX })}
                          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                          allowFullScreen
                          referrerPolicy="no-referrer"
                          className="h-36 w-full rounded-xl border border-white/[0.08] bg-black"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setUnblockedVideos((prev) => ({ ...prev, [art.id]: !prev[art.id] }))
                          }
                          className="text-[10px] font-medium text-[#9693A0] underline hover:text-[#F3F2F4]"
                        >
                          {unblockedVideos[art.id]
                            ? 'Ativar bloqueio de pop-ups'
                            : 'Apareceu Sandbox Not Allowed? Destravar'}
                        </button>
                      </div>
                    )
                  )}

                  {art.kind === 'audio' && art.url && (
                    <audio controls preload="metadata" src={art.url} className="mt-3 w-full" />
                  )}

                  {art.kind === 'file' && art.content && (
                    isPlayingInline ? (
                      <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.08]">
                        <GameArcadePlayer
                          filename={art.title}
                          code={art.content}
                          onShowCode={() => setActiveGameId(null)}
                        />
                      </div>
                    ) : (
                      <pre className="mt-3 max-h-28 overflow-hidden rounded-xl border border-white/[0.07] bg-[#08080C] p-2.5 font-mono text-[11px] text-[#D8D8E0]">
                        {art.content.slice(0, 260)}
                      </pre>
                    )
                  )}

                  {downloadError?.id === art.id && (
                    <p className="mt-2 rounded-lg border border-[#C83249]/35 bg-[#191116] px-2.5 py-1.5 text-[11px] text-[#E05267]">
                      {downloadError.message}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-3">
                  {isGame && (
                    <button
                      type="button"
                      onClick={() => setActiveGameId((cur) => (cur === art.id ? null : art.id))}
                      className="loid-liquid-accent inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{isPlayingInline ? 'Fechar Jogo' : 'Jogar'}</span>
                    </button>
                  )}

                  {art.kind === 'file' && art.content !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenFile(art.title, art.language || 'text', art.content || '')
                      }
                      className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${
                        isGame
                          ? 'loid-liquid-btn text-[#F3F2F4]'
                          : 'loid-liquid-accent text-white'
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Studio</span>
                    </button>
                  )}

                  {art.downloadUrl && canDownloadNonVideo && (
                    <button
                      type="button"
                      disabled={downloadingId === art.id}
                      onClick={() => handleVerifiedDownload(art)}
                      className="loid-liquid-btn inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#F3F2F4] disabled:opacity-50"
                    >
                      {downloadingId === art.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E05267]" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-[#E05267]" />
                      )}
                      <span>Baixar</span>
                    </button>
                  )}

                  {art.conversationId && (
                    <button
                      type="button"
                      onClick={() => onOpenConversation(art.conversationId!)}
                      aria-label="Abrir conversa de origem"
                      className="loid-liquid-btn inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs text-[#D8D8E0] hover:text-[#F3F2F4]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Chat</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
