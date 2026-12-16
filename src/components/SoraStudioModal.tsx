import {
  CheckCircle2,
  Clock,
  Download,
  Film,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SoraVideoJobPublic } from '../types/chat';

export const SORA_HISTORY_STORAGE_KEY = 'loid_sora_history_v1';

const SORA_PROMPT_PRESETS = [
  {
    label: 'Astronauta em Marte',
    prompt: 'Astronauta caminhando lentamente por um cânion vermelho em Marte ao pôr do sol, poeira cósmica flutuando, câmera cinematográfica 4K',
  },
  {
    label: 'Cidade Neon Chuvosa',
    prompt: 'Rua futurista cyberpunk à noite com chuva reflexiva no asfalto, letreiros em neon vermelho carmesim e carros voadores passando',
  },
  {
    label: 'Oceano Galáctico',
    prompt: 'Ondas bioluminescentes quebrando sob uma galáxia espiral avermelhada no céu noturno, câmera lenta ultra realista',
  },
  {
    label: 'Dragão de Cristal',
    prompt: 'Um dragão translúcido feito de cristal e energia rubi voando entre montanhas nevadas ao amanhecer, iluminação épica',
  },
];

export function sanitizeStoredSoraHistory(raw: string | null): SoraVideoJobPublic[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const safe: SoraVideoJobPublic[] = [];
    for (const item of parsed.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const loidTaskId = typeof rec.loidTaskId === 'string' ? rec.loidTaskId.trim() : '';
      const prompt = typeof rec.prompt === 'string' ? rec.prompt.trim() : '';
      if (!loidTaskId || !prompt) continue;
      const status =
        rec.status === 'completed' || rec.status === 'failed' || rec.status === 'processing'
          ? rec.status
          : 'processing';
      safe.push({
        loidTaskId,
        prompt,
        mode: rec.mode === 'video' ? 'video' : 'sora',
        status,
        originLabel: typeof rec.originLabel === 'string' ? rec.originLabel : 'Sora AI',
        videoUrl: typeof rec.videoUrl === 'string' ? rec.videoUrl : undefined,
        downloadUrl: typeof rec.downloadUrl === 'string' ? rec.downloadUrl : undefined,
        error: typeof rec.error === 'string' ? rec.error : undefined,
        createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
        updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
      });
    }
    return safe;
  } catch {
    return [];
  }
}

interface SoraStudioModalProps {
  isOpen: boolean;
  initialPrompt?: string;
  onClose: () => void;
  onSendVideoToChat: (title: string, markdown: string) => void;
}

