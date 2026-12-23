import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  PlugZap,
  Power,
  RefreshCw,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Unplug,
  Webhook,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildMailtoQuickUrl,
  buildSafeConnectorsPromptContext,
  buildWhatsAppQuickUrl,
  CONNECTOR_CATALOG,
  CONNECTOR_CATEGORIES,
  validateConnectorFields,
  type ConnectorAuthStatus,
  type ConnectorCategory,
  type ConnectorConnectionState,
  type ConnectorDefinition,
  type ConnectorId,
} from '../utils/connectors';

interface ConnectorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  connectors: Record<ConnectorId, ConnectorConnectionState>;
  onUpdateConnector: (id: ConnectorId, next: Partial<ConnectorConnectionState>) => void;
  onSyncFromServer?: (serverMap: Record<string, Partial<ConnectorConnectionState>>) => void;
  onSendSummaryToChat?: (summaryPrompt: string) => void;
}

const CONNECTOR_ICONS: Record<ConnectorId, typeof PlugZap> = {
  github: FolderGit2,
  gitlab: GitBranch,
  gitea: GitBranch,
  whatsapp: MessageCircle,
  email: Mail,
  discord: MessageSquare,
  telegram: Send,
  slack: MessageSquare,
  'google-drive': Layers,
  notion: Layers,
  trello: Layers,
  cloudflare: Cloud,
  'vercel-netlify': Rocket,
  firebase: ShieldCheck,
  'http-webhook': Webhook,
};

function getAuthBadgeMeta(status: ConnectorAuthStatus | undefined, enabled: boolean | undefined) {
  if (status === 'verified') {
    return {
      label: enabled === false ? 'Pausado' : 'Verificado',
      cls: enabled === false ? 'bg-white/10 text-[#9693A0]' : 'bg-emerald-500/15 text-emerald-300',
    };
  }
  if (status === 'configured_untested') {
    return {
      label: enabled === false ? 'Pausado' : 'Configurado',
      cls: enabled === false ? 'bg-white/10 text-[#9693A0]' : 'bg-amber-500/15 text-amber-200',
    };
  }
  if (status === 'pending') {
    return { label: 'Conectando…', cls: 'bg-sky-500/15 text-sky-200' };
  }
  if (status === 'error') {
    return { label: 'Erro', cls: 'bg-[#C83249]/20 text-[#F8B4BF]' };
  }
  return null;
}

