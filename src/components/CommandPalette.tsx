import {
  Activity,
  BookOpen,
  Compass,
  Cpu,
  ExternalLink,
  FileCode2,
  Film,
  FolderKanban,
  Gamepad2,
  Globe,
  MessageSquare,
  Mic,
  PlugZap,
  Plus,
  Search,
  Sparkles,
  TerminalSquare,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Conversation,
  LoidModelOption,
  ProjectItem,
  ProjectKnowledgeDoc,
  WorkspaceFile,
} from '../types/chat';

interface PublishedSiteEntry {
  slug: string;
  title: string;
  updatedAt: number;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  models: LoidModelOption[];
  selectedModelId: string;
  conversations?: Conversation[];
  projects?: ProjectItem[];
  knowledgeDocs?: ProjectKnowledgeDoc[];
  workspaceFiles?: WorkspaceFile[];
  onSelectModel: (modelId: string) => void;
  onSelectConversation?: (id: string) => void;
  onSelectProject?: (projectId: string) => void;
  onOpenWorkspaceFile?: (fileId: string) => void;
  onNewChat: () => void;
  onOpenStudios: () => void;
  onOpenOperationsHub?: () => void;
  onOpenApiHub: () => void;
  onOpenConnectors?: () => void;
  onOpenSoraStudio?: () => void;
  totalCatalogEndpoints?: number;
  onOpenVoiceMode: () => void;
  onRunPrompt: (prompt: string) => void;
}

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: typeof Plus;
  onExecute: () => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  models,
  selectedModelId,
  conversations = [],
  projects = [],
  knowledgeDocs = [],
  workspaceFiles = [],
  onSelectModel,
  onSelectConversation,
  onSelectProject,
  onOpenWorkspaceFile,
  onNewChat,
  onOpenStudios,
  onOpenOperationsHub,
  onOpenApiHub,
  onOpenConnectors,
  onOpenSoraStudio,
  totalCatalogEndpoints,
  onOpenVoiceMode,
  onRunPrompt,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [publishedSites, setPublishedSites] = useState<PublishedSiteEntry[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    requestAnimationFrame(() => inputRef.current?.focus());

    let cancelled = false;
    fetch('/api/sites', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.sites)) {
          setPublishedSites(data.sites);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: 'new-chat',
        group: 'Ações Rápidas',
        label: 'Nova conversa',
        hint: 'Limpar contexto atual',
        icon: Plus,
        onExecute: () => {
          onNewChat();
          onClose();
        },
      },
      {
        id: 'create-site',
        group: 'Ações Rápidas',
        label: 'Criar Site Completo + Domínio /s/',
        hint: 'HTML responsivo com fotos reais das APIs',
        icon: Globe,
        onExecute: () => {
          onRunPrompt(
            'Crie um site completo e responsivo em HTML com tema moderno, animações suaves e fotos reais da minha área de atuação'
          );
          onClose();
        },
      },
      {
        id: 'create-game',
        group: 'Ações Rápidas',
        label: 'Game Forge 2D / 3D / Pixel Art',
        hint: 'Criar jogo jogável direto na tela',
        icon: Gamepad2,
        onExecute: () => {
          onRunPrompt(
            'Crie um jogo 2D de ação arcade com física suave, inimigos, partículas, placar e controles responsivos'
          );
          onClose();
        },
      },
      {
        id: 'search-movie',
        group: 'Ações Rápidas',
        label: 'Assistir Filme ou Série',
        hint: 'Streaming ao vivo pela API LOID',
        icon: Film,
        onExecute: () => {
          onRunPrompt('pesquisa o filme Avatar');
          onClose();
        },
      },
      {
        id: 'open-studios',
        group: 'Espaços',
        label: 'Abrir LOID Studios',
        hint: 'Gerador de sites, jogos, imagens API e editor',
        icon: TerminalSquare,
        onExecute: () => {
          onOpenStudios();
          onClose();
        },
      },
      ...(onOpenOperationsHub
        ? [
            {
              id: 'open-ops-hub',
              group: 'Espaços',
              label: 'Central Operacional V3',
              hint: 'Observabilidade, Eval Lab, Tarefas e Workflows',
              icon: Activity,
              onExecute: () => {
                onOpenOperationsHub();
                onClose();
              },
            },
          ]
        : []),
      ...(onOpenSoraStudio
        ? [
            {
              id: 'open-sora',
              group: 'Espaços',
              label: 'Sora AI · Gerador de Vídeos',
              hint: 'Criar vídeo MP4 apenas com um prompt',
              icon: Video,
              onExecute: () => {
                onOpenSoraStudio();
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'open-apis',
        group: 'Espaços',
        label: totalCatalogEndpoints ? `Central de APIs (${totalCatalogEndpoints})` : 'Central de APIs',
        hint: totalCatalogEndpoints
          ? `Modo simples e ${totalCatalogEndpoints} rotas integradas do LOID`
          : 'Modo simples e avançado de APIs do LOID',
        icon: Compass,
        onExecute: () => {
          onOpenApiHub();
          onClose();
        },
      },
      ...(onOpenConnectors
        ? [
            {
              id: 'open-connectors',
              group: 'Espaços',
              label: 'Conectores & Git (15 apps)',
              hint: 'Configurar e testar GitHub, WhatsApp, Email, Discord, Webhooks',
              icon: PlugZap,
              onExecute: () => {
                onOpenConnectors();
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'open-voice',
        group: 'Espaços',
        label: 'Iniciar Modo de Voz',
        hint: 'Conversa por voz em tempo real',
        icon: Mic,
        onExecute: () => {
          onOpenVoiceMode();
          onClose();
        },
      },
    ];

    if (onSelectConversation) {
      for (const conv of conversations.slice(0, 8)) {
        base.push({
          id: `conv-${conv.id}`,
          group: 'Conversas',
          label: conv.title,
          hint: `${conv.messages.length} mensagens · ${conv.model}`,
          icon: MessageSquare,
          onExecute: () => {
            onSelectConversation(conv.id);
            onClose();
          },
        });
      }
    }

    if (onSelectProject) {
      for (const proj of projects.slice(0, 6)) {
        base.push({
          id: `proj-${proj.id}`,
          group: 'Projetos',
          label: proj.name,
          hint: proj.description || 'Abrir e ativar projeto',
          icon: FolderKanban,
          onExecute: () => {
            onSelectProject(proj.id);
            onClose();
          },
        });
      }
      for (const doc of knowledgeDocs.slice(0, 8)) {
        base.push({
          id: `kdoc-${doc.id}`,
          group: 'Base de Conhecimento',
          label: doc.title,
          hint: `${doc.category} · ${doc.content.slice(0, 64)}`,
          icon: BookOpen,
          onExecute: () => {
            onSelectProject(doc.projectId);
            onClose();
          },
        });
      }
    }

    if (onOpenWorkspaceFile) {
      for (const file of workspaceFiles.slice(0, 8)) {
        base.push({
          id: `wfile-${file.id}`,
          group: 'Arquivos do Workspace',
          label: file.name,
          hint: `${file.language} · Editor LOID Studios`,
          icon: FileCode2,
          onExecute: () => {
            onOpenWorkspaceFile(file.id);
            onClose();
          },
        });
      }
    }

    for (const site of publishedSites.slice(0, 6)) {
      base.push({
        id: `site-${site.slug}`,
        group: 'Sites Publicados (/s/)',
        label: site.title || site.slug,
        hint: `/s/${site.slug}`,
        icon: ExternalLink,
        onExecute: () => {
          window.location.assign(`/s/${site.slug}`);
          onClose();
        },
      });
    }

    for (const model of models) {
      base.push({
        id: `model-${model.id}`,
        group: 'Trocar Modelo de IA',
        label: model.name,
        hint: model.id === selectedModelId ? 'Ativo agora' : model.providerLabel || 'LOID Core',
        icon: Cpu,
        onExecute: () => {
          onSelectModel(model.id);
          onClose();
        },
      });
    }

    return base;
  }, [
    conversations,
    knowledgeDocs,
    models,
    onClose,
    onNewChat,
    onOpenApiHub,
    onOpenConnectors,
    onOpenOperationsHub,
    onOpenSoraStudio,
    onOpenStudios,
    onOpenVoiceMode,
    onOpenWorkspaceFile,
    onRunPrompt,
    onSelectConversation,
    onSelectModel,
    onSelectProject,
    projects,
    publishedSites,
    selectedModelId,
    totalCatalogEndpoints,
    workspaceFiles,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].onExecute();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida e comandos LOID"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-3 pt-[8vh] backdrop-blur-md sm:p-6 sm:pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="loid-glass-elevated loid-animate-in w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#E05267]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Buscar comandos, modelos, criar sites ou abrir /s/..."
            className="h-9 flex-1 bg-transparent text-sm text-[#F3F2F4] placeholder:text-[#9693A0] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="grid h-8 w-8 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-[#9693A0] transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Sparkles className="mb-2 h-6 w-6 text-[#9693A0]" />
              <p className="text-xs text-[#9693A0]">Nenhum comando encontrado para "{query}"</p>
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                const showGroupHeader =
                  idx === 0 || filtered[idx - 1].group !== item.group;
                return (
                  <div key={item.id}>
                    {showGroupHeader && (
                      <p className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-[#9693A0] uppercase">
                        {item.group}
                      </p>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={item.onExecute}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'bg-[#C83249]/20 text-white'
                          : 'text-[#D8D8E0] hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${
                            active
                              ? 'border-[#C83249]/45 bg-[#C83249]/20 text-[#E05267]'
                              : 'border-white/[0.08] bg-white/[0.04] text-[#9693A0]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-[#F3F2F4]">
                            {item.label}
                          </span>
                          <span className="block truncate text-[11px] text-[#9693A0]">
                            {item.hint}
                          </span>
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
