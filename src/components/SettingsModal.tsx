import {
  ArrowLeft,
  Brain,
  Check,
  ChevronRight,
  Cloud,
  Compass,
  Cpu,
  Database,
  Download,
  Info,
  KeyRound,
  Loader2,
  LogOut,
  Mic,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type {
  AppSettings,
  HealthStatus,
  LoidModeId,
  LoidModelOption,
  ModeOption,
  ModelId,
  PresetId,
  PresetOption,
  SyncStateStatus,
  VoiceId,
  VoiceOption,
} from '../types/chat';
import type { LoidAuthSession } from '../utils/authSession';
import { LoidSelect } from './LoidSelect';
import { ProviderManagerPanel } from './ProviderManagerPanel';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  models: LoidModelOption[];
  modes: ModeOption[];
  presets: PresetOption[];
  voices: VoiceOption[];
  health: HealthStatus | null;
  hasActiveConversation: boolean;
  onExportActive: () => void;
  onClearAllHistory: () => void;
  onOpenApiHub: () => void;
  onProvidersChanged?: () => void;
  syncStatus?: SyncStateStatus;
  onForceCloudSync?: () => void;
  onExportWorkspaceJson?: () => void;
  onImportWorkspaceJson?: (rawJson: string) => void;
  authSession?: LoidAuthSession | null;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
}

type SettingsSection =
  | 'root'
  | 'personalize'
  | 'general'
  | 'models'
  | 'providers'
  | 'voice'
  | 'storage'
  | 'privacy';

interface MenuRowItem {
  id: Exclude<SettingsSection, 'root' | 'personalize'>;
  title: string;
  subtitle: string;
  keywords: string;
  icon: typeof Settings;
}

