import {
  ArrowUp,
  FileAudio,
  FileCode2,
  FileText,
  Film,
  ImagePlus,
  Loader2,
  Mic,
  Paperclip,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import type {
  ChatFileAttachment,
  ChatImageAttachment,
  LoidModeId,
} from '../types/chat';
import {
  formatBytes,
  MAX_FILES_PER_MESSAGE,
  MAX_IMAGES_PER_MESSAGE,
  MAX_MESSAGE_CHARS,
} from '../utils/chatLogic';

interface ComposerProps {
  value: string;
  onChange: (val: string) => void;
  attachments: ChatImageAttachment[];
  fileAttachments: ChatFileAttachment[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onRemoveFileAttachment: (id: string) => void;
  onSend: () => void;
  onStop: () => void;
  onOpenVoiceMode: () => void;
  onOpenFileWorkspace: () => void;
  onQuickImagine: () => void;
  onQuickVideo: () => void;
  selectedMode: LoidModeId;
  onChangeMode: (mode: LoidModeId) => void;
  isStreaming: boolean;
  isReadingMedia: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  genericFileInputRef: React.RefObject<HTMLInputElement | null>;
}

const MODE_ITEMS: Array<{ id: LoidModeId; label: string }> = [
  { id: 'fast', label: 'Rápido' },
  { id: 'balanced', label: 'Equilibrado' },
  { id: 'deep', label: 'Profundo' },
];

export function Composer({
  value,
  onChange,
  attachments,
  fileAttachments,
  onAddFiles,
  onRemoveAttachment,
  onRemoveFileAttachment,
  onSend,
  onStop,
  onOpenVoiceMode,
  onOpenFileWorkspace,
  onQuickImagine,
  onQuickVideo,
  selectedMode,
  onChangeMode,
  isStreaming,
  isReadingMedia,
  fileInputRef,
  genericFileInputRef,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  const canSend =
    !isStreaming &&
    !isReadingMedia &&
    (value.trim().length > 0 || attachments.length > 0 || fileAttachments.length > 0) &&
    value.length <= MAX_MESSAGE_CHARS;

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      onAddFiles(files);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="bg-gradient-to-t from-[#07070a] via-[#07070a]/95 to-transparent px-3 pt-2 pb-2.5 sm:px-5 sm:pb-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative mx-auto w-full max-w-3xl rounded-[22px] border shadow-[0_18px_50px_rgba(0,0,0,0.58)] backdrop-blur-md transition-all ${
          isDragging
            ? 'border-[#f04455] bg-[#1a1217]'
            : 'border-white/[0.11] bg-[#111118]/95 focus-within:border-[#f04455]/60 focus-within:shadow-[0_16px_45px_rgba(240,68,85,0.12)]'
        }`}
      >
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[22px] bg-[#13131a]/92 text-sm font-semibold text-[#ff939d]">
            Solte imagens, documentos, códigos ou áudios aqui
          </div>
        )}

        {(attachments.length > 0 || fileAttachments.length > 0) && (
          <div className="flex flex-wrap gap-2 border-b border-white/[0.07] px-3.5 pt-3 pb-2.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#191922] p-1.5 pr-7"
              >
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="h-10 w-10 rounded-lg object-cover"
                />
                <div className="min-w-0 max-w-[140px]">
                  <p className="truncate text-xs font-medium text-[#f2eff5]">{att.name}</p>
                  <p className="flex items-center gap-1 text-[11px] text-[#8d8997]">
                    {att.ocrStatus === 'reading' ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin text-[#ff6f7d]" />
                        <span>Processando…</span>
                      </>
                    ) : att.ocrText ? (
                      <span className="text-emerald-400">Visão + OCR</span>
                    ) : (
                      <span>
                        {att.width && att.height ? `${att.width}×${att.height}` : formatBytes(att.sizeBytes)}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={`Remover imagem ${att.name}`}
                  className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-md bg-black/55 text-[#d1cdd9] hover:bg-[#f04455] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            {fileAttachments.map((file) => (
              <div
                key={file.id}
                className="group relative flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#191922] px-2.5 py-2 pr-7"
              >
                {file.kind === 'audio' ? (
                  <FileAudio className="h-4 w-4 shrink-0 text-[#ff7885]" />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-[#ff7885]" />
                )}
                <div className="min-w-0 max-w-[150px]">
                  <p className="truncate text-xs font-medium text-[#f2eff5]">{file.name}</p>
                  <p className="text-[11px] text-[#8d8997]">
                    {file.kind === 'audio' ? 'Áudio transcrito' : formatBytes(file.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFileAttachment(file.id)}
                  aria-label={`Remover arquivo ${file.name}`}
                  className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-md bg-black/55 text-[#d1cdd9] hover:bg-[#f04455] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="px-3.5 pt-3 pb-2.5 sm:px-4 sm:pt-3.5 sm:pb-3">
          {/* Compact Mode Switcher on mobile (above textarea/actions so Send button never clips) */}
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2 sm:hidden">
            <span className="text-[11px] font-medium text-[#8e8a98]">Modo</span>
            <div
              role="group"
              aria-label="Modo de resposta"
              className="flex items-center rounded-xl border border-white/[0.08] bg-[#0b0b10] p-0.5"
            >
              {MODE_ITEMS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMode(m.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    selectedMode === m.id
                      ? 'bg-[#f04455] text-white'
                      : 'text-[#8e8a98] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <label htmlFor="loid-composer-input" className="sr-only">
            Mensagem para o LOID AI
          </label>
          <textarea
            id="loid-composer-input"
            ref={textareaRef}
            rows={1}
            value={value}
            maxLength={MAX_MESSAGE_CHARS}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder="Pergunte, peça músicas (/musica), crie arquivos, envie fotos ou gere vídeos…"
            className="max-h-[168px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#f4f3f6] placeholder:text-[#74707e] focus:outline-none"
          />

          <div className="mt-2.5 flex items-center justify-between gap-2">
            {/* Icon-only action toolbar — no text labels */}
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                aria-label="Selecionar imagens"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    onAddFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="sr-only"
              />
              <input
                ref={genericFileInputRef}
                type="file"
                accept=".txt,.md,.json,.csv,.tsv,.js,.mjs,.jsx,.ts,.tsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log,.sh,.env,.svg,.pdf,.mp3,.wav,.ogg,.m4a,.webm"
                multiple
                aria-label="Selecionar arquivos ou áudios"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    onAddFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="sr-only"
              />

              <button
                type="button"
                disabled={attachments.length >= MAX_IMAGES_PER_MESSAGE || isStreaming}
                onClick={() => fileInputRef.current?.click()}
                title="Anexar imagem (Visão Real + OCR)"
                aria-label="Anexar imagem"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.035] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={fileAttachments.length >= MAX_FILES_PER_MESSAGE || isStreaming}
                onClick={() => genericFileInputRef.current?.click()}
                title="Anexar documento, código ou áudio"
                aria-label="Anexar arquivo ou áudio"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.035] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={onOpenFileWorkspace}
                title="Criar ou editar arquivos (⌘E)"
                aria-label="Abrir Editor de Arquivos"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.035] text-[#e0dce9] transition-colors hover:border-[#f04455]/45 hover:bg-[#f04455]/12 hover:text-white disabled:opacity-45"
              >
                <FileCode2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={onQuickImagine}
                title="Gerar imagem com IA (/imagem)"
                aria-label="Gerar imagem com IA"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.035] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-[#f04455]/12 hover:text-white disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={onQuickVideo}
                title="Gerar vídeo com IA (/video)"
                aria-label="Gerar vídeo com IA"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.035] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-[#f04455]/12 hover:text-white disabled:opacity-45"
              >
                <Film className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={onOpenVoiceMode}
                title="Conversar por voz"
                aria-label="Iniciar conversa por voz"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.035] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-[#f04455]/12 hover:text-white disabled:opacity-45"
              >
                <Mic className="h-4 w-4" />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isReadingMedia && (
                <span
                  title="Lendo mídia"
                  aria-label="Lendo mídia"
                  className="grid h-9 w-9 place-items-center text-[#ff939d]"
                >
                  <Loader2 className="h-4 w-4 animate-spin" />
                </span>
              )}

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  title="Parar geração"
                  aria-label="Interromper resposta"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#f04455]/50 bg-[#f04455]/20 text-white transition-colors hover:bg-[#f04455]/35"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={onSend}
                  title="Enviar mensagem"
                  aria-label="Enviar mensagem"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f04455] text-white shadow-[0_6px_18px_rgba(240,68,85,0.3)] transition-all hover:bg-[#ff5565] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6e6a77] disabled:shadow-none"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <p className="mx-auto mt-1.5 hidden max-w-3xl text-center text-[11px] text-[#6d6977] sm:block">
        LOID AI por Iago Oliveira · OmegaTech &amp; ObitoTech APIs · Digite /ajuda para comandos
      </p>
    </div>
  );
}
