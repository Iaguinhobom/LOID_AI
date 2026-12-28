import { installSwipeDrawer } from './utils/swipeDrawer';
import {
  Compass,
  FolderKanban,
  Layers,
  Menu,
  MessageSquare,
  Mic,
  Plus,
  Search,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Composer } from './components/Composer';
import { LoidSelect } from './components/LoidSelect';
import { MessageList } from './components/MessageList';
import { Sidebar } from './components/Sidebar';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  AUTH_SESSION_STORAGE_KEY,
  createEmailAuthSession,
  createGoogleAuthSession,
  createGuestAuthSession,
  parseStoredAuthSession,
  shouldBypassAuthGate,
  type LoidAuthSession,
} from './utils/authSession';
import { signOutFirebaseSession } from './utils/firebaseAuth';
import { installPerformanceProfile } from './utils/performanceProfile';
import { sanitizeClientSlug } from './utils/siteStorage';

const ApiHubModal = lazy(() =>
  import('./components/ApiHubModal').then((m) => ({ default: m.ApiHubModal }))
);
const ArtifactsView = lazy(() =>
  import('./components/ArtifactsView').then((m) => ({ default: m.ArtifactsView }))
);
const AuthGateModal = lazy(() =>
  import('./components/AuthGateModal').then((m) => ({ default: m.AuthGateModal }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const ConnectorsModal = lazy(() =>
  import('./components/ConnectorsModal').then((m) => ({ default: m.ConnectorsModal }))
);
const FileWorkspaceModal = lazy(() =>
  import('./components/FileWorkspaceModal').then((m) => ({ default: m.FileWorkspaceModal }))
);
const HostedSiteViewer = lazy(() =>
  import('./components/HostedSiteViewer').then((m) => ({ default: m.HostedSiteViewer }))
);
const ImageLightbox = lazy(() =>
  import('./components/ImageLightbox').then((m) => ({ default: m.ImageLightbox }))
);
const OperationsHubModal = lazy(() =>
  import('./components/OperationsHubModal').then((m) => ({ default: m.OperationsHubModal }))
);
const ProjectsView = lazy(() =>
  import('./components/ProjectsView').then((m) => ({ default: m.ProjectsView }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const SoraStudioModal = lazy(() =>
  import('./components/SoraStudioModal').then((m) => ({ default: m.SoraStudioModal }))
);
const TerminalStudioView = lazy(() =>
  import('./components/TerminalStudioView').then((m) => ({ default: m.TerminalStudioView }))
);
const VoiceModeModal = lazy(() =>
  import('./components/VoiceModeModal').then((m) => ({ default: m.VoiceModeModal }))
);

function ObsidianTabFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-[#08080C] p-6">
      <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#101017] px-4 py-2.5 text-xs text-[#9693A0]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E05267]" />
        <span>Carregando módulo LOID...</span>
      </div>
    </div>
  );
}
import type { OperationsHubTab } from './components/OperationsHubModal';
import type {
  AppSettings,
  AppViewTab,
  ChatFileAttachment,
  ChatImageAttachment,
  ChatMessage,
  Conversation,
  HealthStatus,
  KnowledgeCitation,
  LightboxImage,
  LoidModeId,
  LoidModelOption,
  ModeOption,
  ModelId,
  OrchestrationStepSummary,
  PresetOption,
  ProjectItem,
  ProjectKnowledgeDoc,
  SyncStateStatus,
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
import {
  KNOWLEDGE_STORAGE_KEY,
  parseStoredKnowledgeDocs,
  retrieveRelevantKnowledgeChunks,
} from './utils/projectKnowledge';
import {
  CONNECTORS_STORAGE_KEY,
  buildSafeConnectorsPromptContext,
  parseStoredConnectorStates,
  stripConnectorSecrets,
  type ConnectorConnectionState,
  type ConnectorId,
} from './utils/connectors';

const FAVORITE_MODELS_STORAGE_KEY = 'loid_ai_favorite_models_v1';

const FALLBACK_MODELS: LoidModelOption[] = [
  {
    id: 'gpt-5.4-mini',
    canonicalId: 'obitotech-neural:gpt-5.4-mini',
    name: 'GPT-5.4 Mini',
    model: 'gpt-5.4-mini',
    providerLabel: 'LOID · Neural',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    badge: 'Recomendado',
    description: 'Motor principal equilibrado para conversação, código e análise estruturada.',
    origin: 'neural',
    tier: 'default',
    availability: 'configured',
    availabilityReason: 'Configurado no catálogo; aguardando sondagem ou resposta ao vivo.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: false,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'claude-haiku-5-5',
    canonicalId: 'obitotech-neural:claude-haiku-4.5',
    name: 'Claude Haiku 4.5',
    model: 'claude-haiku-4.5',
    providerLabel: 'LOID · Claude',
    providerId: 'obitotech-neural',
    adapterId: 'duck-openai',
    entityKind: 'model',
    badge: 'Claude',
    description: 'Escrita natural, refatoração limpa e excelente compreensão de contexto.',
    origin: 'neural',
    tier: 'default',
    availability: 'configured',
    availabilityReason: 'Configurado no catálogo; aguardando sondagem ou resposta ao vivo.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: false,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'qwen3.8-27b',
    canonicalId: 'obitotech-neural:qwen',
    name: 'Qwen 3.8 27B',
    model: 'qwen',
    providerLabel: 'LOID · Qwen',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    badge: 'Rápido',
    description: 'Modelo rápido e preciso em português para perguntas do dia a dia.',
    origin: 'neural',
    tier: 'fast',
    availability: 'configured',
    availabilityReason: 'Configurado no catálogo; aguardando sondagem ou resposta ao vivo.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: false,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'qwen-coder',
    canonicalId: 'obitotech-neural:qwen-coder',
    name: 'Qwen3 Coder (Jogos & Código)',
    model: 'qwen-coder',
    providerLabel: 'LOID · Coder',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    badge: 'Game Forge',
    description: 'Especializado em jogos HTML5 2D/3D/Pixel Art, Canvas, Three.js e software.',
    origin: 'neural',
    tier: 'code',
    availability: 'configured',
    availabilityReason: 'Configurado no catálogo; aguardando sondagem ou resposta ao vivo.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: false,
    supportsFileReading: true,
    source: 'builtin',
  },
  {
    id: 'gpt-oss-120b',
    canonicalId: 'obitotech-neural:gpt-oss-120b',
    name: 'GPT OSS 120B (Groq)',
    model: 'gpt-oss-120b',
    providerLabel: 'LOID · Groq',
    providerId: 'obitotech-neural',
    adapterId: 'get-prompt',
    entityKind: 'model',
    badge: 'Ultra Rápido',
    description: 'Motor de 120B em alta velocidade para raciocínio e código.',
    origin: 'neural',
    tier: 'reasoning',
    availability: 'configured',
    availabilityReason: 'Configurado no catálogo; aguardando sondagem ou resposta ao vivo.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: false,
    supportsFileReading: true,
    supportsReasoning: true,
    source: 'builtin',
  },
  {
    id: 'warmgpt-normal',
    canonicalId: 'obitotech-neural:warmgpt-normal',
    name: 'WarmGPT (Sessão Contínua)',
    model: 'warmgpt',
    providerLabel: 'LOID · WarmGPT',
    providerId: 'obitotech-neural',
    adapterId: 'warmgpt-session',
    entityKind: 'variant',
    badge: 'Memória',
    description: 'Mantém contexto contínuo da conversa por sessão.',
    origin: 'neural',
    tier: 'session',
    availability: 'configured',
    availabilityReason: 'Configurado no catálogo; aguardando sondagem ou resposta ao vivo.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: false,
    supportsFileReading: true,
    supportsSessionMemory: true,
    source: 'builtin',
  },
  {
    id: 'omega-gpt-4o-mini',
    canonicalId: 'obitotech-neural:gpt-4o-mini-vision',
    name: 'GPT-4o Mini Vision',
    model: 'gpt-4o-mini',
    providerLabel: 'LOID · Vision',
    providerId: 'obitotech-neural',
    adapterId: 'omega-vision',
    entityKind: 'model',
    badge: 'Vision',
    description: 'Leitura visual nativa de imagens, objetos, símbolos e OCR com fallback explícito.',
    origin: 'core',
    tier: 'vision',
    availability: 'configured',
    availabilityReason: 'Suporte nativo a visão em URLs públicas HTTPS.',
    capabilityEvidence: 'catalog-declared',
    supportsVision: true,
    supportsFileReading: true,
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
  { id: 'confident-male', label: 'LOID Masculino (Firme)', description: 'Voz masculina padrão (LOID Neural)', gender: 'male' },
  { id: 'serious-male', label: 'LOID Masculino (Sério)', description: 'Tom masculino mais profundo (LOID Neural)', gender: 'male' },
  { id: 'normal-male', label: 'LOID Masculino (Natural)', description: 'Voz masculina equilibrada', gender: 'male' },
  { id: 'daniel', label: 'Daniel (Masculino)', description: 'Voz masculina firme e natural (LOID Orpheus)', gender: 'male' },
  { id: 'troy', label: 'Troy (Masculino Grave)', description: 'Timbre grave, calmo e assertivo (LOID Orpheus)', gender: 'male' },
  { id: 'austin', label: 'Austin (Masculino Ágil)', description: 'Ritmo ágil e conversacional (LOID Orpheus)', gender: 'male' },
  { id: 'pt', label: 'Brasil Clássico (PT)', description: 'Voz clássica em português brasileiro (LOID Core)', gender: 'neutral' },
];

interface ToastItem {
  id: string;
  message: string;
  tone: 'error' | 'info';
}

function getHostedRouteSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const match = /^\/s\/([^/?#]+)/i.exec(window.location.pathname);
  if (!match?.[1]) return null;
  try {
    return sanitizeClientSlug(decodeURIComponent(match[1])) || 'meu-site';
  } catch {
    return sanitizeClientSlug(match[1]) || 'meu-site';
  }
}

const TAB_ORDER: Record<AppViewTab, number> = {
  chat: 0,
  projects: 1,
  terminal: 2,
  artifacts: 3,
};

export default function App() {
  const hostedRouteSlug = getHostedRouteSlug();
  if (hostedRouteSlug) {
    return (
      <Suspense fallback={<ObsidianTabFallback />}>
        <HostedSiteViewer slug={hostedRouteSlug} />
      </Suspense>
    );
  }
  return <LoidWorkspaceApp />;
}

function LoidWorkspaceApp() {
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
  const [knowledgeDocs, setKnowledgeDocs] = useState<ProjectKnowledgeDoc[]>(() =>
    parseStoredKnowledgeDocs(localStorage.getItem(KNOWLEDGE_STORAGE_KEY))
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppViewTab>('chat');
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const [activeWorkspaceFileId, setActiveWorkspaceFileId] = useState<string | null>(null);

  const navigateToTab = useCallback(
    (nextTab: AppViewTab) => {
      setTabDirection(TAB_ORDER[nextTab] >= TAB_ORDER[activeTab] ? 1 : -1);
      setActiveTab(nextTab);
    },
    [activeTab]
  );

  const [models, setModels] = useState<LoidModelOption[]>(FALLBACK_MODELS);
  const [modes, setModes] = useState<ModeOption[]>(FALLBACK_MODES);
  const [presets, setPresets] = useState<PresetOption[]>(FALLBACK_PRESETS);
  const [voices, setVoices] = useState<VoiceOption[]>(FALLBACK_VOICES);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [favoriteModels, setFavoriteModels] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITE_MODELS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const [selectedModel, setSelectedModel] = useState<ModelId>(settings.defaultModel);
  const [selectedMode, setSelectedMode] = useState<LoidModeId>(settings.defaultMode);

  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<ChatImageAttachment[]>([]);
  const [fileAttachments, setFileAttachments] = useState<ChatFileAttachment[]>([]);
  const [readingFilesCount, setReadingFilesCount] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);

  const [authSession, setAuthSession] = useState<LoidAuthSession | null>(() => {
    const stored = parseStoredAuthSession(localStorage.getItem(AUTH_SESSION_STORAGE_KEY));
    if (stored) return stored;
    if (typeof window !== 'undefined' && shouldBypassAuthGate(window.location.search)) {
      return createGuestAuthSession(settings.userName);
    }
    return null;
  });
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(() => {
    const stored = parseStoredAuthSession(localStorage.getItem(AUTH_SESSION_STORAGE_KEY));
    if (stored) return false;
    if (typeof window !== 'undefined' && shouldBypassAuthGate(window.location.search)) {
      return false;
    }
    return true;
  });

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => {
      void import('./components/ProjectsView');
      void import('./components/ArtifactsView');
      void import('./components/TerminalStudioView');
    }, 1500);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(
    () => installSwipeDrawer(mobileSidebarOpen, setMobileSidebarOpen),
    [mobileSidebarOpen]
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [apiHubOpen, setApiHubOpen] = useState(false);
  const [operationsHubOpen, setOperationsHubOpen] = useState(false);
  const [systemHealthStatus, setSystemHealthStatus] = useState<
    'operational' | 'degraded' | 'unavailable' | 'unverified' | null
  >(null);
  const [operationsHubTab, setOperationsHubTab] = useState<OperationsHubTab>('observability');
  const [soraModalOpen, setSoraModalOpen] = useState(false);
  const [soraInitialPrompt, setSoraInitialPrompt] = useState('');
  const [connectorsModalOpen, setConnectorsModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [fileWorkspaceOpen, setFileWorkspaceOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStateStatus>(() => {
    const stored = parseStoredAuthSession(localStorage.getItem(AUTH_SESSION_STORAGE_KEY));
    return stored && (stored.method === 'google' || stored.method === 'email')
      ? 'synced'
      : 'local-only';
  });
  const hydratingCloudRef = useRef(false);
  const syncedHashesRef = useRef<Map<string, string>>(new Map());

  const [connectors, setConnectors] = useState<Record<ConnectorId, ConnectorConnectionState>>(() =>
    parseStoredConnectorStates(localStorage.getItem(CONNECTORS_STORAGE_KEY))
  );

  useEffect(() => {
    try {
      const sanitized = stripConnectorSecrets(connectors);
      localStorage.setItem(CONNECTORS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // storage quota
    }
  }, [connectors]);

  const mergeServerConnectorSnapshots = useCallback(
    (serverMap: Record<string, Partial<ConnectorConnectionState>>) => {
      setConnectors((prev) => {
        const next = { ...prev };
        for (const [rawId, snap] of Object.entries(serverMap)) {
          const id = rawId as ConnectorId;
          if (!next[id] || !snap) continue;
          next[id] = {
            ...next[id],
            enabled: snap.enabled ?? next[id].enabled,
            connected: snap.connected ?? next[id].connected,
            authStatus: snap.authStatus ?? next[id].authStatus,
            fields: {
              ...(next[id].fields || {}),
              ...(snap.fields || {}),
            },
            secretConfiguredKeys: snap.secretConfiguredKeys ?? next[id].secretConfiguredKeys,
            oauthConnected: snap.oauthConnected ?? next[id].oauthConnected,
            accountInfo: snap.accountInfo ?? next[id].accountInfo,
            discoveredResources: snap.discoveredResources ?? next[id].discoveredResources,
            lastTestedAt: snap.lastTestedAt ?? next[id].lastTestedAt,
            lastStatusText: snap.lastStatusText ?? next[id].lastStatusText,
            updatedAt: snap.updatedAt ?? Date.now(),
          };
        }
        return stripConnectorSecrets(next);
      });
    },
    []
  );

  useEffect(() => {
    let active = true;
    fetch('/api/connectors/status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; connectors?: Record<string, Partial<ConnectorConnectionState>> } | null) => {
        if (!active || !data?.ok || !data.connectors) return;
        mergeServerConnectorSnapshots(data.connectors);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [mergeServerConnectorSnapshots]);

  const activeConnectorsCount = useMemo(
    () => Object.values(connectors).filter((c) => Boolean(c.connected && c.enabled !== false)).length,
    [connectors]
  );

  const handleUpdateConnector = useCallback(
    (id: ConnectorId, patch: Partial<ConnectorConnectionState>) => {
      setConnectors((prev) => {
        const existing = prev[id] || { id, connected: false, fields: {} };
        const updated = {
          ...prev,
          [id]: {
            ...existing,
            ...patch,
            id,
            fields: {
              ...(existing.fields || {}),
              ...(patch.fields || {}),
            },
            updatedAt: Date.now(),
          },
        };
        return stripConnectorSecrets(updated);
      });
    },
    []
  );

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
    try {
      localStorage.setItem(FAVORITE_MODELS_STORAGE_KEY, JSON.stringify(favoriteModels));
    } catch {
      // ignore quota
    }
  }, [favoriteModels]);

  const handleToggleFavoriteModel = useCallback((modelId: string) => {
    setFavoriteModels((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/models', { cache: 'no-store', credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/health', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ]).then(([modelsData, healthData]) => {
      if (cancelled) return;
      if (modelsData) {
        if (Array.isArray(modelsData.models) && modelsData.models.length > 0) {
          const list = modelsData.models as LoidModelOption[];
          setModels(list);
          if (!activeId) {
            setSelectedModel((curr) => {
              const currentObj = list.find((m) => m.id === curr);
              if (
                !currentObj ||
                currentObj.availability === 'unavailable' ||
                (curr === 'omega-gpt-4o-mini' && currentObj.availability !== 'verified')
              ) {
                return (
                  list.find((m) => m.id === 'gpt-5.4-mini' && m.availability === 'verified')?.id ||
                  list.find((m) => m.availability === 'verified')?.id ||
                  list[0].id
                );
              }
              return curr;
            });
          }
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

    fetch('/api/observability', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; report?: { overallStatus?: 'operational' | 'degraded' | 'unavailable' | 'unverified' } } | null) => {
        if (!cancelled && d?.ok && d.report?.overallStatus) {
          setSystemHealthStatus(d.report.overallStatus);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const handleReloadModelsFromVault = useCallback(async () => {
    try {
      const res = await fetch('/api/models', { cache: 'no-store', credentials: 'include' });
      const data = await res.json().catch(() => null);
      if (res.ok && data && Array.isArray(data.models) && data.models.length > 0) {
        setModels(data.models);
      }
    } catch {
      // ignore silent reload failure
    }
  }, []);

  const handleRefreshModels = useCallback(async () => {
    if (refreshingModels) return;
    setRefreshingModels(true);
    try {
      const res = await fetch('/api/models/refresh', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && Array.isArray(data.models) && data.models.length > 0) {
        setModels(data.models);
        showToast(
          `Lista atualizada (${data.discoverySummary?.verifiedCount ?? data.models.length} motores verificados).`,
          'info'
        );
      }
    } catch {
      showToast('Não foi possível atualizar a lista de modelos agora.', 'error');
    } finally {
      setRefreshingModels(false);
    }
  }, [refreshingModels, showToast]);

  useEffect(() => installPerformanceProfile(), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      serializeConversationsWithQuotaFallback(conversations, (key, val) => {
        localStorage.setItem(key, val);
      });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(WORKSPACE_FILES_STORAGE_KEY, JSON.stringify(workspaceFiles.slice(0, 40)));
      } catch {
        // Ignore storage quota errors
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [workspaceFiles]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects.slice(0, 30)));
      } catch {
        // Ignore storage quota errors
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [projects]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(KNOWLEDGE_STORAGE_KEY, JSON.stringify(knowledgeDocs.slice(0, 80)));
      } catch {
        // Ignore storage quota errors
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [knowledgeDocs]);

  useEffect(() => {
    try {
      if (authSession) {
        localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(authSession));
      } else {
        localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [authSession]);

  // Garante que o modelo selecionado exista na lista do servidor (evita "Selecionar…").
  useEffect(() => {
    if (!models.length) return;
    const current = models.find((m) => m.id === selectedModel);
    const brokenDefault =
      !activeId && selectedModel === settings.defaultModel && current?.availability === 'unavailable';
    if (current && !brokenDefault) return;
    const fallback =
      models.find((m) => m.id === 'gpt-5.4-mini') ||
      models.find((m) => m.availability !== 'unavailable') ||
      models[0];
    setSelectedModel(fallback.id);
  }, [models, selectedModel, activeId, settings.defaultModel]);

  useEffect(() => {
    if (activeConversation) {
      setSelectedModel(migrateLegacyModelId(activeConversation.model));
      if (activeConversation.mode) {
        setSelectedMode(activeConversation.mode);
      }
    }
  }, [activeConversation]);

  const cloudUid = useMemo(() => {
    if (!authSession) return null;
    if (authSession.method !== 'google' && authSession.method !== 'email') return null;
    if (!authSession.uid || authSession.uid.startsWith('guest_')) return null;
    return authSession.uid;
  }, [authSession]);

  const shouldLoadFirebase =
    authModalOpen || authSession?.method === 'google' || authSession?.method === 'email';

  useEffect(() => {
    if (!shouldLoadFirebase) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    import('./firebase')
      .then(
        ({
          loadUserWorkspaceFromFirestore,
          subscribeFirebaseAuthState,
          syncUserProfileToFirestore,
        }) =>
          subscribeFirebaseAuthState((firebaseUser) => {
            if (!active || !firebaseUser) return;
            const isGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
            let hydrated: LoidAuthSession | null = null;
            if (isGoogle) {
              hydrated = createGoogleAuthSession({
                uid: firebaseUser.uid,
                email: firebaseUser.email || `${firebaseUser.uid}@google.user`,
                displayName: firebaseUser.displayName,
                photoUrl: firebaseUser.photoURL,
              });
            } else if (firebaseUser.email) {
              const res = createEmailAuthSession(
                firebaseUser.email,
                firebaseUser.displayName || '',
                firebaseUser.uid
              );
              if (res.ok) hydrated = res.session;
            }
            if (!hydrated) return;
            setAuthSession((prev) => {
              if (prev && prev.uid === hydrated!.uid && prev.method === hydrated!.method) {
                return prev;
              }
              return hydrated;
            });
            setAuthModalOpen(false);
            setSyncStatus('syncing');
            void syncUserProfileToFirestore(firebaseUser.uid, hydrated).catch(() => {});

            void loadUserWorkspaceFromFirestore(firebaseUser.uid)
              .then((cloud) => {
                if (!active || !cloud) return;
                hydratingCloudRef.current = true;
                if (cloud.settings) {
                  setSettings((prev) => ({
                    ...prev,
                    ...Object.fromEntries(
                      Object.entries(cloud.settings || {}).filter(([, v]) => v !== undefined)
                    ),
                  }));
                }
                if (cloud.conversations.length > 0) {
                  setConversations((local) => {
                    const map = new Map<string, Conversation>();
                    for (const c of local) map.set(c.id, c);
                    for (const rc of cloud.conversations) {
                      const prev = map.get(rc.id);
                      if (!prev || rc.updatedAt > prev.updatedAt) {
                        map.set(rc.id, rc);
                      }
                      syncedHashesRef.current.set(
                        `conv:${rc.id}`,
                        `${rc.updatedAt}:${rc.messages.length}:${rc.pinned ? 1 : 0}`
                      );
                    }
                    return Array.from(map.values())
                      .sort((a, b) => b.updatedAt - a.updatedAt)
                      .slice(0, 60);
                  });
                }
                if (cloud.projects.length > 0) {
                  setProjects((local) => {
                    const map = new Map<string, ProjectItem>();
                    for (const p of local) map.set(p.id, p);
                    for (const rp of cloud.projects) {
                      const prev = map.get(rp.id);
                      if (!prev || rp.updatedAt > prev.updatedAt) map.set(rp.id, rp);
                      syncedHashesRef.current.set(`proj:${rp.id}`, `${rp.updatedAt}:${rp.name}`);
                    }
                    return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
                  });
                }
                if (cloud.knowledgeDocs.length > 0) {
                  setKnowledgeDocs((local) => {
                    const map = new Map<string, ProjectKnowledgeDoc>();
                    for (const k of local) map.set(k.id, k);
                    for (const rk of cloud.knowledgeDocs) {
                      const prev = map.get(rk.id);
                      if (!prev || rk.updatedAt > prev.updatedAt) map.set(rk.id, rk);
                      syncedHashesRef.current.set(`know:${rk.id}`, `${rk.updatedAt}:${rk.title}`);
                    }
                    return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
                  });
                }
                setSyncStatus('synced');
                window.setTimeout(() => {
                  hydratingCloudRef.current = false;
                }, 400);
              })
              .catch(() => {
                if (active) setSyncStatus('error');
              });
          })
      )
      .then((unsub) => {
        if (active) unsubscribe = unsub;
        else unsub();
      })
      .catch(() => {
        if (active) setSyncStatus('error');
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [shouldLoadFirebase]);

  // Incremental Firestore sync when authenticated with Google/Email
  useEffect(() => {
    if (!cloudUid || hydratingCloudRef.current) return;
    const timer = window.setTimeout(async () => {
      try {
        setSyncStatus('syncing');
        const {
          syncConversationToFirestore,
          syncKnowledgeDocToFirestore,
          syncProjectToFirestore,
          syncSettingsToFirestore,
        } = await import('./firebase');

        const settingsSig = JSON.stringify(settings);
        if (syncedHashesRef.current.get('settings') !== settingsSig) {
          await syncSettingsToFirestore(cloudUid, settings);
          syncedHashesRef.current.set('settings', settingsSig);
        }

        for (const c of conversations.slice(0, 20)) {
          const sig = `${c.updatedAt}:${c.messages.length}:${c.pinned ? 1 : 0}`;
          if (syncedHashesRef.current.get(`conv:${c.id}`) !== sig) {
            await syncConversationToFirestore(cloudUid, c);
            syncedHashesRef.current.set(`conv:${c.id}`, sig);
          }
        }

        for (const p of projects.slice(0, 25)) {
          const sig = `${p.updatedAt}:${p.name}`;
          if (syncedHashesRef.current.get(`proj:${p.id}`) !== sig) {
            await syncProjectToFirestore(cloudUid, p);
            syncedHashesRef.current.set(`proj:${p.id}`, sig);
          }
        }

        for (const k of knowledgeDocs.slice(0, 40)) {
          const sig = `${k.updatedAt}:${k.title}`;
          if (syncedHashesRef.current.get(`know:${k.id}`) !== sig) {
            await syncKnowledgeDocToFirestore(cloudUid, k);
            syncedHashesRef.current.set(`know:${k.id}`, sig);
          }
        }

        setSyncStatus('synced');
      } catch {
        setSyncStatus('error');
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [cloudUid, conversations, knowledgeDocs, projects, settings]);

  const handleForceCloudSync = useCallback(async () => {
    if (!cloudUid) {
      showToast('Faça login com Google ou E-mail para sincronizar na nuvem.', 'info');
      return;
    }
    try {
      setSyncStatus('syncing');
      const {
        syncConversationToFirestore,
        syncKnowledgeDocToFirestore,
        syncProjectToFirestore,
        syncSettingsToFirestore,
      } = await import('./firebase');
      await syncSettingsToFirestore(cloudUid, settings);
      for (const p of projects.slice(0, 25)) {
        await syncProjectToFirestore(cloudUid, p);
      }
      for (const k of knowledgeDocs.slice(0, 40)) {
        await syncKnowledgeDocToFirestore(cloudUid, k);
      }
      for (const c of conversations.slice(0, 20)) {
        await syncConversationToFirestore(cloudUid, c);
      }
      setSyncStatus('synced');
      showToast('Workspace sincronizado com o Firestore.', 'info');
    } catch {
      setSyncStatus('error');
      showToast('Falha ao sincronizar com a nuvem. Dados locais preservados.', 'error');
    }
  }, [cloudUid, conversations, knowledgeDocs, projects, settings, showToast]);

  const handleExportWorkspaceJson = useCallback(() => {
    const payload = {
      schema: 'loid-workspace-backup-v3',
      exportedAt: new Date().toISOString(),
      settings,
      conversations,
      projects,
      knowledgeDocs,
      workspaceFiles,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `loid-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON completo baixado.', 'info');
  }, [conversations, knowledgeDocs, projects, settings, showToast, workspaceFiles]);

  const handleImportWorkspaceJson = useCallback(
    (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('JSON inválido.');
        }
        if (parsed.settings && typeof parsed.settings === 'object') {
          setSettings((prev) => ({ ...prev, ...parsed.settings }));
        }
        if (Array.isArray(parsed.conversations)) {
          setConversations(parseStoredConversations(JSON.stringify(parsed.conversations)));
        }
        if (Array.isArray(parsed.projects)) {
          setProjects(parseStoredProjects(JSON.stringify(parsed.projects)));
        }
        if (Array.isArray(parsed.knowledgeDocs)) {
          setKnowledgeDocs(parseStoredKnowledgeDocs(JSON.stringify(parsed.knowledgeDocs)));
        }
        if (Array.isArray(parsed.workspaceFiles)) {
          setWorkspaceFiles(parseStoredWorkspaceFiles(JSON.stringify(parsed.workspaceFiles)));
        }
        showToast('Backup restaurado com sucesso.', 'info');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Arquivo de backup JSON inválido.',
          'error'
        );
      }
    },
    [showToast]
  );

  const handleSaveProjectsWithSync = useCallback(
    (next: ProjectItem[]) => {
      if (cloudUid) {
        const nextIds = new Set(next.map((p) => p.id));
        const removed = projects.filter((p) => !nextIds.has(p.id));
        if (removed.length > 0) {
          void import('./firebase').then(({ deleteProjectFromFirestore }) =>
            Promise.all(removed.map((r) => deleteProjectFromFirestore(cloudUid, r.id)))
          ).catch(() => {});
        }
      }
      setProjects(next);
    },
    [cloudUid, projects]
  );

  const handleSaveKnowledgeDocsWithSync = useCallback(
    (next: ProjectKnowledgeDoc[]) => {
      if (cloudUid) {
        const nextIds = new Set(next.map((d) => d.id));
        const removed = knowledgeDocs.filter((d) => !nextIds.has(d.id));
        if (removed.length > 0) {
          void import('./firebase').then(({ deleteKnowledgeDocFromFirestore }) =>
            Promise.all(removed.map((r) => deleteKnowledgeDocFromFirestore(cloudUid, r.id)))
          ).catch(() => {});
        }
      }
      setKnowledgeDocs(next);
    },
    [cloudUid, knowledgeDocs]
  );

  const handleNewChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
    setActiveId(null);
    navigateToTab('chat');
    setInputValue('');
    setAttachments([]);
    setFileAttachments([]);
    setSelectedModel(settings.defaultModel);
    setSelectedMode(settings.defaultMode);
  }, [navigateToTab, settings.defaultMode, settings.defaultModel]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        navigateToTab('terminal');
      } else if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setLightboxImage(null);
        setSettingsOpen(false);
        setApiHubOpen(false);
        setOperationsHubOpen(false);
        setConnectorsModalOpen(false);
        setFileWorkspaceOpen(false);
        setMobileSidebarOpen(false);
        if (authSession) {
          setAuthModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authSession, navigateToTab]);

  const handleAuthenticated = useCallback(
    (session: LoidAuthSession) => {
      setAuthSession(session);
      setAuthModalOpen(false);
      if (session.displayName.trim() && (session.method !== 'guest' || !settings.userName.trim())) {
        setSettings((prev) => ({
          ...prev,
          userName: session.displayName,
        }));
      }
      showToast(
        session.method === 'guest'
          ? `Conectado como Convidado (${session.displayName}).`
          : `Bem-vindo, ${session.displayName}!`,
        'info'
      );
    },
    [settings.userName, showToast]
  );

  const handleOpenAuthModal = useCallback(() => {
    setAuthModalOpen(true);
  }, []);

  const handleSignOut = useCallback(() => {
    void signOutFirebaseSession();
    setAuthSession(null);
    setSettingsOpen(false);
    setMobileSidebarOpen(false);
    setAuthModalOpen(true);
    showToast('Sessão encerrada.', 'info');
  }, [showToast]);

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

        const projectDocs = activeProject
          ? knowledgeDocs.filter((d) => d.projectId === activeProject.id)
          : [];
        const latestUserQuery =
          [...historyForRequest].reverse().find((m) => m.role === 'user')?.content || '';
        const { citations, contextBlock } = retrieveRelevantKnowledgeChunks(
          projectDocs,
          latestUserQuery,
          4
        );

        const safeConnectorsContext = buildSafeConnectorsPromptContext(connectors);
        const combinedInstruction = [
          settings.customInstruction?.trim(),
          activeProject?.instruction?.trim()
            ? `[Contexto do Projeto "${activeProject.name}"]: ${activeProject.instruction.trim()}`
            : '',
          contextBlock
            ? `[Base de Conhecimento do Projeto "${activeProject?.name || 'Atual'}"] (use e cite naturalmente se relevante):\n${contextBlock}`
            : '',
          safeConnectorsContext ? `[Conectores e Integrações Conectadas]:\n${safeConnectorsContext}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          signal: controller.signal,
          body: JSON.stringify({
            conversationId: convId,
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
              requestedModelName?: string;
              providerId?: string;
              adapterId?: string;
              fallbackUsed?: boolean;
              fallbackReason?: string;
              orchestrationSteps?: OrchestrationStepSummary[];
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
              updateAssistantMessage({
                modelName: parsed.modelName,
                requestedModelName: parsed.requestedModelName,
                providerId: parsed.providerId,
                adapterId: parsed.adapterId,
                fallbackUsed: Boolean(parsed.fallbackUsed),
                fallbackReason: parsed.fallbackReason,
                orchestrationSteps: Array.isArray(parsed.orchestrationSteps)
                  ? parsed.orchestrationSteps
                  : undefined,
                knowledgeCitations:
                  citations.length > 0 ? (citations as KnowledgeCitation[]) : undefined,
              });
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
    [
      activeProject,
      connectors,
      knowledgeDocs,
      models,
      settings.customInstruction,
      settings.preset,
      settings.userName,
      showToast,
    ]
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

      navigateToTab('chat');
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
      navigateToTab,
      runAssistantStream,
      selectedMode,
      selectedModel,
    ]
  );

  const handleOpenFileInWorkspace = useCallback((filename: string, language: string, code: string) => {
    const newId = makeId('wfile');
    let resolvedId = newId;
    setWorkspaceFiles((prev) => {
      const existing = prev.find((f) => f.name === filename);
      if (existing) {
        resolvedId = existing.id;
        return prev.map((f) =>
          f.id === existing.id ? { ...f, content: code, language, updatedAt: Date.now() } : f
        );
      }
      const fresh: WorkspaceFile = {
        id: newId,
        name: filename,
        language,
        content: code,
        updatedAt: Date.now(),
        source: 'loid',
      };
      return [fresh, ...prev.slice(0, 35)];
    });
    setActiveWorkspaceFileId(resolvedId);
    setFileWorkspaceOpen(true);
  }, []);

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
      if (cloudUid) {
        void import('./firebase')
          .then(({ deleteConversationFromFirestore }) => deleteConversationFromFirestore(cloudUid, id))
          .catch(() => {});
      }
    },
    [activeId, cloudUid]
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
    <MotionConfig reducedMotion="user">
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#08080C] text-[#F3F2F4]">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        isOpenMobile={mobileSidebarOpen}
        totalCatalogEndpoints={health?.totalCatalogEndpoints}
        workspaceFilesCount={workspaceFiles.length}
        activeConnectorsCount={activeConnectorsCount}
        syncStatus={syncStatus}
        systemHealthStatus={systemHealthStatus}
        authSession={authSession}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectConversation={(id) => {
          setActiveId(id);
          navigateToTab('chat');
        }}
        onTogglePinConversation={handleTogglePinConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearHistory={handleClearHistory}
        onOpenApiHub={() => setApiHubOpen(true)}
        onOpenOperationsHub={() => {
          setOperationsHubTab('observability');
          setOperationsHubOpen(true);
        }}
        onOpenConnectors={() => setConnectorsModalOpen(true)}
        onOpenFileWorkspace={() => navigateToTab('terminal')}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={handleOpenAuthModal}
      />

      <main className="loid-ambient-canvas flex min-w-0 flex-1 flex-col">
        <header className="loid-glass loid-topbar relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.1] px-3 sm:h-14 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Abrir barra lateral"
              className="loid-liquid-btn grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#D8D8E0] hover:text-[#F3F2F4] lg:hidden"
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
              className="loid-liquid-btn hidden h-9 w-9 shrink-0 place-items-center rounded-xl text-[#D8D8E0] hover:text-[#F3F2F4] sm:h-10 sm:w-auto sm:px-2.5 sm:flex sm:items-center sm:gap-1.5"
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
              className="w-[132px] sm:w-[210px]"
              menuWidthClassName="w-[min(calc(100vw-24px),360px)]"
              headerTitle="Modelos de Chat"
              headerSubtitle={`${models.filter((m) => m.availability === 'verified').length} verificados · ${models.length} no catálogo`}
              filterPills={[
                { id: 'all', label: 'Todos' },
                { id: 'verified', label: 'Verificados' },
                { id: 'fast', label: 'Rápido' },
                { id: 'reasoning', label: 'Raciocínio' },
                { id: 'code', label: 'Código' },
                { id: 'session', label: 'Sessão' },
                { id: 'favorites', label: 'Favoritos' },
              ]}
              activeFilter={modelFilter}
              onChangeFilter={setModelFilter}
              favoriteIds={favoriteModels}
              onToggleFavorite={handleToggleFavoriteModel}
              onRefresh={handleRefreshModels}
              refreshing={refreshingModels}
              options={models
                .filter((m) => {
                  if (m.id === selectedModel) return true;
                  if (modelFilter === 'verified') return m.availability === 'verified';
                  if (modelFilter === 'fast') return m.tier === 'fast';
                  if (modelFilter === 'reasoning') return m.supportsReasoning || m.tier === 'reasoning';
                  if (modelFilter === 'code') return m.tier === 'code';
                  if (modelFilter === 'session') return m.supportsSessionMemory || m.tier === 'session';
                  if (modelFilter === 'favorites') return favoriteModels.includes(m.id);
                  return true;
                })
                .map((m) => ({
                  value: m.id,
                  label: m.name,
                  badge: m.badge,
                  subtitle: m.providerLabel,
                  description: m.description,
                  availability: m.availability,
                  availabilityReason: m.availabilityReason,
                  entityKind: m.entityKind,
                  lastProbeLatencyMs: m.lastProbeLatencyMs,
                  tier: m.tier,
                  supportsVision: m.supportsVision,
                  supportsFileReading: m.supportsFileReading,
                  supportsReasoning: m.supportsReasoning,
                  supportsSessionMemory: m.supportsSessionMemory,
                }))}
            />

            {/* Independent Mode segmented toggle */}
            <div
              role="group"
              aria-label="Modo de resposta"
              className="loid-glass hidden items-center rounded-xl p-0.5 sm:flex"
            >
              {modes.map((m) => {
                const active = selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={m.description}
                    onClick={() => handleChangeMode(m.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                      active
                        ? 'loid-liquid-accent text-white'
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
              title={
                health?.totalCatalogEndpoints
                  ? `Central de APIs (${health.totalCatalogEndpoints})`
                  : 'Central de APIs'
              }
              className="loid-liquid-btn hidden h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#D8D8E0] hover:text-[#F3F2F4] md:inline-flex"
            >
              <Compass className="h-3.5 w-3.5 text-[#E05267]" />
              <span>APIs</span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceModeOpen(true)}
              aria-label="Abrir Modo de Voz"
              className="loid-liquid-accent hidden h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F3F2F4] md:inline-flex"
            >
              <Mic className="h-3.5 w-3.5 text-white" />
              <span>Voz</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              aria-label="Nova conversa"
              title="Nova conversa"
              className="loid-liquid-btn flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[#F3F2F4] focus-visible:outline-2 focus-visible:outline-[#C83249] sm:h-10 sm:px-3"
            >
              <Plus className="h-4 w-4 text-[#E05267]" />
              <span className="hidden xl:inline whitespace-nowrap">Nova conversa</span>
            </button>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {activeTab === 'projects' && (
            <motion.div
              key="tab-projects"
              initial={{ opacity: 0, x: tabDirection * 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
            >
              <Suspense fallback={<ObsidianTabFallback />}>
                <ProjectsView
                  projects={projects}
                  conversations={conversations}
                  knowledgeDocs={knowledgeDocs}
                  activeProjectId={activeProjectId}
                  onSaveProjects={handleSaveProjectsWithSync}
                  onSaveKnowledgeDocs={handleSaveKnowledgeDocsWithSync}
                  onSelectProject={setActiveProjectId}
                  onStartChatInProject={(projectId) => {
                    setActiveProjectId(projectId);
                    setActiveId(null);
                    navigateToTab('chat');
                  }}
                  onOpenConversation={(convId) => {
                    setActiveId(convId);
                    navigateToTab('chat');
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'terminal' && (
            <motion.div
              key="tab-terminal"
              initial={{ opacity: 0, x: tabDirection * 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
            >
              <Suspense fallback={<ObsidianTabFallback />}>
                <TerminalStudioView
                  files={workspaceFiles}
                  activeFileId={activeWorkspaceFileId}
                  onSelectFile={setActiveWorkspaceFileId}
                  onSaveFiles={setWorkspaceFiles}
                  onAskLoidToEdit={(file, instr) => {
                    navigateToTab('chat');
                    handleAskLoidToEdit(file, instr);
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'artifacts' && (
            <motion.div
              key="tab-artifacts"
              initial={{ opacity: 0, x: tabDirection * 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
            >
              <Suspense fallback={<ObsidianTabFallback />}>
                <ArtifactsView
                  artifacts={artifacts}
                  onOpenFile={(filename, language, code) => {
                    handleOpenFileInWorkspace(filename, language, code);
                    navigateToTab('terminal');
                  }}
                  onOpenImage={setLightboxImage}
                  onOpenConversation={(convId) => {
                    setActiveId(convId);
                    navigateToTab('chat');
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div
              key="tab-chat"
              initial={{ opacity: 0, x: tabDirection * 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
            >
              {!activeConversation || activeConversation.messages.length === 0 ? (
                <WelcomeScreen
                  userName={settings.userName}
                  activeProjectName={activeProject?.name}
                  totalCatalogEndpoints={health?.totalCatalogEndpoints}
                  activeConnectorsCount={activeConnectorsCount}
                  models={models}
                  selectedModelId={selectedModel}
                  onSelectModel={handleChangeModel}
                  onSelectPrompt={(prompt) => setInputValue(prompt)}
                  onSendDirectPrompt={(prompt) => handleSend(prompt)}
                  onOpenApiHub={() => setApiHubOpen(true)}
                  onOpenConnectors={() => setConnectorsModalOpen(true)}
                  onOpenVoiceMode={() => setVoiceModeOpen(true)}
                  onOpenTerminal={() => navigateToTab('terminal')}
                  onOpenSoraStudio={() => {
                    setSoraInitialPrompt('');
                    setSoraModalOpen(true);
                  }}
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
              )}
            </motion.div>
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
              onOpenTerminal={() => navigateToTab('terminal')}
              onOpenApiHub={() => setApiHubOpen(true)}
              onOpenConnectors={() => setConnectorsModalOpen(true)}
              onOpenSoraStudio={() => {
                setSoraInitialPrompt('');
                setSoraModalOpen(true);
              }}
              totalCatalogEndpoints={health?.totalCatalogEndpoints}
              activeConnectorsCount={activeConnectorsCount}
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
          <span
            aria-hidden="true"
            className="loid-dock-slider"
            style={{
              transform: `translateX(${Math.max(0, ['chat', 'projects', 'terminal', 'artifacts'].indexOf(activeTab)) * 100}%)`,
              opacity: ['chat', 'projects', 'terminal', 'artifacts'].includes(activeTab) ? 1 : 0,
            }}
          />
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
                onClick={() => navigateToTab(tab.id)}
                className={`relative z-10 flex min-h-[42px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 transition-colors ${
                  active ? 'text-[#F3F2F4]' : 'text-[#9693A0] hover:text-[#D8D8E0]'
                }`}
              >
                <Icon className={`relative z-10 h-4 w-4 ${active ? 'text-[#E05267]' : ''}`} />
                <span className="relative z-10 text-[11px] font-medium leading-none">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </main>

      <Suspense fallback={null}>
        {settingsOpen && (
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
            onProvidersChanged={() => {
              void handleReloadModelsFromVault();
            }}
            syncStatus={syncStatus}
            onForceCloudSync={() => {
              void handleForceCloudSync();
            }}
            onExportWorkspaceJson={handleExportWorkspaceJson}
            onImportWorkspaceJson={handleImportWorkspaceJson}
            authSession={authSession}
            onOpenAuth={() => {
              setSettingsOpen(false);
              handleOpenAuthModal();
            }}
            onSignOut={handleSignOut}
          />
        )}

        {apiHubOpen && (
          <ApiHubModal
            isOpen={apiHubOpen}
            onClose={() => setApiHubOpen(false)}
            onSendResultToChat={handleSendApiResultToChat}
            onOpenSoraStudio={(initial) => {
              setSoraInitialPrompt(initial || '');
              setSoraModalOpen(true);
            }}
          />
        )}

        {operationsHubOpen && (
          <OperationsHubModal
            isOpen={operationsHubOpen}
            initialTab={operationsHubTab}
            models={models}
            onObservabilityUpdate={setSystemHealthStatus}
            onClose={() => setOperationsHubOpen(false)}
          />
        )}

        {soraModalOpen && (
          <SoraStudioModal
            isOpen={soraModalOpen}
            initialPrompt={soraInitialPrompt}
            onClose={() => setSoraModalOpen(false)}
            onSendVideoToChat={handleSendApiResultToChat}
          />
        )}

        {fileWorkspaceOpen && (
          <FileWorkspaceModal
            isOpen={fileWorkspaceOpen}
            onClose={() => setFileWorkspaceOpen(false)}
            files={workspaceFiles}
            activeFileId={activeWorkspaceFileId}
            onSelectFile={setActiveWorkspaceFileId}
            onSaveFiles={setWorkspaceFiles}
            onAskLoidToEdit={handleAskLoidToEdit}
          />
        )}

        {voiceModeOpen && (
          <VoiceModeModal
            isOpen={voiceModeOpen}
            onClose={() => setVoiceModeOpen(false)}
            settings={settings}
            selectedModel={selectedModel}
            selectedMode={selectedMode}
            onAppendVoiceExchange={handleAppendVoiceExchange}
          />
        )}

        {lightboxImage && (
          <ImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
        )}

        {commandPaletteOpen && (
          <CommandPalette
            isOpen={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            models={models}
            selectedModelId={selectedModel}
            conversations={conversations}
            projects={projects}
            knowledgeDocs={knowledgeDocs}
            workspaceFiles={workspaceFiles}
            onSelectModel={handleChangeModel}
            onSelectConversation={(id) => {
              setActiveId(id);
              navigateToTab('chat');
            }}
            onSelectProject={(projectId) => {
              setActiveProjectId(projectId);
              navigateToTab('projects');
            }}
            onOpenWorkspaceFile={(fileId) => {
              setActiveWorkspaceFileId(fileId);
              navigateToTab('terminal');
            }}
            onNewChat={handleNewChat}
            onOpenStudios={() => navigateToTab('terminal')}
            onOpenOperationsHub={() => {
              setOperationsHubTab('observability');
              setOperationsHubOpen(true);
            }}
            onOpenApiHub={() => setApiHubOpen(true)}
            onOpenConnectors={() => setConnectorsModalOpen(true)}
            onOpenSoraStudio={() => {
              setSoraInitialPrompt('');
              setSoraModalOpen(true);
            }}
            totalCatalogEndpoints={health?.totalCatalogEndpoints}
            onOpenVoiceMode={() => setVoiceModeOpen(true)}
            onRunPrompt={(prompt) => handleSend(prompt)}
          />
        )}

        {connectorsModalOpen && (
          <ConnectorsModal
            isOpen={connectorsModalOpen}
            onClose={() => setConnectorsModalOpen(false)}
            connectors={connectors}
            onUpdateConnector={handleUpdateConnector}
            onSyncFromServer={mergeServerConnectorSnapshots}
            onSendSummaryToChat={(prompt) => {
              setInputValue(prompt);
              handleSend(prompt);
            }}
          />
        )}

        {authModalOpen && (
          <AuthGateModal
            isOpen={authModalOpen}
            canDismiss={Boolean(authSession)}
            currentSession={authSession}
            defaultName={settings.userName}
            onClose={() => {
              if (authSession) setAuthModalOpen(false);
            }}
            onAuthenticated={handleAuthenticated}
          />
        )}
      </Suspense>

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
    </MotionConfig>
  );
}
