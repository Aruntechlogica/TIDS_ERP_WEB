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
  // Plurals resolve on their own (see nameVariants), so entries here are only
  // needed when a menu's name doesn't resemble its master key at all.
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

/**
 * Singular/plural variants of a slug, most-literal first: "reasons" → reasons,
 * reason; "categories" → categories, category. Only used to look up master keys,
 * so a wrong guess simply doesn't match anything.
 */
function nameVariants(key: string): string[] {
  if (!key) return [];
  const out = [key];
  if (key.endsWith('ies')) out.push(`${key.slice(0, -3)}y`);
  if (key.endsWith('es')) out.push(key.slice(0, -2));
  if (key.endsWith('s')) out.push(key.slice(0, -1));
  else out.push(`${key}s`);
  return out;
}

/** The route for a menu, or null when the screen isn't built yet. */
export function routeForMenu(menuId: string, menuName?: string): string | null {
  if (MENU_ROUTES[menuId]) return MENU_ROUTES[menuId];

  // Match the menu name to a registered master (e.g. "Company" → /m/company).
  // Legacy menus are inconsistently pluralised ("Reasons", "Terms", "Expenses")
  // while master keys are singular, so try the obvious variants before giving up.
  const key = slug(menuName ?? '');
  for (const candidate of nameVariants(key)) {
    if (MASTERS[candidate]) return `/m/${candidate}`;
  }

  // Transaction screens (not masters).
  const n = (menuName ?? '').toLowerCase();
  if (/sales?\s*order|sale order/.test(n)) return '/sales-order';

  // Legacy name-based fallbacks for the hand-built admin screens.
  if (/user/.test(n) && /manage|master|setup/.test(n)) return '/users';
  if (/menu/.test(n) && /permission|group|access/.test(n)) return '/menus';

  return null;
}
