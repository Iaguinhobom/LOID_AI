import {
  ArrowUp,
  Compass,
  FileAudio,
  FileText,
  Film,
  ImagePlus,
  Loader2,
  Mic,
  Music,
  Paperclip,
  Plus,
  Sparkles,
  Square,
  TerminalSquare,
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
  onOpenTerminal: () => void;
  onOpenApiHub: () => void;
  onPrefillPrompt: (prefix: string) => void;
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
  onOpenTerminal,
  onOpenApiHub,
  onPrefillPrompt,
  selectedMode,
  onChangeMode,
  isStreaming,
  isReadingMedia,
  fileInputRef,
  genericFileInputRef,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 152)}px`;
  }, [value]);

  useEffect(() => {
    if (!toolsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [toolsOpen]);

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

  const toolMenuItems = [
    {
      id: 'file',
      label: 'Anexar arquivo ou áudio',
      sub: 'PDF, código, TXT ou MP3/WAV',
      icon: Paperclip,
      onClick: () => {
        setToolsOpen(false);
        genericFileInputRef.current?.click();
      },
      disabled: fileAttachments.length >= MAX_FILES_PER_MESSAGE || isStreaming,
    },
    {
      id: 'movie',
      label: 'Pesquisar filme (MP4)',
      sub: 'Busca pelo nome e entrega MP4 direto',
      icon: Film,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('pesquisa o filme ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'music',
      label: 'Baixar música (YouTube MP3)',
      sub: 'Toca na hora com download MP3',
      icon: Music,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('me dá a música ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'imagine',
      label: 'Criar imagem (Nano Banana)',
      sub: 'Gera arte em alta definição',
      icon: Sparkles,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('cria uma imagem de ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'video',
      label: 'Gerar vídeo (Veo IA)',
      sub: 'Cria vídeo MP4 direto de um prompt',
      icon: Film,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('gera um vídeo de ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'terminal',
      label: 'Abrir Terminal & Editor',
      sub: 'Criar arquivos, editar HTML e testar',
      icon: TerminalSquare,
      onClick: () => {
        setToolsOpen(false);
        onOpenTerminal();
      },
    },
    {
      id: 'apis',
      label: 'Central de APIs (590+)',
      sub: 'Explorar rotas OmegaTech e ObitoTech',
      icon: Compass,
      onClick: () => {
        setToolsOpen(false);
        onOpenApiHub();
      },
    },
  ];

  return (
    <div className="bg-gradient-to-t from-[#07070a] via-[#07070a]/95 to-transparent px-3 pt-1.5 pb-2 sm:px-5 sm:pb-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative mx-auto w-full max-w-3xl rounded-[26px] border shadow-[0_18px_50px_rgba(0,0,0,0.58)] backdrop-blur-md transition-all ${
          isDragging
            ? 'border-[#f04455] bg-[#1a1217]'
            : 'border-white/[0.11] bg-[#13131b]/95 focus-within:border-[#f04455]/60 focus-within:shadow-[0_16px_45px_rgba(240,68,85,0.12)]'
        }`}
      >
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[26px] bg-[#13131a]/92 text-sm font-semibold text-[#ff939d]">
            Solte imagens, documentos, códigos ou áudios aqui
          </div>
        )}

        {(attachments.length > 0 || fileAttachments.length > 0) && (
          <div className="flex flex-wrap gap-2 border-b border-white/[0.07] px-4 pt-3 pb-2.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1a1a24] p-1.5 pr-7"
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
                        <span>Lendo…</span>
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
                className="group relative flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1a1a24] px-2.5 py-2 pr-7"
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
          {/* Compact Mode Selector on Mobile */}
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
            placeholder="Pergunte ao LOID — filmes, músicas, imagens, código ou arquivos…"
            className="max-h-[152px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#f4f3f6] placeholder:text-[#7a7684] focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            {/* Hidden file inputs */}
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

            {/* Strictly 3 icon buttons on the left (+ menu, Attach Image, Voice Mode) */}
            <div ref={plusMenuRef} className="relative flex items-center gap-1.5">
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => setToolsOpen((v) => !v)}
                aria-expanded={toolsOpen}
                aria-haspopup="menu"
                aria-label="Mais ferramentas"
                title="Mais ferramentas"
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border transition-colors disabled:opacity-45 ${
                  toolsOpen
                    ? 'border-[#f04455] bg-[#f04455]/20 text-white'
                    : 'border-white/[0.1] bg-white/[0.04] text-[#ece9f2] hover:border-[#f04455]/45 hover:bg-white/[0.09]'
                }`}
              >
                <Plus className={`h-4.5 w-4.5 transition-transform duration-150 ${toolsOpen ? 'rotate-45' : ''}`} />
              </button>

              {toolsOpen && (
                <div
                  role="menu"
                  aria-label="Ferramentas do LOID"
                  className="loid-animate-in absolute bottom-12 left-0 z-50 w-72 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#13131c] p-1.5 shadow-[0_22px_55px_rgba(0,0,0,0.85)] backdrop-blur-xl"
                >
                  {toolMenuItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        disabled={item.disabled}
                        onClick={item.onClick}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06] disabled:opacity-40"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f04455]/14 text-[#ff7683]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-white">
                            {item.label}
                          </span>
                          <span className="block truncate text-[11px] text-[#8d8997]">
                            {item.sub}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={attachments.length >= MAX_IMAGES_PER_MESSAGE || isStreaming}
                onClick={() => fileInputRef.current?.click()}
                title="Anexar imagem"
                aria-label="Anexar imagem"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={onOpenVoiceMode}
                title="Conversar por voz"
                aria-label="Conversar por voz"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-white/[0.04] text-[#ff7381] transition-colors hover:border-[#f04455]/45 hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
              >
                <Mic className="h-4 w-4" />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isReadingMedia && (
                <span
                  title="Lendo mídia"
                  aria-label="Lendo mídia"
                  className="grid h-10 w-10 place-items-center text-[#ff939d]"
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
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#f04455]/50 bg-[#f04455]/20 text-white transition-colors hover:bg-[#f04455]/35"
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
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f04455] text-white shadow-[0_6px_18px_rgba(240,68,85,0.32)] transition-all hover:bg-[#ff5565] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#6e6a77] disabled:shadow-none"
                >
                  <ArrowUp className="h-4.5 w-4.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
