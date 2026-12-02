// Open-module tabs. Each module the user opens gets a tab; every open tab stays mounted
// (hidden while another is in front), so switching back finds the list, filters, scroll
// position and half-typed form exactly as they were — with no reload and no request.
//
// How a tab keeps its own page: TabPanes renders the app's screen routes once per open tab,
// each against that tab's last location (the router's location and route contexts are
// provided per pane). The browser URL is the front tab's; navigating inside a screen still
// goes through the real history, and the shell files the new URL under its tab
// (lib/tabs.ts tabKeyFor) — so refresh, Back/Forward and deep links keep working.
//
// Which tabs are open is kept per user and company (lib/tabs.ts), so a refresh brings them
// back; a restored tab loads only when it is first clicked.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ContextType } from 'react';
import {
  Navigate, NavigationType, UNSAFE_LocationContext, UNSAFE_RouteContext, useLocation, useNavigate, type Location,
} from 'react-router-dom';
import { Home, X } from 'lucide-react';
import ScreenRoutes from './ScreenRoutes';
import { TabContext } from '../lib/tabContext';
import { describeDirty } from '../lib/dirtyTracker';
import { getActiveCompCode } from '../lib/companies';
import {
  HOME, closeTab, fallbackLabel, hrefOf, loadSaved, saveTabs, splitHref, syncTabs, tabKeyFor, tabKeyOfHref,
  type OpenTab,
} from '../lib/tabs';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

export interface TabView extends OpenTab<Location> { title: string }

interface TabsState {
  tabs: OpenTab<Location>[];
  /** Where the Dashboard pane was last; null until it is first shown (then it stays mounted). */
  home: Location | null;
  /** The router location the tabs were last brought in line with. */
  seen: Location | null;
}

function restore(userId: string, superAdmin: boolean): OpenTab<Location>[] {
  return loadSaved(userId, getActiveCompCode(), { superAdmin }).map((t, i) => ({
    key: t.key,
    label: t.label,
    mounted: false,
    location: { ...splitHref(t.href), state: null, key: `restored-${i}` },
  }));
}

/**
 * The open tabs, kept in step with the route. `labelFor` turns a tab key into a title — the
 * layout supplies it from the menu tree, so the tabs stay decoupled from how menus are named.
 */
export function useMenuTabs(userId: string, superAdmin: boolean, labelFor: (key: string) => string | undefined) {
  const location = useLocation();
  const navigate = useNavigate();
  const [st, setSt] = useState<TabsState>(() => ({ tabs: restore(userId, superAdmin), home: null, seen: null }));

  // Follow the router during render rather than in an effect, so a newly opened screen and
  // its tab arrive in the same paint.
  if (st.seen !== location) {
    const atHome = tabKeyFor(location.pathname, location.search, { superAdmin }) === HOME;
    setSt(s => ({
      tabs: syncTabs(s.tabs, location, { superAdmin }),
      home: atHome ? location : s.home,
      seen: location,
    }));
  }
  const activeKey = tabKeyFor(location.pathname, location.search, { superAdmin });

  const tabs = useMemo<TabView[]>(
    () => st.tabs.map(t => ({ ...t, title: labelFor(t.key) ?? t.label ?? fallbackLabel(t.key) })),
    [st.tabs, labelFor],
  );

  useEffect(() => {
    saveTabs(userId, getActiveCompCode(), tabs.map(t => ({ key: t.key, href: hrefOf(t.location), label: t.title })));
  }, [tabs, userId]);

  /** Bring a tab to the front, on the page it was left on. */
  const focus = useCallback((key: string) => {
    if (key === activeKey) return;
    if (key === HOME) { navigate(HOME); return; }
    const t = st.tabs.find(x => x.key === key);
    if (t) navigate(hrefOf(t.location), { state: t.location.state });
  }, [activeKey, st.tabs, navigate]);

  /** Open a module from a menu: its tab if it is already open, otherwise a new one. */
  const open = useCallback((href: string) => {
    const key = tabKeyOfHref(href, { superAdmin });
    if (key !== null && (key === HOME || st.tabs.some(t => t.key === key))) focus(key);
    else navigate(href);
  }, [superAdmin, st.tabs, focus, navigate]);

  const close = useCallback((key: string) => {
    const tab = tabs.find(t => t.key === key);
    if (!tab) return;
    const dirty = describeDirty(key);
    if (dirty && !window.confirm(`Close “${tab.title}”?\n\nUnsaved changes in:\n• ${dirty}\n\nThey will be lost.`)) return;
    const { focus: next } = closeTab(st.tabs, key, activeKey);
    setSt(s => ({ ...s, tabs: s.tabs.filter(t => t.key !== key) }));
    if (next === HOME) navigate(HOME);
    else if (next) navigate(hrefOf(next.location), { state: next.location.state });
  }, [tabs, st.tabs, activeKey, navigate]);

  const closeAll = useCallback(() => {
    const dirty = describeDirty();
    if (dirty && !window.confirm(`Close every tab?\n\nUnsaved changes in:\n• ${dirty}\n\nThey will be lost.`)) return;
    setSt(s => ({ ...s, tabs: [] }));
    if (activeKey !== HOME) navigate(HOME);
  }, [activeKey, navigate]);

  /**
   * A fresh start after a company switch: every module tab closes and the Dashboard shows.
   * No question here — the company switcher has already asked about unsaved changes. The
   * Dashboard itself stays mounted: it reloads on 'erp-company-changed' by itself.
   */
  const reset = useCallback(() => {
    setSt(s => ({ ...s, tabs: [] }));
    if (activeKey !== HOME) navigate(HOME);
  }, [activeKey, navigate]);

  return { tabs, activeKey, home: st.home, open, focus, close, closeAll, reset };
}

