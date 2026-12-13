import {
  ArrowUpRight,
  Compass,
  Loader2,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ObitoTechCatalogResponse, ObitoTechEndpointSpec } from '../types/chat';
import { LoidSelect } from './LoidSelect';

interface ApiHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendResultToChat: (title: string, summaryMarkdown: string) => void;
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
      if (/^https?:\/\//i.test(s)) {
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
        if (typeof v === 'string' && /^https?:\/\//i.test(v)) {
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

export function ApiHubModal({ isOpen, onClose, onSendResultToChat }: ApiHubModalProps) {
  const [catalog, setCatalog] = useState<ObitoTechCatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSource, setActiveSource] = useState<'all' | 'omegatech' | 'obitotech'>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedEndpoint, setSelectedEndpoint] = useState<ObitoTechEndpointSpec | null>(null);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<RunOutputState | null>(null);

  useEffect(() => {
    if (!isOpen || catalog) return;
    setLoadingCatalog(true);
    fetch('/api/catalog', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ObitoTechCatalogResponse | null) => {
        if (data && Array.isArray(data.endpoints)) {
          setCatalog(data);
          const first = data.endpoints[0];
          if (first) {
            setSelectedEndpoint(first);
            const defaults: Record<string, string> = {};
            for (const p of first.params) {
              if (p.d) defaults[p.n] = p.d;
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
    return catalog.endpoints.filter((e) => (e.source || 'obitotech') === activeSource);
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

  const omegaCount = useMemo(
    () => catalog?.endpoints.filter((e) => e.source === 'omegatech').length ?? 0,
    [catalog]
  );
  const obitoCount = useMemo(
    () => catalog?.endpoints.filter((e) => (e.source || 'obitotech') === 'obitotech').length ?? 0,
    [catalog]
  );

  if (!isOpen) return null;

  const handleSelectEndpoint = (ep: ObitoTechEndpointSpec) => {
    setSelectedEndpoint(ep);
    setOutput(null);
    const defaults: Record<string, string> = {};
    for (const p of ep.params) {
      if (p.d) defaults[p.n] = p.d;
    }
    setParamValues(defaults);
  };

  const handleRun = async () => {
    if (!selectedEndpoint || running) return;
    setRunning(true);
    setOutput(null);
    try {
      const res = await fetch('/api/apis/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: selectedEndpoint.path,
          method: selectedEndpoint.method,
          source: selectedEndpoint.source,
          params: paramValues,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as RunOutputState;
      setOutput({
        ok: Boolean(data.ok ?? res.ok),
        status: data.status || res.status,
        url: data.url,
        contentType: data.contentType,
        data: data.data ?? data,
        binaryBase64: data.binaryBase64,
        error: data.error,
      });
    } catch (err) {
      setOutput({
        ok: false,
        status: 502,
        error: err instanceof Error ? err.message : 'Erro ao executar endpoint.',
      });
    } finally {
      setRunning(false);
    }
  };

  const media = output
    ? collectMediaUrls(output.binaryBase64 ? [output.binaryBase64, output.data] : output.data)
    : { images: [], audios: [], videos: [] };

  const handleSendChat = () => {
    if (!selectedEndpoint || !output) return;
    const lines: string[] = [
      `Resultado da API **${selectedEndpoint.name}** (\`${selectedEndpoint.path}\`):`,
      '',
    ];
    for (const img of media.images.slice(0, 2)) {
      lines.push(`![${selectedEndpoint.name}](${img})`);
      lines.push('');
    }
    if (output.data) {
      lines.push('```json');
      lines.push(JSON.stringify(output.data, null, 2).slice(0, 4500));
      lines.push('```');
    }
    onSendResultToChat(selectedEndpoint.name, lines.join('\n'));
    onClose();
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
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#C83249]/35 bg-[#C83249]/15 text-[#E05267]">
              <Compass className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#9693A0]">
                Catálogo Unificado · OmegaTech &amp; ObitoTech
              </p>
              <h2 id="apihub-title" className="truncate text-base font-bold text-[#F3F2F4] sm:text-lg">
                Central de APIs ({catalog?.endpoints.length ?? '590+'})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Central de APIs"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-[#101017] text-[#D8D8E0] transition-colors hover:bg-[#191923] hover:text-[#F3F2F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search, Source Tabs & Categories */}
        <div className="space-y-2.5 border-b border-white/[0.08] bg-[#101017]/60 px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#9693A0]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar em 590+ APIs (ex.: veo3, wan, gpt, youtube, spotify, tts, github, anime)…"
                className="h-10 w-full min-w-0 rounded-xl border border-white/[0.1] bg-[#08080C] pl-9 pr-3 text-sm text-[#F3F2F4] placeholder:text-[#9693A0]/75 focus:border-[#C83249] focus:outline-none"
              />
            </div>

            <div className="flex max-w-full shrink-0 items-center overflow-x-auto rounded-xl border border-white/[0.08] bg-[#08080C] p-0.5">
              {[
                { id: 'all', label: `Todas (${catalog?.endpoints.length ?? 0})` },
                { id: 'omegatech', label: `OmegaTech (${omegaCount})` },
                { id: 'obitotech', label: `ObitoTech (${obitoCount})` },
              ].map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    setActiveSource(src.id as 'all' | 'omegatech' | 'obitotech');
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

        {/* Main 2-column area */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)]">
          {/* Endpoint list */}
          <div className="max-h-52 overflow-y-auto border-b border-white/[0.08] bg-[#08080C] p-2.5 md:max-h-none md:border-r md:border-b-0">
            {loadingCatalog ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#9693A0]">
                <Loader2 className="h-4 w-4 animate-spin text-[#E05267]" />
                <span>Carregando 590+ APIs…</span>
              </div>
            ) : filteredEndpoints.length === 0 ? (
              <p className="p-4 text-center text-xs text-[#9693A0]">
                Nenhuma API encontrada para esse filtro.
              </p>
            ) : (
              <div className="space-y-1">
                {filteredEndpoints.slice(0, 220).map((ep) => {
                  const active =
                    selectedEndpoint?.path === ep.path &&
                    selectedEndpoint?.method === ep.method &&
                    selectedEndpoint?.source === ep.source;
                  return (
                    <button
                      key={`${ep.source || 'obitotech'}:${ep.method}:${ep.path}`}
                      type="button"
                      onClick={() => handleSelectEndpoint(ep)}
                      className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#C83249]/55 bg-[#C83249]/15 text-[#F3F2F4]'
                          : 'border-transparent bg-transparent text-[#D8D8E0] hover:bg-[#191923] hover:text-[#F3F2F4]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{ep.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-[#E05267]">
                          {ep.method} · {ep.source === 'omegatech' ? 'OT' : 'OB'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#9693A0]">
                        {ep.path}
                      </p>
                    </button>
                  );
                })}
                {filteredEndpoints.length > 220 && (
                  <p className="px-3 py-2 text-center text-[11px] text-[#9693A0]">
                    Mostrando 220 de {filteredEndpoints.length} resultados. Refine a busca acima.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Endpoint Runner */}
          <div className="flex min-h-0 flex-col overflow-y-auto bg-[#101017]/35 p-4 sm:p-5">
            {selectedEndpoint ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-[#E05267]">{selectedEndpoint.method}</span>
                      <span className="text-white/25">·</span>
                      <span className="text-[#9693A0]">
                        {selectedEndpoint.source === 'omegatech' ? 'OmegaTech' : 'ObitoTech'}
                      </span>
                      <span className="text-white/25">·</span>
                      <code className="break-all text-[#D8D8E0]">{selectedEndpoint.path}</code>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-[#F3F2F4]">
                      {selectedEndpoint.name}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#9693A0]">
                      {selectedEndpoint.desc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleRun}
                    disabled={running}
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[#C83249] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#D84158] disabled:opacity-50 whitespace-nowrap"
                  >
                    {running ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    <span>{running ? 'Executando…' : 'Executar API'}</span>
                  </button>
                </div>

                {selectedEndpoint.params.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedEndpoint.params.map((p) => (
                      <div key={p.n} className="space-y-1">
                        <label
                          htmlFor={`param-${p.n}`}
                          className="flex items-center justify-between gap-2 text-xs font-medium text-[#D8D8E0]"
                        >
                          <span>
                            {p.n}
                            {p.r && <span className="ml-1 text-[#E05267]">*</span>}
                          </span>
                          {p.h && (
                            <span className="max-w-[160px] truncate text-[11px] text-[#9693A0]">
                              {p.h}
                            </span>
                          )}
                        </label>
                        {p.e && p.e.length > 0 ? (
                          <LoidSelect
                            id={`param-${p.n}`}
                            ariaLabel={`Parâmetro ${p.n}`}
                            value={paramValues[p.n] ?? p.d ?? p.e[0] ?? ''}
                            onChange={(val) =>
                              setParamValues((prev) => ({ ...prev, [p.n]: val }))
                            }
                            options={p.e.map((opt) => ({ value: opt, label: opt }))}
                          />
                        ) : (
                          <input
                            id={`param-${p.n}`}
                            type="text"
                            value={paramValues[p.n] ?? ''}
                            onChange={(e) =>
                              setParamValues((prev) => ({ ...prev, [p.n]: e.target.value }))
                            }
                            placeholder={p.h || p.d || `Digite ${p.n}…`}
                            className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#08080C] px-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/70 focus:border-[#C83249] focus:outline-none"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {output && (
                  <div className="mt-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          output.ok ? 'text-emerald-400' : 'text-[#E05267]'
                        }`}
                      >
                        {output.ok ? `Resposta OK (HTTP ${output.status})` : `Erro HTTP ${output.status}`}
                      </span>

                      <button
                        type="button"
                        onClick={handleSendChat}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#C83249]/40 bg-[#C83249]/15 px-3 text-xs font-medium text-[#F3F2F4] hover:bg-[#C83249]/25"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#E05267]" />
                        <span>Enviar resultado para o Chat</span>
                      </button>
                    </div>

                    {output.error && (
                      <div className="rounded-xl border border-[#C83249]/35 bg-[#191116] p-3 text-xs text-[#F3F2F4]">
                        {output.error}
                      </div>
                    )}

                    {media.videos.length > 0 && (
                      <div className="space-y-2">
                        {media.videos.map((vUrl, idx) => (
                          <video
                            key={idx}
                            controls
                            preload="metadata"
                            src={vUrl}
                            className="max-h-72 w-full rounded-xl bg-black"
                          />
                        ))}
                      </div>
                    )}

                    {media.images.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {media.images.map((imgUrl, idx) => (
                          <a
                            key={idx}
                            href={imgUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#08080C]"
                          >
                            <img
                              src={imgUrl}
                              alt={`${selectedEndpoint.name} ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="max-h-56 w-full object-contain"
                            />
                            <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-black/80 px-2 py-1 text-[11px] text-[#F3F2F4]">
                              Abrir <ArrowUpRight className="h-3 w-3" />
                            </span>
                          </a>
                        ))}
                      </div>
                    )}

                    {media.audios.length > 0 && (
                      <div className="space-y-2">
                        {media.audios.map((audioUrl, idx) => (
                          <audio key={idx} controls preload="metadata" src={audioUrl} className="w-full" />
                        ))}
                      </div>
                    )}

                    {output.data !== undefined && (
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
                Selecione uma API à esquerda para testar e usar no LOID AI.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
