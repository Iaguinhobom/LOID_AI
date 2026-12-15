import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  PlugZap,
  Power,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Unplug,
  Webhook,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildMailtoQuickUrl,
  buildSafeConnectorsPromptContext,
  buildWhatsAppQuickUrl,
  CONNECTOR_CATALOG,
  CONNECTOR_CATEGORIES,
  validateConnectorFields,
  type ConnectorCategory,
  type ConnectorConnectionState,
  type ConnectorDefinition,
  type ConnectorId,
} from '../utils/connectors';

interface ConnectorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  connectors: Record<ConnectorId, ConnectorConnectionState>;
  onUpdateConnector: (id: ConnectorId, next: ConnectorConnectionState) => void;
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

export function ConnectorsModal({
  isOpen,
  onClose,
  connectors,
  onUpdateConnector,
  onSendSummaryToChat,
}: ConnectorsModalProps) {
  const [category, setCategory] = useState<'all' | ConnectorCategory>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<ConnectorId>('github');
  const [draftFields, setDraftFields] = useState<Record<string, Record<string, string>>>({});
  const [quickMessage, setQuickMessage] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<ConnectorId | null>(null);
  const [feedback, setFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});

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
    () => Object.values(connectors).filter((st) => st.connected && st.enabled).length,
    [connectors]
  );

  if (!isOpen) return null;

  const getFieldsFor = (def: ConnectorDefinition): Record<string, string> => {
    return draftFields[def.id] ?? connectors[def.id]?.fields ?? {};
  };

  const setFieldVal = (id: ConnectorId, key: string, val: string) => {
    const base = draftFields[id] ?? connectors[id]?.fields ?? {};
    setDraftFields((prev) => ({
      ...prev,
      [id]: {
        ...base,
        [key]: val,
      },
    }));
  };

  const handleSaveAndTest = async (
    def: ConnectorDefinition,
    mode: 'test' | 'send' = 'test'
  ) => {
    const fields = getFieldsFor(def);
    const validation = validateConnectorFields(def, fields);
    if (!validation.ok) {
      setFeedback((prev) => ({ ...prev, [def.id]: { ok: false, text: validation.error } }));
      return;
    }

    if (def.id === 'whatsapp' && mode === 'send') {
      const msg = quickMessage[def.id] || fields.defaultMessage || 'Olá! Mensagem enviada pelo LOID AI.';
      const waUrl = buildWhatsAppQuickUrl(fields.phone || '', msg);
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    }

    if (def.id === 'email' && mode === 'send' && !fields.webhookUrl) {
      const msg = quickMessage[def.id] || 'Olá! Mensagem preparada pelo LOID AI.';
      const mailUrl = buildMailtoQuickUrl(fields.to || '', fields.subject || 'Contato LOID AI', msg);
      window.open(mailUrl, '_blank', 'noopener,noreferrer');
      onUpdateConnector(def.id, {
        ...connectors[def.id],
        connected: true,
        enabled: true,
        fields,
        lastTestedAt: Date.now(),
        lastStatusText: `Aberto rascunho para ${fields.to}`,
      });
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: true, text: `Cliente de e-mail aberto para ${fields.to}.` },
      }));
      return;
    }

    if (!def.supportsServerTest) {
      onUpdateConnector(def.id, {
        ...connectors[def.id],
        connected: true,
        enabled: true,
        fields,
        lastTestedAt: Date.now(),
        lastStatusText: 'Configurado e ativo no chat',
      });
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: true, text: `${def.name} salvo e ativado no contexto do LOID!` },
      }));
      return;
    }

    setBusyId(def.id);
    try {
      const res = await fetch('/api/connectors/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectorId: def.id,
          action: mode,
          fields,
          message: quickMessage[def.id] || fields.defaultMessage || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;

      const ok = Boolean(res.ok && data?.ok);
      const statusMsg =
        data?.message || (ok ? `${def.name} conectado com sucesso.` : 'Não foi possível validar agora.');

      onUpdateConnector(def.id, {
        ...connectors[def.id],
        connected: ok ? true : connectors[def.id].connected,
        enabled: ok ? true : connectors[def.id].enabled,
        fields,
        lastTestedAt: Date.now(),
        lastStatusText: statusMsg,
      });
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok, text: statusMsg },
      }));
    } catch {
      setFeedback((prev) => ({
        ...prev,
        [def.id]: { ok: false, text: 'Erro de rede ao testar conector.' },
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEnabled = (id: ConnectorId) => {
    const cur = connectors[id];
    onUpdateConnector(id, {
      ...cur,
      enabled: !cur.enabled,
    });
  };

  const handleDisconnect = (id: ConnectorId) => {
    const cur = connectors[id];
    onUpdateConnector(id, {
      ...cur,
      connected: false,
      enabled: false,
      lastStatusText: 'Desconectado',
    });
    setFeedback((prev) => ({
      ...prev,
      [id]: { ok: true, text: 'Conector desconectado.' },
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
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-2.5 sm:p-4"
    >
      <div className="loid-glass-menu loid-animate-in flex h-[min(92dvh,740px)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl">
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
                {activeCount} de {CONNECTOR_CATALOG.length} ativos · GitHub, GitLab, Gits, WhatsApp, E-mail e mais
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar conectores"
            className="loid-liquid-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#D8D8E0] hover:text-white"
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
              placeholder="Buscar conector (GitHub, WhatsApp, Discord, E-mail, Git…)"
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] pl-9 pr-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {CONNECTOR_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[34px] shrink-0 rounded-xl px-3 text-xs font-medium transition-colors ${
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
        <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5 sm:px-5">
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
              const isBusy = busyId === def.id;

              return (
                <div
                  key={def.id}
                  className={`loid-glass-card overflow-hidden rounded-2xl transition-colors ${
                    st.connected && st.enabled ? 'border-[#C83249]/35' : ''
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
                          st.connected && st.enabled
                            ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-white/[0.1] bg-[#161622] text-[#E05267]'
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#F3F2F4]">
                            {def.name}
                          </span>
                          {st.connected && (
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                st.enabled
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-white/10 text-[#9693A0]'
                              }`}
                            >
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {st.enabled ? 'Ativo' : 'Pausado'}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#9693A0]">
                          {st.lastStatusText || def.shortDesc}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {st.connected && (
                        <button
                          type="button"
                          onClick={() => handleToggleEnabled(def.id)}
                          aria-label={st.enabled ? `Pausar ${def.name}` : `Ativar ${def.name}`}
                          title={st.enabled ? 'Pausar no chat' : 'Ativar no chat'}
                          className={`grid h-9 w-9 place-items-center rounded-xl border transition-colors ${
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
                        className="loid-liquid-btn min-h-[36px] rounded-xl px-3 text-xs font-medium text-[#F3F2F4]"
                      >
                        {isExpanded ? 'Aberto' : st.connected ? 'Editar' : 'Conectar'}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-white/[0.08] bg-[#0B0B11]/90 px-3.5 py-3.5">
                      <p className="text-xs leading-relaxed text-[#9693A0]">{def.shortDesc}</p>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {def.fields.map((field) => {
                          const inputId = `conn-${def.id}-${field.key}`;
                          return (
                            <div
                              key={field.key}
                              className={def.fields.length === 1 || field.key === 'webhookUrl' || field.key === 'url' ? 'sm:col-span-2' : ''}
                            >
                              <label
                                htmlFor={inputId}
                                className="mb-1 block text-[11px] font-medium text-[#D8D8E0]"
                              >
                                {field.label}
                                {field.required && <span className="ml-1 text-[#E05267]">*</span>}
                              </label>
                              <input
                                id={inputId}
                                type={field.type || 'text'}
                                value={fields[field.key] ?? ''}
                                onChange={(e) => setFieldVal(def.id, field.key, e.target.value)}
                                placeholder={field.placeholder}
                                className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#07070B] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/60 focus:border-[#C83249] focus:outline-none"
                              />
                              {field.help && (
                                <p className="mt-1 text-[10px] text-[#9693A0]">{field.help}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {def.supportsQuickSend && (
                        <div>
                          <label
                            htmlFor={`conn-msg-${def.id}`}
                            className="mb-1 block text-[11px] font-medium text-[#D8D8E0]"
                          >
                            Mensagem / Payload de envio rápido (opcional)
                          </label>
                          <div className="flex gap-2">
                            <input
                              id={`conn-msg-${def.id}`}
                              type="text"
                              value={quickMessage[def.id] ?? ''}
                              onChange={(e) =>
                                setQuickMessage((prev) => ({ ...prev, [def.id]: e.target.value }))
                              }
                              placeholder="Ex.: Deploy do LOID AI concluído!"
                              className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#07070B] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/60 focus:border-[#C83249] focus:outline-none"
                            />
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
                          onClick={() => handleSaveAndTest(def, 'test')}
                          className="loid-liquid-accent inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>{def.supportsServerTest ? 'Testar e Conectar' : 'Salvar e Ativar'}</span>
                        </button>

                        {def.supportsQuickSend && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveAndTest(def, 'send')}
                            className="loid-liquid-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-[#F3F2F4] disabled:opacity-50"
                          >
                            {def.id === 'whatsapp' || def.id === 'email' ? (
                              <ExternalLink className="h-3.5 w-3.5 text-[#E05267]" />
                            ) : (
                              <Send className="h-3.5 w-3.5 text-[#E05267]" />
                            )}
                            <span>{def.sendLabel || 'Enviar Agora'}</span>
                          </button>
                        )}

                        {st.connected && (
                          <button
                            type="button"
                            onClick={() => handleDisconnect(def.id)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#14141E] px-3 text-xs text-[#9693A0] hover:text-[#E05267]"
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0B11] px-4 py-3 sm:px-5">
          <span className="text-[11px] text-[#9693A0]">
            Tokens e segredos ficam salvos localmente e nunca são expostos ao modelo de IA.
          </span>
          {onSendSummaryToChat && activeCount > 0 && (
            <button
              type="button"
              onClick={handleSendContextToChat}
              className="loid-liquid-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#F3F2F4]"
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