/** The tab strip: the Dashboard first (always there), then one tab per open module. */
export default function MenuTabs({
  tabs, activeKey, onFocus, onClose, onCloseAll,
}: {
  tabs: TabView[];
  activeKey: string | null;
  onFocus: (key: string) => void;
  onClose: (key: string) => void;
  onCloseAll: () => void;
}) {
  const activeRef = useRef<HTMLDivElement>(null);
  // Many tabs scroll sideways; keep the front one in view.
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [activeKey, tabs.length]);

  // Only the Dashboard open: no strip, so the Dashboard looks as it always has.
  if (tabs.length === 0) return null;

  const tab = (key: string, title: string, closable: boolean) => {
    const on = key === activeKey;
    return (
      <div
        key={key}
        ref={on ? activeRef : undefined}
        role="tab"
        aria-selected={on}
        onClick={() => onFocus(key)}
        // Middle-click closes, as in a browser.
        onMouseDown={e => { if (e.button === 1 && closable) e.preventDefault(); }}
        onAuxClick={e => { if (e.button === 1 && closable) { e.preventDefault(); onClose(key); } }}
        title={title}
        className={`group flex items-center gap-2 ${closable ? 'pl-3 pr-2' : 'px-3'} py-2 rounded-t-lg cursor-pointer whitespace-nowrap text-sm transition-colors border border-b-0 ${
          on ? 'text-white shadow-sm' : 'text-slate-500 border-transparent hover:bg-slate-100'
        }`}
        style={on ? { background: GRADIENT } : undefined}
      >
        {!closable && <Home size={14} className="shrink-0" />}
        <span className="max-w-[160px] truncate">{title}</span>
        {closable && (
          <button
            onClick={e => { e.stopPropagation(); onClose(key); }}
            title="Close tab"
            className={`shrink-0 p-0.5 rounded transition-colors ${
              on ? 'hover:bg-white/20 text-white/80' : 'text-slate-300 hover:text-slate-600 hover:bg-slate-200'
            }`}
          >
            <X size={13} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div role="tablist" className="flex items-stretch gap-1 px-3 pt-2 border-b border-slate-200/70 bg-white/60 overflow-x-auto shrink-0">
      {tab(HOME, 'Dashboard', false)}
      {tabs.map(t => tab(t.key, t.title, true))}

      {tabs.length > 1 && (
        <button
          onClick={onCloseAll}
          title="Close every tab except the Dashboard"
          className="ml-1 self-center px-2 py-1 rounded text-[11px] text-slate-400 hover:text-slate-600 hover:bg-slate-100 whitespace-nowrap"
        >
          Close all
        </button>
      )}
    </div>
  );
}

// A pane is the root of its own routing: no parent route above it, and its own location.
const ROOT_ROUTE: ContextType<typeof UNSAFE_RouteContext> = { outlet: null, matches: [], isDataRoute: false };

/**
 * One open tab's screen. Memoised, and fed contexts that only change with this tab's own
 * location, so navigating elsewhere never re-renders a hidden tab. Each pane scrolls on its
 * own, so every tab also keeps its scroll position.
 */
const Pane = memo(function Pane({ tabKey, location, active }: { tabKey: string; location: Location; active: boolean }) {
  const loc = useMemo(() => ({ location, navigationType: NavigationType.Pop }), [location]);
  const tab = useMemo(() => ({ key: tabKey, active }), [tabKey, active]);
  return (
    <div className="h-full overflow-auto" style={active ? undefined : { display: 'none' }}>
      <UNSAFE_RouteContext.Provider value={ROOT_ROUTE}>
        <UNSAFE_LocationContext.Provider value={loc}>
          <TabContext.Provider value={tab}>
            <ScreenRoutes />
          </TabContext.Provider>
        </UNSAFE_LocationContext.Provider>
      </UNSAFE_RouteContext.Provider>
    </div>
  );
});

/** Every open tab's screen, the front one visible. A URL that isn't a screen goes to the Dashboard. */
export function TabPanes({ tabs, activeKey, home }: { tabs: TabView[]; activeKey: string | null; home: Location | null }) {
  if (activeKey === null) return <Navigate to={HOME} replace />;
  return (
    <>
      {home && <Pane key="home" tabKey={HOME} location={home} active={activeKey === HOME} />}
      {tabs.map(t => (t.mounted ? <Pane key={t.key} tabKey={t.key} location={t.location} active={t.key === activeKey} /> : null))}
    </>
  );
}
