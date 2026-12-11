import { Code2, Download, ExternalLink, Film, Image as ImageIcon, Layers, Music } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ArtifactItem, LightboxImage } from '../types/chat';

interface ArtifactsViewProps {
  artifacts: ArtifactItem[];
  onOpenFile: (filename: string, language: string, content: string) => void;
  onOpenImage: (img: LightboxImage) => void;
  onOpenConversation: (convId: string) => void;
}

type FilterKind = 'all' | 'file' | 'image' | 'video' | 'audio';

export function ArtifactsView({
  artifacts,
  onOpenFile,
  onOpenImage,
  onOpenConversation,
}: ArtifactsViewProps) {
  const [filter, setFilter] = useState<FilterKind>('all');

  const visible = useMemo(() => {
    if (filter === 'all') return artifacts;
    return artifacts.filter((a) => a.kind === filter);
  }, [artifacts, filter]);

  const tabs: Array<{ id: FilterKind; label: string }> = [
    { id: 'all', label: `Todos (${artifacts.length})` },
    { id: 'file', label: 'Arquivos' },
    { id: 'image', label: 'Imagens' },
    { id: 'video', label: 'Vídeos & Filmes' },
    { id: 'audio', label: 'Músicas' },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 loid-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#ff7c89]">
            GALERIA UNIFICADA
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-white sm:text-2xl">Artefatos</h2>
          <p className="mt-1 text-xs text-[#9591a0]">
            Arquivos de código, imagens Nano Banana, vídeos Veo, filmes MP4 e músicas MP3 criados nas conversas.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`h-8 rounded-xl px-3 text-xs font-medium transition-colors ${
              filter === t.id
                ? 'bg-[#f04455] text-white'
                : 'border border-white/[0.09] bg-[#12121a] text-[#b4b0be] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-white/[0.08] bg-[#101017] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f04455]/14 text-[#ff7381]">
            <Layers className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-bold text-white">Nenhum artefato nesta categoria</h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#9591a0]">
            Peça para o LOID criar arquivos HTML/TS, gerar imagens no Nano Banana, criar vídeos ou baixar filmes MP4 e músicas — tudo aparece automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((art) => {
            const Icon =
              art.kind === 'file'
                ? Code2
                : art.kind === 'image'
                  ? ImageIcon
                  : art.kind === 'video'
                    ? Film
                    : Music;

            return (
              <div
                key={art.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111119] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f04455]/14 text-[#ff7381]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{art.title}</p>
                        {art.subtitle && (
                          <p className="truncate text-[11px] text-[#8d8997]">{art.subtitle}</p>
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
                    <video
                      controls
                      preload="metadata"
                      src={art.url}
                      className="mt-3 h-36 w-full rounded-xl border border-white/[0.08] bg-black object-cover"
                    />
                  )}

                  {art.kind === 'audio' && art.url && (
                    <audio controls src={art.url} className="mt-3 w-full" />
                  )}

                  {art.kind === 'file' && art.content && (
                    <pre className="mt-3 max-h-28 overflow-hidden rounded-xl border border-white/[0.06] bg-[#08080c] p-2.5 font-mono text-[11px] text-[#b9b4c4]">
                      {art.content.slice(0, 260)}
                    </pre>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-3">
                  {art.kind === 'file' && art.content !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenFile(art.title, art.language || 'text', art.content || '')
                      }
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#f04455] px-2.5 text-xs font-semibold text-white hover:bg-[#ff5666]"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Abrir no Studio</span>
                    </button>
                  )}

                  {art.downloadUrl && (
                    <a
                      href={art.downloadUrl}
                      download={art.title}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-xs font-medium text-white hover:bg-white/[0.08]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar</span>
                    </a>
                  )}

                  {art.conversationId && (
                    <button
                      type="button"
                      onClick={() => onOpenConversation(art.conversationId!)}
                      aria-label="Abrir conversa de origem"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-xs text-[#c5c1cc] hover:bg-white/[0.06] hover:text-white"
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