export function SoraStudioModal({
  isOpen,
  initialPrompt = '',
  onClose,
  onSendVideoToChat,
}: SoraStudioModalProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [mode, setMode] = useState<'sora' | 'video'>('sora');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<SoraVideoJobPublic[]>(() =>
    typeof localStorage !== 'undefined'
      ? sanitizeStoredSoraHistory(localStorage.getItem(SORA_HISTORY_STORAGE_KEY))
      : []
  );
  const jobsRef = useRef<SoraVideoJobPublic[]>(jobs);
  jobsRef.current = jobs;

  useEffect(() => {
    if (initialPrompt.trim()) {
      setPrompt(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => {
    try {
      localStorage.setItem(SORA_HISTORY_STORAGE_KEY, JSON.stringify(jobs.slice(0, 16)));
    } catch {
      // ignore quota errors
    }
  }, [jobs]);

  const upsertJob = useCallback((incoming: SoraVideoJobPublic) => {
    setJobs((prev) => {
      const idx = prev.findIndex((j) => j.loidTaskId === incoming.loidTaskId);
      if (idx === -1) return [incoming, ...prev].slice(0, 16);
      const copy = [...prev];
      copy[idx] = incoming;
      return copy;
    });
  }, []);

  // Merge server history when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch('/api/sora/history', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; jobs?: SoraVideoJobPublic[] } | null) => {
        if (cancelled || !data?.jobs?.length) return;
        setJobs((prev) => {
          const map = new Map<string, SoraVideoJobPublic>();
          for (const j of prev) map.set(j.loidTaskId, j);
          for (const j of data.jobs || []) {
            const existing = map.get(j.loidTaskId);
            if (!existing || j.updatedAt >= existing.updatedAt) {
              map.set(j.loidTaskId, j);
            }
          }
          return [...map.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 16);
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Background polling for processing jobs without blocking UI
  const hasProcessing = jobs.some((j) => j.status === 'processing');
  useEffect(() => {
    if (!isOpen || !hasProcessing) return;
    let cancelled = false;

    const pollOnce = async () => {
      const pending = jobsRef.current.filter((j) => j.status === 'processing').slice(0, 3);
      for (const job of pending) {
        if (cancelled) return;
        try {
          const res = await fetch(`/api/sora/status/${encodeURIComponent(job.loidTaskId)}`, {
            cache: 'no-store',
          });
          if (!res.ok) continue;
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            job?: SoraVideoJobPublic;
          } | null;
          if (!cancelled && data?.ok && data.job) {
            upsertJob(data.job);
          }
        } catch {
          // retry next tick
        }
      }
    };

    const timer = window.setInterval(() => {
      void pollOnce();
    }, 3000);
    // Run first poll shortly after render
    const quick = window.setTimeout(() => {
      void pollOnce();
    }, 1200);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearTimeout(quick);
    };
  }, [isOpen, hasProcessing, upsertJob]);

  if (!isOpen) return null;

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setSubmitError('Descreva a cena do vídeo que você quer gerar.');
      return;
    }
    if (cleanPrompt.length < 3) {
      setSubmitError('Escreva pelo menos 3 caracteres para descrever o vídeo.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/sora/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleanPrompt, mode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        job?: SoraVideoJobPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.job) {
        setSubmitError(
          data.error || 'Não foi possível iniciar a geração de vídeo agora. Tente novamente.'
        );
        return;
      }
      upsertJob(data.job);
      setPrompt('');
    } catch {
      setSubmitError('Falha de conexão ao iniciar o vídeo Sora AI.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveJob = async (loidTaskId: string) => {
    setJobs((prev) => prev.filter((j) => j.loidTaskId !== loidTaskId));
    fetch(`/api/sora/history/${encodeURIComponent(loidTaskId)}`, { method: 'DELETE' }).catch(
      () => {}
    );
  };

  const handleSendToChat = (job: SoraVideoJobPublic) => {
    if (!job.videoUrl) return;
    const md = [
      `Vídeo gerado no **${job.originLabel}** para: _"${job.prompt}"_`,
      '',
      ':::video',
      `title: ${job.prompt.slice(0, 64)}`,
      `directUrl: ${job.videoUrl}`,
      `url: ${job.videoUrl}`,
      'source: LOID Sora AI',
      ':::',
    ].join('\n');
    onSendVideoToChat(`Vídeo: ${job.prompt.slice(0, 42)}`, md);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sora-studio-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-2.5 backdrop-blur-md sm:p-5"
    >
      <div className="loid-glass-elevated loid-animate-in flex h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#C83249]/40 bg-[#C83249]/15 text-[#E05267]">
              <Video className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-[#9693A0]">
                Estúdio Cinematográfico · Gerenciado pelo LOID
              </p>
              <h2 id="sora-studio-title" className="truncate text-base font-bold text-[#F3F2F4] sm:text-lg">
                Sora AI · Gerador de Vídeos
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Sora AI"
            className="loid-liquid-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#D8D8E0] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 sm:p-6">
          <form onSubmit={handleGenerate} className="loid-glass rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="sora-prompt-input" className="text-xs font-semibold text-[#F3F2F4]">
                Descreva sua cena
              </label>

              <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#08080C] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode('sora')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    mode === 'sora' ? 'bg-[#C83249] text-white' : 'text-[#9693A0] hover:text-white'
                  }`}
                >
                  Sora AI
                </button>
                <button
                  type="button"
                  onClick={() => setMode('video')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    mode === 'video' ? 'bg-[#C83249] text-white' : 'text-[#9693A0] hover:text-white'
                  }`}
                >
                  AI Video Multi
                </button>
              </div>
            </div>

            <textarea
              id="sora-prompt-input"
              rows={3}
              maxLength={800}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (submitError) setSubmitError(null);
              }}
              placeholder="Ex.: Um samurai futurista caminhando na chuva com neon vermelho refletindo no chão, câmera cinematográfica 4K..."
              className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#08080C] p-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
            />

            {/* Inspiration presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {SORA_PROMPT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setPrompt(p.prompt)}
                  className="rounded-lg border border-white/[0.08] bg-[#101017] px-2.5 py-1 text-[11px] text-[#B6B3C2] transition-colors hover:border-[#C83249]/50 hover:text-white"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {submitError && (
              <p
                role="alert"
                className="rounded-xl border border-[#C83249]/45 bg-[#C83249]/15 px-3 py-2 text-xs text-[#FFB4BF]"
              >
                {submitError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[#9693A0]">
                Você só informa o prompt — fila, verificação e proxy de MP4 rodam no servidor LOID.
              </p>

              <button
                type="submit"
                disabled={submitting || !prompt.trim()}
                className="loid-liquid-accent inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Iniciando geração…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Gerar Vídeo</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Jobs Queue & Completed Videos */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#D8D8E0]">
                Seus vídeos ({jobs.length})
              </h3>
              {hasProcessing && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#E05267]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Atualizando automaticamente…</span>
                </span>
              )}
            </div>

            {jobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#08080C]/50 px-4 py-10 text-center">
                <Film className="mx-auto mb-2.5 h-7 w-7 text-[#9693A0]" />
                <p className="text-xs font-medium text-[#D8D8E0]">
                  Nenhum vídeo gerado ainda nesta sessão.
                </p>
                <p className="mt-1 text-[11px] text-[#9693A0]">
                  Digite um comando acima ou escolha uma sugestão para começar.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {jobs.map((job) => (
                  <div
                    key={job.loidTaskId}
                    className="loid-glass rounded-2xl border border-white/[0.08] p-3.5 sm:p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-mono font-semibold text-[#E05267]">
                            {job.originLabel}
                          </span>
                          <span className="text-white/25">·</span>
                          {job.status === 'processing' && (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Clock className="h-3 w-3" />
                              <span>Renderizando vídeo…</span>
                            </span>
                          )}
                          {job.status === 'completed' && (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Pronto</span>
                            </span>
                          )}
                          {job.status === 'failed' && (
                            <span className="text-[#FFB4BF]">Falhou</span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#F3F2F4]">
                          {job.prompt}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleRemoveJob(job.loidTaskId)}
                        aria-label="Remover item"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#9693A0] hover:bg-white/[0.06] hover:text-[#E05267]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {job.status === 'processing' && (
                      <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#08080C]/80 px-3 py-2.5 text-xs text-[#B6B3C2]">
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#E05267]" />
                        <span>
                          Aguardando renderização na nuvem. Você pode gerar outros prompts ou fechar esta janela sem perder o progresso.
                        </span>
                      </div>
                    )}

                    {job.status === 'failed' && (
                      <div className="mt-2.5 rounded-xl border border-[#C83249]/35 bg-[#C83249]/10 px-3 py-2 text-xs text-[#FFB4BF]">
                        {job.error || 'O motor de vídeo não conseguiu concluir esta geração. Tente simplificar o prompt.'}
                      </div>
                    )}

                    {job.status === 'completed' && job.videoUrl && (
                      <div className="mt-3 space-y-2.5">
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          src={job.videoUrl}
                          className="max-h-80 w-full rounded-xl border border-white/[0.08] bg-black"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={job.downloadUrl || job.videoUrl}
                            download={`loid-sora-${job.loidTaskId.slice(0, 8)}.mp4`}
                            className="loid-liquid-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#F3F2F4]"
                          >
                            <Download className="h-3.5 w-3.5 text-[#E05267]" />
                            <span>Baixar MP4</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleSendToChat(job)}
                            className="loid-liquid-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Enviar para o Chat</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