const MENU_ROWS: MenuRowItem[] = [
  {
    id: 'general',
    title: 'Geral',
    subtitle: 'Nome do usuário e idioma',
    keywords: 'geral nome usuario perfil idioma',
    icon: Settings,
  },
  {
    id: 'models',
    title: 'Modelos e IA',
    subtitle: 'Motor padrão, Nano Banana, Veo e modo',
    keywords: 'modelos ia nano banana veo deepseek claude qwen gpt modo rapido equilibrado profundo',
    icon: Cpu,
  },
  {
    id: 'providers',
    title: 'Provedores & Chaves (Cofre)',
    subtitle: 'OpenAI, Anthropic e endpoints privados AES-256',
    keywords: 'provedores chaves api key openai anthropic cofre fallback rotacao',
    icon: KeyRound,
  },
  {
    id: 'voice',
    title: 'Voz',
    subtitle: 'Voz masculina neural e teste de áudio',
    keywords: 'voz masculina tts whisper audio microfone',
    icon: Mic,
  },
  {
    id: 'storage',
    title: 'Armazenamento & Sincronização',
    subtitle: 'Sincronização Firestore, backup JSON e limpar dados',
    keywords: 'armazenamento historico exportar apagar limpar dados backup sync firestore',
    icon: Database,
  },
  {
    id: 'privacy',
    title: 'Privacidade & Central de APIs',
    subtitle: 'Failover silencioso e catálogo sem chave',
    keywords: 'privacidade apis core neural failover seguranca rotas',
    icon: ShieldCheck,
  },
];

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  models,
  modes,
  presets,
  voices,
  health,
  hasActiveConversation,
  onExportActive,
  onClearAllHistory,
  onOpenApiHub,
  onProvidersChanged,
  syncStatus = 'local-only',
  onForceCloudSync,
  onExportWorkspaceJson,
  onImportWorkspaceJson,
  authSession,
  onOpenAuth,
  onSignOut,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>('root');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipFeedback, setZipFeedback] = useState<string | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadProjectZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    setZipFeedback(null);
    try {
      const res = await fetch('/api/dev-export/LOID_AI_ATUALIZADO.zip', {
        credentials: 'include',
      });
      if (!res.ok) {
        setZipFeedback('Indisponível neste ambiente.');
        return;
      }
      const ctype = res.headers.get('content-type') || '';
      if (!ctype.includes('zip') && !ctype.includes('octet-stream')) {
        setZipFeedback('Sessão expirada; recarregue o preview.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'LOID_AI_ATUALIZADO.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setZipFeedback('Download iniciado (LOID_AI_ATUALIZADO.zip).');
    } catch {
      setZipFeedback('Falha ao baixar pacote.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MENU_ROWS;
    return MENU_ROWS.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  if (!isOpen) return null;

  const handleClose = () => {
    setSection('root');
    setSearchQuery('');
    setConfirmClear(false);
    onClose();
  };

  const handleTestVoice = async (voiceId: string) => {
    if (testingVoiceId) return;
    setTestingVoiceId(voiceId);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Olá, eu sou o LOID AI. Esta é uma prévia da minha voz masculina.',
          voiceName: voiceId,
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          audioBase64?: string;
          audioMimeType?: string;
          audioUrl?: string;
        } | null;
        const src = data?.audioBase64
          ? `data:${data.audioMimeType || 'audio/mpeg'};base64,${data.audioBase64}`
          : data?.audioUrl;
        if (src) {
          const audio = new Audio(src);
          await audio.play();
        }
      }
    } catch {
      // ignore audio preview failures
    } finally {
      setTestingVoiceId(null);
    }
  };

  const currentModelObj = models.find((m) => m.id === settings.defaultModel) ?? models[0];
  const currentVoiceObj = voices.find((v) => v.id === settings.voiceName) ?? voices[0];

  const sectionTitles: Record<SettingsSection, string> = {
    root: 'Configurações',
    personalize: 'Personalizar o LOID',
    general: 'Geral',
    models: 'Modelos e IA',
    providers: 'Provedores & Cofre',
    voice: 'Voz',
    storage: 'Armazenamento & Sync',
    privacy: 'Privacidade & APIs',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/78 p-2.5 backdrop-blur-md sm:p-4"
    >
      <div className="loid-glass-elevated loid-animate-in relative flex h-[min(92dvh,690px)] w-full max-w-md flex-col overflow-hidden rounded-3xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <button
            type="button"
            onClick={() => (section === 'root' ? handleClose() : setSection('root'))}
            aria-label={section === 'root' ? 'Voltar e fechar configurações' : 'Voltar ao menu'}
            className="loid-liquid-btn grid h-11 w-11 place-items-center rounded-xl text-[#F3F2F4]"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>

          <h2 id="settings-modal-title" className="truncate px-2 text-base font-bold text-[#F3F2F4]">
            {sectionTitles[section]}
          </h2>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar configurações"
            className="loid-liquid-btn grid h-11 w-11 place-items-center rounded-xl text-[#D8D8E0] hover:text-[#F3F2F4]"
          >
            {section === 'root' ? <Info className="h-4.5 w-4.5" /> : <X className="h-4.5 w-4.5" />}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24">
          {section === 'root' && (
            <div className="space-y-4">
              {/* Top Spotlight Card: Personalizar o LOID */}
              {(!searchQuery.trim() ||
                'personalizar loid personalidade memoria instrucoes estilo'.includes(
                  searchQuery.trim().toLowerCase()
                )) && (
                <button
                  type="button"
                  onClick={() => setSection('personalize')}
                  className="loid-glass flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition-all hover:border-[#C83249]/50"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#C83249]/15 text-[#E05267]">
                      <Brain className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F3F2F4]">Personalizar o LOID</p>
                      <p className="mt-0.5 truncate text-xs text-[#9693A0]">
                        Personalidade, memória e instruções
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9693A0]" />
                </button>
              )}

              {/* Grouped Menu List */}
              <div className="loid-glass overflow-hidden rounded-2xl">
                {filteredRows.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#9693A0]">
                    Nenhuma opção encontrada para &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  filteredRows.map((row, idx) => {
                    const Icon = row.icon;
                    const dynamicSub =
                      row.id === 'models'
                        ? `${currentModelObj?.name ?? settings.defaultModel} · ${settings.defaultMode}`
                        : row.id === 'voice'
                          ? currentVoiceObj?.label ?? 'Voz Masculina'
                          : row.id === 'general' && settings.userName
                            ? `Olá, ${settings.userName}`
                            : row.subtitle;

                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setSection(row.id)}
                        className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#191923] ${
                          idx > 0 ? 'border-t border-white/[0.07]' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <Icon className="h-4.5 w-4.5 shrink-0 text-[#D8D8E0]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F3F2F4]">{row.title}</p>
                            <p className="truncate text-[11px] text-[#9693A0]">{dynamicSub}</p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#9693A0]" />
                      </button>
                    );
                  })
                )}
              </div>

              {/* Direct in-session project ZIP export (no extra login prompt) */}
              <div className="loid-glass rounded-2xl p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F3F2F4]">Código-fonte completo (.zip)</p>
                    <p className="mt-0.5 text-xs text-[#9693A0]">
                      Baixa LOID_AI_ATUALIZADO.zip direto pela sessão atual.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadProjectZip}
                    disabled={downloadingZip}
                    className="loid-liquid-accent inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {downloadingZip ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>{downloadingZip ? 'Gerando…' : 'Baixar ZIP'}</span>
                  </button>
                </div>
                {zipFeedback && (
                  <p className="mt-2 text-[11px] font-medium text-[#E05267]">{zipFeedback}</p>
                )}
              </div>
            </div>
          )}

          {section === 'personalize' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4">
                <span className="mb-2 block text-sm font-semibold text-[#F3F2F4]">
                  Estilo de resposta
                </span>
                <LoidSelect
                  id="settings-preset-select"
                  ariaLabel="Estilo de resposta"
                  value={settings.preset}
                  onChange={(val) => onSaveSettings({ ...settings, preset: val as PresetId })}
                  options={presets.map((p) => ({
                    value: p.id,
                    label: p.label,
                    subtitle: p.description,
                  }))}
                  buttonClassName="h-10 bg-[#08080C]"
                />
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4">
                <label
                  htmlFor="settings-custom-instruction"
                  className="block text-sm font-semibold text-[#F3F2F4]"
                >
                  Instruções personalizadas
                </label>
                <p className="mt-0.5 text-xs text-[#9693A0]">
                  Aplicadas em todas as conversas e na personalidade do LOID.
                </p>
                <textarea
                  id="settings-custom-instruction"
                  rows={5}
                  maxLength={2000}
                  value={settings.customInstruction}
                  onChange={(e) =>
                    onSaveSettings({ ...settings, customInstruction: e.target.value })
                  }
                  placeholder="Ex.: Responda de forma objetiva, use TypeScript moderno e priorize exemplos práticos."
                  className="mt-2.5 w-full rounded-xl border border-white/[0.1] bg-[#08080C] p-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />
              </div>
            </div>
          )}

          {section === 'general' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4">
                <label
                  htmlFor="settings-user-name"
                  className="block text-sm font-semibold text-[#F3F2F4]"
                >
                  Seu nome na tela inicial
                </label>
                <p className="mt-0.5 text-xs text-[#9693A0]">
                  Exibido na saudação inicial e usado pelo LOID nas respostas.
                </p>
                <input
                  id="settings-user-name"
                  type="text"
                  maxLength={48}
                  value={settings.userName}
                  onChange={(e) => onSaveSettings({ ...settings, userName: e.target.value })}
                  placeholder="Ex.: Iago"
                  className="mt-2.5 h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                />
              </div>

              {(onOpenAuth || onSignOut) && (
                <div className="loid-glass rounded-2xl p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F3F2F4]">Conta Conectada</p>
                      <p className="mt-0.5 truncate text-xs text-[#9693A0]">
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
                          : 'Nenhuma conta vinculada'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {onOpenAuth && (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="loid-liquid-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-[#F3F2F4]"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-[#E05267]" />
                        <span>{authSession ? 'Alterar conta / método' : 'Fazer login'}</span>
                      </button>
                    )}
                    {authSession && onSignOut && (
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="loid-liquid-btn inline-flex h-10 items-center gap-1.5 rounded-xl border-[#C83249]/35 px-3.5 text-xs font-medium text-[#FFB4BF]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sair</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="loid-glass rounded-2xl p-4">
                <p className="text-sm font-semibold text-[#F3F2F4]">Sobre o LOID AI</p>
                <p className="mt-1 text-xs leading-relaxed text-[#9693A0]">
                  Criado por Iago Oliveira com criação completa de sites e jogos 2D/3D/Pixel Art, visão computacional real, streaming de filmes e séries, músicas em áudio limpo, Nano Banana e Veo.
                </p>
              </div>
            </div>
          )}

          {section === 'models' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4">
                <span className="block text-sm font-semibold text-[#F3F2F4]">Modo padrão</span>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {modes.map((mode) => {
                    const selected = settings.defaultMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          onSaveSettings({ ...settings, defaultMode: mode.id as LoidModeId })
                        }
                        className={`min-h-[40px] rounded-xl border px-2 py-2 text-center text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[#C83249] bg-[#C83249]/20 text-[#F3F2F4]'
                            : 'border-white/[0.08] bg-[#08080C] text-[#9693A0] hover:text-[#F3F2F4]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101017]">
                {models.map((m, idx) => {
                  const selected = settings.defaultModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onSaveSettings({ ...settings, defaultModel: m.id as ModelId })
                      }
                      className={`flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#191923] ${
                        idx > 0 ? 'border-t border-white/[0.07]' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#F3F2F4]">
                          {m.name}{' '}
                          <span className="text-[11px] font-normal text-[#E05267]">· {m.badge}</span>
                        </p>
                        <p className="truncate text-[11px] text-[#9693A0]">{m.description}</p>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-[#E05267]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'providers' && (
            <ProviderManagerPanel
              onProvidersChanged={() => {
                onProvidersChanged?.();
              }}
            />
          )}

          {section === 'voice' && (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101017]">
              {voices.map((voice, idx) => {
                const selected = settings.voiceName === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 ${
                      idx > 0 ? 'border-t border-white/[0.07]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSaveSettings({ ...settings, voiceName: voice.id as VoiceId })
                      }
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                          selected ? 'border-[#C83249] bg-[#C83249]' : 'border-white/30'
                        }`}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#F3F2F4]">{voice.label}</p>
                        <p className="truncate text-[11px] text-[#9693A0]">{voice.description}</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTestVoice(voice.id)}
                      disabled={testingVoiceId !== null}
                      aria-label={`Testar voz ${voice.label}`}
                      className="loid-liquid-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#F3F2F4] disabled:opacity-50"
                    >
                      {testingVoiceId === voice.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E05267]" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[#E05267]" />
                      )}
                      <span>Testar</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'storage' && (
            <div className="space-y-3">
              <div className="loid-glass rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-[#E05267]" />
                    <h3 className="text-sm font-semibold text-[#F3F2F4]">Sincronização &amp; Backup</h3>
                  </div>
                  <span className="rounded-lg bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-[#D8D8E0]">
                    {syncStatus === 'synced'
                      ? 'Sincronizado'
                      : syncStatus === 'syncing'
                        ? 'Sincronizando…'
                        : syncStatus === 'error'
                          ? 'Erro de sync (dados locais seguros)'
                          : 'Modo Local'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#9693A0]">
                  Contas Google/E-mail sincronizam conversas, projetos e base de conhecimento no Firestore. Você também pode exportar ou restaurar um backup JSON completo.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {onForceCloudSync && (
                    <button
                      type="button"
                      onClick={onForceCloudSync}
                      className="loid-liquid-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#F3F2F4]"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#E05267]" />
                      <span>Sincronizar agora</span>
                    </button>
                  )}
                  {onExportWorkspaceJson && (
                    <button
                      type="button"
                      onClick={onExportWorkspaceJson}
                      className="loid-liquid-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#F3F2F4]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#E05267]" />
                      <span>Backup (.json)</span>
                    </button>
                  )}
                  {onImportWorkspaceJson && (
                    <>
                      <input
                        ref={backupFileInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void file.text().then((txt) => onImportWorkspaceJson(txt));
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => backupFileInputRef.current?.click()}
                        className="loid-liquid-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#F3F2F4]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Restaurar (.json)</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="loid-glass rounded-2xl p-4">
                <h3 className="text-sm font-semibold text-[#F3F2F4]">Exportar conversa</h3>
                <p className="mt-1 text-xs text-[#9693A0]">
                  Baixe o histórico da conversa ativa em Markdown (.md).
                </p>
                <button
                  type="button"
                  disabled={!hasActiveConversation}
                  onClick={onExportActive}
                  className="loid-liquid-btn mt-3 inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-medium text-[#F3F2F4] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5 text-[#E05267]" />
                  <span>Exportar conversa (.md)</span>
                </button>
              </div>

              <div className="loid-glass rounded-2xl p-4">
                <h3 className="text-sm font-semibold text-[#F3F2F4]">Baixar código do projeto</h3>
                <p className="mt-1 text-xs text-[#9693A0]">
                  Gera o pacote LOID_AI_ATUALIZADO.zip direto sem abrir nova tela de login.
                </p>
                <button
                  type="button"
                  disabled={downloadingZip}
                  onClick={handleDownloadProjectZip}
                  className="loid-liquid-accent mt-3 inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {downloadingZip ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{downloadingZip ? 'Gerando ZIP…' : 'Baixar Projeto (.zip)'}</span>
                </button>
                {zipFeedback && (
                  <p className="mt-2 text-[11px] font-medium text-[#E05267]">{zipFeedback}</p>
                )}
              </div>

              <div className="loid-glass rounded-2xl p-4">
                <h3 className="text-sm font-semibold text-[#F3F2F4]">Limpar conversas</h3>
                <p className="mt-1 text-xs text-[#9693A0]">
                  Apaga as conversas salvas localmente neste navegador.
                </p>
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="loid-liquid-btn mt-3 inline-flex h-10 items-center gap-2 rounded-xl border-[#C83249]/40 px-3.5 text-xs font-medium text-[#F3F2F4]"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#E05267]" />
                    <span>Apagar todo o histórico</span>
                  </button>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllHistory();
                        setConfirmClear(false);
                      }}
                      className="loid-liquid-accent h-10 rounded-xl px-3.5 text-xs font-semibold text-white"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="loid-liquid-btn h-10 rounded-xl px-3.5 text-xs text-[#D8D8E0]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'privacy' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F2F4]">
                  <Sparkles className="h-4 w-4 text-[#E05267]" />
                  <span>Failover Silencioso Ativo</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9693A0]">
                  Se qualquer modelo oscilar ou retornar erro interno, o LOID troca automaticamente para outro modelo saudável sem interromper sua conversa.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4">
                <p className="text-sm font-semibold text-[#F3F2F4]">APIs Sem Chave Integradas</p>
                <p className="mt-1 text-xs text-[#9693A0]">
                  {health?.totalCatalogEndpoints
                    ? `${health.totalCatalogEndpoints} rotas integradas do LOID prontas para uso.`
                    : 'Catálogo unificado LOID com modo simples e avançado pronto para uso.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onOpenApiHub();
                  }}
                  className="loid-liquid-accent mt-3 inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold text-white"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Abrir Central de APIs</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Floating bottom search bar */}
        {section === 'root' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/95 to-transparent px-4 pt-6 pb-4">
            <div className="pointer-events-auto relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9693A0]" />
              <input
                type="search"
                aria-label="Pesquisar configurações"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar configurações…"
                className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#101017] pl-10 pr-4 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/75 shadow-lg focus:border-[#C83249] focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
