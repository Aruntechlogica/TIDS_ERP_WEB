// Cross-page dirty-state registry. Any editor form that has unsaved changes
// registers a token here (with a short label describing what would be lost);
// app-level actions that would blow away in-flight edits — the Company
// Switcher, sign-out, etc. — consult `describeDirty()` before proceeding.
//
// Entries are keyed by an opaque id owned by the caller so a form can update
// or clear its state without accidentally touching another tab's entry.

const entries = new Map<string, string>();

export function registerDirty(id: string, label: string): void {
  entries.set(id, label);
}

export function clearDirty(id: string): void {
  entries.delete(id);
}

/** Returns a short human summary of every dirty tab, or `null` when nothing is dirty. */
export function describeDirty(): string | null {
  if (entries.size === 0) return null;
  return Array.from(entries.values()).join('\n• ');
}
