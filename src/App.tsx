import {
  Compass,
  FolderKanban,
  Layers,
  Menu,
  MessageSquare,
  Mic,
  Search,
  SlidersHorizontal,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiHubModal } from './components/ApiHubModal';
import { ArtifactsView } from './components/ArtifactsView';
import { CommandPalette } from './components/CommandPalette';
import { Composer } from './components/Composer';
import { FileWorkspaceModal } from './components/FileWorkspaceModal';
import { ImageLightbox } from './components/ImageLightbox';
import { LoidSelect } from './components/LoidSelect';
import { MessageList } from './components/MessageList';
import { ProjectsView } from './components/ProjectsView';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { TerminalStudioView } from './components/TerminalStudioView';
import { VoiceModeModal } from './components/VoiceModeModal';
import { WelcomeScreen } from './components/WelcomeScreen';
import type {
  AppSettings,
  AppViewTab,
  ChatFileAttachment,
  ChatImageAttachment,
  ChatMessage,
  Conversation,
  HealthStatus,
  LightboxImage,
  LoidModeId,
  LoidModelOption,
  ModeOption,
  ModelId,
  PresetOption,
  ProjectItem,
  VoiceOption,
  WorkspaceFile,
} from './types/chat';
import {
  buildConversationTitle,
  createConversation,
  exportConversationToMarkdown,
  extractArtifactsFromState,
  HISTORY_STORAGE_KEY,
  inferLanguageFromFilename,
  makeId,
  migrateLegacyModelId,
  parseStoredConversations,
  parseStoredProjects,
  parseStoredSettings,
  parseStoredWorkspaceFiles,
  PROJECTS_STORAGE_KEY,
  serializeConversationsWithQuotaFallback,
  SETTINGS_STORAGE_KEY,
  WORKSPACE_FILES_STORAGE_KEY,
} from './utils/chatLogic';
import { readGenericAttachmentFile } from './utils/fileAnalysis';
import { optimizeImageFile, runImageOcr } from './utils/imageResize';

const FALLBACK_MODELS: LoidModelOption[] = [
  {
    id: 'omega-gpt-4o-mini',
    name: 'GPT-4o Mini Vision',
    model: 'gpt-4o-mini',
    providerLabel: 'OmegaTech · Vision',
    badge: 'Padrão',
    description: 'Leitura visual real de imagens, objetos, símbolos e letras, além de respostas rápidas.',
    supportsVision: true,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'omega-deepseek',
    name: 'DeepSeek V3.2',
    model: 'deepseek-v3.2',
    providerLabel: 'OmegaTech · DeepSeek',
    badge: 'Código & Lógica',
    description: 'Excelente para programação, criação/edição de arquivos e raciocínio analítico.',
    supportsVision: true,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'omega-claude',
    name: 'Claude Haiku (OmegaTech)',
    model: 'claude',
    providerLabel: 'OmegaTech · AI',
    badge: 'Claude',
    description: 'Escrita natural, refatoração elegante e excelente compreensão de contexto.',
    supportsVision: true,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'omega-qwen3-80b',
    name: 'Qwen3 80B',
    model: 'qwen',
    providerLabel: 'OmegaTech · AI',
    badge: '80B',
    description: 'Modelo Qwen3 de alta capacidade via OmegaTech.',
    supportsVision: true,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'omega-qwen3-coder',
    name: 'Qwen3 Coder (Jogos & Código)',
    model: 'qwen3-coder',
    providerLabel: 'OmegaTech · Coder',
    badge: 'Game Forge',
    description: 'Motor especializado em jogos HTML5 2D/3D/Pixel Art, Canvas, Three.js e software complexo.',
    supportsVision: true,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'omega-gemini2',
    name: 'Gemini 2.0 (OmegaTech)',
    model: 'gemini2',
    providerLabel: 'OmegaTech · AI',
    badge: 'Gemini 2.0',
    description: 'Versátil para arquitetura de sistemas, jogos interativos e respostas avançadas.',
    supportsVision: true,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'nano-banana',
    name: 'Nano Banana (Imagem)',
    model: 'nano-banana-pro',
    providerLabel: 'OmegaTech · Nano Banana',
    badge: 'Imagens',
    description: 'Geração de imagens em alta definição com Nano Banana Pro.',
    supportsVision: false,
    supportsFileReading: false,
    source: 'builtin',
  },
  {
    id: 'veo3-video',
    name: 'Veo (Vídeo IA)',
    model: 'veo-ai',
    providerLabel: 'OmegaTech · Veo',
    badge: 'Vídeos',
    description: 'Geração de vídeos MP4 com som direto de comandos de texto.',
    supportsVision: false,
    supportsFileReading: false,
    source: 'builtin',
  },
];

