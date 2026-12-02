import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Settings, Users, LogOut, Menu, ChevronDown, ChevronRight, Star, X, LayoutTemplate } from 'lucide-react';
import { iconForMenu } from '../lib/menuIcons';
import { useState, useEffect, useMemo, useCallback, type ReactNode, type CSSProperties, type MouseEvent } from 'react';
import { fetchMyMenus, isSuperAdmin, getUserId, clearToken, type MenuItem } from '../lib/auth';
import { fetchFavorites, pinMenu, unpinMenu, type Favorite } from '../lib/favorites';
import { getActiveCompCode } from '../lib/companies';
import { routeForMenu, STATIC_ROUTES } from '../lib/menuRoutes';
import { writeMenuLabels } from '../lib/menuLabels';
import { getMasterConfig } from '../lib/masters/registry';
import { HOME, tabKeyOfHref } from '../lib/tabs';
import { describeDirty } from '../lib/dirtyTracker';
import MenuSearch from './MenuSearch';
import MenuTabs, { TabPanes, useMenuTabs } from './MenuTabs';
import CompanySwitcher from './CompanySwitcher';
import ProfileDialog from './ProfileDialog';

// ── Menu cache ─────────────────────────────────────────────────────────
// A company's menu tree rarely changes during a session, so we memoise it per
// company in sessionStorage. On switch we render the cached tree instantly and
// then refresh in the background (stale-while-revalidate) so admin changes
// still appear on the next switch. Cache key is per user so switching accounts
// on the same browser doesn't leak menus.
const MENU_CACHE_PREFIX = 'menu-cache:v1:';
const cacheKeyFor = (uid: string, comp: string) => `${MENU_CACHE_PREFIX}${uid}:${comp}`;
const readMenuCache = (uid: string, comp: string): MenuItem[] | null => {
  try {
    const raw = sessionStorage.getItem(cacheKeyFor(uid, comp));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MenuItem[];
    return Array.isArray(parsed) && parsed.length ? parsed : null;
  } catch { return null; }
};
const writeMenuCache = (uid: string, comp: string, list: MenuItem[]) => {
  try { sessionStorage.setItem(cacheKeyFor(uid, comp), JSON.stringify(list)); }
  catch { /* quota / private mode — cache is best-effort */ }
};

// Sidebar skeleton — a few grey placeholder rows that occupy the same layout
// as the real menus, so the sidebar doesn't reflow when they arrive.
function SidebarSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="space-y-1.5 animate-pulse" aria-hidden>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className={`flex items-center ${collapsed ? 'justify-center px-0' : 'gap-3 px-2.5'} py-2 rounded-lg`}>
          <div className="h-4 w-4 rounded bg-slate-200 shrink-0" />
          {!collapsed && (
            <div className="flex-1 h-3 rounded bg-slate-200"
              style={{ width: `${45 + ((i * 13) % 40)}%` }} />
          )}
        </div>
      ))}
    </div>
  );
}

// Active pill: a touch darker than the login button gradient.
const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';

// Menu icons live in lib/menuIcons.ts — see iconForMenu().

interface MenuNode extends MenuItem {
  children: MenuNode[];
}

// Map a legacy menu to an app route. Administration screens open the admin console;
// otherwise resolve through the shared route map (explicit MENU_ID or a registered
// master), falling back to '#' when the screen isn't built yet.
function hrefFor(m: MenuItem): string {
  if (/admin/i.test(m.menuScrName)) return '/admin';
  return routeForMenu(m.menuId, m.menuScrName, m.menuTxnType, m.menuTxnCode) ?? '#';
}

