import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search, CornerDownLeft, Lock, LayoutGrid } from 'lucide-react';
import type { MenuItem } from '../lib/auth';
import { routeForMenu, STATIC_ROUTES } from '../lib/menuRoutes';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

interface Hit {
  id: string;
  name: string;
  path: string | null;   // null → screen not built yet
  breadcrumb: string;    // parent trail, e.g. "Masters › General Masters"
}

interface Props {
  menus: MenuItem[];
  superAdmin: boolean;
  onNavigate?: (menuId: string) => void;   // let the shell highlight the sidebar
  onOpen?: (path: string) => void;         // open through the shell's tabs (focuses an open one)
}

export default function MenuSearch({ menus, superAdmin, onNavigate, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Ctrl/Cmd + K opens the palette anywhere in the app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(o => !o);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery(''); setCursor(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Build the searchable index: real app pages + the user's ADM_MENU entries.
  const index = useMemo<Hit[]>(() => {
    const byId = new Map(menus.map(m => [m.menuId, m]));
    const trail = (m: MenuItem): string => {
      const parts: string[] = [];
      let p = m.menuParentId;
      let guard = 0;
      while (p && p !== '*' && byId.has(p) && guard++ < 10) {
        const parent = byId.get(p)!;
        parts.unshift(parent.menuScrName);
        p = parent.menuParentId;
      }
      return parts.join(' › ');
    };

    const statics: Hit[] = STATIC_ROUTES
      .filter(r => !r.superAdmin || superAdmin)
      .map(r => ({ id: r.id, name: r.name, path: r.path, breadcrumb: '' }));

    const fromMenus: Hit[] = menus.map(m => ({
      id: m.menuId,
      name: m.menuScrName,
      // Same arguments as the sidebar, so a hit lands on the same screen (and the same tab).
      path: routeForMenu(m.menuId, m.menuScrName, m.menuTxnType, m.menuTxnCode),
      breadcrumb: trail(m),
    }));

    return [...statics, ...fromMenus];
  }, [menus, superAdmin]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return index.slice(0, 12);
    const scored = index
      .filter(h =>
        h.name.toLowerCase().includes(q) ||
        h.id.toLowerCase().includes(q) ||
        h.breadcrumb.toLowerCase().includes(q))
      // Exact prefix matches first, then available screens before unbuilt ones.
      .sort((a, b) => {
        const ap = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bp = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (ap !== bp) return ap - bp;
        const aa = a.path ? 0 : 1;
        const ba = b.path ? 0 : 1;
        return aa - ba;
      });
    return scored.slice(0, 30);
  }, [index, query]);

  useEffect(() => { setCursor(0); }, [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${cursor}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  const choose = (hit: Hit) => {
    if (!hit.path) return;           // screen not built — do nothing
    onNavigate?.(hit.id);
    if (onOpen) onOpen(hit.path); else navigate(hit.path);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[cursor]) choose(results[cursor]); }
  };

  return (
    <>
      {/* Header trigger */}
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-slate-400 hover:border-slate-300 hover:bg-white transition-all text-sm w-full"
      >
        <Search size={14} className="shrink-0" />
        <span className="flex-1 text-left">Search menus…</span>
        <kbd className="hidden sm:inline text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-400">
          Ctrl K
        </kbd>
      </button>

      {/* Portaled: the app header uses backdrop-blur, which creates a stacking
          context that would otherwise trap this overlay behind page content. */}
      {open && createPortal(
        <div
          className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {/* Search input */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
              <Search size={17} className="text-slate-400 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search for a menu or screen…"
                className="flex-1 text-sm outline-none placeholder:text-slate-400"
              />
              <kbd className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 text-slate-400">Esc</kbd>
            </div>

            {/* Results */}
            <div ref={listRef} className="max-h-[52vh] overflow-auto py-1.5">
              {results.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-400">
                  No menu matches “{query}”
                </p>
              ) : (
                results.map((hit, i) => {
                  const active = i === cursor;
                  const available = hit.path !== null;
                  return (
                    <button
                      key={hit.id}
                      data-idx={i}
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => choose(hit)}
                      disabled={!available}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        active ? 'bg-[#6a96f7]/10' : ''
                      } ${available ? '' : 'opacity-55 cursor-not-allowed'}`}
                    >
                      <span
                        className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                          available ? 'text-white' : 'bg-slate-100 text-slate-400'
                        }`}
                        style={available ? { background: GRADIENT } : undefined}
                      >
                        {available ? <LayoutGrid size={14} /> : <Lock size={13} />}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-slate-800 truncate">{hit.name}</span>
                        {hit.breadcrumb && (
                          <span className="block text-xs text-slate-400 truncate">{hit.breadcrumb}</span>
                        )}
                      </span>

                      {!available && (
                        <span className="shrink-0 text-[10px] font-medium text-slate-400 px-1.5 py-0.5 rounded bg-slate-100">
                          Not available
                        </span>
                      )}
                      {available && active && (
                        <CornerDownLeft size={14} className="shrink-0" style={{ color: ACCENT }} />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer hint */}
            <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/60 flex items-center gap-4 text-[11px] text-slate-400">
              <span>↑ ↓ to navigate</span>
              <span>↵ to open</span>
              <span className="ml-auto">{results.length} result{results.length === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
