import {
  ArrowLeft,
  Brain,
  Check,
  ChevronRight,
  Compass,
  Cpu,
  Database,
  Download,
  Info,
  Loader2,
  Mic,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AppSettings,
  HealthStatus,
  LoidModeId,
  LoidModelOption,
  ModeOption,
  ModelId,
  PresetId,
  PresetOption,
  VoiceId,
  VoiceOption,
} from '../types/chat';
import { LoidSelect } from './LoidSelect';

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
}

type SettingsSection =
  | 'root'
  | 'personalize'
  | 'general'
  | 'models'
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
    id: 'voice',
    title: 'Voz',
    subtitle: 'Voz masculina neural e teste de áudio',
    keywords: 'voz masculina tts whisper audio microfone',
    icon: Mic,
  },
  {
    id: 'storage',
    title: 'Armazenamento & Histórico',
    subtitle: 'Exportar conversa e limpar dados locais',
    keywords: 'armazenamento historico exportar apagar limpar dados',
    icon: Database,
  },
  {
    id: 'privacy',
    title: 'Privacidade & Central de APIs',
    subtitle: 'Failover silencioso e catálogo sem chave',
    keywords: 'privacidade apis omegatech obitotech failover seguranca',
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
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>('root');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);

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
    voice: 'Voz',
    storage: 'Armazenamento & Histórico',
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
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="relative flex h-[min(90dvh,690px)] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/[0.1] bg-[#0a0a0f] shadow-2xl">
        {/* Top Bar matching ChatGPT dark reference */}
        <div className="flex items-center justify-between px-4 py-3.5">
          <button
            type="button"
            onClick={() => (section === 'root' ? handleClose() : setSection('root'))}
            aria-label={section === 'root' ? 'Voltar e fechar configurações' : 'Voltar ao menu'}
            className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.09] bg-[#16161e] text-white transition-colors hover:bg-white/[0.1]"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>

          <h2 id="settings-modal-title" className="text-base font-bold text-white">
            {sectionTitles[section]}
          </h2>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar configurações"
            className="grid h-10 w-10 place-items-center rounded-full border border-white/[0.09] bg-[#16161e] text-[#c5c1ce] transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            {section === 'root' ? <Info className="h-4.5 w-4.5" /> : <X className="h-4.5 w-4.5" />}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-24">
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
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-[#181822] px-4 py-3.5 text-left transition-colors hover:border-[#f04455]/45 hover:bg-[#1e1a24]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f04455]/15 text-[#ff7381]">
                      <Brain className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">Personalizar o LOID</p>
                      <p className="mt-0.5 truncate text-xs text-[#9b96a6]">
                        Personalidade, memória e instruções
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#7d7988]" />
                </button>
              )}

              {/* Grouped Menu List with subtle dividers */}
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151e]">
                {filteredRows.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#8a8694]">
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
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05] ${
                          idx > 0 ? 'border-t border-white/[0.07]' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <Icon className="h-4.5 w-4.5 shrink-0 text-[#dfdbe6]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">{row.title}</p>
                            <p className="truncate text-[11px] text-[#8d8997]">{dynamicSub}</p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#7d7988]" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {section === 'personalize' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <span className="mb-2 block text-sm font-semibold text-white">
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
                  buttonClassName="h-10 bg-[#0b0b10]"
                />
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <label
                  htmlFor="settings-custom-instruction"
                  className="block text-sm font-semibold text-white"
                >
                  Instruções personalizadas
                </label>
                <p className="mt-0.5 text-xs text-[#8d8997]">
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
                  className="mt-2.5 w-full rounded-xl border border-white/[0.1] bg-[#0b0b10] p-3 text-sm text-white placeholder:text-[#6d6977] focus:border-[#f04455] focus:outline-none"
                />
              </div>
            </div>
          )}

          {section === 'general' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <label
                  htmlFor="settings-user-name"
                  className="block text-sm font-semibold text-white"
                >
                  Seu nome na tela inicial
                </label>
                <p className="mt-0.5 text-xs text-[#8d8997]">
                  Exibido na saudação inicial e usado pelo LOID nas respostas.
                </p>
                <input
                  id="settings-user-name"
                  type="text"
                  maxLength={48}
                  value={settings.userName}
                  onChange={(e) => onSaveSettings({ ...settings, userName: e.target.value })}
                  placeholder="Ex.: Iago"
                  className="mt-2.5 h-10 w-full rounded-xl border border-white/[0.1] bg-[#0b0b10] px-3 text-sm text-white placeholder:text-[#6d6977] focus:border-[#f04455] focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <p className="text-sm font-semibold text-white">Sobre o LOID AI</p>
                <p className="mt-1 text-xs leading-relaxed text-[#9b96a6]">
                  Criado por Iago Oliveira com visão computacional real, busca de filmes MP4 por nome, músicas do YouTube em MP3, Nano Banana (imagens) e Veo (vídeos).
                </p>
              </div>
            </div>
          )}

          {section === 'models' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <span className="block text-sm font-semibold text-white">Modo padrão</span>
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
                        className={`rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[#f04455] bg-[#f04455]/18 text-white'
                            : 'border-white/[0.08] bg-[#0b0b10] text-[#9b96a6] hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151e]">
                {models.map((m, idx) => {
                  const selected = settings.defaultModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onSaveSettings({ ...settings, defaultModel: m.id as ModelId })
                      }
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.04] ${
                        idx > 0 ? 'border-t border-white/[0.06]' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {m.name}{' '}
                          <span className="text-[11px] font-normal text-[#ff8692]">· {m.badge}</span>
                        </p>
                        <p className="truncate text-[11px] text-[#8d8997]">{m.description}</p>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-[#f04455]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'voice' && (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15151e]">
              {voices.map((voice, idx) => {
                const selected = settings.voiceName === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      idx > 0 ? 'border-t border-white/[0.06]' : ''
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
                          selected ? 'border-[#f04455] bg-[#f04455]' : 'border-white/30'
                        }`}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{voice.label}</p>
                        <p className="truncate text-[11px] text-[#8d8997]">{voice.description}</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTestVoice(voice.id)}
                      disabled={testingVoiceId !== null}
                      aria-label={`Testar voz ${voice.label}`}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0b0b10] px-2.5 text-xs text-white hover:bg-white/[0.08] disabled:opacity-50"
                    >
                      {testingVoiceId === voice.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ff7381]" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[#ff7381]" />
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
              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <h3 className="text-sm font-semibold text-white">Exportar conversa</h3>
                <p className="mt-1 text-xs text-[#8d8997]">
                  Baixe o histórico da conversa ativa em Markdown (.md).
                </p>
                <button
                  type="button"
                  disabled={!hasActiveConversation}
                  onClick={onExportActive}
                  className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0b0b10] px-3.5 text-xs font-medium text-white hover:bg-white/[0.08] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5 text-[#ff7381]" />
                  <span>Exportar conversa (.md)</span>
                </button>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <h3 className="text-sm font-semibold text-white">Limpar conversas</h3>
                <p className="mt-1 text-xs text-[#8d8997]">
                  Apaga as conversas salvas localmente neste navegador.
                </p>
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl border border-[#f04455]/35 bg-[#f04455]/12 px-3.5 text-xs font-medium text-[#ffb4bc] hover:bg-[#f04455]/22"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Apagar todo o histórico</span>
                  </button>
                ) : (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllHistory();
                        setConfirmClear(false);
                      }}
                      className="h-9 rounded-xl bg-[#f04455] px-3.5 text-xs font-semibold text-white"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="h-9 rounded-xl border border-white/[0.1] px-3 text-xs text-[#c5c1cc]"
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
              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-[#ff7381]" />
                  <span>Failover Silencioso Ativo</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9b96a6]">
                  Se qualquer modelo oscilar ou retornar erro interno, o LOID troca automaticamente para outro modelo saudável sem interromper sua conversa.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#15151e] p-4">
                <p className="text-sm font-semibold text-white">APIs Sem Chave Integradas</p>
                <p className="mt-1 text-xs text-[#9b96a6]">
                  {health?.totalCatalogEndpoints
                    ? `${health.totalCatalogEndpoints} rotas OmegaTech & ObitoTech prontas para uso.`
                    : '590+ rotas OmegaTech & ObitoTech prontas para uso.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onOpenApiHub();
                  }}
                  className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl bg-[#f04455] px-3.5 text-xs font-semibold text-white hover:bg-[#ff5666]"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Abrir Central de APIs</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Floating bottom search bar matching ChatGPT reference */}
        {section === 'root' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a0a0f] via-[#0a0a0f]/95 to-transparent px-4 pt-6 pb-4">
            <div className="pointer-events-auto relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#8d8997]" />
              <input
                type="search"
                aria-label="Pesquisar configurações"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar config..."
                className="h-11 w-full rounded-full border border-white/[0.12] bg-[#181822]/95 pl-10 pr-4 text-sm text-white placeholder:text-[#8d8997] shadow-lg focus:border-[#f04455]/60 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
