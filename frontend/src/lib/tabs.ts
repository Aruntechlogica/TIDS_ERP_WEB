// Open-module tabs: which tab a URL belongs to, how the open set changes as the user
// moves around, and how it is kept across a page refresh. Pure functions — the shell
// (components/MenuTabs.tsx) owns the React state and the browser history.

/** The Dashboard: always there, never closed, never stored. */
export const HOME = '/';

/** The parts of a router location the tabs care about. */
export interface Loc {
  pathname: string;
  search: string;
  hash: string;
  state?: unknown;
  key?: string;
}

export interface OpenTab<L extends Loc = Loc> {
  /** What makes two URLs the same tab — see tabKeyFor. */
  key: string;
  /** Where the tab was last; it opens there again. */
  location: L;
  /** Last known title, kept so a restored tab has a name before the menus arrive. */
  label?: string;
  /** False for a tab restored after a refresh that hasn't been opened yet: no screen, no requests. */
  mounted: boolean;
}

export interface SavedTab { key: string; href: string; label?: string }

/**
 * The tab a URL belongs to, so a module's list, new and edit pages share one tab:
 *   /ui/customer/12/edit?menu=M → /ui/customer?menu=M  (the menu picks the screen's variant,
 *                                                      so two menus on one screen are two tabs)
 *   /m/company/5/edit           → /m/company
 *   /admin/screens/so           → /admin/screens
 *   /txn/INV/ISV, /sales-order  → as is
 *   /                           → HOME
 * Anything else is null: not a screen the shell opens in a tab.
 */
export function tabKeyFor(pathname: string, search = '', opts: { superAdmin?: boolean } = {}): string | null {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return HOME;

  const ui = p.match(/^\/ui\/([^/]+)(\/new|\/[^/]+\/edit)?$/);
  if (ui) {
    const menu = new URLSearchParams(search).get('menu');
    return `/ui/${ui[1]}${menu ? `?menu=${encodeURIComponent(menu)}` : ''}`;
  }

  const master = p.match(/^\/m\/([^/]+)(\/new|\/[^/]+\/edit)?$/);
  if (master) return `/m/${master[1]}`;

  if (/^\/(txn\/[^/]+|sales-order)(\/[^/]+)?$/.test(p)) return p;

  // Administration is SuperAdmin-only; for anyone else these are not screens at all.
  if (!opts.superAdmin) return null;
  if (p === '/users' || p === '/menus') return p;
  if (/^\/admin\/screens(\/[^/]+)?$/.test(p)) return '/admin/screens';
  return null;
}

/** pathname + search + hash: the URL to navigate to. */
export const hrefOf = (l: Pick<Loc, 'pathname' | 'search' | 'hash'>) => `${l.pathname}${l.search}${l.hash}`;

/** Split an href the way the router does ("/a?b#c" → pathname, search, hash). */
export function splitHref(href: string): { pathname: string; search: string; hash: string } {
  let rest = href;
  let hash = '';
  let search = '';
  const h = rest.indexOf('#');
  if (h >= 0) { hash = rest.slice(h); rest = rest.slice(0, h); }
  const q = rest.indexOf('?');
  if (q >= 0) { search = rest.slice(q); rest = rest.slice(0, q); }
  return { pathname: rest || '/', search, hash };
}

/** The tab key of an href, or null. */
export function tabKeyOfHref(href: string, opts: { superAdmin?: boolean } = {}): string | null {
  const { pathname, search } = splitHref(href);
  return tabKeyFor(pathname, search, opts);
}

const words = (s: string) =>
  decodeURIComponent(s).replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();

/** A readable title from the key alone, for when no menu names the screen. */
export function fallbackLabel(key: string): string {
  if (key === HOME) return 'Dashboard';
  if (key === '/users') return 'User Management';
  if (key === '/menus') return 'Menu Permissions';
  if (key === '/admin/screens') return 'Screen Designer';
  const path = key.split('?')[0];
  const ui = path.match(/^\/(?:ui|m)\/(.+)$/);
  if (ui) return words(ui[1]);
  const so = path.match(/^\/sales-order(?:\/(.+))?$/);
  if (so) return so[1] ? `Sales Order ${so[1]}` : 'Sales Order';
  const txn = path.match(/^\/txn\/(.+)$/);
  if (txn) return txn[1].split('/').join(' ');
  return path;
}

