import { Check, ChevronDown, Eye, FileText, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface LoidSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  description?: string;
  supportsVision?: boolean;
  supportsFileReading?: boolean;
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q)) ||
        (opt.badge && opt.badge.toLowerCase().includes(q)) ||
        (opt.description && opt.description.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIdx(0);
    if (showSearch) {
      requestAnimationFrame(() => {
        if (window.innerWidth >= 640) {
          desktopSearchInputRef.current?.focus();
        } else {
          mobileSearchInputRef.current?.focus();
        }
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
          {/* Mobile Native Bottom Sheet Drawer (portaled to body so header backdrop-filter never traps position:fixed) */}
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
                  className="loid-glass-elevated fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-3xl p-4 shadow-2xl loid-animate-in"
                >
                  <div className="mx-auto mb-2.5 h-1 w-12 shrink-0 rounded-full bg-white/20" />
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-[#F3F2F4]">Selecionar modelo de IA</h3>
                      <p className="text-[11px] text-[#9693A0]">Escolha o motor para processar suas mensagens</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="grid h-8 w-8 place-items-center rounded-lg bg-[#191923] text-[#D8D8E0] hover:text-white"
                      aria-label="Fechar seleção"
                    >
                      ✕
                    </button>
                  </div>

                  {showSearch && (
                    <div className="relative mb-3 flex items-center shrink-0">
                      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#9693A0]" />
                      <input
                        ref={mobileSearchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setHighlightedIdx(0);
                        }}
                        placeholder="Filtrar modelos ou opções…"
                        className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#191923] pl-9.5 pr-3 text-xs text-[#F3F2F4] placeholder:text-[#9693A0]/75 focus:border-[#C83249] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto space-y-2 pb-6">
                    {filtered.length === 0 ? (
                      <p className="py-8 text-center text-xs text-[#9693A0]">
                        Nenhum modelo encontrado.
                      </p>
                    ) : (
                      filtered.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              onChange(opt.value);
                              setOpen(false);
                              setQuery('');
                            }}
                            className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                              isSelected
                                ? 'border-[#C83249] bg-[#C83249]/15 text-[#F3F2F4]'
                                : 'border-white/[0.08] bg-[#191923]/60 text-[#D8D8E0] active:bg-[#191923]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                                  {opt.label}
                                </span>
                                {opt.badge && (
                                  <span className="shrink-0 font-mono text-[10px] font-semibold text-[#E05267]">
                                    {opt.badge}
                                  </span>
                                )}
                              </div>
                              {opt.subtitle && (
                                <p className="mt-0.5 truncate text-[11px] text-[#9693A0]">
                                  {opt.subtitle}
                                </p>
                              )}
                              {opt.description && (
                                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#9693A0]">
                                  {opt.description}
                                </p>
                              )}
                            </div>
                            {isSelected && (
                              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#C83249] text-white">
                                <Check className="h-3 w-3" />
                              </span>
                            )}
                          </button>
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
            className={`loid-glass-elevated hidden sm:block absolute top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl shadow-2xl ${menuWidthClassName} ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {showSearch && (
              <div className="border-b border-white/[0.08] bg-black/30 p-2">
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#9693A0]" />
                  <input
                    ref={desktopSearchInputRef}
                    type="text"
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
              </div>
            )}

            <div className="max-h-72 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[#9693A0]">
                  Nenhuma opção encontrada.
                </p>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`flex w-full items-start justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#C83249]/20 text-[#F3F2F4]'
                          : isHighlighted
                            ? 'bg-[#191923] text-[#F3F2F4]'
                            : 'text-[#D8D8E0] hover:bg-[#191923]/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-[#F3F2F4]">
                            {opt.label}
                          </span>
                          {opt.badge && (
                            <span className="shrink-0 font-mono text-[10px] font-medium text-[#E05267]">
                              {opt.badge}
                            </span>
                          )}
                        </div>

                        {opt.subtitle && (
                          <p className="mt-0.5 truncate text-[11px] text-[#9693A0]">
                            {opt.subtitle}
                          </p>
                        )}

                        {opt.description && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#9693A0]/90">
                            {opt.description}
                          </p>
                        )}

                        {(opt.supportsVision || opt.supportsFileReading) && (
                          <div className="mt-1 flex items-center gap-2.5 text-[10px] text-[#D8D8E0]">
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
                          </div>
                        )}
                      </div>
                      {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E05267]" />}
                    </button>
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
