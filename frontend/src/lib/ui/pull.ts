// The pull window's rules (FLD_PULL with "window": true — a Sales Invoice's "Item Pull" from its Sales
// Order): which reference lines are offered, how their quantity is capped, and how the picked ones land
// in the grid. Kept free of React so they are tested on their own (pull.test.ts).

type Row = Record<string, unknown>;

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const empty = (v: unknown) => v === undefined || v === null || v === '';

/** A reference line as the window holds it: the line, the quantity still available, the user's qty and tick. */
export interface PullRow { line: Row; max: number | null; qty: number; picked: boolean }

/**
 * The window's starting rows. With a qty field, the reference's mapped quantity is both what is still
 * available and the starting qty, and lines with nothing left are not offered (the reference view
 * normally leaves them out already). A line with only loose units left (`qtyLs`) is still offered.
 */
export function pullRows(lines: Row[], qty?: string, qtyLs?: string): PullRow[] {
  if (!qty) return lines.map(line => ({ line, max: null, qty: 0, picked: false }));
  return lines
    .map(line => ({ line, max: num(line[qty]), qty: num(line[qty]), picked: false }))
    .filter(r => (r.max ?? 0) > 0 || (qtyLs !== undefined && num(r.line[qtyLs]) > 0));
}

/** A typed quantity, kept between 0 and what the reference still has. */
export const clampQty = (value: unknown, max: number | null): number => {
  const v = Math.max(0, num(value));
  return max === null ? v : Math.min(v, max);
};

/** Why the picked rows can't be pulled yet, or null. */
export function pullProblem(rows: PullRow[], qty: string | undefined, label: (r: PullRow) => string, qtyLs?: string): string | null {
  const picked = rows.filter(r => r.picked);
  if (picked.length === 0) return 'Tick at least one line.';
  if (!qty) return null;
  const zero = picked.find(r => !(r.qty > 0) && !(qtyLs !== undefined && num(r.line[qtyLs]) > 0));
  if (zero) return `${label(zero)}: enter a quantity above 0.`;
  const over = picked.find(r => r.max !== null && r.qty > r.max);
  return over ? `${label(over)}: only ${over.max} left.` : null;
}

/** The picked lines as grid rows: the reference's values, with the user's quantity. */
export function pickedLines(rows: PullRow[], qty?: string): Row[] {
  return rows.filter(r => r.picked).map(r => (qty ? { ...r.line, [qty]: r.qty } : { ...r.line }));
}

/**
 * The grid after a pull. A picked line whose `match` value (the order line it came from) is already on the
 * grid adds its quantity to that row instead of repeating it — one invoice line per order line, as the
 * old Item Pull did. Rows still as blank as a fresh row (the empty first line a new document starts with)
 * make way for the pulled ones. New rows start from `newRow()`, so the grid's defaults still apply.
 */
export function mergePulled(grid: Row[], picked: Row[], opts: { qty?: string; qtyLs?: string; match?: string; newRow: () => Row }): Row[] {
  const fresh = opts.newRow();
  const keys = new Set(picked.flatMap(p => Object.keys(p)));
  const isBlank = (r: Row) => [...keys].every(k => empty(r[k]) || String(r[k]) === String(fresh[k] ?? ''));
  const out = grid.filter(r => !isBlank(r)).map(r => ({ ...r }));
  for (const p of picked) {
    const at = opts.match && !empty(p[opts.match])
      ? out.findIndex(r => String(r[opts.match!] ?? '') === String(p[opts.match!]))
      : -1;
    if (at >= 0) {
      if (opts.qty) out[at] = { ...out[at], [opts.qty]: num(out[at][opts.qty]) + num(p[opts.qty]) };
      if (opts.qtyLs) out[at] = { ...out[at], [opts.qtyLs]: num(out[at][opts.qtyLs]) + num(p[opts.qtyLs]) };
    } else {
      out.push({ ...opts.newRow(), ...p });
    }
  }
  return out;
}
