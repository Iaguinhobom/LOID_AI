import {
  Compass,
  FileCode2,
  MessageSquare,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { Conversation } from '../types/chat';
import { filterConversations } from '../utils/chatLogic';
import { LoidLogo } from './LoidLogo';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  isOpenMobile: boolean;
  totalCatalogEndpoints?: number;
  workspaceFilesCount?: number;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onTogglePinConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onClearHistory: () => void;
  onOpenApiHub: () => void;
  onOpenFileWorkspace: () => void;
  onOpenSettings: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  isOpenMobile,
  totalCatalogEndpoints,
  workspaceFilesCount = 0,
  onCloseMobile,
  onNewChat,
  onSelectConversation,
  onTogglePinConversation,
  onDeleteConversation,
  onClearHistory,
  onOpenApiHub,
  onOpenFileWorkspace,
  onOpenSettings,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmingClear, setConfirmingClear] = useState(false);

  const visibleConversations = filterConversations(conversations, searchQuery);

  return (
    <>
      {isOpenMobile && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        aria-label="Navegação e histórico"
        className={`fixed inset-y-0 left-0 z-40 flex w-[276px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0a0a0f] p-4 transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-1 pb-5">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[#f04455]"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-[#f04455]/25 bg-[#09090d] shadow-[0_6px_18px_rgba(240,68,85,0.14)]">
              <LoidLogo size={28} />
            </span>
            <span className="text-lg font-bold tracking-[0.08em] text-white whitespace-nowrap">
              LOID <span className="text-[#f04455]">AI</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar barra lateral"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] text-[#9c98a6] hover:bg-white/[0.06] hover:text-white lg:hidden"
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
          className="flex h-11 w-full items-center justify-between rounded-xl border border-[#f04455]/35 bg-[#f04455]/[0.12] px-3.5 text-sm font-semibold text-[#ffe8ea] transition-colors hover:border-[#f04455]/60 hover:bg-[#f04455]/[0.18] focus-visible:outline-2 focus-visible:outline-[#f04455]"
        >
          <span className="flex items-center gap-2.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-[#ff6f7d]" />
            <span>Nova conversa</span>
          </span>
          <kbd className="rounded border border-[#f04455]/25 bg-black/25 px-1.5 py-0.5 text-[11px] text-[#e09ca3]">
            ⌘K
          </kbd>
        </button>

        <div className="mt-4">
          <label htmlFor="history-search" className="sr-only">
            Buscar conversas
          </label>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#7c7886]" />
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar conversas…"
              className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#08080b] pl-8.5 pr-3 text-xs text-[#eceaf0] placeholder:text-[#6f6b78] focus:border-[#f04455]/50 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-1 pb-2">
            <span className="text-xs font-medium text-[#8a8694]">
              Recentes <span className="tabular-nums text-[#6d6977]">· {conversations.length}</span>
            </span>

            {conversations.length > 0 && !confirmingClear && (
              <button
                type="button"
                onClick={() => setConfirmingClear(true)}
                aria-label="Limpar histórico"
                title="Limpar histórico"
                className="rounded-md p-1.5 text-[#7f7b89] transition-colors hover:bg-white/[0.06] hover:text-[#ff8591]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {confirmingClear && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#f04455]/30 bg-[#f04455]/10 px-2.5 py-2 text-xs">
              <span className="text-[#ffd3d7]">Apagar tudo?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmingClear(false);
                  }}
                  className="rounded bg-[#f04455] px-2 py-1 font-medium text-white hover:bg-[#ff5666]"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingClear(false)}
                  className="rounded bg-white/[0.08] px-2 py-1 text-[#d5d1dc] hover:bg-white/[0.14]"
                >
                  Não
                </button>
              </div>
            </div>
          )}

          <nav aria-label="Histórico de conversas" className="flex-1 space-y-1 overflow-y-auto pr-1">
            {visibleConversations.length === 0 ? (
              <p className="px-2 py-3 text-xs leading-relaxed text-[#726e7b]">
                {searchQuery.trim()
                  ? 'Nenhuma conversa encontrada para essa busca.'
                  : 'Suas conversas aparecerão aqui.'}
              </p>
            ) : (
              visibleConversations.map((conv) => {
                const isSelected = conv.id === activeId;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center gap-1 rounded-lg px-2 py-1 transition-colors ${
                      isSelected
                        ? 'bg-white/[0.09] text-white'
                        : 'text-[#a8a4b0] hover:bg-white/[0.045] hover:text-[#f2eff5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onCloseMobile();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#f04455]"
                    >
                      <MessageSquare
                        className={`h-3.5 w-3.5 shrink-0 ${
                          conv.pinned ? 'text-[#ff6d7b]' : 'text-[#7d7987]'
                        }`}
                      />
                      <span className="truncate">{conv.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePinConversation(conv.id)}
                      aria-label={conv.pinned ? `Desafixar ${conv.title}` : `Fixar ${conv.title}`}
                      title={conv.pinned ? 'Desafixar' : 'Fixar conversa'}
                      className={`rounded p-1 transition-opacity hover:bg-white/[0.08] ${
                        conv.pinned
                          ? 'text-[#ff6f7d] opacity-100'
                          : 'text-[#787482] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Excluir conversa ${conv.title}`}
                      className="rounded p-1 text-[#787482] opacity-70 transition-opacity hover:bg-white/[0.08] hover:text-[#ff8591] group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </nav>
        </div>

        <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-3">
          <button
            type="button"
            onClick={() => {
              onOpenFileWorkspace();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-left transition-colors hover:border-[#f04455]/35 hover:bg-white/[0.055] focus-visible:outline-2 focus-visible:outline-[#f04455]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-[#14141d] text-[#e5e1ee]">
                <FileCode2 className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[#f1eff5]">
                  Terminal &amp; Editor
                </span>
                <span className="block truncate text-[11px] tabular-nums text-[#837f8d]">
                  {workspaceFilesCount > 0 ? `${workspaceFilesCount} arquivo(s)` : 'Sandbox & arquivos'}
                </span>
              </span>
            </span>
            <kbd className="rounded border border-white/[0.1] bg-black/25 px-1.5 py-0.5 text-[10px] text-[#9b96a6]">
              ⌘E
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenApiHub();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-[#f04455]/25 bg-[#f04455]/[0.07] px-3 py-2 text-left transition-colors hover:border-[#f04455]/45 hover:bg-[#f04455]/[0.14] focus-visible:outline-2 focus-visible:outline-[#f04455]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#f04455]/30 bg-[#f04455]/15 text-[#ff7885]">
                <Compass className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[#ffe8ea]">
                  Central de APIs
                </span>
                <span className="block truncate text-[11px] tabular-nums text-[#bf8c93]">
                  {totalCatalogEndpoints ? `${totalCatalogEndpoints} rotas grátis` : '590+ rotas grátis'}
                </span>
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-left transition-colors hover:bg-white/[0.055] focus-visible:outline-2 focus-visible:outline-[#f04455]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-[#09090d]">
                <LoidLogo size={20} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[#f1eff5]">
                  Configurações
                </span>
                <span className="block truncate text-[11px] text-[#837f8d]">
                  Modelos, modo e voz
                </span>
              </span>
            </span>
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#888492]" />
          </button>
        </div>
      </aside>
    </>
  );
}
