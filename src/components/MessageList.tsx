import {
  AlertTriangle,
  Check,
  Copy,
  FileAudio,
  FileText,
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
      className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-6"
    >
      {messages.map((message, index) => {
        const isUser = message.role === 'user';
        const isLastAssistant = !isUser && index === messages.length - 1;
        const isThinkingEmpty = isLastAssistant && isStreaming && !message.content.trim();

        if (isUser) {
          return (
            <article key={message.id} className="flex justify-end loid-animate-in">
              <div className="max-w-[88%] rounded-2xl border border-[#f04455]/28 bg-[#18131c] px-4 py-3 text-left shadow-sm sm:max-w-[76%]">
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
                            className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-[#9b97a5]"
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
                          className="group relative overflow-hidden rounded-xl border border-white/[0.12] bg-[#121218] focus-visible:outline-2 focus-visible:outline-[#f04455]"
                        >
                          <img
                            src={src}
                            alt={img.name}
                            referrerPolicy="no-referrer"
                            className="max-h-44 min-h-[68px] min-w-[68px] max-w-[240px] object-contain transition-transform duration-150 group-hover:scale-[1.03]"
                          />
                          <span className="absolute right-2 bottom-2 grid h-7 w-7 place-items-center rounded-lg bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100">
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-black/30 px-2.5 py-1 text-xs text-[#dfdbe8]"
                      >
                        {f.kind === 'audio' ? (
                          <FileAudio className="h-3.5 w-3.5 text-[#ff7885]" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-[#ff7885]" />
                        )}
                        <span className="max-w-[180px] truncate">{f.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {message.content && (
                  <p className="whitespace-pre-wrap text-[15px] leading-[1.65] text-[#f3f1f6] break-words">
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
            className={`grid grid-cols-[36px_minmax(0,1fr)] gap-3.5 loid-animate-in ${
              message.isError
                ? 'rounded-2xl border border-[#f04455]/35 bg-[#f04455]/[0.07] p-4'
                : ''
            }`}
          >
            <div
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                message.isError
                  ? 'border border-[#f04455]/45 bg-[#f04455]/15 text-[#ff8793]'
                  : 'border border-[#f04455]/25 bg-[#09090d] shadow-[0_6px_18px_rgba(240,68,85,0.12)]'
              }`}
            >
              {message.isError ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <LoidLogo size={28} />
              )}
            </div>

            <div className="min-w-0">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">LOID AI</span>
                  {message.mode && MODE_LABELS[message.mode] && (
                    <>
                      <span aria-hidden="true" className="text-[#5e5a68]">·</span>
                      <span className="text-[#a5a0b2]">{MODE_LABELS[message.mode]}</span>
                    </>
                  )}
                </div>

                {message.modelName && (
                  <span className="font-mono text-[11px] text-[#8d8898]">
                    {message.modelName}
                  </span>
                )}
              </div>

              {isThinkingEmpty ? (
                <div className="flex items-center gap-2 py-1.5 text-sm text-[#9c98a6]">
                  <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#f04455] [animation-delay:-0.2s]" />
                  <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#f04455] [animation-delay:-0.1s]" />
                  <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-[#f04455]" />
                  <span className="ml-1 text-xs">Processando resposta…</span>
                </div>
              ) : (
                <div className={message.isError ? 'text-sm text-[#ffb3ba]' : ''}>
                  <MarkdownRenderer
                    content={message.content}
                    onOpenLightbox={onOpenLightbox}
                    onOpenFileInWorkspace={onOpenFileInWorkspace}
                  />
                </div>
              )}

              {!isThinkingEmpty && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!message.isError && message.content.trim() && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCopy(message.id, message.content)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 text-xs font-medium text-[#b3afbc] transition-colors hover:bg-white/[0.07] hover:text-white whitespace-nowrap shrink-0"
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
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          speakingId === message.id
                            ? 'border-[#f04455]/45 bg-[#f04455]/15 text-[#ffd5d9]'
                            : 'border-white/[0.08] bg-white/[0.025] text-[#b3afbc] hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {speakingId === message.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ff7885]" />
                            <span>Parar voz</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" />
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
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 text-xs font-medium text-[#b3afbc] transition-colors hover:bg-white/[0.07] hover:text-white whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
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
