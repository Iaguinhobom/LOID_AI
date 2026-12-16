import {
  ArrowUpRight,
  Compass,
  Download,
  FileUp,
  Film,
  Globe,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  Music,
  Play,
  Search,
  Sparkles,
  Upload,
  Video,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { LoidApiEndpointSpec, LoidApiParamSpec, LoidCatalogResponse } from '../types/chat';
import {
  buildExecutionParams,
  formatFriendlyApiError,
  getFriendlyParamLabel,
  inferParamUiControl,
  isInternalHiddenParam,
  SIMPLE_TASK_CARDS,
  validateEndpointParams,
  type SimpleTaskCard,
} from '../utils/apiHubHelpers';
import { LoidSelect } from './LoidSelect';

interface ApiHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendResultToChat: (title: string, summaryMarkdown: string) => void;
  onOpenSoraStudio?: (initialPrompt?: string) => void;
}

interface RunOutputState {
  ok: boolean;
  status: number;
  url?: string;
  contentType?: string;
  data?: unknown;
  binaryBase64?: string;
  error?: string;
}

const TASK_ICONS: Record<string, typeof Sparkles> = {
  'sora-video': Video,
  'ai-image': ImagePlus,
  'ai-chat': MessageSquare,
  'voice-tts': Mic,
  transcribe: Upload,
  'music-download': Music,
  'movies-series': Film,
  'web-search': Globe,
  'tools-vision': Wand2,
};

function collectMediaUrls(obj: unknown, depth = 0): {
  images: string[];
  audios: string[];
  videos: string[];
} {
  const images = new Set<string>();
  const audios = new Set<string>();
  const videos = new Set<string>();

  const walk = (val: unknown, d: number) => {
    if (d > 5 || val == null) return;
    if (typeof val === 'string') {
      const s = val.trim();
      if (/^data:image\//i.test(s)) {
        images.add(s);
        return;
      }
      if (/^data:audio\//i.test(s)) {
        audios.add(s);
        return;
      }
      if (/^data:video\//i.test(s)) {
        videos.add(s);
        return;
      }
      if (/^https?:\/\//i.test(s) || /^\/api\/media\//i.test(s)) {
        if (/\.(mp4|webm|mov)(\?|$)/i.test(s)) {
          videos.add(s);
        } else if (/\.(wav|mp3|ogg|m4a|mpga)(\?|$)/i.test(s)) {
          audios.add(s);
        } else if (
          /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(s) ||
          /qrserver\.com|yotools\.net|nekos\.best|avatars\.githubusercontent/i.test(s)
        ) {
          images.add(s);
        }
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val.slice(0, 12)) walk(item, d + 1);
      return;
    }
    if (typeof val === 'object') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (typeof v === 'string' && (/^https?:\/\//i.test(v) || /^\/api\/media\//i.test(v))) {
          if (/(video|mp4)/i.test(k)) {
            videos.add(v);
          } else if (/(image|avatar|thumb|thumbnail|poster|cover|icon|qr)/i.test(k)) {
            images.add(v);
          } else if (/(audio|voice|mp3|wav)/i.test(k)) {
            audios.add(v);
          }
        }
        walk(v, d + 1);
      }
    }
  };

  walk(obj, depth);
  return {
    images: [...images].slice(0, 6),
    audios: [...audios].slice(0, 3),
    videos: [...videos].slice(0, 2),
  };
}

