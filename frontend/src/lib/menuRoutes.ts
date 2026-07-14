// Central map of legacy ADM_MENU entries → React routes.
//
// Most ERP screens are still legacy (VB) and have no React page yet. As each one
// is built, register it here: the sidebar and the global menu search both read
// this map, so they can never drift apart.
//
// Key by MENU_ID (preferred — stable), or fall back to a name pattern.

/** menuId → route. Add an entry when you build the screen. */
export const MENU_ROUTES: Record<string, string> = {
  // Example — replace with the real ADM_MENU ids as screens are built:
  // 'ERPOPM008': '/items',
  // 'ERPFNM003': '/currency',
};

/** Routes that exist in the app but aren't driven by ADM_MENU. */
export const STATIC_ROUTES = [
  { id: '__dashboard', name: 'Dashboard', path: '/', keywords: 'home overview' },
  { id: '__users', name: 'User Management', path: '/users', keywords: 'users accounts staff', superAdmin: true },
  { id: '__menus', name: 'Menu Permissions', path: '/menus', keywords: 'menus permissions groups access', superAdmin: true },
];

/** The route for a menu, or null when the screen isn't built yet. */
export function routeForMenu(menuId: string, menuName?: string): string | null {
  if (MENU_ROUTES[menuId]) return MENU_ROUTES[menuId];

  // Legacy name-based fallbacks for the screens that do exist.
  const n = (menuName ?? '').toLowerCase();
  if (/user/.test(n) && /manage|master|setup/.test(n)) return '/users';
  if (/menu/.test(n) && /permission|group|access/.test(n)) return '/menus';

  return null;
}
