// Editable line grid for metadata documents (a LINE source of a published screen). Columns,
// widgets, formulas and totals come from the definition; rows live in the form's
// _lines[source]. Formula columns show their result as the user types — the server
// recomputes every one on save (and a hook may replace it, e.g. with PROC_CALC_VALUE).
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import ItemPicker from './ItemPicker';
import ItemUomPicker from './ItemUomPicker';
import type { GridColumn, GridConfig } from '../lib/masters/registry';
import { cellValue, columnTotal } from '../lib/ui/grid';

type Row = Record<string, unknown>;

const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const fmt = (v: number, widget: string) =>
  v.toLocaleString(undefined, widget === 'money' ? { minimumFractionDigits: 2, maximumFractionDigits: 3 } : { maximumFractionDigits: 3 });

const depField = (col: GridColumn, param: string) => col.deps?.find(d => d.param === param)?.field;

// Columns keep a usable width and the grid scrolls sideways, rather than squeezing inputs.
const WIDTHS: Record<string, number> = { item: 170, uom: 100, text: 170, textarea: 200, select: 130, number: 90, qty: 90, money: 110, toggle: 56, date: 140 };
const minWidth = (c: GridColumn) => c.width ?? WIDTHS[c.widget] ?? 120;

export default function MetaGrid({ grid, rows, parent, disabled, errors, onChange }: {
  grid: GridConfig;
  rows: Row[];
  parent: Row;
  disabled?: boolean;
  /** "rowIndex.field" → message, from the last save attempt. */
  errors?: Record<string, string>;
  onChange: (rows: Row[]) => void;
}) {
  // Line lookups (e.g. the return reason) load once per form; static options need nothing.
  const [loaded, setLoaded] = useState<Record<string, { value: string; label: string }[]>>({});
  useEffect(() => {
    let live = true;
    for (const c of grid.columns.filter(x => x.lookup))
      c.lookup!.load().then(opts => { if (live) setLoaded(prev => ({ ...prev, [c.name]: opts })); }).catch(() => { /* the select stays empty */ });
    return () => { live = false; };
  }, [grid.columns]);

  const set = (i: number, patch: Row) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => onChange([...rows, grid.newRow()]);
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const totals = grid.columns.filter(c => c.total === 'SUM');

  const cell = 'w-full px-2 py-1.5 text-[13px] rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/15 disabled:bg-slate-50 disabled:text-slate-500';

  const render = (col: GridColumn, row: Row, i: number) => {
    const v = row[col.name];
    const off = disabled || col.readOnly;
    const bad = errors?.[`${i}.${col.name}`] ? ' border-red-400 bg-red-50/40' : '';
    if (col.calc !== undefined && col.readOnly) {
      const r = cellValue(col, row, parent);
      return <div className="px-2 py-1.5 text-right text-[13px] tabular-nums text-slate-700">{r == null || r === '' ? '—' : fmt(num(r), col.widget)}</div>;
    }
    switch (col.widget) {
      case 'item': {
        const locnField = depField(col, 'locn');
        const locn = locnField?.startsWith('$parent.') ? asStr(parent[locnField.slice(8)]) : asStr(row[locnField ?? '']);
        return (
          <ItemPicker className={cell + bad} value={asStr(v)} locn={locn}
            onChange={code => set(i, { [col.name]: code })}
            onPick={hit => {
              // Fill the columns that follow this item while they're still blank (UOM, description).
              const patch: Row = { [col.name]: hit.itemCode };
              for (const c of grid.columns) {
                if (depField(c, 'itemCode') === col.name && c.widget === 'uom' && !asStr(row[c.name]) && hit.uomCode) patch[c.name] = hit.uomCode;
                if (depField(c, 'itemName') === col.name && !asStr(row[c.name])) patch[c.name] = hit.itemName;
              }
              set(i, patch);
            }} />
        );
      }
      case 'uom':
        return <ItemUomPicker className={cell + bad} itemCode={asStr(row[depField(col, 'itemCode') ?? ''])} value={asStr(v)} disabled={off}
          onChange={u => set(i, { [col.name]: u })} />;
      case 'toggle':
        return (
          <div className="flex justify-center">
            <input type="checkbox" checked={v === true} disabled={off} onChange={e => set(i, { [col.name]: e.target.checked })}
              className="h-4 w-4 accent-[#2a54c0]" />
          </div>
        );
      case 'select':
        return (
          <select className={cell + bad} value={asStr(v)} disabled={off} onChange={e => set(i, { [col.name]: e.target.value })}>
            <option value=""></option>
            {(col.options ?? loaded[col.name] ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
      case 'number': case 'money': case 'qty':
        return <input className={`${cell}${bad} text-right tabular-nums`} type="number" step="any" value={asStr(v)} disabled={off}
          min={col.min} max={col.max}
          onChange={e => set(i, { [col.name]: e.target.value === '' ? null : Number(e.target.value) })} />;
      default:
        return <input className={cell + bad} value={asStr(v)} disabled={off} maxLength={col.maxLength}
          onChange={e => set(i, { [col.name]: col.upper ? e.target.value.toUpperCase() : e.target.value })} />;
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-[13px]">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-2 py-2 w-8 text-left font-medium">#</th>
              {grid.columns.map(c => (
                <th key={c.name} title={c.help} className={`px-2 py-2 font-medium whitespace-nowrap ${['number', 'money', 'qty'].includes(c.widget) || c.calc !== undefined ? 'text-right' : c.widget === 'toggle' ? 'text-center' : 'text-left'}`}
                  style={{ minWidth: minWidth(c) }}>
                  {c.label}{c.required && ' *'}
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, i) => (
              <tr key={i} className="align-top">
                <td className="px-2 py-2.5 text-xs text-slate-400 tabular-nums">{i + 1}</td>
                {grid.columns.map(c => <td key={c.name} className="px-1.5 py-1" style={{ minWidth: minWidth(c) }}>{render(c, row, i)}</td>)}
                <td className="px-1 py-1.5 text-right">
                  {!disabled && (
                    <button type="button" onClick={() => remove(i)} title="Remove line" className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50">
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={grid.columns.length + 2} className="px-3 py-6 text-center text-sm text-slate-400">No lines yet.</td></tr>
            )}
          </tbody>
          {totals.length > 0 && rows.length > 0 && (
            <tfoot className="bg-slate-50/80 border-t border-slate-200">
              <tr>
                <td />
                {grid.columns.map(c => (
                  <td key={c.name} className="px-2 py-2 text-right text-[13px] font-semibold tabular-nums text-slate-700">
                    {c.total === 'SUM' ? fmt(columnTotal(grid, c.name, rows, parent), c.widget) : ''}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!disabled && (
        <div className="px-3 py-2 border-t border-slate-100 bg-white">
          <button type="button" onClick={add} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#2a54c0] hover:bg-[#6a96f7]/10">
            <Plus size={14} /> Add line
          </button>
        </div>
      )}
    </div>
  );
}
