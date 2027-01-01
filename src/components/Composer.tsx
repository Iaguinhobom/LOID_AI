import {
  ArrowUp,
  Check,
  Compass,
  FileAudio,
  FileText,
  Film,
  Gamepad2,
  Globe,
  ImagePlus,
  Loader2,
  Mic,
  Music,
  Paperclip,
  PlugZap,
  Plus,
  Sparkles,
  Square,
  TerminalSquare,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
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
  onOpenConnectors: () => void;
  onOpenSoraStudio?: () => void;
  totalCatalogEndpoints?: number;
  activeConnectorsCount?: number;
  onPrefillPrompt: (prefix: string) => void;
  selectedMode: LoidModeId;
  onChangeMode: (mode: LoidModeId) => void;
  isStreaming: boolean;
  isReadingMedia: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  genericFileInputRef: React.RefObject<HTMLInputElement | null>;
}

const MODE_ITEMS: Array<{ id: LoidModeId; label: string; shortLabel: string }> = [
  { id: 'fast', label: 'Rápido', shortLabel: 'Rápido' },
  { id: 'balanced', label: 'Equilibrado', shortLabel: 'Equilib.' },
  { id: 'deep', label: 'Profundo', shortLabel: 'Profundo' },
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
  onOpenConnectors,
  onOpenSoraStudio,
  totalCatalogEndpoints,
  activeConnectorsCount = 0,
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
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [value]);

  useEffect(() => {
    if (!toolsOpen && !modeMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (toolsOpen && plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
      if (modeMenuOpen && modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsOpen(false);
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [toolsOpen, modeMenuOpen]);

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

  const activeModeObj = MODE_ITEMS.find((m) => m.id === selectedMode) || MODE_ITEMS[1];

  const toolMenuItems = [
    {
      id: 'site',
      label: 'Criar site completo + domínio',
      sub: 'Busca imagens Google API e publica ao vivo',
      icon: Globe,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('cria um site moderno de ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'game',
      label: 'Criar jogo (2D · 3D · Pixel Art)',
      sub: 'Gera jogo completo jogável ao vivo',
      icon: Gamepad2,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('cria um jogo 2D / 3D / Pixel Art de ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'movie',
      label: 'Assistir filme ou série ao vivo',
      sub: 'Streaming direto no player multi-servidor',
      icon: Film,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('pesquisa o filme ');
        textareaRef.current?.focus();
      },
    },
    {
      id: 'music',
      label: 'Buscar música (MP3 / M4A)',
      sub: 'Player direto com download de áudio',
      icon: Music,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('me dá a música ');
        textareaRef.current?.focus();
      },
    },
    ...(onOpenSoraStudio
      ? [
          {
            id: 'sora-video',
            label: 'Gerar Vídeo · Sora AI',
            sub: 'Cria vídeo MP4 com apenas um prompt, sem tokens',
            icon: Video,
            onClick: () => {
              setToolsOpen(false);
              onOpenSoraStudio();
            },
          },
        ]
      : []),
    {
      id: 'imagine',
      label: 'Criar imagem com IA',
      sub: 'Gera arte em alta definição',
      icon: Sparkles,
      onClick: () => {
        setToolsOpen(false);
        onPrefillPrompt('cria uma imagem de ');
        textareaRef.current?.focus();
      },
    },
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
      id: 'terminal',
      label: 'Abrir LOID Studios',
      sub: 'Criar sites, jogos, editar HTML e publicar',
      icon: TerminalSquare,
      onClick: () => {
        setToolsOpen(false);
        onOpenTerminal();
      },
    },
    {
      id: 'connectors',
      label: activeConnectorsCount > 0 ? `Conectores (${activeConnectorsCount} ativos)` : 'Conectores (15 apps)',
      sub: 'GitHub, GitLab, WhatsApp, E-mail, Discord e mais',
      icon: PlugZap,
      onClick: () => {
        setToolsOpen(false);
        onOpenConnectors();
      },
    },
    {
      id: 'apis',
      label: totalCatalogEndpoints ? `Central de APIs (${totalCatalogEndpoints})` : 'Central de APIs',
      sub: totalCatalogEndpoints
        ? `Modo simples + ${totalCatalogEndpoints} rotas integradas`
        : 'Modo simples e avançado com catálogo unificado',
      icon: Compass,
      onClick: () => {
        setToolsOpen(false);
        onOpenApiHub();
      },
    },
  ];

  return (
    <div className="shrink-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/95 to-transparent px-2.5 pt-1 pb-1.5 sm:px-5 sm:pb-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative mx-auto loid-composer w-full max-w-3xl rounded-[28px] transition-all ${
          isDragging
            ? 'border border-[#C83249] bg-[#191923]'
            : 'loid-glass-elevated focus-within:border-[#C83249]/70'
        }`}
      >
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-2xl bg-[#101017]/95 text-sm font-semibold text-[#E05267]">
            Solte imagens, documentos, códigos ou áudios aqui
          </div>
        )}

        {(attachments.length > 0 || fileAttachments.length > 0) && (
          <div className="flex flex-wrap gap-2 border-b border-white/[0.08] px-3 pt-2.5 pb-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#191923]/90 p-1.5 pr-8"
              >
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="h-9 w-9 rounded-lg object-cover"
                />
                <div className="min-w-0 max-w-[120px]">
                  <p className="truncate text-xs font-medium text-[#F3F2F4]">{att.name}</p>
                  <p className="flex items-center gap-1 text-[11px] tabular-nums text-[#9693A0]">
                    {att.ocrStatus === 'reading' ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin text-[#E05267]" />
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
                  className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-md bg-black/60 text-[#D8D8E0] hover:bg-[#C83249] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            {fileAttachments.map((file) => (
              <div
                key={file.id}
                className="relative flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#191923]/90 px-2.5 py-1.5 pr-8"
              >
                {file.kind === 'audio' ? (
                  <FileAudio className="h-4 w-4 shrink-0 text-[#E05267]" />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-[#E05267]" />
                )}
                <div className="min-w-0 max-w-[130px]">
                  <p className="truncate text-xs font-medium text-[#F3F2F4]">{file.name}</p>
                  <p className="text-[11px] tabular-nums text-[#9693A0]">
                    {file.kind === 'audio' ? 'Áudio transcrito' : formatBytes(file.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFileAttachment(file.id)}
                  aria-label={`Remover arquivo ${file.name}`}
                  className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-md bg-black/60 text-[#D8D8E0] hover:bg-[#C83249] hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="px-3 pt-2 pb-2 sm:px-4 sm:pt-2.5 sm:pb-2.5">
          <label htmlFor="loid-composer-input" className="sr-only">
            Mensagem para o LOID AI
          </label>
          <textarea
            id="loid-composer-input"
            ref={textareaRef}
            rows={1}
            autoComplete="off"
            value={value}
            maxLength={MAX_MESSAGE_CHARS}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onFocus={() => {
              requestAnimationFrame(() => {
                textareaRef.current?.scrollIntoView({ block: 'nearest' });
              });
            }}
            placeholder="Envie uma mensagem para o LOID…"
            className="max-h-[132px] w-full resize-none bg-transparent py-0.5 text-[14.5px] leading-snug text-[#F3F2F4] placeholder:text-[#9693A0]/75 focus:outline-none sm:text-[15px]"
          />

          <div className="mt-1.5 flex items-center justify-between gap-1.5">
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

            {/* Left controls: Tools Menu, Attach Image, Voice Mode + Inline Mobile Mode Picker */}
            <div ref={plusMenuRef} className="relative flex min-w-0 items-center gap-1">
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => setToolsOpen((v) => !v)}
                aria-expanded={toolsOpen}
                aria-haspopup="menu"
                aria-label="Mais ferramentas"
                title="Mais ferramentas"
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl disabled:opacity-45 sm:h-10 sm:w-10 ${
                  toolsOpen
                    ? 'loid-liquid-accent text-[#F3F2F4]'
                    : 'loid-liquid-btn text-[#D8D8E0] hover:text-[#F3F2F4]'
                }`}
              >
                <Plus className={`h-4 w-4 transition-transform duration-150 ${toolsOpen ? 'rotate-45' : ''}`} />
              </button>

              <AnimatePresence>
                {toolsOpen && (
                  <motion.div
                    key="loid-composer-plus-menu"
                    role="menu"
                    aria-label="Ferramentas do LOID"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    className="loid-glass-menu absolute bottom-12 left-0 z-50 max-h-[min(58dvh,420px)] w-[min(calc(100vw-24px),19.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-1.5"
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
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.08] active:bg-white/[0.12] disabled:opacity-40"
                        >
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#C83249]/20 text-[#E05267]">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-[#F3F2F4]">
                              {item.label}
                            </span>
                            <span className="block truncate text-[11px] text-[#A8A5B4]">
                              {item.sub}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="button"
                disabled={attachments.length >= MAX_IMAGES_PER_MESSAGE || isStreaming}
                onClick={() => fileInputRef.current?.click()}
                title="Anexar imagem"
                aria-label="Anexar imagem"
                className="loid-liquid-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#E05267] hover:text-[#F3F2F4] disabled:opacity-45"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={isStreaming}
                onClick={onOpenVoiceMode}
                title="Conversar por voz"
                aria-label="Conversar por voz"
                className="loid-liquid-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#E05267] hover:text-[#F3F2F4] disabled:opacity-45"
              >
                <Mic className="h-4 w-4" />
              </button>

              {/* Inline Slim Mode Switcher on Mobile (saves 42px vertical space!) */}
              <div ref={modeMenuRef} className="relative sm:hidden">
                <button
                  type="button"
                  onClick={() => setModeMenuOpen((v) => !v)}
                  aria-expanded={modeMenuOpen}
                  aria-label={`Modo de resposta: ${activeModeObj.label}`}
                  className="loid-liquid-btn inline-flex h-10 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium text-[#D8D8E0]"
                >
                  <Zap className="h-3 w-3 text-[#E05267]" />
                  <span>{activeModeObj.shortLabel}</span>
                </button>

                <AnimatePresence>
                  {modeMenuOpen && (
                    <motion.div
                      key="loid-mobile-mode-menu"
                      role="menu"
                      aria-label="Selecionar modo"
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
                      className="loid-glass-menu absolute bottom-12 left-0 z-50 w-42 rounded-xl p-1"
                    >
                      {MODE_ITEMS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onChangeMode(m.id);
                            setModeMenuOpen(false);
                          }}
                          className={`flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 text-xs font-medium ${
                            selectedMode === m.id
                              ? 'bg-[#C83249]/25 text-white'
                              : 'text-[#D8D8E0] hover:bg-white/[0.08]'
                          }`}
                        >
                          <span>{m.label}</span>
                          {selectedMode === m.id && <Check className="h-3.5 w-3.5 text-[#E05267]" />}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isReadingMedia && (
                <span
                  title="Lendo mídia"
                  aria-label="Lendo mídia"
                  className="grid h-10 w-10 place-items-center text-[#E05267]"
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
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#C83249]/55 bg-[#C83249]/25 text-[#F3F2F4] transition-colors hover:bg-[#C83249]/40"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={onSend}
                  title="Enviar mensagem"
                  aria-label="Enviar mensagem"
                  className="loid-send grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#C83249] text-white shadow-[0_4px_14px_rgba(200,50,73,0.4)] transition-all hover:bg-[#D84158] disabled:cursor-not-allowed disabled:bg-[#191923] disabled:text-[#9693A0]/50 disabled:shadow-none"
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