const FALLBACK_MODES: ModeOption[] = [
  {
    id: 'fast',
    label: 'Rápido',
    description: 'Respostas diretas, objetivas e instantâneas.',
  },
  {
    id: 'balanced',
    label: 'Equilibrado',
    description: 'Equilíbrio ideal entre clareza, profundidade e agilidade.',
  },
  {
    id: 'deep',
    label: 'Profundo',
    description: 'Raciocínio passo a passo, arquitetura e detalhes completos.',
  },
];

const FALLBACK_PRESETS: PresetOption[] = [
  {
    id: 'default',
    label: 'Assistente Geral',
    description: 'Equilibrado, inteligente e direto para conversas, arquivos, visão e músicas.',
  },
  {
    id: 'developer',
    label: 'Engenheiro de Software',
    description: 'Arquitetura, criação e edição de arquivos, TypeScript e código de produção.',
  },
  {
    id: 'vision',
    label: 'Analista Visual e de Mídia',
    description: 'Leitura detalhada de imagens, símbolos, logotipos, código e tabelas.',
  },
  {
    id: 'tutor',
    label: 'Tutor Didático',
    description: 'Explica passo a passo com analogias claras e exemplos práticos.',
  },
];

const FALLBACK_VOICES: VoiceOption[] = [
  { id: 'confident-male', label: 'LOID Masculino (Firme)', description: 'Voz masculina padrão (OmegaTech Neural)', gender: 'male' },
  { id: 'serious-male', label: 'LOID Masculino (Sério)', description: 'Tom masculino mais profundo (OmegaTech Neural)', gender: 'male' },
  { id: 'normal-male', label: 'LOID Masculino (Natural)', description: 'Voz masculina equilibrada', gender: 'male' },
  { id: 'daniel', label: 'Daniel (Masculino)', description: 'Voz masculina firme e natural (ObitoTech)', gender: 'male' },
  { id: 'troy', label: 'Troy (Masculino Grave)', description: 'Timbre grave, calmo e assertivo', gender: 'male' },
  { id: 'austin', label: 'Austin (Masculino Ágil)', description: 'Ritmo ágil e conversacional', gender: 'male' },
  { id: 'pt', label: 'Brasil Clássico (PT)', description: 'Voz clássica em português brasileiro', gender: 'neutral' },
];

