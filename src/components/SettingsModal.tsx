import {
  CheckCircle2,
  Database,
  Download,
  Loader2,
  Mic,
  Server,
  Trash2,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useState } from 'react';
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
}

type SettingsTab = 'models' | 'personality' | 'voice' | 'data';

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
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('models');
  const [confirmClear, setConfirmClear] = useState(false);
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);

  if (!isOpen) return null;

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
      // ignore preview error
    } finally {
      setTestingVoiceId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.11] bg-[#101016] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <p className="text-[11px] font-medium tracking-[0.14em] text-[#9b96a4]">
              PREFERÊNCIAS DO LOID AI
            </p>
            <h2 id="settings-modal-title" className="text-lg font-bold text-white">
              Configurações, Modelos e Voz
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] text-[#9c98a6] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Seções de configuração"
          className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] bg-[#0b0b10] px-5 py-2"
        >
          {[
            { id: 'models', label: 'Modelos e Modo', icon: Server },
            { id: 'personality', label: 'Personalidade', icon: UserCheck },
            { id: 'voice', label: 'Voz Masculina', icon: Mic },
            { id: 'data', label: 'Dados & Histórico', icon: Database },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id as SettingsTab)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#f04455]/18 text-white'
                    : 'text-[#9b96a4] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#ff6f7d]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {tab === 'models' && (
            <>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>OmegaTech + ObitoTech Engine Ativos</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#b9c6c0]">
                  {health?.totalCatalogEndpoints
                    ? `${health.totalCatalogEndpoints} rotas integradas com failover silencioso entre modelos, visão real de imagens, vídeos com IA e download de músicas.`
                    : 'Todos os modelos OmegaTech e ObitoTech com troca automática silenciosa entre provedores.'}
                </p>
              </div>

              <section>
                <span className="block text-sm font-semibold text-white">Modo de resposta padrão</span>
                <p className="mt-0.5 text-xs text-[#8f8b98]">
                  Define a profundidade aplicada independentemente do modelo selecionado.
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {modes.map((mode) => {
                    const selected = settings.defaultMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          onSaveSettings({ ...settings, defaultMode: mode.id as LoidModeId })
                        }
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-[#f04455]/65 bg-[#f04455]/12'
                            : 'border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="block text-xs font-semibold text-white">
                          {mode.label}
                        </span>
                        <span className="mt-1 block text-[11px] leading-relaxed text-[#928e9c]">
                          {mode.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <span className="block text-sm font-semibold text-white">Modelo de IA padrão</span>
                <p className="mt-0.5 text-xs text-[#8f8b98]">
                  Caso um provedor fique indisponível, o LOID alterna silenciosamente para outro modelo saudável.
                </p>
                <div className="mt-2.5 space-y-2">
                  {models.map((m) => {
                    const selected = settings.defaultModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onSaveSettings({ ...settings, defaultModel: m.id as ModelId })
                        }
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-[#f04455]/60 bg-[#f04455]/[0.09]'
                            : 'border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-white">
                            {m.name}{' '}
                            <span className="text-xs font-normal text-[#9b96a4]">
                              · {m.badge} {m.providerLabel ? `· ${m.providerLabel}` : ''}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-xs text-[#8f8b98]">
                            {m.description}
                          </span>
                        </span>
                        <span
                          className={`mt-1 h-4 w-4 shrink-0 rounded-full border ${
                            selected
                              ? 'border-4 border-[#f04455] bg-white'
                              : 'border-white/30'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {tab === 'personality' && (
            <>
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0b10] p-3.5">
                <p className="text-xs font-semibold text-white">Identidade do LOID</p>
                <p className="mt-1 text-xs leading-relaxed text-[#9e9aa8]">
                  LOID AI foi projetado por Iago Oliveira para visão computacional real, criação/edição de arquivos, músicas, vídeos e conversas naturais em português.
                </p>
              </div>

              <section>
                <label
                  htmlFor="settings-user-name"
                  className="block text-sm font-semibold text-white"
                >
                  Como o LOID deve chamar você?
                </label>
                <input
                  id="settings-user-name"
                  type="text"
                  maxLength={48}
                  value={settings.userName}
                  onChange={(e) =>
                    onSaveSettings({ ...settings, userName: e.target.value })
                  }
                  placeholder="Ex.: Iago"
                  className="mt-2 h-10 w-full rounded-xl border border-white/[0.1] bg-[#09090c] px-3 text-sm text-white placeholder:text-[#6d6977] focus:border-[#f04455] focus:outline-none"
                />
              </section>

              <section>
                <span className="mb-2 block text-sm font-semibold text-white">
                  Estilo de resposta
                </span>
                <LoidSelect
                  id="settings-preset-select"
                  ariaLabel="Estilo de resposta"
                  value={settings.preset}
                  onChange={(val) =>
                    onSaveSettings({ ...settings, preset: val as PresetId })
                  }
                  options={presets.map((p) => ({
                    value: p.id,
                    label: p.label,
                    subtitle: p.description,
                  }))}
                  buttonClassName="h-10 bg-[#09090c]"
                />
              </section>

              <section>
                <label
                  htmlFor="settings-custom-instruction"
                  className="block text-sm font-semibold text-white"
                >
                  Instruções adicionais
                </label>
                <textarea
                  id="settings-custom-instruction"
                  rows={3}
                  maxLength={2000}
                  value={settings.customInstruction}
                  onChange={(e) =>
                    onSaveSettings({ ...settings, customInstruction: e.target.value })
                  }
                  placeholder="Ex.: Priorize exemplos práticos e código TypeScript comentado."
                  className="mt-2 w-full rounded-xl border border-white/[0.1] bg-[#09090c] p-2.5 text-sm text-white placeholder:text-[#6d6977] focus:border-[#f04455] focus:outline-none"
                />
              </section>
            </>
          )}

          {tab === 'voice' && (
            <>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5">
                <p className="text-xs font-semibold text-emerald-300">
                  Voz Masculina Neural ativa (OmegaTech + ObitoTech)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#b9c6c0]">
                  Vozes masculinas neurais com transcrição Whisper e síntese em áudio de alta clareza.
                </p>
              </div>

              <section>
                <span className="block text-sm font-semibold text-white">Escolha a voz do LOID</span>
                <p className="mt-0.5 text-xs text-[#8f8b98]">
                  Aplicada no Modo de Voz e no botão &quot;Ouvir&quot; das mensagens.
                </p>
                <div className="mt-2.5 space-y-2">
                  {voices.map((voice) => {
                    const selected = settings.voiceName === voice.id;
                    return (
                      <div
                        key={voice.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                          selected
                            ? 'border-[#f04455]/60 bg-[#f04455]/[0.09]'
                            : 'border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05]'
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
                            className={`h-4 w-4 shrink-0 rounded-full border ${
                              selected
                                ? 'border-4 border-[#f04455] bg-white'
                                : 'border-white/30'
                            }`}
                          />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-white">
                              {voice.label}
                            </span>
                            <span className="mt-0.5 block text-xs text-[#8f8b98]">
                              {voice.description}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTestVoice(voice.id)}
                          disabled={testingVoiceId !== null}
                          aria-label={`Ouvir prévia da voz ${voice.label}`}
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#e0dce9] hover:bg-white/[0.1] disabled:opacity-50"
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
              </section>
            </>
          )}

          {tab === 'data' && (
            <>
              <section className="rounded-xl border border-white/[0.08] bg-[#0b0b10] p-4">
                <h3 className="text-sm font-semibold text-white">Exportar conversa</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9e9aa8]">
                  Salve a conversa atual em arquivo Markdown (.md) para documentar ou guardar seus resultados.
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    disabled={!hasActiveConversation}
                    onClick={onExportActive}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-[#e6e3ec] hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 text-[#ff7381]" />
                    <span>Exportar conversa (.md)</span>
                  </button>
                </div>
              </section>

              <section className="rounded-xl border border-white/[0.08] bg-[#0b0b10] p-4">
                <h3 className="text-sm font-semibold text-white">Histórico local do navegador</h3>
                <p className="mt-1 text-xs text-[#8f8b98]">
                  Suas conversas ficam armazenadas localmente apenas neste dispositivo.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#f04455]/30 bg-[#f04455]/10 px-3.5 text-xs font-medium text-[#ff9aa4] hover:bg-[#f04455]/20 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Apagar histórico</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllHistory();
                          setConfirmClear(false);
                        }}
                        className="h-9 rounded-xl bg-[#f04455] px-3.5 text-xs font-semibold text-white hover:bg-[#ff5666]"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-9 rounded-xl border border-white/[0.1] px-3 text-xs text-[#c5c1cc] hover:bg-white/[0.06]"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl bg-[#f04455] px-4 text-xs font-semibold text-white hover:bg-[#ff5565]"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