export default function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  // 'loading' = no menus yet on screen; 'ready' = something to render;
  // 'refreshing' = showing a cached tree while the server re-check runs.
  const [menuStatus, setMenuStatus] = useState<'loading' | 'ready' | 'refreshing'>('loading');
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [profileOpen, setProfileOpen] = useState(false);
  const location = useLocation();
  // Which nav item shows the active blue highlight. Defaults to the current
  // route ('/' → Dashboard) and updates to whatever menu the user clicks.
  const [activeKey, setActiveKey] = useState<string>(location.pathname);
  // Opening a screen folds the sidebar to icons so the screen gets the room.
  useEffect(() => { if (location.pathname !== '/') setSidebarOpen(false); }, [location.pathname]);
  const navigate = useNavigate();
  const superAdmin = isSuperAdmin();
  const userId = getUserId() ?? 'User';
  const initials = userId.slice(0, 2).toUpperCase();

  const handleLogout = () => {
    // Unsaved edits in any open tab are lost with the session: ask first, as the company switcher does.
    const dirty = describeDirty();
    if (dirty && !window.confirm(`You have unsaved changes in:\n• ${dirty}\n\nSigning out will discard them. Continue?`)) return;
    // Only the token goes — the remembered username survives, which is the
    // whole point of "Remember me".
    clearToken();
    navigate('/login', { replace: true });
  };

  // Load the user's allowed menus + sub-menus (backend mirrors frmMain.vb LoadCacheMenus).
  // Menus are scoped to the active company (ADM_GROUP_MENU_COMP) via the token's
  // CompCode claim, so this re-runs whenever the user switches company.
  //
  // Strategy: stale-while-revalidate.
  //   1. If the active company's tree is in the session cache, paint it
  //      instantly (status = 'refreshing') and re-verify in the background.
  //   2. Otherwise show the skeleton (status = 'loading') and wait.
  // Either way, the eventual server response updates the cache and the UI.
  const loadMenus = useCallback(() => {
    const comp = getActiveCompCode() ?? '';
    const cached = comp ? readMenuCache(userId, comp) : null;
    if (cached) {
      setMenus(cached);
      setMenuStatus('refreshing');
    } else {
      setMenus([]);
      setMenuStatus('loading');
    }
    fetchMyMenus()
      .then(list => {
        setMenus(list);
        setMenuStatus('ready');
        if (comp && list.length) writeMenuCache(userId, comp, list);
      })
      .catch(() => {
        // Keep the cached tree on screen if we have one; otherwise clear.
        if (!cached) setMenus([]);
        setMenuStatus('ready');
      });
  }, [userId]);

  useEffect(() => {
    loadMenus();
    fetchFavorites().then(setFavorites).catch(() => setFavorites([]));
  }, [loadMenus]);

  const isPinned = useCallback(
    (menuId: string) => favorites.some(f => f.menuId === menuId),
    [favorites],
  );

  // Pin/unpin. Optimistic: update the UI first, roll back if the call fails.
  const toggleFavorite = async (menuId: string, name: string) => {
    const pinned = isPinned(menuId);
    const snapshot = favorites;
    setFavorites(pinned
      ? favorites.filter(f => f.menuId !== menuId)
      : [...favorites, { menuId, name, seqNo: favorites.length + 1 }]);
    try {
      pinned ? await unpinMenu(menuId) : await pinMenu(menuId, name);
    } catch {
      setFavorites(snapshot);   // revert on failure
    }
  };

  // Build the ADM_MENU hierarchy: roots (MENU_PARENT_ID = '*') and their nested sub-menus.
  const tree = useMemo<MenuNode[]>(() => {
    const nodes = new Map<string, MenuNode>();
    menus.forEach(m => nodes.set(m.menuId, { ...m, children: [] }));
    const roots: MenuNode[] = [];
    for (const node of nodes.values()) {
      const parent = node.menuParentId && node.menuParentId !== '*'
        ? nodes.get(node.menuParentId)
        : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    return roots;
  }, [menus]);

  // Publish a synchronous path → menu-name map so transaction screens can paint
  // the specific label (e.g. "Credit Invoices") on their first render, instead
  // of waiting for OM_TXN.TXN_NAME to arrive. Skips the placeholder ('#') hrefs.
  useEffect(() => {
    const map: Record<string, string> = {};
    for (const m of menus) {
      const href = hrefFor(m);
      if (href && href !== '#') map[href] = m.menuScrName;
    }
    writeMenuLabels(map);
  }, [menus]);

  // Accordion behaviour: opening a branch closes every sibling at the same
  // depth (and their descendants, so a stale open child doesn't reappear
  // when the sibling is expanded again).
  const toggle = (id: string, siblingIds: string[]) => setExpanded(p => {
    const wasOpen = !!p[id];
    if (wasOpen) return { ...p, [id]: false };
    const next: Record<string, boolean> = { ...p };
    for (const sid of siblingIds) if (sid !== id) next[sid] = false;
    next[id] = true;
    return next;
  });

  // Tab key → the menu that opens it, for the open-tabs strip's titles and the sidebar
  // highlight. Keys, not raw hrefs: a metadata menu's href carries ?menu=…, and its edit
  // page (/ui/x/1/edit?menu=…) belongs to the same tab. Not-yet-built menus ('#') never match.
  const menuByTab = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const m of menus) {
      const href = hrefFor(m);
      if (href === '#') continue;
      const key = tabKeyOfHref(href, { superAdmin });
      if (key && key !== HOME && !map.has(key)) map.set(key, m);
    }
    return map;
  }, [menus, superAdmin]);

  const labelFor = useCallback((key: string): string | undefined => {
    const menu = menuByTab.get(key)?.menuScrName;
    if (menu) return menu;
    const fixed = STATIC_ROUTES.find(r => r.path === key);
    if (fixed) return fixed.name;
    const master = key.match(/^\/m\/([^/?]+)$/);
    return master ? getMasterConfig(master[1])?.title : undefined;
  }, [menuByTab]);

  const tabs = useMenuTabs(userId, superAdmin, labelFor);

  // The sidebar highlight follows the tab in front.
  useEffect(() => {
    const key = tabs.activeKey;
    if (key === null) return;
    if (key === HOME) { setActiveKey('/'); return; }
    if (STATIC_ROUTES.some(r => r.path === key)) { setActiveKey(key); return; }
    const menu = menuByTab.get(key);
    if (menu) setActiveKey(menu.menuId);
  }, [tabs.activeKey, menuByTab]);

  // A plain click on a menu opens its module through the tabs: a new tab, or the open one
  // just as it was left. Ctrl/Shift/middle-click keep the browser's own behaviour.
  const openFromLink = (e: MouseEvent, href: string | null) => {
    if (!href || href === '#') { e.preventDefault(); return; }
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    tabs.open(href);
  };

  // Recursively render a menu node and its sub-menus.
  //
  // Design notes:
  //   • Top-level nodes (depth 0) sit flush against the sidebar edge; sub-menus
  //     are indented and share a soft guide line so the tree structure reads
  //     at a glance without the padding jumping around.
  //   • The active row uses a pill+accent-bar treatment (left-hand vertical
  //     bar + soft tinted background) instead of a full gradient — quieter and
  //     doesn't dominate its sub-menus when a parent is active.
  //   • Leaf rows only reveal the star on hover, and it slots into the row
  //     rather than pushing text left/right.
  const renderNode = (node: MenuNode, depth: number, siblingIds: string[]): ReactNode => {
    const hasChildren = node.children.length > 0;
    const href = hrefFor(node);
    const isActive = activeKey === node.menuId;
    const isOpen = expanded[node.menuId] ?? false;
    const Icon = iconForMenu(node.menuId, node.menuScrName, node.menuImage);

    const rowClass = `flex items-center ${sidebarOpen ? 'gap-3 px-2.5' : 'justify-center px-0'} py-2 rounded-lg text-sm transition-all cursor-pointer ${
      isActive
        ? 'font-medium text-white shadow-[0_4px_16px_rgba(74,58,167,0.30)]'
        : 'text-slate-600 hover:bg-[#efecf9] hover:text-[#2f5ed0]'
    }`;
    const rowStyle: CSSProperties | undefined = isActive
      ? { background: `linear-gradient(to left, ${ACCENT_LIGHT}, ${ACCENT})` }
      : sidebarOpen ? { paddingLeft: `${10 + depth * 14}px` } : undefined;

    const childIds = node.children.map(c => c.menuId);

    return (
      <div key={node.menuId}>
        {hasChildren ? (
          <div
            className={rowClass}
            style={rowStyle}
            title={node.menuScrName}
            onClick={() => { setActiveKey(node.menuId); if (sidebarOpen) toggle(node.menuId, siblingIds); }}
          >
            <Icon size={18} strokeWidth={isActive ? 2.25 : 2} />
            {sidebarOpen && <span className="flex-1 truncate">{node.menuScrName}</span>}
            {sidebarOpen && (isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />)}
          </div>
        ) : (
          <div className={`${rowClass} group`} style={rowStyle}>
            <Link to={href} className="flex items-center gap-3 flex-1 min-w-0" title={href === '#' ? `${node.menuScrName} — this screen isn’t built yet` : node.menuScrName} onClick={e => { setActiveKey(node.menuId); openFromLink(e, href); }}>
              <Icon size={18} strokeWidth={isActive ? 2.25 : 2} />
              {sidebarOpen && <span className="flex-1 truncate">{node.menuScrName}</span>}
            </Link>
            {sidebarOpen && (
              <button
                onClick={e => { e.preventDefault(); e.stopPropagation(); toggleFavorite(node.menuId, node.menuScrName); }}
                title={isPinned(node.menuId) ? 'Remove from favourites' : 'Add to favourites'}
                className={`shrink-0 p-0.5 rounded transition-all ${
                  isPinned(node.menuId)
                    ? 'text-amber-400'
                    : `opacity-0 group-hover:opacity-100 ${isActive ? 'text-white/70 hover:text-white' : 'text-slate-300 hover:text-amber-400'}`
                }`}
              >
                <Star size={14} fill={isPinned(node.menuId) ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        )}
        {hasChildren && isOpen && sidebarOpen && (
          <div className="mt-0.5 space-y-0.5">
            {node.children.map(child => renderNode(child, depth + 1, childIds))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-[#f6f8fc] font-sans">
      {/* Sidebar */}
      <div
        className={`${sidebarOpen ? 'w-64' : 'w-[72px]'} relative border-r border-[#e7e3f5] transition-all duration-200 flex flex-col shadow-[4px_0_24px_rgba(74,58,167,0.05)]`}
        style={{ background: 'linear-gradient(180deg, #faf9fe 0%, #f3f1fb 100%)' }}
      >
        {/* Brand */}
        <div className={`flex items-center ${sidebarOpen ? 'justify-between px-4' : 'justify-center px-2'} h-16 border-b border-[#eae6f6] shrink-0`}>
          {sidebarOpen && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-[0_2px_8px_rgba(74,58,167,0.35)]"
                style={{ background: `linear-gradient(to left, ${ACCENT_LIGHT}, ${ACCENT})` }}
              >
                T
              </div>
              <span className="text-[15px] font-semibold text-slate-800 truncate tracking-tight">ERP <span className="text-[#5A8DF9] font-medium">TIDS</span></span>
            </div>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="h-8 w-8 flex items-center justify-center rounded-lg text-white shadow-[0_2px_8px_rgba(74,58,167,0.35)] hover:brightness-110 active:scale-95 transition-all shrink-0"
            style={{ background: `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})` }}
          >
            <Menu size={16} strokeWidth={2.4} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2.5 py-4 space-y-0.5 overflow-y-auto">

          {/* ── Favourites (pinned menus) ── */}
          {favorites.length > 0 && (
            <div className="mb-3 pb-3 border-b border-[#eae6f6]">
              {sidebarOpen && (
                <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#a99fce] flex items-center gap-1.5">
                  <Star size={11} className="text-amber-400" fill="currentColor" />
                  Favourites
                  <span className="ml-auto text-[10px]">{favorites.length}</span>
                </p>
              )}
              <div className="space-y-0.5">
                {favorites.map(f => {
                  const isActive = activeKey === f.menuId;
                  const path = routeForMenu(f.menuId, f.name);
                  return (
                    <div
                      key={f.menuId}
                      className={`group relative flex items-center ${sidebarOpen ? 'gap-3 px-2.5' : 'justify-center px-0'} py-2 rounded-lg text-sm transition-all cursor-pointer ${
                        isActive
                          ? 'font-medium text-white shadow-[0_4px_16px_rgba(74,58,167,0.30)]'
                          : 'text-slate-600 hover:bg-[#efecf9] hover:text-[#2f5ed0]'
                      }`}
                      style={isActive ? { background: `linear-gradient(to left, ${ACCENT_LIGHT}, ${ACCENT})` } : undefined}
                    >
                      <Link
                        to={path ?? '#'}
                        title={path ? f.name : `${f.name} — this screen isn’t built yet`}
                        onClick={e => { if (path) setActiveKey(f.menuId); openFromLink(e, path); }}
                        className={`flex items-center gap-3 flex-1 min-w-0 ${path ? '' : 'cursor-default'}`}
                      >
                        {/* Gold star marks a favourite in every state; the row itself
                            is styled exactly like a normal menu item. */}
                        <Star size={16} className="shrink-0 text-amber-400" fill="currentColor" />
                        {sidebarOpen && <span className="flex-1 truncate">{f.name}</span>}
                        {/* Unbuilt screens get a quiet dot, not a washed-out row. */}
                        {sidebarOpen && !path && (
                          <span className={`shrink-0 h-1.5 w-1.5 rounded-full ${isActive ? 'bg-white/50' : 'bg-slate-300'}`}
                            title="Screen not available yet" />
                        )}
                      </Link>
                      {/* Floated so the row keeps the exact padding of a normal menu item. */}
                      {sidebarOpen && (
                        <button
                          onClick={e => { e.preventDefault(); e.stopPropagation(); toggleFavorite(f.menuId, f.name); }}
                          title="Remove from favourites"
                          className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-all ${
                            isActive ? 'text-white/70 hover:text-white hover:bg-white/20' : 'text-slate-400 hover:text-red-500 hover:bg-white'
                          }`}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sidebarOpen && (
            <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#a99fce]">Menu</p>
          )}

          {/* Dashboard is always available */}
          {(() => {
            const isActive = activeKey === '/';
            return (
              <Link
                to="/"
                title="Dashboard"
                onClick={e => { setActiveKey('/'); openFromLink(e, '/'); }}
                className={`flex items-center ${sidebarOpen ? 'gap-3 px-2.5' : 'justify-center px-0'} py-2 rounded-lg text-sm transition-all ${
                  isActive
                    ? 'font-medium text-white shadow-[0_4px_16px_rgba(74,58,167,0.30)]'
                    : 'text-slate-600 hover:bg-[#efecf9] hover:text-[#2f5ed0]'
                }`}
                style={isActive ? { background: `linear-gradient(to left, ${ACCENT_LIGHT}, ${ACCENT})` } : undefined}
              >
                <Home size={18} strokeWidth={isActive ? 2.25 : 2} />
                {sidebarOpen && <span>Dashboard</span>}
              </Link>
            );
          })()}

          {/* SuperAdmin: Users + Menus management */}
          {superAdmin && [
            { to: '/users', label: 'Users', Icon: Users },
            { to: '/menus', label: 'Menus', Icon: Settings },
            { to: '/admin/screens', label: 'Screens', Icon: LayoutTemplate },
          ].map(({ to, label, Icon }) => {
            const isActive = activeKey === to;
            return (
              <Link
                key={to}
                to={to}
                title={label}
                onClick={e => { setActiveKey(to); openFromLink(e, to); }}
                className={`flex items-center ${sidebarOpen ? 'gap-3 px-2.5' : 'justify-center px-0'} py-2 rounded-lg text-sm transition-all ${
                  isActive
                    ? 'font-medium text-white shadow-[0_4px_16px_rgba(74,58,167,0.30)]'
                    : 'text-slate-600 hover:bg-[#efecf9] hover:text-[#2f5ed0]'
                }`}
                style={isActive ? { background: `linear-gradient(to left, ${ACCENT_LIGHT}, ${ACCENT})` } : undefined}
              >
                <Icon size={18} strokeWidth={isActive ? 2.25 : 2} />
                {sidebarOpen && <span>{label}</span>}
              </Link>
            );
          })}

          {/* Standard users: their assigned ADM_MENU tree (parents + sub-menus).
              SuperAdmin sees only Dashboard + Administration.
              A skeleton fills the sidebar on the first-ever load (no cached
              tree); on subsequent company switches the cached tree paints
              instantly and a small "Refreshing…" chip signals the background
              re-check. */}
          {!superAdmin && menuStatus === 'loading' && tree.length === 0 ? (
            <SidebarSkeleton collapsed={!sidebarOpen} />
          ) : (
            !superAdmin && (() => { const topIds = tree.map(n => n.menuId); return tree.map(node => renderNode(node, 0, topIds)); })()
          )}
          {!superAdmin && menuStatus === 'refreshing' && sidebarOpen && (
            <div className="mt-2 px-2.5 flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#6a96f7] animate-pulse" />
              Refreshing menu…
            </div>
          )}
        </nav>

        {/* Footer — gradient logout button, matching the active-menu treatment
            but in a warm red so it reads clearly as a destructive/exit action.
            The icon sits in its own tinted chip for a bit of visual weight. */}
        <div className="p-2.5 border-t border-[#eae6f6] shrink-0">
          {/* Matches the active-menu treatment (same gradient direction and
              shadow depth) so the sidebar reads as one system. */}
          <button
            onClick={handleLogout}
            title="Logout"
            className={`group relative flex items-center ${sidebarOpen ? 'gap-3 px-3' : 'justify-center px-0'} py-2 w-full overflow-hidden rounded-lg border border-[#dbe4f6] bg-gradient-to-r from-[#eef3fc] via-white to-[#eef3fc] transition-all hover:border-[#6a96f7] hover:shadow-[0_4px_14px_rgba(42,84,192,0.15)] active:scale-[0.98]`}
          >
            <span
              className="flex items-center justify-center h-7 w-7 rounded-md text-white shadow-sm transition-transform group-hover:translate-x-0.5"
              style={{ background: `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})` }}
            >
              <LogOut size={15} strokeWidth={2.5} />
            </span>
            {sidebarOpen && (
              <span
                className="flex-1 text-left text-[11px] font-bold uppercase tracking-[0.2em]"
                style={{ color: ACCENT }}
              >
                Logout
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        {/* Search (fixed) · company (fills the gap) · actions (fixed). */}
        <header className="grid grid-cols-[380px_1fr_auto] items-center gap-4 px-6 h-16 border-b border-slate-200/70 bg-white/90 backdrop-blur-sm shrink-0">
          <div className="min-w-0">
            <MenuSearch menus={menus} superAdmin={superAdmin} onNavigate={setActiveKey} onOpen={tabs.open} />
          </div>

          {/* Active company — switching re-issues the token, closes every tab (a fresh
              start on the Dashboard) and reloads the company's menus. */}
          <div className="min-w-0">
            <CompanySwitcher onSwitched={() => { tabs.reset(); loadMenus(); }} />
          </div>

          <div className="flex items-center gap-2 sm:gap-3 justify-self-end">
            <span className="hidden sm:block w-px h-8 bg-slate-200" />
            {/* Profile — opens the sign-in methods (face / fingerprint) dialog. */}
            <button type="button" title="My profile & sign-in methods"
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-slate-100 transition-colors">
              <div className="text-right leading-tight hidden sm:block">
                <p className="text-sm font-medium text-slate-700">{userId}</p>
                <p className="text-xs text-slate-400">{superAdmin ? 'Administrator' : 'User'}</p>
              </div>
              <div
                className="h-9 w-9 rounded-full text-white flex items-center justify-center text-xs font-semibold shrink-0 shadow-sm ring-2 ring-white"
                style={{ background: `linear-gradient(to left, ${ACCENT_LIGHT}, ${ACCENT})` }}
              >
                {initials}
              </div>
            </button>
          </div>
        </header>

        {/* Open-module tabs */}
        <MenuTabs
          tabs={tabs.tabs}
          activeKey={tabs.activeKey}
          onFocus={tabs.focus}
          onClose={tabs.close}
          onCloseAll={tabs.closeAll}
        />

        {/* Content Area */}
        {/* No max-width cap: these are dense data screens (wide grids, multi-column
            forms), so a centred 1280px column just wasted the sides of a large
            monitor. The padding stays small so the card reads as the page.
            Every open tab's screen lives here, the front one visible; each pane
            scrolls on its own, so the tabs keep their scroll positions. */}
        <main
          className="flex-1 overflow-hidden p-2"
          style={{ background: 'linear-gradient(180deg, #f8fafd 0%, #f3f6fc 100%)' }}
        >
          <TabPanes tabs={tabs.tabs} activeKey={tabs.activeKey} home={tabs.home} />
        </main>
      </div>

      {/* Profile & sign-in methods (face / fingerprint) */}
      <ProfileDialog
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onLogout={() => { setProfileOpen(false); handleLogout(); }}
      />
    </div>
  );
}
