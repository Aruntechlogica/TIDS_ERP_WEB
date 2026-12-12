// An item picker (widget `item`) whose items come from the field's lookup (a Screen Designer list,
// e.g. UI_V_ITEM_STOCK with "stock > 0 at the row's location") instead of GET /api/invoices/items.
// The option's value is the item code and its label the name; UOM, barcode and stock are extras,
// located by the server (UiItemList.cs) and sent as `lookup.item`.
import type { ItemHit } from '../invoices';
import type { UiOption } from './api';

export type ItemCols = { uom?: number; barCode?: number; stock?: number };

/** Lookup options → the rows the item picker shows. */
export function itemHits(rows: UiOption[], cols: ItemCols): ItemHit[] {
  const extra = (r: UiOption, i?: number) => (i == null || i < 0 ? null : r.extras?.[i] ?? null);
  return rows.map(r => {
    const stock = extra(r, cols.stock);
    return {
      itemCode: r.value,
      itemName: r.label,
      uomCode: extra(r, cols.uom) || null,
      barCode: extra(r, cols.barCode) || null,
      stock: stock == null || stock === '' ? 0 : Number(stock) || 0,
    };
  });
}

/**
 * The list's params from the row and the header ("$parent.<field>"), and whether every one is filled —
 * a list whose param is empty (no location chosen yet) has nothing to offer.
 */
export function itemParams(deps: { param: string; field: string }[], row: Record<string, unknown>, parent: Record<string, unknown>) {
  const str = (v: unknown) => (v == null ? '' : String(v));
  const params = Object.fromEntries(deps.map(d => [d.param,
    str(d.field.startsWith('$parent.') ? parent[d.field.slice(8)] : row[d.field])]));
  return { params, ready: Object.values(params).every(v => v !== '') };
}

const PICKER_COLS: [keyof ItemCols, string][] = [['uom', 'UOM_CODE'], ['barCode', 'BAR_CODE'], ['stock', 'STOCK']];

/** Picker column → index among a list's extra columns, as the server finds them (exact name first, then a suffix). */
export function itemCols(extras: string[]): ItemCols {
  const cols: ItemCols = {};
  for (const [key, name] of PICKER_COLS) {
    let i = extras.indexOf(name);
    if (i < 0) i = extras.findIndex(c => c.endsWith('_' + name));
    if (i >= 0) cols[key] = i;
  }
  return cols;
}

/**
 * What the designer says about a UI_LOOKUP row chosen for an item picker — the same checks Publish
 * runs (UiItemList.Problems): `error` blocks Publish, `warn` only explains what will be missing.
 */
export function itemListIssues(row: { LKP_CACHE?: unknown; LKP_EXTRA_COLS?: unknown; LKP_MIN_CHARS?: unknown }): { level: 'error' | 'warn'; text: string }[] {
  const out: { level: 'error' | 'warn'; text: string }[] = [];
  if (String(row.LKP_CACHE ?? 'NONE') !== 'NONE')
    out.push({ level: 'error', text: 'An item list must be searched as you type (stock changes with every document) — edit the list and choose "Search as you type".' });
  const extras = String(row.LKP_EXTRA_COLS ?? '').split(',').map(x => x.trim()).filter(Boolean);
  const cols = itemCols(extras);
  if (cols.stock == null) out.push({ level: 'warn', text: 'No STOCK column: the picker\'s Stock column stays empty.' });
  if (cols.uom == null) out.push({ level: 'warn', text: 'No UOM_CODE column: picking an item won\'t fill the unit.' });
  if (cols.barCode == null) out.push({ level: 'warn', text: 'No BAR_CODE column: the picker\'s Barcode column stays empty.' });
  if (Number(row.LKP_MIN_CHARS ?? 0) > 0) out.push({ level: 'warn', text: `The picker opens empty until ${Number(row.LKP_MIN_CHARS)} characters are typed.` });
  return out;
}
