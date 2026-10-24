// Central map of legacy ADM_MENU entries → React routes.
//
// Two ways a menu resolves to a screen:
//   1. MENU_ROUTES — explicit MENU_ID → path overrides (most stable).
//   2. The master registry — any leaf whose menu name matches a registered master key
//      (e.g. "Company" → /m/company) resolves automatically, so building a master and
//      registering its config is all that's needed to wire the sidebar.
import { MASTERS } from './masters/registry';
import { screenForMenu } from './ui/menuLinks';

/** menuId → route. Add an entry to pin a specific ADM_MENU id to a screen. */
export const MENU_ROUTES: Record<string, string> = {
  // Plurals resolve on their own (see nameVariants), so entries here are only
  // needed when a menu's name doesn't resemble its master key at all.
};

/**
 * Slugified menu name → master key, for menus whose label doesn't resemble the
 * key even after plural/singular variants. Keep these specific: "categories"
 * here means the Supplier-Related "Categories" leaf (OM_SUPP_CATEGORY).
 */
const NAME_ALIASES: Record<string, string> = {
  categories: 'suppliercategory',
  category: 'suppliercategory',
};

/** Routes that exist in the app but aren't driven by ADM_MENU. */
export const STATIC_ROUTES = [
  { id: '__dashboard', name: 'Dashboard', path: '/', keywords: 'home overview' },
  { id: '__users', name: 'User Management', path: '/users', keywords: 'users accounts staff', superAdmin: true },
  { id: '__menus', name: 'Menu Permissions', path: '/menus', keywords: 'menus permissions groups access', superAdmin: true },
  { id: '__screens', name: 'Screen Designer', path: '/admin/screens', keywords: 'screens designer metadata fields labels layout publish', superAdmin: true },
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
export function routeForMenu(
  menuId: string,
  menuName?: string,
  txnType?: string | null,
  txnCode?: string | null,
): string | null {
  if (MENU_ROUTES[menuId]) return MENU_ROUTES[menuId];

  // A menu linked to a published metadata screen (UI_MENU_SCREEN) opens it — the menu id
  // travels along so the screen gets that menu's variant (its overrides).
  const meta = screenForMenu(menuId);
  if (meta) return `/ui/${meta.scrId}?menu=${encodeURIComponent(menuId)}`;

  // Transaction screens driven by ADM_MENU.MENU_TXN_TYPE/CODE. One screen serves
  // every leaf of a txn type — e.g. all 'INV' sub-menus (Credit, Cash, Wholesale,
  // Export, Delivery Note, …) share /txn/INV, distinguished by the code. When the
  // menu carries a MENU_TXN_CODE the screen is locked to it; when it's null the
  // screen lets the user pick the code from OM_TXN for that type.
  if (txnType) {
    const t = txnType.trim().toUpperCase();
    const base = t === 'INV' ? '/txn/INV'
               : t === 'SO' ? '/sales-order'
               : t === 'SARTN' ? '/txn/SARTN'
               : null;
    if (base) {
      const code = txnCode?.trim().toUpperCase();
      return code ? `${base}/${code}` : base;
    }
  }

  // Match the menu name to a registered master (e.g. "Company" → /m/company).
  // Legacy menus are inconsistently pluralised ("Reasons", "Terms", "Expenses")
  // while master keys are singular, so try the obvious variants before giving up.
  const key = slug(menuName ?? '');
  const alias = NAME_ALIASES[key];
  if (alias && MASTERS[alias]) return `/m/${alias}`;
  for (const candidate of nameVariants(key)) {
    if (MASTERS[candidate]) return `/m/${candidate}`;
  }

  // Transaction screens (not masters).
  const n = (menuName ?? '').toLowerCase();
  if (/sales?\s*order|sale order/.test(n)) return '/sales-order';

  // Fallback for the Sales Invoice leaves while ADM_MENU.MENU_TXN_TYPE/CODE aren't
  // populated yet: the legacy labels carry the OM_TXN code in brackets, e.g.
  // "Cash Invoice [ISV]", "Debit Note [DNT]". Route those to the shared INV screen;
  // a non-specific "[ALL]" (or no bracket) opens the document-type picker instead.
  if (/invoice|delivery note|debit note/.test(n)) {
    const bracket = (menuName ?? '').match(/\[([a-z0-9]+)\]/i)?.[1]?.toUpperCase();
    return bracket && bracket !== 'ALL' ? `/txn/INV/${bracket}` : '/txn/INV';
  }

  // Sales-return leaves — same "[CODE]" bracket convention as invoices, routed
  // to the SARTN screen (Credit Return [CRN], …). Used when ADM_MENU rows have
  // no MENU_OPR_TXN_TYPE yet.
  if (/return|credit note|sales?\s*return/.test(n)) {
    const bracket = (menuName ?? '').match(/\[([a-z0-9]+)\]/i)?.[1]?.toUpperCase();
    return bracket && bracket !== 'ALL' ? `/txn/SARTN/${bracket}` : '/txn/SARTN';
  }

  // Material Receipt Voucher — bracket "[MRV]" (local) / other MRV-style codes.
  // Routes all Goods-Receipt leaves to /txn/MRV; the code drives which OM_TXN
  // header the screen fills in.
  if (/material\s*receipt|goods\s*receipt|receipt\s*voucher/.test(n)) {
    const bracket = (menuName ?? '').match(/\[([a-z0-9]+)\]/i)?.[1]?.toUpperCase();
    return bracket && bracket !== 'ALL' ? `/txn/MRV/${bracket}` : '/txn/MRV';
  }

  // Legacy name-based fallbacks for the hand-built admin screens.
  if (/user/.test(n) && /manage|master|setup/.test(n)) return '/users';
  if (/menu/.test(n) && /permission|group|access/.test(n)) return '/menus';

  return null;
}
