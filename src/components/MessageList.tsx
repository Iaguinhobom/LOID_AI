import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  FileAudio,
  FileText,
  Layers,
  Loader2,
  RotateCcw,
  Volume2,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, LightboxImage, VoiceId } from '../types/chat';
import { LoidLogo } from './LoidLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  voiceName: VoiceId;
  onRetryLast: () => void;
  onOpenLightbox: (image: LightboxImage) => void;
  onOpenFileInWorkspace: (filename: string, language: string, code: string) => void;
}

const MODE_LABELS: Record<string, string> = {
  fast: 'Rápido',
  balanced: 'Equilibrado',
  deep: 'Profundo',
};

export function MessageList({
  messages,
  isStreaming,
  voiceName,
  onRetryLast,
  onOpenLightbox,
  onOpenFileInWorkspace,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [expandedStepsId, setExpandedStepsId] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth', block: 'end' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = async (id: string, text: string) => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (speakingId === id) {
      setSpeakingId(null);
      return;
    }

    setSpeakingId(id);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceName }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          audioBase64?: string;
          audioMimeType?: string;
          audioUrl?: string;
        } | null;
        const src = data?.audioBase64
          ? `data:${data.audioMimeType || 'audio/mpeg'};base64,${data.audioBase64}`
          : data?.audioUrl;
        if (src) {
          const audio = new Audio(src);
          audioRef.current = audio;
          audio.onended = () => setSpeakingId((prev) => (prev === id ? null : prev));
          audio.onerror = () => setSpeakingId((prev) => (prev === id ? null : prev));
          await audio.play();
          return;
        }
      }
    } catch {
      // fall through to browser SpeechSynthesis
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(
        text
          .replace(/:::(?:audio|video)[\s\S]*?:::/g, ' ')
          .replace(/```[\s\S]*?```/g, ' bloco de código ')
          .replace(/[`*_#>-]/g, ' ')
          .slice(0, 700)
      );
      utter.lang = 'pt-BR';
      utter.pitch = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('pt'));
      const preferredMale = ptVoices.find((v) =>
        /(antonio|daniel|felipe|rafael|luciano|tiago|rodrigo|fabio|donato|male|masculin)/i.test(
          v.name
        )
      );
      const ptVoice = preferredMale ?? ptVoices[0];
      if (ptVoice) utter.voice = ptVoice;
      utter.onend = () => setSpeakingId((prev) => (prev === id ? null : prev));
      utter.onerror = () => setSpeakingId((prev) => (prev === id ? null : prev));
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingId(null);
    }
  };

  return (
    <div
      data-testid="message-list"
      aria-live="polite"
      className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-3.5 py-5 sm:px-5 sm:py-6"
    >
      {messages.map((message, index) => {
        const isUser = message.role === 'user';
        const isLastAssistant = !isUser && index === messages.length - 1;
        const isThinkingEmpty = isLastAssistant && isStreaming && !message.content.trim();

        if (isUser) {
          return (
            <article key={message.id} className="flex justify-end loid-animate-in">
              <div className="loid-glass-card loid-user-bubble max-w-[90%] rounded-[22px] rounded-br-md border-[#C83249]/25 px-4 py-3 text-left sm:max-w-[78%]">
                {message.images && message.images.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap gap-2">
                    {message.images.map((img) => {
                      const src =
                        img.previewUrl ||
                        (img.data ? `data:${img.mimeType};base64,${img.data}` : '');
                      if (!src) {
                        return (
                          <div
                            key={img.id}
                            className="rounded-lg border border-white/[0.08] bg-[#101017] px-3 py-2 text-xs text-[#9693A0]"
                          >
                            Imagem enviada: {img.name}
                          </div>
                        );
                      }
                      return (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => onOpenLightbox({ src, name: img.name })}
                          aria-label={`Ampliar imagem ${img.name}`}
                          className="group relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#101017] focus-visible:outline-2 focus-visible:outline-[#C83249]"
                        >
                          <img
                            src={src}
                            alt={img.name}
                            referrerPolicy="no-referrer"
                            className="max-h-44 min-h-[68px] min-w-[68px] max-w-[240px] object-contain"
                          />
                          <span className="absolute right-2 bottom-2 grid h-7 w-7 place-items-center rounded-lg bg-black/70 text-white opacity-80 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                            <ZoomIn className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {message.files && message.files.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {message.files.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101017] px-2.5 py-1 text-xs text-[#D8D8E0]"
                      >
                        {f.kind === 'audio' ? (
                          <FileAudio className="h-3.5 w-3.5 text-[#E05267]" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-[#E05267]" />
                        )}
                        <span className="max-w-[180px] truncate">{f.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {message.content && (
                  <p className="whitespace-pre-wrap text-[15px] leading-[1.65] text-[#F3F2F4] break-words">
                    {message.content}
                  </p>
                )}
              </div>
            </article>
          );
        }

        return (
          <article
            key={message.id}
            className={`grid grid-cols-1 gap-2 sm:gap-3 sm:grid-cols-[36px_minmax(0,1fr)] sm:gap-3.5 loid-animate-in ${
              message.isError
                ? 'rounded-xl border border-[#C83249]/40 bg-[#C83249]/10 p-3.5 sm:p-4'
                : ''
            }`}
          >
            <div
              className={`grid h-8.5 w-8.5 shrink-0 place-items-center rounded-xl sm:h-9 sm:w-9 ${
                message.isError
                  ? 'border border-[#C83249]/45 bg-[#C83249]/18 text-[#E05267]'
                  : 'loid-glass-card'
              }`}
            >
              {message.isError ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <LoidLogo size={26} />
              )}
            </div>

            <div className="min-w-0">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#F3F2F4]">LOID AI</span>
                  {message.mode && MODE_LABELS[message.mode] && (
                    <>
                      <span aria-hidden="true" className="text-[#9693A0]/60">·</span>
                      <span className="text-[#9693A0]">{MODE_LABELS[message.mode]}</span>
                    </>
                  )}
                </div>

                {message.modelName && (
                  <span
                    title={
                      message.fallbackUsed
                        ? message.fallbackReason ||
                          `${message.requestedModelName || 'Modelo'} indisponível; respondido por ${message.modelName}`
                        : [message.modelName, message.providerId].filter(Boolean).join(' · ')
                    }
                    className={`font-mono text-[11px] ${
                      message.fallbackUsed ? 'text-amber-300/90' : 'text-[#9693A0]'
                    }`}
                  >
                    {message.fallbackUsed ? `Alternado · ${message.modelName}` : message.modelName}
                  </span>
                )}
              </div>

              {message.fallbackUsed && message.fallbackReason && (
                <p className="mb-2 text-[11px] text-amber-200/80">
                  Roteamento transparente: {message.fallbackReason}
                </p>
              )}

              {isThinkingEmpty ? (
                <div className="flex items-center gap-2 py-2 text-sm text-[#9693A0]">
                  <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#C83249] [animation-delay:-0.2s]" />
                  <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#C83249] [animation-delay:-0.1s]" />
                  <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#C83249]" />
                  <span className="ml-1 text-xs">Processando resposta…</span>
                </div>
              ) : !message.content.trim() && !(isLastAssistant && isStreaming) ? (
                <p className="py-1 text-sm text-[#9693A0]">
                  A resposta foi interrompida antes de chegar. Toque em Regenerar.
                </p>
              ) : (
                <div className={message.isError ? 'text-sm text-[#F3F2F4]' : ''}>
                  <MarkdownRenderer
                    content={message.content}
                    onOpenLightbox={onOpenLightbox}
                    onOpenFileInWorkspace={onOpenFileInWorkspace}
                  />
                </div>
              )}

              {!isThinkingEmpty &&
                ((message.orchestrationSteps && message.orchestrationSteps.length > 0) ||
                  (message.knowledgeCitations && message.knowledgeCitations.length > 0)) && (
                  <div className="mt-2.5 space-y-1.5">
                    {message.knowledgeCitations && message.knowledgeCitations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#9693A0]">
                          <BookOpen className="h-3 w-3 text-[#E05267]" />
                          <span>Fontes do Projeto:</span>
                        </span>
                        {message.knowledgeCitations.map((cit, cIdx) => (
                          <span
                            key={`${cit.docId}-${cit.chunkIndex ?? cIdx}`}
                            title={cit.excerpt}
                            className="rounded-md border border-white/[0.08] bg-[#101017] px-2 py-0.5 text-[10px] text-[#D8D8E0]"
                          >
                            {cit.docTitle || cit.title} #{(cit.chunkIndex ?? cIdx) + 1}
                          </span>
                        ))}
                      </div>
                    )}

                    {message.orchestrationSteps && message.orchestrationSteps.length > 0 && (
                      <div className="rounded-xl border border-white/[0.07] bg-[#101017]/80 px-2.5 py-1.5 text-[11px]">
                        <button
                          type="button"
                          aria-expanded={expandedStepsId === message.id}
                          onClick={() =>
                            setExpandedStepsId((prev) => (prev === message.id ? null : message.id))
                          }
                          className="flex w-full items-center justify-between gap-2 text-left text-[#D8D8E0] hover:text-white"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Layers className="h-3 w-3 text-[#E05267]" />
                            <span>
                              Orquestração multiagente ({message.orchestrationSteps.length} etapas)
                            </span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              expandedStepsId === message.id ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {expandedStepsId === message.id && (
                          <div className="mt-2 space-y-1 border-t border-white/[0.06] pt-1.5">
                            {message.orchestrationSteps.map((step, sIdx) => (
                              <div
                                key={`${step.agent}-${sIdx}`}
                                className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#9693A0]"
                              >
                                <span className="font-mono text-[#E05267]">
                                  {step.agent} · {step.roleLabel}
                                </span>
                                <span className="truncate text-[#D8D8E0]">
                                  {step.modelName || 'LOID Core'}
                                  {step.providerId ? ` (${step.providerId})` : ''}
                                  {step.fallbackUsed ? ' · fallback' : ''} · {step.durationMs}ms
                                </span>
                                <p className="w-full text-[10px] text-[#9693A0]">
                                  {step.summary}
                                  {step.fallbackReason ? ` (${step.fallbackReason})` : ''}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

              {!isThinkingEmpty && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!message.isError && message.content.trim() && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCopy(message.id, message.content)}
                        className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#D8D8E0] hover:text-[#F3F2F4] whitespace-nowrap shrink-0"
                      >
                        {copiedId === message.id ? (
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

                      <button
                        type="button"
                        onClick={() => handleSpeak(message.id, message.content)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                          speakingId === message.id
                            ? 'loid-liquid-accent text-[#F3F2F4]'
                            : 'loid-liquid-btn text-[#D8D8E0] hover:text-[#F3F2F4]'
                        }`}
                      >
                        {speakingId === message.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FFD2D9]" />
                            <span>Parar voz</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5 text-[#E05267]" />
                            <span>Ouvir</span>
                          </>
                        )}
                      </button>
                    </>
                  )}

                  {isLastAssistant && !isStreaming && (
                    <button
                      type="button"
                      onClick={onRetryLast}
                      className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#D8D8E0] hover:text-[#F3F2F4] whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#E05267]" />
                      <span>Regenerar</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}
      <div ref={bottomRef} className="h-2" />
    </div>
  );
}
