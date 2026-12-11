import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

export interface LoidSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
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
  menuWidthClassName = 'min-w-[240px]',
}: LoidSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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
        (opt.badge && opt.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIdx(0);
    if (showSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-[#f04455] ${
          open
            ? 'border-[#f04455]/70 bg-[#18141c] text-white shadow-[0_0_0_2px_rgba(240,68,85,0.16)]'
            : 'border-white/[0.11] bg-[#13131b] text-[#eceaf0] hover:border-white/[0.2] hover:bg-[#191923]'
        } ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#f04455]" />
          <span className="truncate">{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#9c98a8] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#ff7381]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute top-[calc(100%+6px)] z-50 w-full overflow-hidden rounded-2xl border border-white/[0.13] bg-[#101017]/98 shadow-[0_22px_50px_rgba(0,0,0,0.72)] backdrop-blur-xl ${menuWidthClassName} ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {showSearch && (
            <div className="border-b border-white/[0.08] bg-[#0b0b10] p-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#7a7685]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIdx(0);
                  }}
                  onKeyDown={handleTriggerKeyDown}
                  placeholder="Filtrar opções…"
                  className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#14141d] pl-8 pr-2.5 text-xs text-white placeholder:text-[#6f6b7a] focus:border-[#f04455]/60 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-[#7e7a89]">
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
                    className={`flex w-full items-start justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#f04455]/18 text-white'
                        : isHighlighted
                          ? 'bg-white/[0.06] text-white'
                          : 'text-[#d4d0dd] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{opt.label}</span>
                        {opt.badge && (
                          <span className="shrink-0 font-mono text-[10px] font-medium text-[#ff8793]">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subtitle && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-[#8d8898]">
                          {opt.subtitle}
                        </p>
                      )}
                    </div>
                    {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff6d7b]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
