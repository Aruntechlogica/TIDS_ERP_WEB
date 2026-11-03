import { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check } from 'lucide-react';

const ACCENT = '#2a54c0';

export interface Option {
  value: string;
  label: string;
  hint?: string;   // secondary text, e.g. the code
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;          // shown when there are no options at all
  emptyAction?: { label: string; onClick: () => void };  // optional CTA rendered under emptyText
  autoPickSingle?: boolean;    // auto-select the only option when nothing is chosen
  /** A big list searched on the server: called (debounced) with what the user types, '' when the panel closes. */
  onSearch?: (query: string) => void;
  /** Options are on their way (shown instead of emptyText). */
  loading?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * A <select> replacement with type-to-search.
 * Keyboard: ↑/↓ to move, Enter to pick, Esc to close.
 */
export default function SearchableSelect({
  value, onChange, options, placeholder = 'Select…',
  emptyText = 'No options', emptyAction, autoPickSingle = false, onSearch, loading = false, disabled = false, size = 'md', className = '',
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Screen position of the panel. It renders in a portal with `position: fixed`,
  // so opening it never grows the scrolling form or nudges other fields.
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const selected = options.find(o => o.value === value);

  // Auto-pick when the list narrows to a single option and nothing is chosen
  // yet — opt-in via autoPickSingle so screens that want the user to confirm
  // (or leave blank on purpose) keep their behaviour.
  useEffect(() => {
    if (autoPickSingle && !disabled && !value && options.length === 1) onChange(options[0].value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, value, disabled, autoPickSingle]);

  // Server search: wait for a pause in typing, then ask. Closing the panel resets it.
  const searched = useRef('');
  useEffect(() => {
    if (!onSearch) return;
    const q = open ? query.trim() : '';
    if (q === searched.current) return;
    const timer = setTimeout(() => { searched.current = q; onSearch(q); }, q ? 250 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(o =>
      o.label.toLowerCase().includes(q) || (o.hint ?? '').toLowerCase().includes(q),
    );
  }, [options, query]);

  // Anchor the panel directly under the trigger. It always opens downward — the
  // portal keeps it clear of the form's scrolling, so there's no need to flip.
  const place = () => {
    const r = rootRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ top: r.bottom + 4, left: r.left, width: r.width });
  };

  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Follow the trigger while any ancestor scrolls (capture catches nested scrollers).
  useEffect(() => {
    if (!open) return;
    const onMove = () => place();
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open]);

  // Close when clicking outside — the panel is in a portal, so it must be checked
  // separately from the trigger.
  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  // Focus the search box and reset when opening.
  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(Math.max(0, filtered.findIndex(o => o.value === value)));
      // focus after paint so the caret lands in the input
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${cursor}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [cursor, open]);

  const pick = (opt: Option) => {
    onChange(opt.value);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor(c => Math.min(c + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor(c => Math.max(c - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[cursor]) pick(filtered[cursor]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  const pad = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {/* Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
        className={`w-full ${pad} flex items-center gap-2 rounded-lg border bg-slate-50/60 text-left outline-none transition-all
          disabled:opacity-60 disabled:cursor-not-allowed
          ${open ? 'bg-white border-[#6a96f7] ring-4 ring-[#6a96f7]/10' : 'border-slate-200 hover:border-slate-300'}`}
      >
        {/* A stored value the list no longer offers (e.g. an invoice already fully returned) shows as its code, not as empty. */}
        <span className={`min-w-0 flex-1 truncate ${selected || value ? 'text-slate-700' : 'text-slate-400'}`}>
          {selected
            ? <>{selected.label}{selected.hint && <span className="text-slate-400"> · {selected.hint}</span>}</>
            : value || placeholder}
        </span>
        <ChevronDown size={15} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown — portalled to <body> so it can never resize the form it sits in. */}
      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
          className="z-[200] rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden"
        >
          <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-slate-100">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={e => { setQuery(e.target.value); setCursor(0); }}
              onKeyDown={onKeyDown}
              placeholder="Type to search…"
              className="w-full text-sm bg-transparent outline-none placeholder:text-slate-400"
            />
          </div>

          {/* Max-height, not fixed: the panel is portalled, so its size changing as
              the filter narrows can't affect the page around it. Kept short so an
              open list doesn't run off the bottom of the screen. */}
          <div ref={listRef} className="max-h-44 overflow-auto py-1">
            {loading && options.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">Loading…</p>
            ) : options.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">{emptyText}</p>
            ) : filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">No match for “{query}”</p>
            ) : (
              filtered.map((o, i) => {
                const active = i === cursor;
                const isSel = o.value === value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    data-idx={i}
                    title={o.hint ? `${o.label} · ${o.hint}` : o.label}
                    onMouseEnter={() => setCursor(i)}
                    onClick={() => pick(o)}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm text-left transition-colors ${
                      active ? 'bg-[#6a96f7]/10' : ''
                    }`}
                  >
                    {/* Wraps rather than truncates: the trigger is often narrow
                        (side-by-side fields), but the open list can afford the
                        extra line, and a clipped code is unreadable. */}
                    <span className={`min-w-0 flex-1 break-words ${isSel ? 'font-medium text-slate-800' : 'text-slate-600'}`}>
                      {o.label}
                      {o.hint && <span className="text-slate-400"> · {o.hint}</span>}
                    </span>
                    {isSel && <Check size={14} style={{ color: ACCENT }} className="shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {emptyAction && (
            <div className="border-t border-slate-100 bg-slate-50/60 px-2 py-1.5">
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => { setOpen(false); emptyAction.onClick(); }}
                className="w-full inline-flex items-center justify-center gap-1 rounded-md border border-[#6a96f7]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#2a54c0] hover:bg-[#6a96f7]/10"
              >
                + {emptyAction.label}
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
