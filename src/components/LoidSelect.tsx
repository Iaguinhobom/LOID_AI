import {
  Brain,
  Check,
  ChevronDown,
  Eye,
  FileText,
  History,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ModelAvailability, ModelEntityKind } from '../types/chat';

export interface LoidSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  description?: string;
  supportsVision?: boolean;
  supportsFileReading?: boolean;
  supportsReasoning?: boolean;
  supportsSessionMemory?: boolean;
  availability?: ModelAvailability;
  availabilityReason?: string;
  entityKind?: ModelEntityKind;
  lastProbeLatencyMs?: number | null;
  tier?: string;
  groupLabel?: string;
}

export interface LoidSelectFilterPill {
  id: string;
  label: string;
}

interface LoidSelectProps {
  id?: string;
  ariaLabel: string;
  value: string;
  options: LoidSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  align?: 'left' | 'right';
  className?: string;
  buttonClassName?: string;
  menuWidthClassName?: string;
  headerTitle?: string;
  headerSubtitle?: string;
  filterPills?: LoidSelectFilterPill[];
  activeFilter?: string;
  onChangeFilter?: (id: string) => void;
  favoriteIds?: string[];
  onToggleFavorite?: (value: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

function getAvailabilityDotClass(availability?: ModelAvailability): string {
  switch (availability) {
    case 'verified':
      return 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)]';
    case 'configured':
      return 'bg-sky-400/80';
    case 'probing':
      return 'bg-sky-300 animate-pulse';
    case 'degraded':
      return 'bg-amber-400';
    case 'unavailable':
    case 'unsupported':
      return 'bg-rose-400/80';
    case 'unverified':
    default:
      return 'bg-white/35';
  }
}

function getAvailabilityShortLabel(availability?: ModelAvailability): string | null {
  switch (availability) {
    case 'verified':
      return 'Verificado';
    case 'configured':
      return 'Configurado';
    case 'probing':
      return 'Sondando';
    case 'unverified':
      return 'Não verificado';
    case 'degraded':
      return 'Degradado';
    case 'unavailable':
      return 'Indisponível';
    case 'unsupported':
      return 'Não suportado';
    default:
      return null;
  }
}

function getEntityKindTag(kind?: ModelEntityKind): string | null {
  switch (kind) {
    case 'variant':
      return 'Variante';
    case 'aggregator':
      return 'Agregador';
    case 'alias':
      return 'Alias';
    default:
      return null;
  }
}

