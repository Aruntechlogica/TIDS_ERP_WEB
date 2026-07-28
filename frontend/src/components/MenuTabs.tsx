// Browser-style tab strip for opened menu screens. Each screen the user visits
// becomes a tab they can switch between or close. State lives in localStorage so
// the open set survives a refresh, keyed per user.
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

export interface Tab { path: string; label: string }

/**
 * Editing or creating a master (/m/company/123/edit, /m/company/new) belongs to
 * the same tab as its list (/m/company) — otherwise every edit spawns a new tab.
 */
function basePath(pathname: string): string {
  const m = pathname.match(/^(\/m\/[^/]+)(\/.*)?$/);
  return m ? m[1] : pathname;
}

function storageKey(userId: string) { return `erp.tabs.${userId}`; }

/**
 * Tracks the open tabs and keeps them in step with the current route. `labelFor`
 * turns a path into a human title — the layout supplies it from the menu tree,
 * so MenuTabs stays decoupled from how routes are named.
 */
export function useMenuTabs(userId: string, labelFor: (path: string) => string | undefined) {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState<Tab[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey(userId)) || '[]'); }
    catch { return []; }
  });

  const active = basePath(location.pathname);

  useEffect(() => {
    try { localStorage.setItem(storageKey(userId), JSON.stringify(tabs)); } catch { /* quota */ }
  }, [tabs, userId]);

  // Opening a route the layout can name adds a tab (Dashboard, a master, …).
  // Routes with no label — a bare '#' placeholder — are ignored.
  useEffect(() => {
    const path = active;
    const label = labelFor(path);
    if (!label) return;
    setTabs(prev => (prev.some(t => t.path === path) ? prev : [...prev, { path, label }]));
  }, [active, labelFor]);

  const close = useCallback((path: string) => {
    setTabs(prev => {
      const idx = prev.findIndex(t => t.path === path);
      if (idx === -1) return prev;
      const next = prev.filter(t => t.path !== path);
      // Closing the active tab moves focus to its neighbour, like a browser.
      if (path === active) {
        const fallback = next[idx] ?? next[idx - 1];
        navigate(fallback ? fallback.path : '/');
      }
      return next;
    });
  }, [active, navigate]);

  const closeOthers = useCallback((path: string) =>
    setTabs(prev => prev.filter(t => t.path === path)), []);
  const closeAll = useCallback(() => { setTabs([]); navigate('/'); }, [navigate]);

  return { tabs, active, close, closeOthers, closeAll, open: (p: string) => navigate(p) };
}

export default function MenuTabs({
  tabs, active, onOpen, onClose, onCloseAll,
}: {
  tabs: Tab[];
  active: string;
  onOpen: (path: string) => void;
  onClose: (path: string) => void;
  onCloseAll: () => void;
}) {
  if (tabs.length === 0) return null;

  return (
    <div className="flex items-stretch gap-1 px-3 pt-2 border-b border-slate-200/70 bg-white/60 overflow-x-auto shrink-0">
      {tabs.map(t => {
        const on = t.path === active;
        return (
          <div
            key={t.path}
            onClick={() => onOpen(t.path)}
            title={t.label}
            className={`group flex items-center gap-2 pl-3 pr-2 py-2 rounded-t-lg cursor-pointer whitespace-nowrap text-sm transition-colors border border-b-0 ${
              on ? 'text-white shadow-sm' : 'text-slate-500 border-transparent hover:bg-slate-100'
            }`}
            style={on ? { background: GRADIENT } : undefined}
          >
            <span className="max-w-[160px] truncate">{t.label}</span>
            <button
              onClick={e => { e.stopPropagation(); onClose(t.path); }}
              title="Close tab"
              className={`shrink-0 p-0.5 rounded transition-colors ${
                on ? 'hover:bg-white/20 text-white/80' : 'text-slate-300 hover:text-slate-600 hover:bg-slate-200'
              }`}
            >
              <X size={13} />
            </button>
          </div>
        );
      })}

      {tabs.length > 1 && (
        <button
          onClick={onCloseAll}
          title="Close all tabs"
          className="ml-1 self-center px-2 py-1 rounded text-[11px] text-slate-400 hover:text-slate-600 hover:bg-slate-100 whitespace-nowrap"
        >
          Close all
        </button>
      )}
    </div>
  );
}