function readFileAsBase64Payload(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(
        JSON.stringify({
          __file__: true,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64,
        })
      );
    };
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export function ApiHubModal({
  isOpen,
  onClose,
  onSendResultToChat,
  onOpenSoraStudio,
}: ApiHubModalProps) {
  const [hubMode, setHubMode] = useState<'simple' | 'advanced'>('simple');
  const [catalog, setCatalog] = useState<LoidCatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Simple Mode state
  const [activeTask, setActiveTask] = useState<SimpleTaskCard>(SIMPLE_TASK_CARDS[1]);

  // Advanced Mode state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSource, setActiveSource] = useState<'all' | 'core' | 'neural'>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedEndpoint, setSelectedEndpoint] = useState<LoidApiEndpointSpec | null>(null);

  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [uploadedFileNames, setUploadedFileNames] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutputState | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  const resolveTaskEndpoint = (
    task: SimpleTaskCard,
    endpoints: LoidApiEndpointSpec[]
  ): LoidApiEndpointSpec | null => {
    for (const p of task.preferredPaths) {
      const found = endpoints.find((e) => e.path.toLowerCase() === p.toLowerCase());
      if (found) return found;
    }
    for (const p of task.preferredPaths) {
      const found = endpoints.find((e) => e.path.toLowerCase().includes(p.toLowerCase()));
      if (found) return found;
    }
    return endpoints[0] || null;
  };

  useEffect(() => {
    if (!isOpen || catalog) return;
    setLoadingCatalog(true);
    fetch('/api/catalog', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: LoidCatalogResponse | null) => {
        if (data && Array.isArray(data.endpoints)) {
          setCatalog(data);
          const initialTask = SIMPLE_TASK_CARDS[1];
          const first = resolveTaskEndpoint(initialTask, data.endpoints) || data.endpoints[0];
          if (first) {
            setSelectedEndpoint(first);
            const defaults: Record<string, string> = {};
            for (const p of first.params) {
              if (initialTask.defaultParams?.[p.n]) defaults[p.n] = initialTask.defaultParams[p.n];
              else if (p.d) defaults[p.n] = p.d;
            }
            setParamValues(defaults);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  }, [isOpen, catalog]);

  const sourceScopedEndpoints = useMemo(() => {
    if (!catalog) return [];
    if (activeSource === 'all') return catalog.endpoints;
    return catalog.endpoints.filter((e) => (e.source || 'neural') === activeSource);
  }, [catalog, activeSource]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ep of sourceScopedEndpoints) {
      counts.set(ep.cat, (counts.get(ep.cat) || 0) + 1);
    }
    return [...counts.entries()].map(([id, count]) => ({
      id,
      label: catalog?.categories[id] || id,
      count,
    }));
  }, [sourceScopedEndpoints, catalog]);

  const filteredEndpoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceScopedEndpoints.filter((ep) => {
      if (activeCategory !== 'all' && ep.cat !== activeCategory) return false;
      if (!q) return true;
      return (
        ep.name.toLowerCase().includes(q) ||
        ep.path.toLowerCase().includes(q) ||
        ep.desc.toLowerCase().includes(q)
      );
    });
  }, [sourceScopedEndpoints, activeCategory, searchQuery]);

  const coreCount = useMemo(
    () => catalog?.endpoints.filter((e) => e.source === 'core').length ?? 0,
    [catalog]
  );
  const neuralCount = useMemo(
    () => catalog?.endpoints.filter((e) => (e.source || 'neural') === 'neural').length ?? 0,
    [catalog]
  );

  if (!isOpen) return null;

  const totalEndpointsCount = catalog?.endpoints.length ?? 0;

  const applyEndpointSelection = (ep: LoidApiEndpointSpec, taskDefaults?: Record<string, string>) => {
    setSelectedEndpoint(ep);
    setOutput(null);
    setValidationError(null);
    setUploadedFileNames({});
    const defaults: Record<string, string> = {};
    for (const p of ep.params) {
      if (taskDefaults && taskDefaults[p.n] !== undefined) {
        defaults[p.n] = taskDefaults[p.n];
      } else if (p.d) {
        defaults[p.n] = p.d;
      }
    }
    setParamValues(defaults);
  };

  const handleSelectTaskCard = (task: SimpleTaskCard) => {
    if (task.actionType === 'sora-modal') {
      if (onOpenSoraStudio) {
        onClose();
        onOpenSoraStudio();
        return;
      }
    }
    setActiveTask(task);
    if (catalog) {
      const ep = resolveTaskEndpoint(task, catalog.endpoints);
      if (ep) applyEndpointSelection(ep, task.defaultParams);
    }
  };

  const handleRun = async () => {
    if (!selectedEndpoint || running) return;
    const isSimple = hubMode === 'simple';
    const fixedParams = isSimple ? activeTask.fixedParams : undefined;
    const errMsg = validateEndpointParams(selectedEndpoint, paramValues, isSimple, fixedParams);
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }

    setValidationError(null);
    setRunning(true);
    setOutput(null);

    try {
      const executionParams = buildExecutionParams(selectedEndpoint, paramValues, fixedParams);
      const res = await fetch('/api/apis/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: selectedEndpoint.path,
          method: selectedEndpoint.method,
          source: selectedEndpoint.source,
          params: executionParams,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as RunOutputState;
      const ok = Boolean(data.ok ?? res.ok);
      const status = data.status || res.status;
      setOutput({
        ok,
        status,
        url: data.url,
        contentType: data.contentType,
        data: data.data ?? data,
        binaryBase64: data.binaryBase64,
        error: ok ? undefined : formatFriendlyApiError(status, data.error),
      });
    } catch (err) {
      setOutput({
        ok: false,
        status: 502,
        error: formatFriendlyApiError(
          502,
          err instanceof Error ? err.message : 'Erro ao executar endpoint.'
        ),
      });
    } finally {
      setRunning(false);
    }
  };

  const media = output
    ? collectMediaUrls(output.binaryBase64 ? [output.binaryBase64, output.data] : output.data)
    : { images: [], audios: [], videos: [] };

  const visibleParams = useMemo(() => {
    if (!selectedEndpoint) return [];
    if (hubMode === 'advanced') return selectedEndpoint.params;
    return selectedEndpoint.params.filter(
      (p) => !isInternalHiddenParam(p.n, selectedEndpoint.path, activeTask.fixedParams)
    );
  }, [selectedEndpoint, hubMode, activeTask.fixedParams]);

  const handleSendChat = () => {
    if (!selectedEndpoint || !output) return;
    const lines: string[] = [
      `Resultado da ferramenta **${selectedEndpoint.name}** (\`${selectedEndpoint.path}\`):`,
      '',
    ];
    for (const img of media.images.slice(0, 2)) {
      lines.push(`![${selectedEndpoint.name}](${img})`);
      lines.push('');
    }
    for (const vid of media.videos.slice(0, 1)) {
      lines.push(':::video', `title: ${selectedEndpoint.name}`, `directUrl: ${vid}`, `url: ${vid}`, ':::');
      lines.push('');
    }
    for (const aud of media.audios.slice(0, 1)) {
      lines.push(':::audio', `title: ${selectedEndpoint.name}`, `url: ${aud}`, ':::');
      lines.push('');
    }
    if (output.data && media.images.length === 0 && media.videos.length === 0) {
      lines.push('```json');
      lines.push(JSON.stringify(output.data, null, 2).slice(0, 4500));
      lines.push('```');
    }
    onSendResultToChat(selectedEndpoint.name, lines.join('\n'));
    onClose();
  };

  const renderParamField = (p: LoidApiParamSpec) => {
    const control = inferParamUiControl(p);
    const label = hubMode === 'simple' ? getFriendlyParamLabel(p.n) : p.n;
    const value = paramValues[p.n] ?? p.d ?? '';
    const fullSpan = control === 'textarea' || control === 'json' || control === 'file';

    return (
      <div key={p.n} className={`space-y-1.5 ${fullSpan ? 'sm:col-span-2' : ''}`}>
        <label
          htmlFor={`param-${p.n}`}
          className="flex items-center justify-between gap-2 text-xs font-medium text-[#D8D8E0]"
        >
          <span>
            {label}
            {p.r && <span className="ml-1 text-[#E05267]">*</span>}
          </span>
          {p.h && (
            <span className="max-w-[200px] truncate text-[11px] text-[#9693A0]" title={p.h}>
              {p.h}
            </span>
          )}
        </label>

        {control === 'enum' && p.e && (
          <LoidSelect
            id={`param-${p.n}`}
            ariaLabel={`Parâmetro ${label}`}
            value={value || p.e[0] || ''}
            onChange={(val) => {
              setParamValues((prev) => ({ ...prev, [p.n]: val }));
              if (validationError) setValidationError(null);
            }}
            options={p.e.map((opt) => ({ value: opt, label: opt }))}
          />
        )}

        {control === 'boolean' && (
          <div className="flex items-center gap-2">
            {['true', 'false'].map((boolVal) => {
              const active = (value || 'false').toLowerCase() === boolVal;
              return (
                <button
                  key={boolVal}
                  type="button"
                  onClick={() => setParamValues((prev) => ({ ...prev, [p.n]: boolVal }))}
                  className={`h-9 rounded-xl border px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#C83249] bg-[#C83249]/20 text-white'
                      : 'border-white/[0.08] bg-[#08080C] text-[#9693A0] hover:text-white'
                  }`}
                >
                  {boolVal === 'true' ? 'Sim (true)' : 'Não (false)'}
                </button>
              );
            })}
          </div>
        )}

        {control === 'file' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="loid-liquid-btn inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-xs font-medium text-[#F3F2F4]">
              <FileUp className="h-3.5 w-3.5 text-[#E05267]" />
              <span>
                {uploadedFileNames[p.n]
                  ? `Arquivo: ${uploadedFileNames[p.n]}`
                  : 'Enviar arquivo do dispositivo'}
              </span>
              <input
                id={`param-${p.n}`}
                type="file"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const encoded = await readFileAsBase64Payload(file);
                    setUploadedFileNames((prev) => ({ ...prev, [p.n]: file.name }));
                    setParamValues((prev) => ({ ...prev, [p.n]: encoded }));
                    if (validationError) setValidationError(null);
                  } catch (err) {
                    setValidationError(
                      err instanceof Error ? err.message : 'Erro ao carregar arquivo.'
                    );
                  }
                }}
              />
            </label>
            {uploadedFileNames[p.n] && (
              <button
                type="button"
                onClick={() => {
                  setUploadedFileNames((prev) => {
                    const next = { ...prev };
                    delete next[p.n];
                    return next;
                  });
                  setParamValues((prev) => ({ ...prev, [p.n]: '' }));
                }}
                className="h-9 rounded-xl border border-white/[0.1] px-2.5 text-xs text-[#9693A0] hover:text-white"
              >
                Remover
              </button>
            )}
          </div>
        )}

        {(control === 'textarea' || control === 'json') && (
          <textarea
            id={`param-${p.n}`}
            rows={control === 'json' ? 3 : 2}
            value={value}
            onChange={(e) => {
              setParamValues((prev) => ({ ...prev, [p.n]: e.target.value }));
              if (validationError) setValidationError(null);
            }}
            placeholder={
              control === 'json'
                ? p.d || '[{"role":"user","content":"Olá"}]'
                : p.h || p.d || `Digite ${label.toLowerCase()}…`
            }
            className={`w-full resize-y rounded-xl border border-white/[0.1] bg-[#08080C] p-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none ${
              control === 'json' ? 'font-mono' : ''
            }`}
          />
        )}

        {(control === 'text' || control === 'number') && (
          <input
            id={`param-${p.n}`}
            type={control === 'number' ? 'number' : 'text'}
            value={value}
            onChange={(e) => {
              setParamValues((prev) => ({ ...prev, [p.n]: e.target.value }));
              if (validationError) setValidationError(null);
            }}
            placeholder={p.h || p.d || `Digite ${label.toLowerCase()}…`}
            className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
          />
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="apihub-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/78 p-2.5 backdrop-blur-md sm:p-5"
    >
      <div className="loid-glass-elevated loid-animate-in flex h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl">
        {/* Header with Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#C83249]/35 bg-[#C83249]/15 text-[#E05267]">
              <Compass className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-[#9693A0]">
                {hubMode === 'simple'
                  ? 'Modo Guiado · Escolha o que deseja fazer'
                  : 'Modo Desenvolvedor · Catálogo Unificado LOID'}
              </p>
              <h2 id="apihub-title" className="truncate text-base font-bold text-[#F3F2F4] sm:text-lg">
                Central de APIs {totalEndpointsCount > 0 ? `(${totalEndpointsCount})` : ''}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Modo da Central de APIs"
              className="inline-flex rounded-xl border border-white/[0.08] bg-[#08080C] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={hubMode === 'simple'}
                onClick={() => setHubMode('simple')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  hubMode === 'simple' ? 'bg-[#C83249] text-white' : 'text-[#9693A0] hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Modo Simples</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hubMode === 'advanced'}
                onClick={() => setHubMode('advanced')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  hubMode === 'advanced'
                    ? 'bg-[#C83249] text-white'
                    : 'text-[#9693A0] hover:text-white'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Modo Avançado</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Central de APIs"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-[#101017] text-[#D8D8E0] transition-colors hover:bg-[#191923] hover:text-[#F3F2F4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ADVANCED MODE: Search, Source Tabs & Categories */}
        {hubMode === 'advanced' && (
          <div className="space-y-2.5 border-b border-white/[0.08] bg-[#101017]/60 px-4 py-3 sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex min-w-0 flex-1 items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#9693A0]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Buscar em ${totalEndpointsCount || 'todas as'} APIs (ex.: sora, gpt, tts, movie, translate)…`}
                  className="h-10 w-full min-w-0 rounded-xl border border-white/[0.1] bg-[#08080C] pl-9 pr-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/75 focus:border-[#C83249] focus:outline-none"
                />
              </div>

              <div className="flex max-w-full shrink-0 items-center overflow-x-auto rounded-xl border border-white/[0.08] bg-[#08080C] p-0.5">
                {[
                  { id: 'all', label: `Todas (${totalEndpointsCount})` },
                  { id: 'neural', label: `Neural (${neuralCount})` },
                  { id: 'core', label: `Core (${coreCount})` },
                ].map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      setActiveSource(src.id as 'all' | 'core' | 'neural');
                      setActiveCategory('all');
                    }}
                    className={`min-h-[34px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeSource === src.id
                        ? 'bg-[#C83249] text-white'
                        : 'text-[#9693A0] hover:text-[#F3F2F4]'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex max-h-24 flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-y-auto sm:pb-0">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeCategory === 'all'
                    ? 'bg-[#C83249] text-white'
                    : 'border border-white/[0.08] bg-[#101017] text-[#D8D8E0] hover:bg-[#191923] hover:text-[#F3F2F4]'
                }`}
              >
                Todas ({sourceScopedEndpoints.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeCategory === cat.id
                      ? 'bg-[#C83249] text-white'
                      : 'border border-white/[0.08] bg-[#101017] text-[#D8D8E0] hover:bg-[#191923] hover:text-[#F3F2F4]'
                  }`}
                >
                  {cat.label} ({cat.count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main 2-column area */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[310px_minmax(0,1fr)]">
          {/* Left Column: Simple Task Cards OR Advanced Endpoint List */}
          <div className="max-h-60 overflow-y-auto border-b border-white/[0.08] bg-[#08080C] p-2.5 md:max-h-none md:border-r md:border-b-0">
            {loadingCatalog ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#9693A0]">
                <Loader2 className="h-4 w-4 animate-spin text-[#E05267]" />
                <span>Carregando catálogo unificado…</span>
              </div>
            ) : hubMode === 'simple' ? (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-1">
                {SIMPLE_TASK_CARDS.map((card) => {
                  const Icon = TASK_ICONS[card.id] || Sparkles;
                  const active = activeTask.id === card.id && card.actionType !== 'sora-modal';
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleSelectTaskCard(card)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#C83249]/60 bg-[#C83249]/15 text-[#F3F2F4]'
                          : 'border-white/[0.06] bg-[#101017]/65 text-[#D8D8E0] hover:border-white/[0.14] hover:bg-[#191923]'
                      }`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#C83249]/20 text-[#E05267]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                            {card.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[#E05267]">
                            {card.badge}
                          </span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-[#9693A0]">
                          {card.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : filteredEndpoints.length === 0 ? (
              <p className="p-4 text-center text-xs text-[#9693A0]">
                Nenhuma API encontrada para esse filtro.
              </p>
            ) : (
              <div className="space-y-1">
                {filteredEndpoints.slice(0, 260).map((ep) => {
                  const active =
                    selectedEndpoint?.path === ep.path &&
                    selectedEndpoint?.method === ep.method &&
                    selectedEndpoint?.source === ep.source;
                  return (
                    <button
                      key={`${ep.source || 'neural'}:${ep.method}:${ep.path}`}
                      type="button"
                      onClick={() => applyEndpointSelection(ep)}
                      className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#C83249]/55 bg-[#C83249]/15 text-[#F3F2F4]'
                          : 'border-transparent bg-transparent text-[#D8D8E0] hover:bg-[#191923] hover:text-[#F3F2F4]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{ep.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-[#E05267]">
                          {ep.method} · {ep.source === 'core' ? 'CORE' : 'NEURAL'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#9693A0]">
                        {ep.path}
                      </p>
                    </button>
                  );
                })}
                {filteredEndpoints.length > 260 && (
                  <p className="px-3 py-2 text-center text-[11px] text-[#9693A0]">
                    Mostrando 260 de {filteredEndpoints.length} resultados. Refine a busca acima.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Execution Runner */}
          <div className="flex min-h-0 flex-col overflow-y-auto bg-[#101017]/35 p-4 sm:p-5">
            {selectedEndpoint ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                  <div className="min-w-0 flex-1">
                    {hubMode === 'advanced' ? (
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="font-semibold text-[#E05267]">{selectedEndpoint.method}</span>
                        <span className="text-white/25">·</span>
                        <span className="text-[#9693A0]">
                          {selectedEndpoint.source === 'core' ? 'LOID Core' : 'LOID Neural'}
                        </span>
                        <span className="text-white/25">·</span>
                        <code className="break-all text-[#D8D8E0]">{selectedEndpoint.path}</code>
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] font-semibold text-[#E05267]">
                        {activeTask.badge} · Pronto para executar
                      </span>
                    )}

                    <h3 className="mt-1 text-base font-bold text-[#F3F2F4]">
                      {hubMode === 'simple' ? activeTask.title : selectedEndpoint.name}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#9693A0]">
                      {hubMode === 'simple' ? activeTask.subtitle : selectedEndpoint.desc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleRun}
                    disabled={running}
                    className="loid-liquid-accent inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                  >
                    {running ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    <span>{running ? 'Executando…' : hubMode === 'simple' ? 'Gerar / Executar' : 'Executar API'}</span>
                  </button>
                </div>

                {/* Task endpoint switcher in Simple Mode if multiple verified paths exist */}
                {hubMode === 'simple' && activeTask.preferredPaths.length > 1 && catalog && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#9693A0]">Motor:</span>
                    {activeTask.preferredPaths
                      .map((p) =>
                        catalog.endpoints.find((e) => e.path.toLowerCase() === p.toLowerCase())
                      )
                      .filter((ep): ep is LoidApiEndpointSpec => Boolean(ep))
                      .map((ep) => {
                        const isCurr = selectedEndpoint.path === ep.path;
                        return (
                          <button
                            key={ep.path}
                            type="button"
                            onClick={() => applyEndpointSelection(ep, activeTask.defaultParams)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              isCurr
                                ? 'bg-[#C83249] text-white'
                                : 'border border-white/[0.08] bg-[#08080C] text-[#9693A0] hover:text-white'
                            }`}
                          >
                            {ep.name}
                          </button>
                        );
                      })}
                  </div>
                )}

                {visibleParams.length > 0 ? (
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {visibleParams.map(renderParamField)}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-white/[0.06] bg-[#08080C]/50 px-3 py-2.5 text-xs text-[#9693A0]">
                    Nenhum parâmetro adicional necessário — clique em Executar para rodar agora.
                  </p>
                )}

                {validationError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-[#C83249]/45 bg-[#C83249]/15 px-3 py-2 text-xs font-medium text-[#FFB4BF]"
                  >
                    {validationError}
                  </p>
                )}

                {output && (
                  <div className="mt-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          output.ok ? 'text-emerald-400' : 'text-[#E05267]'
                        }`}
                      >
                        {output.ok ? `Resposta pronta (HTTP ${output.status})` : `Aviso (HTTP ${output.status})`}
                      </span>

                      <div className="flex items-center gap-2">
                        {output.data !== undefined && (
                          <button
                            type="button"
                            onClick={() => setShowRawJson((v) => !v)}
                            className="inline-flex h-8 items-center rounded-lg border border-white/[0.1] bg-[#08080C] px-2.5 text-[11px] text-[#9693A0] hover:text-white"
                          >
                            {showRawJson ? 'Ocultar JSON' : 'Ver JSON'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSendChat}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#C83249]/40 bg-[#C83249]/15 px-3 text-xs font-medium text-[#F3F2F4] hover:bg-[#C83249]/25"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#E05267]" />
                          <span>Enviar resultado para o Chat</span>
                        </button>
                      </div>
                    </div>

                    {output.error && (
                      <div className="rounded-xl border border-[#C83249]/35 bg-[#191116] p-3 text-xs text-[#FFB4BF]">
                        {output.error}
                      </div>
                    )}

                    {media.videos.length > 0 && (
                      <div className="space-y-2">
                        {media.videos.map((vUrl, idx) => (
                          <div key={idx} className="space-y-2">
                            <video
                              controls
                              playsInline
                              preload="metadata"
                              src={vUrl}
                              className="max-h-72 w-full rounded-xl bg-black"
                            />
                            <a
                              href={vUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="loid-liquid-btn inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] text-[#F3F2F4]"
                            >
                              <Download className="h-3 w-3 text-[#E05267]" />
                              <span>Baixar vídeo</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    )}

                    {media.images.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {media.images.map((imgUrl, idx) => (
                          <div
                            key={idx}
                            className="group relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#08080C]"
                          >
                            <img
                              src={imgUrl}
                              alt={`${selectedEndpoint.name} ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="max-h-56 w-full object-contain"
                            />
                            <div className="flex items-center justify-between border-t border-white/[0.08] bg-black/75 px-2.5 py-1.5 text-[11px]">
                              <a
                                href={imgUrl}
                                download={`loid-api-${idx + 1}.png`}
                                className="inline-flex items-center gap-1 text-[#F3F2F4] hover:text-[#E05267]"
                              >
                                <Download className="h-3 w-3" />
                                <span>Baixar</span>
                              </a>
                              <a
                                href={imgUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#9693A0] hover:text-white"
                              >
                                <span>Abrir</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {media.audios.length > 0 && (
                      <div className="space-y-2">
                        {media.audios.map((audioUrl, idx) => (
                          <div key={idx} className="space-y-1.5 rounded-xl border border-white/[0.08] bg-[#08080C] p-2.5">
                            <audio controls preload="metadata" src={audioUrl} className="w-full" />
                            <a
                              href={audioUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-[#E05267] hover:underline"
                            >
                              <Download className="h-3 w-3" />
                              <span>Baixar áudio</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    )}

                    {(showRawJson ||
                      hubMode === 'advanced' ||
                      (media.images.length === 0 &&
                        media.videos.length === 0 &&
                        media.audios.length === 0)) &&
                      output.data !== undefined && (
                        <pre className="max-h-72 overflow-auto rounded-xl border border-white/[0.08] bg-[#08080C] p-3.5 font-mono text-xs leading-relaxed text-[#D8D8E0]">
                          {typeof output.data === 'string'
                            ? output.data
                            : JSON.stringify(output.data, null, 2)}
                        </pre>
                      )}
                  </div>
                )}
              </>
            ) : (
              <p className="py-12 text-center text-sm text-[#9693A0]">
                Selecione uma ferramenta ou API à esquerda para executar no LOID AI.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
