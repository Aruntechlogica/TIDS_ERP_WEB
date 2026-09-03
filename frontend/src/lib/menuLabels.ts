// Synchronous cache mapping route paths to menu screen names
// (ADM_MENU.MENU_SCR_NAME). Populated once when MainLayout finishes loading the
// menus, then read by transaction screens on first render — so the header/button
// carries the specific label (e.g. "Credit Invoices") from the very first paint,
// instead of falling back to a generic OM_TXN name that arrives asynchronously.
//
// Kept in sessionStorage so it survives page reloads within the same tab but
// doesn't leak between sessions.

const KEY = 'erp.menuLabels';

export function writeMenuLabels(map: Record<string, string>) {
  try { sessionStorage.setItem(KEY, JSON.stringify(map)); } catch { /* quota */ }
}

export function readMenuLabel(path: string): string {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, string>;
    return map[path] ?? '';
  } catch { return ''; }
}
