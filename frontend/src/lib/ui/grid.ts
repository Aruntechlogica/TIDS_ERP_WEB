// Line-grid helpers shared by MetaGrid (cells, totals) and MasterForm (header formulas such as
// {"sumOf":["items","giFcVal"]}), so a total on screen and a total in a formula agree.
import type { GridColumn, GridConfig } from '../masters/registry';
import { evaluate } from './logic';

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);

/** A row's value for a column: its formula result, or what was typed. */
export function cellValue(col: GridColumn, row: Row, parent: Row, ctx: Record<string, unknown> = {}): unknown {
  if (col.calc === undefined) return row[col.name];
  try {
    return evaluate(col.calc, n =>
      n.startsWith('$parent.') ? parent[n.slice(8)] : n.startsWith('$ctx.') ? ctx[n.slice(5)] : row[n]);
  } catch { return null; }
}

/** Total of one column over the rows — what sumOf(source, field) means in header formulas. */
export function columnTotal(grid: GridConfig, name: string, rows: Row[], parent: Row): number {
  // A hidden formula column (a line's gross, for the totals card) totals like a shown one.
  const col = grid.columns.find(c => c.name === name) ?? grid.hiddenCalcs?.find(c => c.name === name);
  return rows.reduce((s, r) => s + num(col ? cellValue(col, r, parent) : r[name]), 0);
}