/**
 * The tabs after the router lands on `loc`: the location's tab is added (or moved to `loc`
 * and woken up if it was only restored). Home and non-screen URLs leave the list alone.
 */
export function syncTabs<L extends Loc>(tabs: OpenTab<L>[], loc: L, opts: { superAdmin?: boolean } = {}): OpenTab<L>[] {
  const key = tabKeyFor(loc.pathname, loc.search, opts);
  if (key === null || key === HOME) return tabs;
  const i = tabs.findIndex(t => t.key === key);
  if (i < 0) return [...tabs, { key, location: loc, mounted: true }];
  if (tabs[i].location === loc && tabs[i].mounted) return tabs;
  const next = tabs.slice();
  next[i] = { ...tabs[i], location: loc, mounted: true };
  return next;
}

/**
 * Close one tab. When it is the active one, focus moves to its right-hand neighbour, then the
 * left one, then the Dashboard — like a browser. `focus` is null when the active tab stays.
 */
export function closeTab<T extends { key: string }>(tabs: T[], key: string, activeKey: string | null): { tabs: T[]; focus: T | typeof HOME | null } {
  const idx = tabs.findIndex(t => t.key === key);
  if (idx < 0) return { tabs, focus: null };
  const next = tabs.filter(t => t.key !== key);
  if (key !== activeKey) return { tabs: next, focus: null };
  return { tabs: next, focus: next[idx] ?? next[idx - 1] ?? HOME };
}

// ── Kept across a refresh ───────────────────────────────────────────────
// Per user, as the first tab strip did (same storage key, so its [{path,label}] list is read
// once), and tied to the company: a list saved under another company is ignored.

export const storageKey = (userId: string) => `erp.tabs.${userId}`;

export function serializeTabs(tabs: SavedTab[], comp: string | null): string {
  return JSON.stringify({ v: 2, comp: comp ?? '', tabs });
}

export function parseSaved(raw: string | null, comp: string | null, opts: { superAdmin?: boolean } = {}): SavedTab[] {
  if (!raw) return [];
  let list: { href: string; label?: string }[] = [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (Array.isArray(v)) {
      // The first strip's format: [{ path, label }], not tied to a company.
      list = v.filter(t => t && typeof t.path === 'string').map(t => ({ href: t.path as string, label: t.label }));
    } else if (v && typeof v === 'object' && (v as { v?: number }).v === 2) {
      const s = v as { comp?: string; tabs?: unknown };
      if ((s.comp ?? '') !== (comp ?? '') || !Array.isArray(s.tabs)) return [];
      list = s.tabs.filter(t => t && typeof t.href === 'string').map(t => ({ href: t.href as string, label: t.label }));
    }
  } catch { return []; }

  // Keys are worked out again rather than trusted, and each tab appears once.
  const seen = new Set<string>();
  const out: SavedTab[] = [];
  for (const t of list) {
    const key = tabKeyOfHref(t.href, opts);
    if (!key || key === HOME || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, href: t.href, ...(typeof t.label === 'string' && t.label ? { label: t.label } : {}) });
  }
  return out;
}

export function loadSaved(userId: string, comp: string | null, opts: { superAdmin?: boolean } = {}): SavedTab[] {
  try { return parseSaved(localStorage.getItem(storageKey(userId)), comp, opts); }
  catch { return []; }
}

export function saveTabs(userId: string, comp: string | null, tabs: SavedTab[]): void {
  try { localStorage.setItem(storageKey(userId), serializeTabs(tabs, comp)); }
  catch { /* storage blocked or full — the tabs just won't survive a refresh */ }
}
