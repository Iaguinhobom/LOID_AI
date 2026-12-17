import {
  Activity,
  CheckCircle2,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { CustomProviderPublicSpec } from '../types/chat';

interface ProviderManagerPanelProps {
  onProvidersChanged: () => void;
}

export function ProviderManagerPanel({ onProvidersChanged }: ProviderManagerPanelProps) {
  const [providers, setProviders] = useState<CustomProviderPublicSpec[]>([]);
  const [masterKeyConfigured, setMasterKeyConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [keyName, setKeyName] = useState('');
  const [type, setType] = useState<'openai' | 'anthropic' | 'get-prompt'>('openai');
  const [model, setModel] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [priority, setPriority] = useState('1');
  const [fallbackEnabled, setFallbackEnabled] = useState(true);
  const [capVision, setCapVision] = useState(true);
  const [capFiles, setCapFiles] = useState(true);
  const [capReasoning, setCapReasoning] = useState(false);
  const [capStreaming, setCapStreaming] = useState(true);
  const [saving, setSaving] = useState(false);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [rotateValue, setRotateValue] = useState('');

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/providers', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        masterKeyConfigured?: boolean;
        providers?: CustomProviderPublicSpec[];
      } | null;
      if (res.ok && data?.ok) {
        setMasterKeyConfigured(Boolean(data.masterKeyConfigured));
        setProviders(Array.isArray(data.providers) ? data.providers : []);
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Não foi possível carregar os provedores agora.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setName('');
    setKeyName('');
    setType('openai');
    setModel('');
    setEndpoint('');
    setApiKey('');
    setPriority('1');
    setFallbackEnabled(true);
    setCapVision(true);
    setCapFiles(true);
    setCapReasoning(false);
    setCapStreaming(true);
  };

  const handleEdit = (p: CustomProviderPublicSpec) => {
    setEditingId(p.id);
    setName(p.name);
    setKeyName(p.keyName);
    setType(p.type);
    setModel(p.model);
    setEndpoint(p.endpoint);
    setApiKey('');
    setPriority(String(p.priority || 1));
    setFallbackEnabled(p.fallbackEnabled);
    setCapVision(p.capabilities.vision);
    setCapFiles(p.capabilities.files);
    setCapReasoning(p.capabilities.reasoning);
    setCapStreaming(p.capabilities.streaming);
    setFormOpen(true);
    setFeedback(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/providers', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          name: name.trim(),
          keyName: keyName.trim() || name.trim(),
          type,
          model: model.trim(),
          endpoint: endpoint.trim(),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
          priority: Number(priority) || 1,
          fallbackEnabled,
          capabilities: {
            vision: capVision,
            files: capFiles,
            reasoning: capReasoning,
            streaming: capStreaming,
          },
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ tone: 'err', text: data?.error || 'Erro ao salvar provedor.' });
        return;
      }
      setFeedback({ tone: 'ok', text: 'Provedor salvo no cofre AES-256-GCM.' });
      resetForm();
      await loadProviders();
      onProvidersChanged();
    } catch {
      setFeedback({ tone: 'err', text: 'Falha de conexão ao salvar provedor.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (p: CustomProviderPublicSpec) => {
    setFeedback(null);
    try {
      const res = await fetch('/api/providers', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: p.id,
          name: p.name,
          keyName: p.keyName,
          type: p.type,
          model: p.model,
          endpoint: p.endpoint,
          enabled: !p.enabled,
        }),
      });
      if (res.ok) {
        await loadProviders();
        onProvidersChanged();
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Não foi possível alterar o status.' });
    }
  };

  const handleTest = async (id: string) => {
    if (testingId) return;
    setTestingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/providers/${encodeURIComponent(id)}/test`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        result?: { ok: boolean; latencyMs: number; statusText: string };
      } | null;
      if (!res.ok || !data?.ok || !data.result) {
        setFeedback({ tone: 'err', text: data?.error || 'Erro ao testar provedor.' });
      } else {
        setFeedback({
          tone: data.result.ok ? 'ok' : 'err',
          text: `${data.result.statusText} (${data.result.latencyMs}ms)`,
        });
        await loadProviders();
        onProvidersChanged();
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Erro de rede ao testar provedor.' });
    } finally {
      setTestingId(null);
    }
  };

  const handleRotateKey = async (id: string) => {
    if (!rotateValue.trim()) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/providers/${encodeURIComponent(id)}/rotate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: rotateValue.trim() }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ tone: 'err', text: data?.error || 'Falha ao rotacionar chave.' });
        return;
      }
      setRotatingId(null);
      setRotateValue('');
      setFeedback({ tone: 'ok', text: 'Chave rotacionada e recriptografada no servidor.' });
      await loadProviders();
    } catch {
      setFeedback({ tone: 'err', text: 'Erro ao rotacionar chave.' });
    }
  };

  const handleDelete = async (id: string) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/providers/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        setFeedback({ tone: 'ok', text: 'Provedor removido do cofre.' });
        await loadProviders();
        onProvidersChanged();
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Erro ao remover provedor.' });
    }
  };

  return (
    <div className="space-y-3">
      <div
        className={`rounded-2xl border p-3.5 text-xs ${
          masterKeyConfigured
            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
            : 'border-amber-500/25 bg-amber-500/10 text-amber-200'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {masterKeyConfigured ? (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          )}
          <div className="min-w-0">
            <p className="font-semibold text-[#F3F2F4]">
              Cofre AES-256-GCM no Servidor
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
              {masterKeyConfigured
                ? 'LOID_VAULT_MASTER_KEY configurada. Chaves são criptografadas em repouso no servidor e nunca vão para o navegador ou localStorage.'
                : 'Sessão protegida com AES-256-GCM efêmero. Defina LOID_VAULT_MASTER_KEY no ambiente para manter chaves após reinicializações.'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#D8D8E0]">
          Provedores &amp; Chaves ({providers.length})
        </p>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setFormOpen(true);
          }}
          className="loid-liquid-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Adicionar provedor</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-[#C83249]/40 bg-[#C83249]/15 text-[#FFB4BF]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {formOpen && (
        <div className="rounded-2xl border border-[#C83249]/35 bg-[#101017] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#F3F2F4]">
              {editingId ? 'Editar provedor' : 'Novo provedor externo'}
            </span>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Fechar formulário de provedor"
              className="grid h-7 w-7 place-items-center rounded-lg text-[#9693A0] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="prov-name" className="block text-[11px] text-[#9693A0]">
                Nome exibido
              </label>
              <input
                id="prov-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: DeepSeek Coding"
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prov-keyname" className="block text-[11px] text-[#9693A0]">
                Rótulo da chave
              </label>
              <input
                id="prov-keyname"
                type="text"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Ex.: DeepSeek Particular"
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="prov-type" className="block text-[11px] text-[#9693A0]">
                Formato / Protocolo
              </label>
              <select
                id="prov-type"
                value={type}
                onChange={(e) => setType(e.target.value as 'openai' | 'anthropic' | 'get-prompt')}
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
              >
                <option value="openai">OpenAI Compatible</option>
                <option value="anthropic">Anthropic Messages</option>
                <option value="get-prompt">Endpoint GET (?prompt=...)</option>
              </select>
            </div>
            <div>
              <label htmlFor="prov-model" className="block text-[11px] text-[#9693A0]">
                ID do Modelo
              </label>
              <input
                id="prov-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Ex.: gpt-4o-mini ou claude-sonnet-4"
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prov-endpoint" className="block text-[11px] text-[#9693A0]">
              URL do Endpoint HTTPS
            </label>
            <input
              id="prov-endpoint"
              type="url"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="https://api.openai.com/v1/chat/completions"
              className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 font-mono text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
            />
          </div>

          {type !== 'get-prompt' && (
            <div>
              <label htmlFor="prov-apikey" className="block text-[11px] text-[#9693A0]">
                {editingId ? 'Nova API Key (opcional para manter a atual)' : 'API Key (gravada apenas no cofre)'}
              </label>
              <input
                id="prov-apikey"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 font-mono text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="prov-priority" className="block text-[11px] text-[#9693A0]">
                Prioridade (menor = antes)
              </label>
              <input
                id="prov-priority"
                type="number"
                min={1}
                max={999}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
              />
            </div>
            <label className="mt-5 flex items-center gap-2 text-xs text-[#D8D8E0]">
              <input
                type="checkbox"
                checked={fallbackEnabled}
                onChange={(e) => setFallbackEnabled(e.target.checked)}
                className="accent-[#C83249]"
              />
              <span>Fallback automático LOID</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-[#D8D8E0]">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={capVision} onChange={(e) => setCapVision(e.target.checked)} className="accent-[#C83249]" />
              <span>Visão</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={capFiles} onChange={(e) => setCapFiles(e.target.checked)} className="accent-[#C83249]" />
              <span>Arquivos</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={capReasoning} onChange={(e) => setCapReasoning(e.target.checked)} className="accent-[#C83249]" />
              <span>Raciocínio</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={capStreaming} onChange={(e) => setCapStreaming(e.target.checked)} className="accent-[#C83249]" />
              <span>Streaming</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="loid-liquid-btn h-9 rounded-xl px-3 text-xs text-[#D8D8E0]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !name.trim() || !model.trim() || !endpoint.trim()}
              className="loid-liquid-accent inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-45"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Salvar no Cofre</span>
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-xs text-[#9693A0]">
          <Loader2 className="h-4 w-4 animate-spin text-[#E05267]" />
          <span>Consultando provedores do cofre…</span>
        </div>
      ) : providers.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#101017] p-4 text-center text-xs text-[#9693A0]">
          Nenhum provedor particular cadastrado ainda. Os motores integrados do LOID seguem ativos normalmente.
        </div>
      ) : (
        <div className="space-y-2.5">
          {providers.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-white/[0.08] bg-[#101017] p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#F3F2F4]">{p.name}</span>
                    <span className="rounded bg-[#C83249]/18 px-1.5 py-0.5 text-[10px] font-medium text-[#E05267]">
                      {p.keyName}
                    </span>
                    {p.keyHint && (
                      <span className="font-mono text-[10px] text-[#9693A0]">{p.keyHint}</span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[#9693A0]">
                    {p.type} · {p.model}
                  </p>
                </div>

                {p.source === 'vault' && (
                  <button
                    type="button"
                    onClick={() => handleToggleEnabled(p)}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                      p.enabled
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/[0.07] text-[#9693A0]'
                    }`}
                  >
                    {p.enabled ? 'Ativo' : 'Pausado'}
                  </button>
                )}
              </div>

              {p.lastTestResult && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      p.lastTestResult.ok ? 'text-emerald-400' : 'text-[#E05267]'
                    }`}
                  />
                  <span className="truncate text-[#D8D8E0]">
                    {p.lastTestResult.statusText} ({p.lastTestResult.latencyMs}ms)
                  </span>
                </div>
              )}

              {p.source === 'vault' && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleTest(p.id)}
                    disabled={testingId === p.id}
                    className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] text-[#F3F2F4]"
                  >
                    {testingId === p.id ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#E05267]" />
                    ) : (
                      <Activity className="h-3 w-3 text-[#E05267]" />
                    )}
                    <span>Testar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRotatingId(rotatingId === p.id ? null : p.id);
                      setRotateValue('');
                    }}
                    className="loid-liquid-btn inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] text-[#D8D8E0]"
                  >
                    <KeyRound className="h-3 w-3" />
                    <span>Rotacionar chave</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEdit(p)}
                    aria-label={`Editar provedor ${p.name}`}
                    className="loid-liquid-btn grid h-8 w-8 place-items-center rounded-lg text-[#D8D8E0]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    aria-label={`Remover provedor ${p.name}`}
                    className="loid-liquid-btn grid h-8 w-8 place-items-center rounded-lg text-[#9693A0] hover:text-[#E05267]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}

              {rotatingId === p.id && (
                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="password"
                    autoComplete="off"
                    value={rotateValue}
                    onChange={(e) => setRotateValue(e.target.value)}
                    placeholder="Cole a nova API Key…"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-[#08080C] px-2.5 font-mono text-xs text-[#F3F2F4] focus:border-[#C83249] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRotateKey(p.id)}
                    disabled={rotateValue.trim().length < 6}
                    className="loid-liquid-accent inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white disabled:opacity-45"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Aplicar</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
