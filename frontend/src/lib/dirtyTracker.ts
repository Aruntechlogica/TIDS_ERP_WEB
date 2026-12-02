// Cross-page dirty-state registry. Any editor form that has unsaved changes
// registers a token here (with a short label describing what would be lost);
// app-level actions that would blow away in-flight edits — the Company
// Switcher, closing a tab, sign-out, etc. — consult `describeDirty()` before proceeding.
//
// Entries are keyed by an opaque id owned by the caller so a form can update
// or clear its state without accidentally touching another tab's entry. A form
// inside an open-module tab passes that tab's key (useTab().key, lib/tabContext):
// the same id in two tabs (two new invoices) stays two entries, and closing one
// tab asks only about its own changes.

interface Entry { label: string; tab: string }

const entries = new Map<string, Entry>();
const slot = (id: string, tab: string) => (tab ? `${tab}\u0000${id}` : id);

export function registerDirty(id: string, label: string, tab = ''): void {
  entries.set(slot(id, tab), { label, tab });
}

export function clearDirty(id: string, tab = ''): void {
  entries.delete(slot(id, tab));
}

/**
 * A short human summary of every dirty entry — only one tab's when `tab` is given —
 * or `null` when nothing is dirty.
 */
export function describeDirty(tab?: string): string | null {
  const labels = Array.from(entries.values()).filter(e => tab === undefined || e.tab === tab).map(e => e.label);
  return labels.length ? labels.join('\n• ') : null;
}