interface ToastItem {
  id: string;
  message: string;
  tone: 'error' | 'info';
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    parseStoredConversations(localStorage.getItem(HISTORY_STORAGE_KEY))
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() =>
    parseStoredSettings(localStorage.getItem(SETTINGS_STORAGE_KEY))
  );
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>(() =>
    parseStoredWorkspaceFiles(localStorage.getItem(WORKSPACE_FILES_STORAGE_KEY))
  );
  const [projects, setProjects] = useState<ProjectItem[]>(() =>
    parseStoredProjects(localStorage.getItem(PROJECTS_STORAGE_KEY))
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppViewTab>('chat');
  const [activeWorkspaceFileId, setActiveWorkspaceFileId] = useState<string | null>(null);

  const [models, setModels] = useState<LoidModelOption[]>(FALLBACK_MODELS);
  const [modes, setModes] = useState<ModeOption[]>(FALLBACK_MODES);
  const [presets, setPresets] = useState<PresetOption[]>(FALLBACK_PRESETS);
  const [voices, setVoices] = useState<VoiceOption[]>(FALLBACK_VOICES);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const [selectedModel, setSelectedModel] = useState<ModelId>(settings.defaultModel);
  const [selectedMode, setSelectedMode] = useState<LoidModeId>(settings.defaultMode);

  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<ChatImageAttachment[]>([]);
  const [fileAttachments, setFileAttachments] = useState<ChatFileAttachment[]>([]);
  const [readingFilesCount, setReadingFilesCount] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [apiHubOpen, setApiHubOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [fileWorkspaceOpen, setFileWorkspaceOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const genericFileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const activeProject = useMemo(() => {
    const pid = activeConversation?.projectId ?? activeProjectId;
    return pid ? projects.find((p) => p.id === pid) ?? null : null;
  }, [activeConversation?.projectId, activeProjectId, projects]);

  const artifacts = useMemo(
    () => extractArtifactsFromState(conversations, workspaceFiles),
    [conversations, workspaceFiles]
  );

  const isReadingMedia =
    readingFilesCount > 0 || attachments.some((att) => att.ocrStatus === 'reading');

  const showToast = useCallback((message: string, tone: 'error' | 'info' = 'info') => {
    const id = makeId('toast');
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/models', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/health', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ]).then(([modelsData, healthData]) => {
      if (cancelled) return;
      if (modelsData) {
        if (Array.isArray(modelsData.models) && modelsData.models.length > 0) {
          setModels(modelsData.models);
        }
        if (Array.isArray(modelsData.modes) && modelsData.modes.length > 0) {
          setModes(modelsData.modes);
        }
        if (Array.isArray(modelsData.presets) && modelsData.presets.length > 0) {
          setPresets(modelsData.presets);
        }
        if (Array.isArray(modelsData.voices) && modelsData.voices.length > 0) {
          setVoices(modelsData.voices);
        }
      }
      if (healthData) {
        setHealth(healthData as HealthStatus);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    serializeConversationsWithQuotaFallback(conversations, (key, val) => {
      localStorage.setItem(key, val);
    });
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_FILES_STORAGE_KEY, JSON.stringify(workspaceFiles.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaceFiles]);

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects.slice(0, 30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [projects]);

  useEffect(() => {
    if (activeConversation) {
      setSelectedModel(migrateLegacyModelId(activeConversation.model));
      if (activeConversation.mode) {
        setSelectedMode(activeConversation.mode);
      }
    }
  }, [activeConversation]);

  const handleNewChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
    setActiveId(null);
    setActiveTab('chat');
    setInputValue('');
    setAttachments([]);
    setFileAttachments([]);
    setSelectedModel(settings.defaultModel);
    setSelectedMode(settings.defaultMode);
  }, [settings.defaultMode, settings.defaultModel]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setActiveTab('terminal');
      } else if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setLightboxImage(null);
        setSettingsOpen(false);
        setApiHubOpen(false);
        setFileWorkspaceOpen(false);
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleAddFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      let imgCount = attachments.length;
      let fileCount = fileAttachments.length;

      for (const file of incoming) {
        const mime = (file.type || '').toLowerCase();
        if (mime.startsWith('image/')) {
          const result = await optimizeImageFile(file, imgCount);
          if (!result.ok) {
            showToast(result.error, 'error');
            continue;
          }
          imgCount++;
          const added = result.attachment;
          setAttachments((prev) => [...prev, added]);

          // Extract OCR asynchronously without blocking UI
          runImageOcr(added.previewUrl)
            .then((ocrText) => {
              setAttachments((prev) =>
                prev.map((item) =>
                  item.id === added.id
                    ? {
                        ...item,
                        ocrText: ocrText || undefined,
                        ocrStatus: ocrText ? 'done' : 'empty',
                      }
                    : item
                )
              );
            })
            .catch(() => {
              setAttachments((prev) =>
                prev.map((item) =>
                  item.id === added.id ? { ...item, ocrStatus: 'empty' } : item
                )
              );
            });
        } else {
          setReadingFilesCount((n) => n + 1);
          try {
            const result = await readGenericAttachmentFile(file, fileCount);
            if (!result.ok) {
              showToast(result.error, 'error');
              continue;
            }
            fileCount++;
            setFileAttachments((prev) => [...prev, result.attachment]);

            // Also keep editable text files synced in Workspace for quick editing
            if (result.attachment.kind === 'text' && result.attachment.textContent) {
              setWorkspaceFiles((prev) => {
                const existing = prev.find((wf) => wf.name === result.attachment.name);
                if (existing) return prev;
                return [
                  {
                    id: makeId('wfile'),
                    name: result.attachment.name,
                    language: inferLanguageFromFilename(result.attachment.name),
                    content: result.attachment.textContent,
                    updatedAt: Date.now(),
                    source: 'user',
                  },
                  ...prev.slice(0, 29),
                ];
              });
            }
          } finally {
            setReadingFilesCount((n) => Math.max(0, n - 1));
          }
        }
      }
    },
    [attachments.length, fileAttachments.length, showToast]
  );

  const runAssistantStream = useCallback(
    async (
      convId: string,
      historyForRequest: ChatMessage[],
      modelToUse: ModelId,
      modeToUse: LoidModeId
    ) => {
      const assistantMsgId = makeId('msg');
      const modelOption = models.find((m) => m.id === modelToUse) ?? models[0];

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: [
                  ...c.messages,
                  {
                    id: assistantMsgId,
                    role: 'assistant',
                    content: '',
                    createdAt: Date.now(),
                    modelName: modelOption?.name,
                    mode: modeToUse,
                  },
                ],
              }
            : c
        )
      );

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      const updateAssistantMessage = (patch: Partial<ChatMessage>) => {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, ...patch } : m
                  ),
                }
              : c
          )
        );
      };

      try {
        // Always include raw base64 image data on the latest turn so server-side GPT-4o-mini Vision can truly inspect images
        const latestIdx = historyForRequest.length - 1;
        const payloadMessages = historyForRequest.slice(-24).map((m, idx, arr) => ({
          role: m.role,
          content: m.content,
          images: m.images?.map((img) => ({
            mimeType: img.mimeType,
            name: img.name,
            width: img.width,
            height: img.height,
            visualSummary: img.visualSummary,
            ocrText: img.ocrText,
            ...(idx === arr.length - 1 || idx === latestIdx ? { data: img.data } : {}),
          })),
          files: m.files?.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            textContent: f.textContent,
            kind: f.kind,
          })),
        }));

        const combinedInstruction = [
          settings.customInstruction?.trim(),
          activeProject?.instruction?.trim()
            ? `[Contexto do Projeto "${activeProject.name}"]: ${activeProject.instruction.trim()}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: modelToUse,
            mode: modeToUse,
            preset: settings.preset,
            customInstruction: combinedInstruction,
            userName: settings.userName,
            messages: payloadMessages,
            stream: true,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('text/event-stream')) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Falha na resposta da IA (HTTP ${res.status}).`);
        }

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error('Navegador não suportou leitura contínua da resposta.');
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!line) continue;

            const jsonStr = line.slice(6).trim();
            if (!jsonStr) continue;

            let parsed: {
              type?: string;
              text?: string;
              error?: string;
              modelName?: string;
            };
            try {
              parsed = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (parsed.type === 'chunk' && parsed.text) {
              accumulated += parsed.text;
              updateAssistantMessage({ content: accumulated });
            } else if (parsed.type === 'done' && parsed.modelName) {
              // Silently reflect the healthy model that answered in the message corner
              updateAssistantMessage({ modelName: parsed.modelName });
            } else if (parsed.type === 'error') {
              throw new Error(parsed.error || 'Erro ao gerar resposta.');
            }
          }
        }

        if (!accumulated.trim()) {
          throw new Error('A IA finalizou sem enviar texto. Tente novamente.');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              const target = c.messages.find((m) => m.id === assistantMsgId);
              if (target && !target.content.trim()) {
                return {
                  ...c,
                  messages: c.messages.filter((m) => m.id !== assistantMsgId),
                };
              }
              return c;
            })
          );
          return;
        }

        const message =
          err instanceof Error ? err.message : 'Erro inesperado ao se comunicar com a IA.';
        updateAssistantMessage({
          content: message,
          isError: true,
        });
        showToast(message, 'error');
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [activeProject, models, settings.customInstruction, settings.preset, settings.userName, showToast]
  );

  const handleSend = useCallback(
    async (overrideText?: string) => {
      if (isStreaming || isReadingMedia) return;
      const text = (overrideText ?? inputValue).trim();
      const currentImages = overrideText ? [] : attachments;
      const currentFiles = overrideText ? [] : fileAttachments;
      if (!text && currentImages.length === 0 && currentFiles.length === 0) return;

      const userMessage: ChatMessage = {
        id: makeId('msg'),
        role: 'user',
        content: text,
        images: currentImages.length > 0 ? currentImages : undefined,
        files: currentFiles.length > 0 ? currentFiles : undefined,
        createdAt: Date.now(),
      };

      let targetConvId = activeId;
      let nextHistory: ChatMessage[] = [];

      if (!targetConvId || !activeConversation) {
        const fresh = createConversation(
          text,
          selectedModel,
          currentImages.length,
          selectedMode,
          currentFiles.length,
          activeProjectId || undefined
        );
        fresh.messages = [userMessage];
        targetConvId = fresh.id;
        nextHistory = fresh.messages;
        setConversations((prev) => [fresh, ...prev]);
        setActiveId(fresh.id);
      } else {
        const updatedMessages = [...activeConversation.messages, userMessage];
        nextHistory = updatedMessages;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  model: selectedModel,
                  mode: selectedMode,
                  title:
                    c.messages.length === 0
                      ? buildConversationTitle(text, currentImages.length, currentFiles.length)
                      : c.title,
                  messages: updatedMessages,
                  updatedAt: Date.now(),
                }
              : c
          )
        );
      }

      if (!overrideText) {
        setInputValue('');
        setAttachments([]);
        setFileAttachments([]);
      }

      setActiveTab('chat');
      await runAssistantStream(targetConvId, nextHistory, selectedModel, selectedMode);
    },
    [
      activeConversation,
      activeId,
      activeProjectId,
      attachments,
      fileAttachments,
      inputValue,
      isReadingMedia,
      isStreaming,
      runAssistantStream,
      selectedMode,
      selectedModel,
    ]
  );

  const handleOpenFileInWorkspace = useCallback((filename: string, language: string, code: string) => {
    const existing = workspaceFiles.find((f) => f.name === filename);
    if (existing) {
      const updated = workspaceFiles.map((f) =>
        f.id === existing.id ? { ...f, content: code, language, updatedAt: Date.now() } : f
      );
      setWorkspaceFiles(updated);
      setActiveWorkspaceFileId(existing.id);
    } else {
      const fresh: WorkspaceFile = {
        id: makeId('wfile'),
        name: filename,
        language,
        content: code,
        updatedAt: Date.now(),
        source: 'loid',
      };
      setWorkspaceFiles((prev) => [fresh, ...prev.slice(0, 29)]);
      setActiveWorkspaceFileId(fresh.id);
    }
    setFileWorkspaceOpen(true);
  }, [workspaceFiles]);

  const handleAskLoidToEdit = useCallback(
    (file: WorkspaceFile, instruction: string) => {
      const prompt = [
        `Edite o arquivo \`${file.name}\` seguindo esta instrução: ${instruction}`,
        '',
        `Conteúdo atual de \`${file.name}\`:`,
        `\`\`\`${file.language}:${file.name}`,
        file.content,
        '```',
        '',
        `Retorne o arquivo completo editado dentro do bloco \`\`\`${file.language}:${file.name}.`,
      ].join('\n');
      handleSend(prompt);
    },
    [handleSend]
  );

  const handleAppendVoiceExchange = useCallback(
    (userText: string, assistantText: string) => {
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'user',
        content: userText,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: assistantText,
        createdAt: now + 1,
        modelName: 'LOID Voz',
        mode: selectedMode,
      };

      if (!activeId) {
        const fresh = createConversation(userText, selectedModel, 0, selectedMode, 0);
        fresh.messages = [userMsg, assistantMsg];
        setConversations((prev) => [fresh, ...prev]);
        setActiveId(fresh.id);
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeId
              ? {
                  ...c,
                  updatedAt: now,
                  messages: [...c.messages, userMsg, assistantMsg],
                }
              : c
          )
        );
      }
    },
    [activeId, selectedMode, selectedModel]
  );

  const handleSendApiResultToChat = useCallback(
    (apiTitle: string, summaryMarkdown: string) => {
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'user',
        content: `Executar API: ${apiTitle}`,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: summaryMarkdown,
        createdAt: now + 1,
        modelName: 'API Explorer',
        mode: selectedMode,
      };

      if (!activeId) {
        const fresh = createConversation(apiTitle, selectedModel, 0, selectedMode, 0);
        fresh.messages = [userMsg, assistantMsg];
        setConversations((prev) => [fresh, ...prev]);
        setActiveId(fresh.id);
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeId
              ? {
                  ...c,
                  updatedAt: now,
                  messages: [...c.messages, userMsg, assistantMsg],
                }
              : c
          )
        );
      }
    },
    [activeId, selectedMode, selectedModel]
  );

  const handleRetryLast = useCallback(async () => {
    if (!activeConversation || isStreaming) return;
    const msgs = [...activeConversation.messages];
    if (msgs.length === 0) return;

    if (msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    if (msgs.length === 0 || msgs[msgs.length - 1].role !== 'user') return;

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, messages: msgs, updatedAt: Date.now() }
          : c
      )
    );

    await runAssistantStream(activeConversation.id, msgs, selectedModel, selectedMode);
  }, [activeConversation, isStreaming, runAssistantStream, selectedMode, selectedModel]);

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleTogglePinConversation = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
  }, []);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        setActiveId(null);
      }
    },
    [activeId]
  );

  const handleClearHistory = useCallback(() => {
    setConversations([]);
    setActiveId(null);
    showToast('Histórico local apagado.', 'info');
  }, [showToast]);

  const handleExportActive = useCallback(() => {
    if (!activeConversation) return;
    const markdown = exportConversationToMarkdown(activeConversation);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase() || 'loid-chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Conversa exportada em Markdown.', 'info');
  }, [activeConversation, showToast]);

  const handleChangeMode = useCallback(
    (nextMode: LoidModeId) => {
      setSelectedMode(nextMode);
      if (activeConversation) {
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversation.id ? { ...c, mode: nextMode } : c))
        );
      }
    },
    [activeConversation]
  );

  const handleChangeModel = useCallback(
    (nextModel: string) => {
      setSelectedModel(nextModel);
      if (activeConversation) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id ? { ...c, model: nextModel } : c
          )
        );
      }
    },
    [activeConversation]
  );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#08080C] text-[#F3F2F4]">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        isOpenMobile={mobileSidebarOpen}
        totalCatalogEndpoints={health?.totalCatalogEndpoints}
        workspaceFilesCount={workspaceFiles.length}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectConversation={(id) => {
          setActiveId(id);
          setActiveTab('chat');
        }}
        onTogglePinConversation={handleTogglePinConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearHistory={handleClearHistory}
        onOpenApiHub={() => setApiHubOpen(true)}
        onOpenFileWorkspace={() => setActiveTab('terminal')}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="loid-ambient-canvas flex min-w-0 flex-1 flex-col">
        <header className="loid-glass relative z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-3 sm:h-14 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Abrir barra lateral"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#D8D8E0] transition-colors hover:bg-white/[0.08] hover:text-[#F3F2F4] lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-[#9693A0] xl:inline whitespace-nowrap">LOID AI</span>
              <span className="hidden text-white/25 xl:inline" aria-hidden="true">/</span>
              <h1 className="truncate text-xs font-semibold text-[#F3F2F4] sm:text-sm">
                {activeTab === 'projects'
                  ? 'Projetos'
                  : activeTab === 'terminal'
                    ? 'LOID Studios'
                    : activeTab === 'artifacts'
                      ? 'Artefatos'
                      : activeConversation
                        ? activeConversation.title
                        : 'Nova conversa'}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Busca rápida e comandos"
              title="Busca rápida (⌘K)"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-[#D8D8E0] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-[#F3F2F4] sm:h-10 sm:w-auto sm:px-2.5 sm:flex sm:items-center sm:gap-1.5"
            >
              <Search className="h-3.5 w-3.5 text-[#E05267]" />
              <kbd className="hidden rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-[10px] text-[#9693A0] sm:inline">
                ⌘K
              </kbd>
            </button>

            {/* Custom LOID Model Selector */}
            <LoidSelect
              id="header-model-select"
              ariaLabel="Selecionar modelo de IA"
              value={selectedModel}
              onChange={handleChangeModel}
              searchable
              align="right"
              className="w-[126px] sm:w-[210px]"
              menuWidthClassName="w-[min(calc(100vw-24px),320px)]"
              options={models.map((m) => ({
                value: m.id,
                label: m.name,
                badge: m.badge,
                subtitle: m.providerLabel,
                description: m.description,
                supportsVision: m.supportsVision,
                supportsFileReading: m.supportsFileReading,
              }))}
            />

            {/* Independent Mode segmented toggle */}
            <div
              role="group"
              aria-label="Modo de resposta"
              className="hidden items-center rounded-xl border border-white/[0.08] bg-black/30 p-0.5 sm:flex"
            >
              {modes.map((m) => {
                const active = selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={m.description}
                    onClick={() => handleChangeMode(m.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#C83249] text-white'
                        : 'text-[#9693A0] hover:text-[#F3F2F4]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setApiHubOpen(true)}
              aria-label="Abrir Central de APIs"
              title="Central de APIs (590+)"
              className="hidden h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-[#D8D8E0] transition-colors hover:border-[#C83249]/45 hover:bg-white/[0.08] hover:text-[#F3F2F4] md:inline-flex"
            >
              <Compass className="h-3.5 w-3.5 text-[#E05267]" />
              <span>APIs</span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceModeOpen(true)}
              aria-label="Abrir Modo de Voz"
              className="hidden h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#C83249]/40 bg-[#C83249]/14 px-3 text-xs font-semibold text-[#F3F2F4] transition-colors hover:bg-[#C83249]/24 md:inline-flex"
            >
              <Mic className="h-3.5 w-3.5 text-[#E05267]" />
              <span>Voz</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Abrir configurações"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-[#D8D8E0] transition-colors hover:bg-white/[0.08] hover:text-[#F3F2F4] focus-visible:outline-2 focus-visible:outline-[#C83249] sm:h-10 sm:w-10"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {activeTab === 'projects' && (
            <ProjectsView
              projects={projects}
              conversations={conversations}
              activeProjectId={activeProjectId}
              onSaveProjects={setProjects}
              onSelectProject={setActiveProjectId}
              onStartChatInProject={(projectId) => {
                setActiveProjectId(projectId);
                setActiveId(null);
                setActiveTab('chat');
              }}
              onOpenConversation={(convId) => {
                setActiveId(convId);
                setActiveTab('chat');
              }}
            />
          )}

          {activeTab === 'terminal' && (
            <TerminalStudioView
              files={workspaceFiles}
              activeFileId={activeWorkspaceFileId}
              onSelectFile={setActiveWorkspaceFileId}
              onSaveFiles={setWorkspaceFiles}
              onAskLoidToEdit={(file, instr) => {
                setActiveTab('chat');
                handleAskLoidToEdit(file, instr);
              }}
            />
          )}

          {activeTab === 'artifacts' && (
            <ArtifactsView
              artifacts={artifacts}
              onOpenFile={(filename, language, code) => {
                handleOpenFileInWorkspace(filename, language, code);
                setActiveTab('terminal');
              }}
              onOpenImage={setLightboxImage}
              onOpenConversation={(convId) => {
                setActiveId(convId);
                setActiveTab('chat');
              }}
            />
          )}

          {activeTab === 'chat' && (
            !activeConversation || activeConversation.messages.length === 0 ? (
              <WelcomeScreen
                userName={settings.userName}
                activeProjectName={activeProject?.name}
                totalCatalogEndpoints={health?.totalCatalogEndpoints}
                models={models}
                selectedModelId={selectedModel}
                onSelectModel={handleChangeModel}
                onSelectPrompt={(prompt) => setInputValue(prompt)}
                onSendDirectPrompt={(prompt) => handleSend(prompt)}
                onOpenApiHub={() => setApiHubOpen(true)}
                onOpenVoiceMode={() => setVoiceModeOpen(true)}
                onOpenTerminal={() => setActiveTab('terminal')}
              />
            ) : (
              <MessageList
                messages={activeConversation.messages}
                isStreaming={isStreaming}
                voiceName={settings.voiceName}
                onRetryLast={handleRetryLast}
                onOpenLightbox={setLightboxImage}
                onOpenFileInWorkspace={(filename, language, code) => {
                  handleOpenFileInWorkspace(filename, language, code);
                }}
              />
            )
          )}
        </div>

        {activeTab === 'chat' && (
          <>
            {isStreaming && (
              <div className="mx-auto w-full max-w-3xl px-3 pb-1 sm:px-5">
                <div className="loid-glass loid-task-shimmer flex items-center justify-between gap-2 rounded-2xl border-[#C83249]/30 px-3 py-1.5 text-[11px] text-[#F3F2F4]">
                  <span className="flex items-center gap-2 truncate">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#E05267]" />
                    <span className="truncate font-medium">
                      LOID está gerando e buscando recursos nas APIs...
                    </span>
                  </span>
                </div>
              </div>
            )}
            <Composer
              value={inputValue}
              onChange={setInputValue}
              attachments={attachments}
              fileAttachments={fileAttachments}
              onAddFiles={handleAddFiles}
              onRemoveAttachment={(id) =>
                setAttachments((prev) => prev.filter((a) => a.id !== id))
              }
              onRemoveFileAttachment={(id) =>
                setFileAttachments((prev) => prev.filter((f) => f.id !== id))
              }
              onSend={() => handleSend()}
              onStop={handleStopStreaming}
              onOpenVoiceMode={() => setVoiceModeOpen(true)}
              onOpenTerminal={() => setActiveTab('terminal')}
              onOpenApiHub={() => setApiHubOpen(true)}
              onPrefillPrompt={(prefix) => setInputValue(prefix)}
              selectedMode={selectedMode}
              onChangeMode={handleChangeMode}
              isStreaming={isStreaming}
              isReadingMedia={isReadingMedia}
              fileInputRef={fileInputRef}
              genericFileInputRef={genericFileInputRef}
            />
          </>
        )}

        {/* Compact 4-tab bottom dock — auto-hides when Android soft keyboard shrinks viewport */}
        <nav
          aria-label="Navegação principal"
          className="loid-glass loid-mobile-bottom-dock loid-safe-bottom flex min-h-[50px] shrink-0 items-center justify-around border-t border-white/[0.08] px-2 py-1"
        >
          {(
            [
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'projects', label: 'Projetos', icon: FolderKanban },
              { id: 'terminal', label: 'Studios', icon: TerminalSquare },
              { id: 'artifacts', label: 'Artefatos', icon: Layers },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={tab.label}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[42px] min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 transition-colors ${
                  active
                    ? 'bg-white/[0.09] text-[#F3F2F4]'
                    : 'text-[#9693A0] hover:bg-white/[0.04] hover:text-[#D8D8E0]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#E05267]' : ''}`} />
                <span className="text-[11px] font-medium leading-none">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaveSettings={(next) => {
          setSettings(next);
          if (!activeConversation) {
            setSelectedModel(next.defaultModel);
            setSelectedMode(next.defaultMode);
          }
        }}
        models={models}
        modes={modes}
        presets={presets}
        voices={voices}
        health={health}
        hasActiveConversation={Boolean(activeConversation?.messages.length)}
        onExportActive={handleExportActive}
        onClearAllHistory={handleClearHistory}
        onOpenApiHub={() => setApiHubOpen(true)}
      />

      <ApiHubModal
        isOpen={apiHubOpen}
        onClose={() => setApiHubOpen(false)}
        onSendResultToChat={handleSendApiResultToChat}
      />

      <FileWorkspaceModal
        isOpen={fileWorkspaceOpen}
        onClose={() => setFileWorkspaceOpen(false)}
        files={workspaceFiles}
        activeFileId={activeWorkspaceFileId}
        onSelectFile={setActiveWorkspaceFileId}
        onSaveFiles={setWorkspaceFiles}
        onAskLoidToEdit={handleAskLoidToEdit}
      />

      <VoiceModeModal
        isOpen={voiceModeOpen}
        onClose={() => setVoiceModeOpen(false)}
        settings={settings}
        selectedModel={selectedModel}
        selectedMode={selectedMode}
        onAppendVoiceExchange={handleAppendVoiceExchange}
      />

      <ImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        models={models}
        selectedModelId={selectedModel}
        onSelectModel={handleChangeModel}
        onNewChat={handleNewChat}
        onOpenStudios={() => setActiveTab('terminal')}
        onOpenApiHub={() => setApiHubOpen(true)}
        onOpenVoiceMode={() => setVoiceModeOpen(true)}
        onRunPrompt={(prompt) => handleSend(prompt)}
      />

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed top-16 right-4 z-50 flex max-w-[min(calc(100vw-32px),24rem)] flex-col gap-2"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl border px-3.5 py-2.5 text-xs shadow-xl ${
                t.tone === 'error'
                  ? 'border-[#C83249]/45 bg-[#191116] text-[#F3F2F4]'
                  : 'border-white/[0.12] bg-[#101017] text-[#F3F2F4]'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
