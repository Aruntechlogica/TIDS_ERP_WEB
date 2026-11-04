// Live line values from the server (an invoice line's value and tax, worked out by the screen's hook as the user
// types — what the old invoice page asked TIDS_TAX_CALCULATE for, line by line). MasterForm asks when what the
// lines depend on changes, and merges the answer by row index into rows that still hold what was sent.
import type { GridConfig } from '../masters/registry';

type Row = Record<string, unknown>;

/** What a line's preview depends on: the cells the user types. Read-only and formula cells are worked out, not typed. */
export function previewInput(grid: GridConfig, rows: Row[]): Row[] {
  const typed = grid.columns.filter(c => !c.readOnly && c.calc === undefined);
  return rows.map(r => Object.fromEntries(typed.map(c => [c.name, r[c.name] ?? null])));
}

/** True when two row lists hold the same typed cells — the rows a preview was asked for are still the rows on screen. */
export function sameInput(grid: GridConfig, a: Row[], b: Row[]): boolean {
  return JSON.stringify(previewInput(grid, a)) === JSON.stringify(previewInput(grid, b));
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || v === 0;

/**
 * The rows with the previewed fields merged in, by index. A row the server couldn't read yet (null) keeps what it
 * has, and so does a field it left empty (a new invoice's tax, worked out from its first save); `onlyEmpty` fills
 * only fields the row lacks (a stored document as it opens). The same array comes back when nothing changed, so
 * React sees no update.
 */
export function mergePreview(rows: Row[], preview: (Row | null)[], onlyEmpty = false): Row[] {
  let changed = false;
  const out = rows.map((r, i) => {
    const p = preview[i];
    if (!p) return r;
    const diff = Object.entries(p).filter(([k, v]) => !isEmpty(v) && r[k] !== v && (!onlyEmpty || isEmpty(r[k])));
    if (diff.length === 0) return r;
    changed = true;
    return { ...r, ...Object.fromEntries(diff) };
  });
  return changed ? out : rows;
}

/**
 * The loaded rows, patched with a preview where a row still matches the one on screen — values the server works out
 * aren't the user's edits, so an untouched line doesn't make the form "unsaved".
 */
export function patchLoaded(grid: GridConfig, loaded: Row[], onScreen: Row[], preview: (Row | null)[], onlyEmpty = false): Row[] {
  const typed = previewInput(grid, onScreen).map(r => JSON.stringify(r));
  const was = previewInput(grid, loaded).map(r => JSON.stringify(r));
  return mergePreview(loaded, loaded.map((_, i) => (i < typed.length && typed[i] === was[i] ? preview[i] ?? null : null)), onlyEmpty);
}
