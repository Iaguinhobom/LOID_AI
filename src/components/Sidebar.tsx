import {
  Activity,
  Compass,
  FileCode2,
  MessageSquare,
  Pin,
  PlugZap,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { Conversation, ObservabilitySubsystemStatus, SyncStateStatus } from '../types/chat';
import type { LoidAuthSession } from '../utils/authSession';
import { filterConversations } from '../utils/chatLogic';
import { LoidLogo } from './LoidLogo';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  isOpenMobile: boolean;
  totalCatalogEndpoints?: number;
  workspaceFilesCount?: number;
  activeConnectorsCount?: number;
  syncStatus?: SyncStateStatus;
  systemHealthStatus?: ObservabilitySubsystemStatus | null;
  authSession?: LoidAuthSession | null;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onTogglePinConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onClearHistory: () => void;
  onOpenApiHub: () => void;
  onOpenOperationsHub?: () => void;
  onOpenConnectors?: () => void;
  onOpenFileWorkspace: () => void;
  onOpenSettings: () => void;
  onOpenAuth?: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  isOpenMobile,
  totalCatalogEndpoints,
  workspaceFilesCount = 0,
  syncStatus: _syncStatus = 'local-only',
  systemHealthStatus = null,
  authSession,
  onCloseMobile,
  onNewChat,
  onSelectConversation,
  onTogglePinConversation,
  onDeleteConversation,
  onClearHistory,
  onOpenApiHub,
  onOpenOperationsHub,
  onOpenConnectors,
  onOpenFileWorkspace,
  onOpenSettings,
  onOpenAuth,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmingClear, setConfirmingClear] = useState(false);

  const visibleConversations = filterConversations(conversations, searchQuery);
  const pinnedConvs = visibleConversations.filter((c) => Boolean(c.pinned));
  const recentConvs = visibleConversations.filter((c) => !c.pinned);

  const renderConversationRow = (conv: Conversation) => {
    const isSelected = conv.id === activeId;
    return (
      <div
        key={conv.id}
        className={`group flex items-center gap-1 rounded-xl px-2 py-1 transition-colors ${
          isSelected
            ? 'bg-[#191923] text-[#F3F2F4]'
            : 'text-[#9693A0] hover:bg-[#191923]/55 hover:text-[#F3F2F4]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectConversation(conv.id);
            onCloseMobile();
          }}
          className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2 py-1 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#C83249]"
        >
          <MessageSquare
            className={`h-3.5 w-3.5 shrink-0 ${
              conv.pinned ? 'text-[#E05267]' : isSelected ? 'text-[#D8D8E0]' : 'text-[#9693A0]'
            }`}
          />
          <span className="truncate">{conv.title}</span>
        </button>

        {/* Visible on touchscreens (lg:hidden/opacity-75) and hover-revealed on desktop */}
        <button
          type="button"
          onClick={() => onTogglePinConversation(conv.id)}
          aria-label={conv.pinned ? `Desafixar ${conv.title}` : `Fixar ${conv.title}`}
          title={conv.pinned ? 'Desafixar' : 'Fixar conversa'}
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-opacity hover:bg-white/[0.08] ${
            conv.pinned
              ? 'text-[#E05267] opacity-100'
              : 'text-[#9693A0] opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <Pin className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onDeleteConversation(conv.id)}
          aria-label={`Excluir conversa ${conv.title}`}
          title="Excluir conversa"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#9693A0] opacity-75 transition-opacity hover:bg-white/[0.08] hover:text-[#E05267] lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  return (
    <>
      {isOpenMobile && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        aria-label="Navegação e histórico"
        className={`loid-glass loid-drawer fixed inset-y-0 left-0 z-40 flex w-[min(86vw,290px)] shrink-0 flex-col border-r border-white/[0.08] p-3 lg:p-4 transition-transform duration-300 ease-[cubic-bezier(0.32,1.25,0.6,1)] lg:static lg:w-[272px] lg:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-1 pb-4">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[#C83249]"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.1] bg-[#08080C]">
              <LoidLogo size={26} />
            </span>
            <span className="text-base font-bold tracking-[0.06em] text-[#F3F2F4] whitespace-nowrap">
              LOID <span className="text-[#C83249]">AI</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar barra lateral"
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] text-[#9693A0] hover:bg-[#191923] hover:text-[#F3F2F4] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="loid-liquid-accent flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-[#F3F2F4]"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Plus className="h-4 w-4" />
            <span>Nova conversa</span>
          </span>
          <kbd className="rounded border border-white/20 bg-black/25 px-1.5 py-0.5 text-[11px] text-white/90">
            ⌘K
          </kbd>
        </button>

        <div className="mt-3.5">
          <label htmlFor="history-search" className="sr-only">
            Buscar conversas
          </label>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#9693A0]" />
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no histórico…"
              className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#08080C] pl-9 pr-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-1 pb-2">
            <span className="text-xs font-medium text-[#9693A0]">
              Histórico <span className="tabular-nums">· {conversations.length}</span>
            </span>

            {conversations.length > 0 && !confirmingClear && (
              <button
                type="button"
                onClick={() => setConfirmingClear(true)}
                aria-label="Limpar histórico"
                title="Limpar histórico"
                className="grid h-8 w-8 place-items-center rounded-lg text-[#9693A0] transition-colors hover:bg-[#191923] hover:text-[#E05267]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {confirmingClear && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#C83249]/35 bg-[#C83249]/12 px-3 py-2 text-xs">
              <span className="text-[#F3F2F4]">Apagar tudo?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmingClear(false);
                  }}
                  className="rounded-lg bg-[#C83249] px-2.5 py-1 font-medium text-white hover:bg-[#D84158]"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingClear(false)}
                  className="rounded-lg bg-[#191923] px-2.5 py-1 text-[#D8D8E0] hover:bg-white/[0.1]"
                >
                  Não
                </button>
              </div>
            </div>
          )}

          <nav aria-label="Histórico de conversas" className="flex-1 space-y-3 overflow-y-auto pr-0.5">
            {visibleConversations.length === 0 ? (
              <p className="px-2 py-4 text-xs leading-relaxed text-[#9693A0]">
                {searchQuery.trim()
                  ? 'Nenhuma conversa encontrada para essa busca.'
                  : 'Suas conversas aparecerão aqui.'}
              </p>
            ) : (
              <>
                {pinnedConvs.length > 0 && (
                  <div className="space-y-0.5">
                    <p className="px-2 pb-1 text-[11px] font-medium text-[#E05267]">
                      Fixadas
                    </p>
                    {pinnedConvs.map(renderConversationRow)}
                  </div>
                )}

                {recentConvs.length > 0 && (
                  <div className="space-y-0.5">
                    {pinnedConvs.length > 0 && (
                      <p className="px-2 pb-1 text-[11px] font-medium text-[#9693A0]">
                        Recentes
                      </p>
                    )}
                    {recentConvs.map(renderConversationRow)}
                  </div>
                )}
              </>
            )}
          </nav>
        </div>

        <div className="loid-menu-list loid-safe-bottom mt-3 grid grid-cols-3 gap-1.5 border-t border-white/[0.08] pt-3 lg:flex lg:flex-col lg:space-y-1.5 lg:gap-0">
          {onOpenAuth && (
            <button
              type="button"
              onClick={() => {
                onOpenAuth();
                onCloseMobile();
              }}
              aria-label={authSession?.displayName ? `Conta: ${authSession.displayName}` : 'Entrar ou gerenciar conta'}
              className="loid-liquid-btn loid-sidebar-tile loid-tile-conta relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-[#C83249] lg:min-h-[42px] lg:w-full lg:flex-row lg:justify-between lg:rounded-xl lg:px-3 lg:py-2 lg:text-left"
            >
              <span className="flex min-w-0 flex-col items-center gap-1 lg:flex-row lg:gap-2.5">
                <UserCheck className="h-[18px] w-[18px] shrink-0 text-[#E05267] lg:h-4 lg:w-4" />
                <span className="min-w-0">
                  <span className="block whitespace-nowrap text-[10px] font-semibold tracking-[-0.02em] text-[#F3F2F4] lg:hidden">
                    Conta
                  </span>
                  <span className="hidden truncate text-xs font-semibold text-[#F3F2F4] lg:block">
                    {authSession?.displayName || 'Entrar / Conta'}
                  </span>
                  <span className="hidden truncate text-[10px] text-[#9693A0] lg:block">
                    {authSession
                      ? `${
                          authSession.method === 'google'
                            ? 'Google'
                            : authSession.method === 'email'
                              ? 'E-mail'
                              : authSession.method === 'phone'
                                ? 'Telefone'
                                : 'Convidado'
                        } · ${authSession.identifier}`
                      : 'Google, E-mail, Telefone ou Convidado'}
                  </span>
                </span>
              </span>
              <span className="hidden shrink-0 rounded-lg border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-medium text-[#D8D8E0] lg:inline-block">
                {authSession ? 'Trocar' : 'Entrar'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenFileWorkspace();
              onCloseMobile();
            }}
            aria-label="Abrir LOID Studios"
            className="loid-liquid-btn loid-sidebar-tile loid-tile-studios relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-[#C83249] lg:min-h-[44px] lg:w-full lg:flex-row lg:justify-between lg:rounded-xl lg:px-3 lg:py-2 lg:text-left"
          >
            <span className="flex min-w-0 flex-col items-center gap-1 lg:flex-row lg:gap-2.5">
              <FileCode2 className="h-[18px] w-[18px] shrink-0 text-[#A78BFA] lg:h-4 lg:w-4" />
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[10px] font-semibold tracking-[-0.02em] text-[#F3F2F4] lg:hidden">
                  Studios
                </span>
                <span className="hidden truncate text-xs font-semibold text-[#F3F2F4] lg:block">
                  LOID Studios
                </span>
                <span className="hidden truncate text-[11px] tabular-nums text-[#9693A0] lg:block">
                  {workspaceFilesCount > 0 ? `${workspaceFilesCount} arquivo(s)` : 'Sites, Jogos & Código'}
                </span>
              </span>
            </span>
            <kbd className="hidden rounded border border-white/[0.12] bg-black/35 px-1.5 py-0.5 text-[10px] text-[#9693A0] lg:inline-block">
              ⌘E
            </kbd>
          </button>

          {onOpenConnectors && (
            <button
              type="button"
              onClick={() => {
                onOpenConnectors();
                onCloseMobile();
              }}
              aria-label="Abrir Conectores e Git (15 apps)"
              className="loid-liquid-btn loid-sidebar-tile loid-tile-conectores relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-[#C83249] lg:min-h-[44px] lg:w-full lg:flex-row lg:justify-between lg:rounded-xl lg:px-3 lg:py-2 lg:text-left"
            >
              <span className="absolute right-1.5 top-1.5 rounded-full bg-[#C83249] px-1.5 py-0.2 text-[9px] font-bold leading-tight text-white tabular-nums lg:hidden">
                15
              </span>
              <span className="flex min-w-0 flex-col items-center gap-1 lg:flex-row lg:gap-2.5">
                <PlugZap className="h-[18px] w-[18px] shrink-0 text-[#38BDF8] lg:h-4 lg:w-4" />
                <span className="min-w-0">
                  <span className="block whitespace-nowrap text-[10px] font-semibold tracking-[-0.02em] text-[#F3F2F4] lg:hidden">
                    Conectores
                  </span>
                  <span className="hidden truncate text-xs font-semibold text-[#F3F2F4] lg:block">
                    Conectores & Git
                  </span>
                  <span className="hidden truncate text-[11px] text-[#9693A0] lg:block">
                    15 apps & webhooks
                  </span>
                </span>
              </span>
              <span className="hidden rounded border border-[#C83249]/30 bg-[#C83249]/15 px-1.5 py-0.5 text-[10px] font-mono text-[#E05267] lg:inline-block">
                15
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenApiHub();
              onCloseMobile();
            }}
            aria-label="Abrir Central de APIs"
            className="loid-liquid-btn loid-sidebar-tile loid-tile-apis relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-[#C83249] lg:min-h-[44px] lg:w-full lg:flex-row lg:justify-between lg:rounded-xl lg:px-3 lg:py-2 lg:text-left"
          >
            <span className="flex min-w-0 flex-col items-center gap-1 lg:flex-row lg:gap-2.5">
              <Compass className="h-[18px] w-[18px] shrink-0 text-[#F59E0B] lg:h-4 lg:w-4" />
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[10px] font-semibold tracking-[-0.02em] text-[#F3F2F4] lg:hidden">
                  APIs
                </span>
                <span className="hidden truncate text-xs font-semibold text-[#F3F2F4] lg:block">
                  Central de APIs
                </span>
                <span className="hidden truncate text-[11px] tabular-nums text-[#9693A0] lg:block">
                  {totalCatalogEndpoints ? `${totalCatalogEndpoints} rotas integradas` : 'Modo simples + catálogo completo'}
                </span>
              </span>
            </span>
          </button>

          {onOpenOperationsHub && (
            <button
              type="button"
              onClick={() => {
                onOpenOperationsHub();
                onCloseMobile();
              }}
              aria-label="Abrir Central Operacional V3"
              className="loid-liquid-btn loid-sidebar-tile loid-tile-operacao relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-[#C83249] lg:min-h-[44px] lg:w-full lg:flex-row lg:justify-between lg:rounded-xl lg:px-3 lg:py-2 lg:text-left"
            >
              <span
                aria-hidden="true"
                className={`absolute right-2 top-2 h-2 w-2 rounded-full lg:hidden ${
                  systemHealthStatus === 'operational'
                    ? 'bg-emerald-400'
                    : systemHealthStatus === 'degraded'
                      ? 'bg-amber-400'
                      : systemHealthStatus === 'unavailable'
                        ? 'bg-[#E05267]'
                        : 'bg-white/25'
                }`}
              />
              <span className="flex min-w-0 flex-col items-center gap-1 lg:flex-row lg:gap-2.5">
                <Activity className="h-[18px] w-[18px] shrink-0 text-[#E05267] lg:h-4 lg:w-4" />
                <span className="min-w-0">
                  <span className="block whitespace-nowrap text-[10px] font-semibold tracking-[-0.02em] text-[#F3F2F4] lg:hidden">
                    Operação
                  </span>
                  <span className="hidden truncate text-xs font-semibold text-[#F3F2F4] lg:block">
                    Central Operacional V3
                  </span>
                  <span className="hidden truncate text-[11px] text-[#9693A0] lg:block">
                    Saúde, Eval, Tarefas &amp; Workflows
                  </span>
                </span>
              </span>
              <span
                title={
                  systemHealthStatus === 'operational'
                    ? 'Saúde do sistema: Operacional'
                    : systemHealthStatus === 'degraded'
                      ? 'Saúde do sistema: Degradado'
                      : systemHealthStatus === 'unavailable'
                        ? 'Saúde do sistema: Indisponível'
                        : 'Saúde do sistema: Não verificada'
                }
                className={`hidden h-2 w-2 shrink-0 rounded-full lg:inline-block ${
                  systemHealthStatus === 'operational'
                    ? 'bg-emerald-400'
                    : systemHealthStatus === 'degraded'
                      ? 'bg-amber-400'
                      : systemHealthStatus === 'unavailable'
                        ? 'bg-[#E05267]'
                        : 'bg-white/25'
                }`}
              />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            aria-label="Abrir Configurações"
            className="loid-liquid-btn loid-sidebar-tile loid-tile-ajustes relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-[#C83249] lg:min-h-[44px] lg:w-full lg:flex-row lg:justify-between lg:rounded-xl lg:px-3 lg:py-2 lg:text-left"
          >
            <span className="flex min-w-0 flex-col items-center gap-1 lg:flex-row lg:gap-2.5">
              <SlidersHorizontal className="h-[18px] w-[18px] shrink-0 text-[#A78BFA] lg:hidden" />
              <LoidLogo size={20} className="hidden shrink-0 lg:block" />
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[10px] font-semibold tracking-[-0.02em] text-[#F3F2F4] lg:hidden">
                  Ajustes
                </span>
                <span className="hidden truncate text-xs font-semibold text-[#F3F2F4] lg:block">
                  Configurações
                </span>
                <span className="hidden truncate text-[11px] text-[#9693A0] lg:block">
                  Modelos, modo e voz
                </span>
              </span>
            </span>
            <SlidersHorizontal className="hidden h-4 w-4 shrink-0 text-[#9693A0] lg:inline-block" />
          </button>
        </div>
      </aside>
    </>
  );
}
