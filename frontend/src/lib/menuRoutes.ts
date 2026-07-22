// Central map of legacy ADM_MENU entries → React routes.
//
// Two ways a menu resolves to a screen:
//   1. MENU_ROUTES — explicit MENU_ID → path overrides (most stable).
//   2. The master registry — any leaf whose menu name matches a registered master key
//      (e.g. "Company" → /m/company) resolves automatically, so building a master and
//      registering its config is all that's needed to wire the sidebar.
import { MASTERS } from './masters/registry';

/** menuId → route. Add an entry to pin a specific ADM_MENU id to a screen. */
export const MENU_ROUTES: Record<string, string> = {
  // e.g. 'ERPFNM003': '/m/company',
};

/** Routes that exist in the app but aren't driven by ADM_MENU. */
export const STATIC_ROUTES = [
  { id: '__dashboard', name: 'Dashboard', path: '/', keywords: 'home overview' },
  { id: '__users', name: 'User Management', path: '/users', keywords: 'users accounts staff', superAdmin: true },
  { id: '__menus', name: 'Menu Permissions', path: '/menus', keywords: 'menus permissions groups access', superAdmin: true },
];

/** Normalise a menu name to a candidate master key: "Company " → "company", "Sales Man" → "salesman". */
function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** The route for a menu, or null when the screen isn't built yet. */
export function routeForMenu(menuId: string, menuName?: string): string | null {
  if (MENU_ROUTES[menuId]) return MENU_ROUTES[menuId];

  // Match the menu name to a registered master (e.g. "Company" → /m/company).
  const key = slug(menuName ?? '');
  if (key && MASTERS[key]) return `/m/${key}`;

  // Legacy name-based fallbacks for the hand-built admin screens.
  const n = (menuName ?? '').toLowerCase();
  if (/user/.test(n) && /manage|master|setup/.test(n)) return '/users';
  if (/menu/.test(n) && /permission|group|access/.test(n)) return '/menus';

  return null;
}
