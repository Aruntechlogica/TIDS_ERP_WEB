// What a save sends for a master's CHILD grids (a customer's payment terms). The server saves those
// rows one by one (UiDataEngine.SaveChildRowsAsync), so the body says, per grid, which stored row each
// line is (_key, kept from the load), whether the user changed it (_changed), and which stored rows the
// user removed (_removed). Rows nobody touched are not written, and a row someone else added meanwhile
// (another user, the desktop app) is never deleted: only rows this form loaded can be removed.
import type { GridConfig } from '../masters/registry';

type Row = Record<string, unknown>;
type Lines = Record<string, Row[]>;

/** Equal as the form shows them: 30 and "30" are the same, and so are null, undefined and "". */
const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');

/** Did the user change this row since it was loaded? Only the grid's own columns count. */
export function rowChanged(grid: GridConfig, row: Row, loaded: Row | undefined): boolean {
  if (!loaded) return true;
  return grid.columns.some(c => !same(row[c.name], loaded[c.name]));
}

/**
 * The form as a save sends it: each CHILD grid's rows marked, and the stored rows the user removed. A CHILD
 * grid the form doesn't carry at all is left out — the save doesn't touch it (a pull window that saves only
 * the pulled lines must not read as "every reference removed").
 */
export function withChildChanges<T extends Row>(form: T, original: Row | undefined, grids: GridConfig[] | undefined): T & { _removed?: Record<string, string[]> } {
  const sent = (form._lines ?? {}) as Lines;
  const children = (grids ?? []).filter(g => g.child && Array.isArray(sent[g.source]));
  if (children.length === 0) return form;
  const lines = { ...sent };
  const before = (original?._lines ?? {}) as Lines;
  const removed: Record<string, string[]> = {};
  for (const g of children) {
    const loaded = new Map((before[g.source] ?? []).flatMap(r => (typeof r._key === 'string' ? [[r._key, r] as const] : [])));
    const kept = new Set<string>();
    lines[g.source] = (lines[g.source] ?? []).map(r => {
      if (typeof r._key !== 'string') return r;   // a new row
      kept.add(r._key);
      return { ...r, _changed: rowChanged(g, r, loaded.get(r._key)) };
    });
    removed[g.source] = [...loaded.keys()].filter(k => !kept.has(k));
  }
  return { ...form, _lines: lines, _removed: removed };
}