export function ConnectorsModal({
  isOpen,
  onClose,
  connectors,
  onUpdateConnector,
  onSyncFromServer,
  onSendSummaryToChat,
}: ConnectorsModalProps) {
  const [category, setCategory] = useState<'all' | ConnectorCategory>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<ConnectorId>('github');
  const [draftFields, setDraftFields] = useState<Record<string, Record<string, string>>>({});
  const [quickMessage, setQuickMessage] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<ConnectorId | null>(null);
  const [oauthBusyId, setOauthBusyId] = useState<ConnectorId | null>(null);
  const [pendingConfirmSend, setPendingConfirmSend] = useState<ConnectorId | null>(null);
  const [oauthSetupHint, setOauthSetupHint] = useState<
    Record<string, { message: string; callbackUrl?: string; requiredEnvVars?: string[] }>
  >({});
  const [feedback, setFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopOAuthPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const syncVaultStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/connectors/status', { credentials: 'include' });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        connectors?: Record<string, Partial<ConnectorConnectionState>>;
      } | null;
      if (res.ok && data?.ok && data.connectors && onSyncFromServer) {
        onSyncFromServer(data.connectors);
      }
    } catch {
      // keep local non-secret state
    }
  }, [onSyncFromServer]);

  useEffect(() => {
    if (isOpen) {
      syncVaultStatus();
    } else {
      stopOAuthPolling();
    }
  }, [isOpen, syncVaultStatus, stopOAuthPolling]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      const msg = event.data as { type?: string; connectorId?: string; error?: string } | null;
      if (!msg?.type) return;

      if (msg.type === 'OAUTH_AUTH_SUCCESS') {
        stopOAuthPolling();
        popupRef.current = null;
        const targetId = (msg.connectorId as ConnectorId) || oauthBusyId;
        setOauthBusyId(null);
        if (targetId) {
          setFeedback((prev) => ({
            ...prev,
            [targetId]: { ok: true, text: 'Autenticado via OAuth com sucesso no servidor!' },
          }));
        }
        syncVaultStatus();
      } else if (msg.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        popupRef.current = null;
        const targetId = (msg.connectorId as ConnectorId) || oauthBusyId;
        setOauthBusyId(null);
        if (targetId) {
          setFeedback((prev) => ({
            ...prev,
            [targetId]: { ok: false, text: msg.error || 'Falha na autenticação OAuth.' },
          }));
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopOAuthPolling();
    };
  }, [oauthBusyId, stopOAuthPolling, syncVaultStatus]);

  const visibleConnectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CONNECTOR_CATALOG.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.shortDesc.toLowerCase().includes(q) ||
        c.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const activeCount = useMemo(
    () => Object.values(connectors).filter((st) => st.connected && st.enabled !== false).length,
    [connectors]
  );

  if (!isOpen) return null;

  const getFieldsFor = (def: ConnectorDefinition): Record<string, string> => {
    return {
      ...(connectors[def.id]?.fields || {}),
      ...(draftFields[def.id] || {}),
    };
  };

  const setFieldVal = (id: ConnectorId, key: string, val: string) => {
    setDraftFields((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {}),
        [key]: val,
      },
    }));
  };

  const clearTransientSecretsFromDraft = (def: ConnectorDefinition) => {
    setDraftFields((prev) => {
      const cur = prev[def.id];
      if (!cur) return prev;
      const nextForId: Record<string, string> = {};
      for (const field of def.fields) {
        if (field.secret || field.type === 'password') continue;
        if (cur[field.key] !== undefined) nextForId[field.key] = cur[field.key];
      }
      return { ...prev, [def.id]: nextForId };
    });
  };

  const handleStartOAuth = async (def: ConnectorDefinition) => {
    setOauthBusyId(def.id);
    setOauthSetupHint((prev) => {
      const copy = { ...prev };
      delete copy[def.id];
      return copy;
    });
    try {
      const res = await fetch(`/api/connectors/oauth/${encodeURIComponent(def.id)}/url`, {
        credentials: 'include',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        oauthConfigured?: boolean;
        url?: string;
        callbackUrl?: string;
        requiredEnvVars?: string[];
        message?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.url) {
        setOauthBusyId(null);
        setOauthSetupHint((prev) => ({
          ...prev,
          [def.id]: {
            message:
              data?.message ||
              `OAuth de ${def.name} precisa de credenciais do app configuradas no servidor.`,
            callbackUrl: data?.callbackUrl || `${window.location.origin}/auth/callback`,
            requiredEnvVars: data?.requiredEnvVars,
          },
        }));
        return;
      }

      const w = 540;
      const h = 680;
      const left = Math.max(0, window.screenX + Math.round((window.outerWidth - w) / 2));
      const top = Math.max(0, window.screenY + Math.round((window.outerHeight - h) / 2));
      const popup = window.open(
        data.url,
        `loid_oauth_${def.id}`,
        `width=${w},height=${h},left=${left},top=${top},popup=yes`
      );
      if (!popup) {
        setOauthBusyId(null);
        setFeedback((prev) => ({
          ...prev,
          [def.id]: { ok: false, text: 'Pop-up bloqueado pelo navegador. Permita pop-ups para autenticar.' },
        }));
        return;
      }
      popupRef.current = popup;
      onUpdateConnector(def.id, { authStatus: 'pending', lastStatusText: 'Aguardando conclusão no pop-up OAuth…' });
      stopOAuthPolling();
      pollTimerRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          stopOAuthPolling();
          popupRef.current = null;
          setOauthBusyId(null);
          syncVaultStatus();
        }
      }, 500);
    } catch {
      setOauthBusyId(null);
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: false, text: 'Falha ao iniciar fluxo OAuth.' },
      }));
    }
  };

  const handleSaveAndTest = async (
    def: ConnectorDefinition,
    mode: 'test' | 'send' = 'test',
    confirmed = false
  ) => {
    const curState = connectors[def.id];
    const fields = getFieldsFor(def);
    const validation = validateConnectorFields(
      def,
      fields,
      curState?.secretConfiguredKeys || [],
      Boolean(curState?.oauthConnected)
    );
    if (!validation.ok) {
      setFeedback((prev) => ({ ...prev, [def.id]: { ok: false, text: validation.error } }));
      return;
    }

    if (mode === 'send' && def.confirmBeforeSend && !confirmed) {
      const needsServerConfirm =
        def.id !== 'whatsapp' && !(def.id === 'email' && !fields.webhookUrl && !curState?.secretConfiguredKeys?.includes('webhookUrl'));
      if (needsServerConfirm) {
        setPendingConfirmSend(def.id);
        return;
      }
    }
    setPendingConfirmSend(null);

    if (def.id === 'whatsapp' && mode === 'send' && !fields.webhookUrl && !curState?.secretConfiguredKeys?.includes('webhookUrl')) {
      const msg = quickMessage[def.id] || fields.defaultMessage || 'Olá! Mensagem enviada pelo LOID AI.';
      const waUrl = buildWhatsAppQuickUrl(fields.phone || '', msg);
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: true, text: `Atalho wa.me aberto para +${(fields.phone || '').replace(/\D+/g, '')}.` },
      }));
    }

    if (def.id === 'email' && mode === 'send' && !fields.webhookUrl && !curState?.secretConfiguredKeys?.includes('webhookUrl')) {
      const msg = quickMessage[def.id] || 'Olá! Mensagem preparada pelo LOID AI.';
      const mailUrl = buildMailtoQuickUrl(fields.to || '', fields.subject || 'Contato LOID AI', msg);
      window.open(mailUrl, '_blank', 'noopener,noreferrer');
      onUpdateConnector(def.id, {
        connected: true,
        enabled: true,
        authStatus: 'configured_untested',
        fields,
        lastTestedAt: Date.now(),
        lastStatusText: `Atalho mailto: pronto para ${fields.to}`,
      });
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: true, text: `Cliente de e-mail local aberto para ${fields.to}.` },
      }));
      return;
    }

    setBusyId(def.id);
    try {
      const res = await fetch('/api/connectors/execute', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectorId: def.id,
          action: mode,
          fields,
          message: quickMessage[def.id] || fields.defaultMessage || undefined,
          confirmed,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        authStatus?: ConnectorAuthStatus;
        requiresConfirmation?: boolean;
        message?: string;
        connector?: Partial<ConnectorConnectionState>;
      } | null;

      if (data?.requiresConfirmation) {
        setPendingConfirmSend(def.id);
        setFeedback((prev) => ({
          ...prev,
          [def.id]: { ok: false, text: data.message || 'Confirme antes de executar esta ação.' },
        }));
        return;
      }

      const ok = Boolean(res.ok && data?.ok);
      const statusMsg =
        data?.message || (ok ? `${def.name} conectado com sucesso.` : 'Não foi possível validar agora.');

      // Clear sensitive inputs out of browser memory after vault storage
      clearTransientSecretsFromDraft(def);

      if (data?.connector) {
        onUpdateConnector(def.id, data.connector);
      } else {
        onUpdateConnector(def.id, {
          connected: ok,
          enabled: ok,
          authStatus: data?.authStatus || (ok ? 'configured_untested' : 'error'),
          fields,
          lastTestedAt: Date.now(),
          lastStatusText: statusMsg,
        });
      }

      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok, text: statusMsg },
      }));
    } catch {
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: false, text: 'Erro de rede ao validar conector no servidor.' },
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEnabled = async (id: ConnectorId) => {
    const cur = connectors[id];
    const nextEnabled = !cur.enabled;
    onUpdateConnector(id, { enabled: nextEnabled });
    await fetch('/api/connectors/credentials', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ connectorId: id, enabled: nextEnabled }),
    }).catch(() => null);
  };

  const handleDisconnect = async (id: ConnectorId) => {
    await fetch(`/api/connectors/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    }).catch(() => null);
    setDraftFields((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    onUpdateConnector(id, {
      connected: false,
      enabled: false,
      authStatus: 'disconnected',
      secretConfiguredKeys: [],
      oauthConnected: false,
      accountInfo: undefined,
      discoveredResources: [],
      lastStatusText: 'Desconectado',
    });
    setFeedback((prev) => ({
      ...prev,
      [id]: { ok: true, text: 'Credenciais removidas do cofre do servidor.' },
    }));
  };

  const handlePickDiscoveredResource = (def: ConnectorDefinition, resItem: { id: string; name: string; url?: string }) => {
    if (def.id === 'github' || def.id === 'gitea') {
      setFieldVal(def.id, 'repo', resItem.id);
    } else if (def.id === 'gitlab') {
      setFieldVal(def.id, 'project', resItem.id);
    } else if (def.id === 'notion') {
      setFieldVal(def.id, 'pageOrDbId', resItem.id);
    } else if (def.id === 'google-drive') {
      setFieldVal(def.id, 'folderUrl', resItem.url || resItem.id);
      setFieldVal(def.id, 'label', resItem.name);
    } else if (def.id === 'vercel-netlify') {
      setFieldVal(def.id, 'projectName', resItem.name);
    } else if (def.id === 'trello') {
      setFieldVal(def.id, 'boardName', resItem.name);
    }
    setFeedback((prev) => ({
      ...prev,
      [def.id]: { ok: true, text: `Selecionado: ${resItem.name}` },
    }));
  };

  const handleSendContextToChat = () => {
    const safeContext = buildSafeConnectorsPromptContext(connectors);
    if (!safeContext || !onSendSummaryToChat) return;
    onSendSummaryToChat(
      `Use estes conectores que configurei no LOID para me ajudar agora:\n\n${safeContext}`
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connectors-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-2 sm:p-4"
    >
      <div className="loid-glass-menu loid-animate-in flex h-[min(94dvh,760px)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-[#C83249]/35 bg-[#C83249]/15 text-[#E05267]">
              <PlugZap className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="connectors-modal-title" className="truncate text-base font-bold text-[#F3F2F4]">
                Conectores (15 apps)
              </h2>
              <p className="truncate text-xs text-[#9693A0]">
                {activeCount} de {CONNECTOR_CATALOG.length} ativos · OAuth + Cofre seguro no servidor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar conectores"
            className="loid-liquid-btn grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#D8D8E0] hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Search & Categories */}
        <div className="space-y-2.5 border-b border-white/[0.08] px-4 py-3 sm:px-5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#9693A0]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conector (GitHub, Drive, Discord, Slack, Trello…)"
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] pl-9 pr-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pb-0.5">
            {CONNECTOR_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[34px] rounded-xl px-2.5 text-[11px] font-medium transition-colors sm:min-h-[38px] sm:px-3 sm:text-xs ${
                    active
                      ? 'loid-liquid-accent text-white'
                      : 'loid-liquid-btn text-[#D8D8E0] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Connectors List */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5 pb-6 sm:px-5">
          {visibleConnectors.length === 0 ? (
            <div className="loid-glass-card rounded-2xl px-4 py-10 text-center">
              <Globe className="mx-auto mb-2 h-6 w-6 text-[#9693A0]" />
              <p className="text-xs text-[#9693A0]">Nenhum conector encontrado para &ldquo;{search}&rdquo;.</p>
            </div>
          ) : (
            visibleConnectors.map((def) => {
              const Icon = CONNECTOR_ICONS[def.id] || PlugZap;
              const st = connectors[def.id];
              const isExpanded = expandedId === def.id;
              const fields = getFieldsFor(def);
              const fb = feedback[def.id];
              const oauthHint = oauthSetupHint[def.id];
              const isBusy = busyId === def.id;
              const isOAuthBusy = oauthBusyId === def.id;
              const badge = getAuthBadgeMeta(st?.authStatus, st?.enabled);
              const secretKeys = st?.secretConfiguredKeys || [];

              return (
                <div
                  key={def.id}
                  className={`loid-glass-card overflow-hidden rounded-2xl transition-colors ${
                    st?.authStatus === 'verified' && st?.enabled !== false ? 'border-emerald-400/35' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5 px-3.5 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(def.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
                          st?.authStatus === 'verified' && st?.enabled !== false
                            ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-white/[0.1] bg-[#161622] text-[#E05267]'
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[#F3F2F4]">
                            {def.name}
                          </span>
                          {badge && (
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                            >
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {badge.label}
                            </span>
                          )}
                          {st?.oauthConnected && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                              OAuth
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#9693A0]">
                          {st?.accountInfo?.username
                            ? `@${st.accountInfo.username} · `
                            : st?.accountInfo?.name
                              ? `${st.accountInfo.name} · `
                              : ''}
                          {st?.lastStatusText || def.shortDesc}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {st?.connected && (
                        <button
                          type="button"
                          onClick={() => handleToggleEnabled(def.id)}
                          aria-label={st.enabled ? `Pausar ${def.name}` : `Ativar ${def.name}`}
                          className={`grid h-10 w-10 place-items-center rounded-xl border transition-colors ${
                            st.enabled
                              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                              : 'border-white/[0.1] bg-[#14141E] text-[#9693A0]'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(def.id)}
                        className="loid-liquid-btn min-h-[40px] rounded-xl px-3 text-xs font-medium text-[#F3F2F4]"
                      >
                        {isExpanded ? 'Aberto' : st?.connected ? 'Editar' : 'Conectar'}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-white/[0.08] bg-[#0B0B11]/90 px-3.5 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs leading-relaxed text-[#9693A0]">{def.shortDesc}</p>
                        {def.oauthSupported && (
                          <button
                            type="button"
                            disabled={isOAuthBusy}
                            onClick={() => handleStartOAuth(def)}
                            className="loid-liquid-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border-[#C83249]/35 px-3 text-xs font-semibold text-[#F3F2F4] hover:border-[#C83249]"
                          >
                            {isOAuthBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E05267]" />
                            ) : (
                              <KeyRound className="h-3.5 w-3.5 text-[#E05267]" />
                            )}
                            <span>{st?.oauthConnected ? 'Reconectar OAuth' : 'Conectar com OAuth'}</span>
                          </button>
                        )}
                      </div>

                      {oauthHint && (
                        <div className="space-y-1 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2.5 text-[11px] text-amber-100">
                          <div className="font-semibold text-amber-200">Configuração OAuth pendente neste servidor</div>
                          <p className="leading-relaxed text-amber-100/90">{oauthHint.message}</p>
                          {oauthHint.callbackUrl && (
                            <p className="font-mono text-[10px] text-amber-200/90">
                              Redirect URI: {oauthHint.callbackUrl}
                            </p>
                          )}
                        </div>
                      )}

                      {st?.discoveredResources && st.discoveredResources.length > 0 && (
                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5">
                          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#D8D8E0]">
                            <span>Recursos descobertos via API ({st.discoveredResources.length})</span>
                            <button
                              type="button"
                              onClick={syncVaultStatus}
                              className="inline-flex items-center gap-1 text-[10px] text-[#9693A0] hover:text-white"
                            >
                              <RefreshCw className="h-3 w-3" /> Atualizar
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {st.discoveredResources.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => handlePickDiscoveredResource(def, r)}
                                className="rounded-lg border border-white/[0.1] bg-[#14141E] px-2.5 py-1 text-[11px] text-[#D8D8E0] hover:border-[#C83249]/50 hover:text-white"
                              >
                                {r.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {def.fields.map((field) => {
                          const inputId = `conn-${def.id}-${field.key}`;
                          const hasServerSecret = Boolean(field.secret && secretKeys.includes(field.key));
                          const fullSpan =
                            def.fields.length === 1 || field.key === 'webhookUrl' || field.key === 'url' || field.key === 'hookUrl';

                          return (
                            <div key={field.key} className={fullSpan ? 'sm:col-span-2' : ''}>
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <label htmlFor={inputId} className="block text-[11px] font-medium text-[#D8D8E0]">
                                  {field.label}
                                  {field.required && <span className="ml-1 text-[#E05267]">*</span>}
                                </label>
                                {hasServerSecret && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                                    <Lock className="h-2.5 w-2.5" /> No cofre do servidor
                                  </span>
                                )}
                              </div>

                              {field.type === 'select' && field.options ? (
                                <select
                                  id={inputId}
                                  value={fields[field.key] ?? field.options[0]?.value ?? ''}
                                  onChange={(e) => setFieldVal(def.id, field.key, e.target.value)}
                                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#07070B] px-3 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
                                >
                                  {field.options.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  id={inputId}
                                  type={field.type || 'text'}
                                  value={fields[field.key] ?? ''}
                                  onChange={(e) => setFieldVal(def.id, field.key, e.target.value)}
                                  placeholder={
                                    hasServerSecret
                                      ? '•••••••• (salvo no servidor — digite apenas para substituir)'
                                      : field.placeholder
                                  }
                                  autoComplete="off"
                                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#07070B] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/60 focus:border-[#C83249] focus:outline-none"
                                />
                              )}

                              {field.help && <p className="mt-1 text-[10px] text-[#9693A0]">{field.help}</p>}
                            </div>
                          );
                        })}
                      </div>

                      {def.supportsQuickSend && (
                        <div>
                          <label htmlFor={`conn-msg-${def.id}`} className="mb-1 block text-[11px] font-medium text-[#D8D8E0]">
                            Mensagem / Payload de envio rápido (opcional)
                          </label>
                          <input
                            id={`conn-msg-${def.id}`}
                            type="text"
                            value={quickMessage[def.id] ?? ''}
                            onChange={(e) => setQuickMessage((prev) => ({ ...prev, [def.id]: e.target.value }))}
                            placeholder="Ex.: Deploy do LOID AI concluído!"
                            className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#07070B] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/60 focus:border-[#C83249] focus:outline-none"
                          />
                        </div>
                      )}

                      {pendingConfirmSend === def.id && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C83249]/45 bg-[#C83249]/15 px-3 py-2.5 text-xs text-[#FDE2E7]">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-[#E05267]" />
                            Confirma executar envio/ação real em <strong>{def.name}</strong>?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveAndTest(def, 'send', true)}
                              className="loid-liquid-accent min-h-[36px] rounded-xl px-3 text-xs font-semibold text-white"
                            >
                              Confirmar envio
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingConfirmSend(null)}
                              className="loid-liquid-btn min-h-[36px] rounded-xl px-3 text-xs text-[#D8D8E0]"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}

                      {fb && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            fb.ok
                              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                              : 'border-[#C83249]/40 bg-[#C83249]/15 text-[#F8B4BF]'
                          }`}
                        >
                          {fb.text}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveAndTest(def, 'test', false)}
                          className="loid-liquid-accent inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>Salvar e Validar</span>
                        </button>

                        {def.supportsQuickSend && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveAndTest(def, 'send', false)}
                            className="loid-liquid-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#F3F2F4] disabled:opacity-50"
                          >
                            {def.id === 'whatsapp' || def.id === 'email' ? (
                              <ExternalLink className="h-3.5 w-3.5 text-[#E05267]" />
                            ) : (
                              <Send className="h-3.5 w-3.5 text-[#E05267]" />
                            )}
                            <span>{def.sendLabel || 'Enviar Agora'}</span>
                          </button>
                        )}

                        {(st?.connected || secretKeys.length > 0) && (
                          <button
                            type="button"
                            onClick={() => handleDisconnect(def.id)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#14141E] px-3 text-xs text-[#9693A0] hover:text-[#E05267]"
                          >
                            <Unplug className="h-3.5 w-3.5" />
                            <span>Desconectar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0B11] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <span className="flex items-center gap-1.5 text-[11px] text-[#9693A0]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            Tokens e segredos ficam isolados no servidor (sessão HttpOnly), nunca em localStorage ou prompts.
          </span>
          {onSendSummaryToChat && activeCount > 0 && (
            <button
              type="button"
              onClick={handleSendContextToChat}
              className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F3F2F4]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#E05267]" />
              <span>Usar ativos no Chat</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