export function LoidSelect({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Selecionar…',
  searchable = false,
  align = 'left',
  className = '',
  buttonClassName = '',
  menuWidthClassName = 'min-w-[240px] w-full',
  headerTitle = 'Selecionar modelo de IA',
  headerSubtitle,
  filterPills,
  activeFilter,
  onChangeFilter,
  favoriteIds,
  onToggleFavorite,
  onRefresh,
  refreshing = false,
}: LoidSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const showSearch = searchable || options.length > 7;
  const favSet = useMemo(() => new Set(favoriteIds || []), [favoriteIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = !q
      ? options
      : options.filter(
          (opt) =>
            opt.label.toLowerCase().includes(q) ||
            (opt.subtitle && opt.subtitle.toLowerCase().includes(q)) ||
            (opt.badge && opt.badge.toLowerCase().includes(q)) ||
            (opt.description && opt.description.toLowerCase().includes(q)) ||
            opt.value.toLowerCase().includes(q)
        );
    if (!favSet.size) return base;
    return [...base].sort((a, b) => Number(favSet.has(b.value)) - Number(favSet.has(a.value)));
  }, [options, query, favSet]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIdx(0);
    if (showSearch) {
      requestAnimationFrame(() => {
        if (window.innerWidth >= 640) {
          desktopSearchInputRef.current?.focus();
        }
        // No celular o teclado só abre quando a pessoa toca na busca.
      });
    }
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current && rootRef.current.contains(target)) return;
      if (mobileSheetRef.current && mobileSheetRef.current.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, showSearch]);

  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter' && filtered[highlightedIdx]) {
      e.preventDefault();
      onChange(filtered[highlightedIdx].value);
      setOpen(false);
      setQuery('');
    }
  };

  const renderCapabilityRow = (opt: LoidSelectOption) => {
    const hasCaps =
      opt.supportsVision ||
      opt.supportsFileReading ||
      opt.supportsReasoning ||
      opt.supportsSessionMemory;
    if (!hasCaps && !opt.availabilityReason) return null;

    return (
      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[#B6B3C2]">
        {opt.supportsVision && (
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3 w-3 text-[#E05267]" />
            <span>Visão</span>
          </span>
        )}
        {opt.supportsFileReading && (
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3 w-3 text-[#E05267]" />
            <span>Arquivos</span>
          </span>
        )}
        {opt.supportsReasoning && (
          <span className="inline-flex items-center gap-1">
            <Brain className="h-3 w-3 text-[#E05267]" />
            <span>Raciocínio</span>
          </span>
        )}
        {opt.supportsSessionMemory && (
          <span className="inline-flex items-center gap-1">
            <History className="h-3 w-3 text-[#E05267]" />
            <span>Sessão</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery('');
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#C83249] ${
          open
            ? 'border-[#C83249] bg-[#191923] text-[#F3F2F4]'
            : 'border-white/[0.1] bg-[#101017] text-[#F3F2F4] hover:border-white/[0.18] hover:bg-[#191923]'
        } ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected?.availability && (
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${getAvailabilityDotClass(selected.availability)}`}
            />
          )}
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#9693A0] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#E05267]' : ''
          }`}
        />
      </button>

      {open && (
        <>
          {/* Mobile Native Bottom Sheet Drawer */}
          {typeof document !== 'undefined' &&
            createPortal(
              <div ref={mobileSheetRef} className="sm:hidden">
                <div
                  className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm"
                  onClick={() => setOpen(false)}
                />
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={ariaLabel}
                  className="loid-glass-elevated fixed inset-x-0 bottom-0 z-50 flex max-h-[86dvh] flex-col rounded-t-3xl p-4 shadow-2xl loid-animate-in"
                >
                  <div className="mx-auto mb-2.5 h-1 w-12 shrink-0 rounded-full bg-white/20" />
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-[#F3F2F4]">{headerTitle}</h3>
                      <p className="truncate text-[11px] text-[#9693A0]">
                        {headerSubtitle || `${filtered.length} disponíveis agora`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onRefresh && (
                        <button
                          type="button"
                          onClick={onRefresh}
                          disabled={refreshing}
                          aria-label="Atualizar lista de modelos"
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[#191923] text-[#D8D8E0] hover:text-white disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#E05267]' : ''}`} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[#191923] text-[#D8D8E0] hover:text-white"
                        aria-label="Fechar seleção"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {showSearch && (
                    <div className="relative mb-2.5 flex items-center shrink-0">
                      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#9693A0]" />
                      <input
                        ref={mobileSearchInputRef}
                        type="text"
                          autoComplete="off"
                          enterKeyHint="search"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setHighlightedIdx(0);
                        }}
                        placeholder="Filtrar modelos ou capacidades…"
                        className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#191923] pl-9.5 pr-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/75 focus:border-[#C83249] focus:outline-none"
                      />
                    </div>
                  )}

                  {filterPills && filterPills.length > 0 && onChangeFilter && (
                    <div className="mb-2.5 flex shrink-0 items-center gap-1 overflow-x-auto pb-1">
                      {filterPills.map((pill) => {
                        const active = activeFilter === pill.id;
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => onChangeFilter(pill.id)}
                            className={`h-7 shrink-0 rounded-lg px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#C83249] text-white'
                                : 'border border-white/[0.08] bg-[#191923]/70 text-[#B6B3C2]'
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto space-y-2 pb-6">
                    {filtered.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#9693A0]">
                        Nenhum modelo encontrado para esse filtro.
                      </p>
                    ) : (
                      filtered.map((opt) => {
                        const isSelected = opt.value === value;
                        const isFav = favSet.has(opt.value);
                        const statusLabel = getAvailabilityShortLabel(opt.availability);
                        return (
                          <div
                            key={opt.value}
                            className={`flex w-full items-stretch gap-1 rounded-xl border transition-colors ${
                              isSelected
                                ? 'border-[#C83249] bg-[#C83249]/15 text-[#F3F2F4]'
                                : 'border-white/[0.08] bg-[#191923]/60 text-[#D8D8E0]'
                            }`}
                          >
                            <button
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                onChange(opt.value);
                                setOpen(false);
                                setQuery('');
                              }}
                              className="flex min-w-0 flex-1 items-start justify-between gap-2.5 p-3 text-left"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  {opt.availability && (
                                    <span
                                      aria-hidden="true"
                                      className={`h-2 w-2 shrink-0 rounded-full ${getAvailabilityDotClass(opt.availability)}`}
                                    />
                                  )}
                                  <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                                    {opt.label}
                                  </span>
                                  {opt.badge && (
                                    <span className="shrink-0 font-mono text-[10px] font-semibold text-[#E05267]">
                                      {opt.badge}
                                    </span>
                                  )}
                                </div>
                                {(opt.subtitle || statusLabel || getEntityKindTag(opt.entityKind) || typeof opt.lastProbeLatencyMs === 'number') && (
                                  <p className="mt-0.5 truncate text-[11px] text-[#9693A0]">
                                    {[
                                      opt.subtitle,
                                      getEntityKindTag(opt.entityKind),
                                      statusLabel,
                                      typeof opt.lastProbeLatencyMs === 'number' ? `${opt.lastProbeLatencyMs}ms` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                                {opt.description && (
                                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#9693A0]">
                                    {opt.description}
                                  </p>
                                )}
                                {renderCapabilityRow(opt)}
                              </div>
                              {isSelected && (
                                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#C83249] text-white">
                                  <Check className="h-3 w-3" />
                                </span>
                              )}
                            </button>

                            {onToggleFavorite && (
                              <button
                                type="button"
                                onClick={() => onToggleFavorite(opt.value)}
                                aria-label={isFav ? `Remover ${opt.label} dos favoritos` : `Favoritar ${opt.label}`}
                                className={`grid w-10 shrink-0 place-items-center border-l border-white/[0.06] ${
                                  isFav ? 'text-amber-400' : 'text-[#9693A0]/70 hover:text-white'
                                }`}
                              >
                                <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>,
              document.body
            )}

          {/* Desktop Dropdown Popover */}
          <div
            role="listbox"
            aria-label={ariaLabel}
            className={`loid-glass-menu hidden sm:block absolute top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl shadow-2xl ${menuWidthClassName} ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {(showSearch || onRefresh || (filterPills && filterPills.length > 0)) && (
              <div className="space-y-2 border-b border-white/[0.08] bg-black/45 p-2">
                {(showSearch || onRefresh) && (
                  <div className="flex items-center gap-1.5">
                    {showSearch && (
                      <div className="relative flex flex-1 items-center">
                        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#9693A0]" />
                        <input
                          ref={desktopSearchInputRef}
                          type="text"
                          autoComplete="off"
                          enterKeyHint="search"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setHighlightedIdx(0);
                          }}
                          onKeyDown={handleTriggerKeyDown}
                          placeholder="Filtrar modelos ou opções…"
                          className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#101017] pl-8 pr-2.5 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/75 focus:border-[#C83249] focus:outline-none"
                        />
                      </div>
                    )}
                    {onRefresh && (
                      <button
                        type="button"
                        onClick={onRefresh}
                        disabled={refreshing}
                        title="Atualizar lista e verificar saúde das APIs"
                        aria-label="Atualizar lista de modelos"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-[#101017] text-[#D8D8E0] hover:border-[#C83249]/50 hover:text-white disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#E05267]' : ''}`} />
                      </button>
                    )}
                  </div>
                )}

                {filterPills && filterPills.length > 0 && onChangeFilter && (
                  <div className="flex flex-wrap items-center gap-1">
                    {filterPills.map((pill) => {
                      const active = activeFilter === pill.id;
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => onChangeFilter(pill.id)}
                          className={`h-6.5 shrink-0 rounded-md px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#C83249] text-white'
                              : 'bg-white/[0.05] text-[#B6B3C2] hover:bg-white/[0.1] hover:text-white'
                          }`}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="max-h-80 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[#9693A0]">
                  Nenhuma opção encontrada.
                </p>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIdx;
                  const isFav = favSet.has(opt.value);
                  const statusLabel = getAvailabilityShortLabel(opt.availability);
                  return (
                    <div
                      key={opt.value}
                      className={`flex items-stretch gap-1 rounded-lg transition-colors ${
                        isSelected
                          ? 'bg-[#C83249]/20 text-[#F3F2F4]'
                          : isHighlighted
                            ? 'bg-[#191923] text-[#F3F2F4]'
                            : 'text-[#D8D8E0] hover:bg-[#191923]/70'
                      }`}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightedIdx(idx)}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                          setQuery('');
                        }}
                        className="flex min-w-0 flex-1 items-start justify-between gap-2 px-2.5 py-2 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {opt.availability && (
                              <span
                                aria-hidden="true"
                                title={opt.availabilityReason || statusLabel || undefined}
                                className={`h-2 w-2 shrink-0 rounded-full ${getAvailabilityDotClass(opt.availability)}`}
                              />
                            )}
                            <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                              {opt.label}
                            </span>
                            {opt.badge && (
                              <span className="shrink-0 font-mono text-[10px] font-medium text-[#E05267]">
                                {opt.badge}
                              </span>
                            )}
                          </div>

                          {(opt.subtitle || statusLabel || getEntityKindTag(opt.entityKind) || typeof opt.lastProbeLatencyMs === 'number') && (
                            <p className="mt-0.5 truncate text-[11px] text-[#9693A0]">
                              {[
                                opt.subtitle,
                                getEntityKindTag(opt.entityKind),
                                statusLabel,
                                typeof opt.lastProbeLatencyMs === 'number' ? `${opt.lastProbeLatencyMs}ms` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}

                          {opt.description && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#9693A0]/90">
                              {opt.description}
                            </p>
                          )}

                          {renderCapabilityRow(opt)}
                        </div>
                        {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E05267]" />}
                      </button>

                      {onToggleFavorite && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(opt.value);
                          }}
                          title={isFav ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
                          aria-label={isFav ? `Remover ${opt.label} dos favoritos` : `Favoritar ${opt.label}`}
                          className={`grid w-8 shrink-0 place-items-center rounded-r-lg ${
                            isFav ? 'text-amber-400' : 'text-[#9693A0]/50 hover:text-[#F3F2F4]'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
