// The pull window of a metadata document (FLD_PULL with "window": true) — the Sales Invoice's "Item Pull":
// the referenced document's open lines (a Sales Order's lines still to invoice), each with a tick and an
// editable quantity capped at what is left. Columns, labels and formulas are the target grid's own, so the
// window shows the line value the grid will show. The rules live in lib/ui/pull.ts.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Download, Loader2, Package, X } from 'lucide-react';
import type { GridColumn, GridConfig } from '../lib/masters/registry';
import { cellValue } from '../lib/ui/grid';
import { atQty, clampQty, pickedLines, pullProblem, pullRows, type PullRow } from '../lib/ui/pull';

type Row = Record<string, unknown>;

const GRADIENT = 'linear-gradient(135deg, #6a96f7 0%, #2a54c0 55%, #1e3a8a 100%)';
const NUMERIC = new Set(['number', 'money', 'qty']);
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const fmt = (v: unknown, widget: string) =>
  num(v).toLocaleString(undefined, widget === 'money' ? { minimumFractionDigits: 2, maximumFractionDigits: 3 } : { maximumFractionDigits: 3 });

export default function PullWindow({ title, subtitle, grid, parent, qty, load, onClose, onApply }: {
  title: string;
  subtitle: string;
  grid: GridConfig;
  /** The document's header — for formulas that read it ($parent.…). */
  parent: Row;
  /** The editable quantity column. */
  qty?: string;
  load: () => Promise<Row[]>;
  onClose: () => void;
  onApply: (lines: Row[]) => void;
}) {
  const [rows, setRows] = useState<PullRow[] | null>(null);
  const [err, setErr] = useState('');

  // Loaded once, when the window opens: what is left on the reference is read fresh each time it is opened.
  useEffect(() => {
    let live = true;
    load().then(lines => { if (live) setRows(pullRows(lines, qty)); }).catch(e => { if (live) { setErr((e as Error).message); setRows([]); } });
    return () => { live = false; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // The grid's columns that the reference fills, plus its formulas (the line value) — in the grid's order.
  const columns = useMemo<GridColumn[]>(() => {
    const filled = new Set((rows ?? []).flatMap(r => Object.keys(r.line)));
    return grid.columns.filter(c => filled.has(c.name) || (c.calc !== undefined && c.readOnly));
  }, [grid, rows]);

  // Read-only amounts the reference fills (a returned invoice line's tax) follow the quantity picked.
  const scaled = useMemo(() => columns.filter(c => c.readOnly && c.calc === undefined && NUMERIC.has(c.widget) && c.name !== qty).map(c => c.name),
    [columns, qty]);
  // A line as the grid would hold it: its defaults, the reference's values, the chosen quantity.
  const shown = (r: PullRow): Row => ({ ...grid.newRow(), ...atQty(r, qty, scaled) });
  const valueOf = (c: GridColumn, r: PullRow) => cellValue(c, shown(r), parent);
  const label = (r: PullRow) => String(r.line[columns.find(c => c.widget === 'item')?.name ?? columns[0]?.name ?? ''] ?? 'A line');

  const list = rows ?? [];
  const picked = list.filter(r => r.picked);
  const allPicked = list.length > 0 && picked.length === list.length;
  const totals = columns.filter(c => c.total);
  const patch = (i: number, p: Partial<PullRow>) => setRows(rs => (rs ?? []).map((r, ix) => (ix === i ? { ...r, ...p } : r)));
  const toggleAll = () => setRows(rs => (rs ?? []).map(r => ({ ...r, picked: !allPicked })));

  const apply = () => {
    const problem = pullProblem(list, qty, label);
    if (problem) { setErr(problem); return; }
    onApply(pickedLines(list, qty, scaled));
  };

  const cellText = (c: GridColumn, r: PullRow) => {
    const v = valueOf(c, r);
    if (c.widget === 'toggle') return v === true || v === 'Y' ? <Check size={14} className="inline text-emerald-600" /> : <span className="text-slate-300">—</span>;
    if (NUMERIC.has(c.widget) || c.calc !== undefined) return fmt(v, c.widget);
    const s = v == null ? '' : String(v);
    return s || <span className="text-slate-300">—</span>;
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-6xl max-h-[88vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col ring-1 ring-black/5" onClick={e => e.stopPropagation()}>
        <div className="relative px-6 py-4" style={{ background: GRADIENT }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center ring-1 ring-white/20"><Download size={18} className="text-white" /></div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-widest text-white/70 font-semibold">{title}</div>
              <div className="text-white text-lg font-semibold leading-tight truncate">{subtitle}</div>
            </div>
            <button onClick={onClose} className="ml-auto p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10"><X size={18} /></button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-white font-medium"><Package size={12} /> {list.length} available</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-white font-medium"><Check size={12} /> {picked.length} selected</span>
            {picked.length > 0 && totals.map(c => (
              <span key={c.name} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#1e3a8a] font-semibold">
                {c.label} <span className="tabular-nums">{fmt(picked.reduce((s, r) => s + num(valueOf(c, r)), 0), c.widget)}</span>
              </span>
            ))}
            {list.length > 0 && (
              <button type="button" onClick={toggleAll} className="ml-auto px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium">
                {allPicked ? 'Clear all' : 'Select all'}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto bg-slate-50/40 p-4">
          {rows === null ? (
            <div className="py-16 flex flex-col items-center gap-3 text-slate-400 text-sm"><Loader2 size={20} className="animate-spin text-[#2a54c0]" /> Loading lines…</div>
          ) : list.length === 0 ? (
            <div className="py-16 flex flex-col items-center gap-2 text-center">
              <Package size={22} className="text-slate-300" />
              <div className="text-sm font-medium text-slate-600">Nothing left to pull</div>
              <div className="text-xs text-slate-400">Every line of {subtitle} is already used.</div>
            </div>
          ) : (
            <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">
                      <input type="checkbox" checked={allPicked} onChange={toggleAll}
                        ref={el => { if (el) el.indeterminate = !allPicked && picked.length > 0; }} className="h-4 w-4 accent-[#2a54c0]" />
                    </th>
                    <th className="w-10 px-2 py-3 text-left font-semibold">#</th>
                    {columns.map(c => (
                      <th key={c.name} className={`px-3 py-3 font-semibold whitespace-nowrap ${NUMERIC.has(c.widget) || c.calc !== undefined ? 'text-right' : c.widget === 'toggle' ? 'text-center' : 'text-left'}`}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((r, i) => (
                    <tr key={i} onClick={() => patch(i, { picked: !r.picked })}
                      className={`cursor-pointer ${r.picked ? 'bg-[#2a54c0]/5 hover:bg-[#2a54c0]/10' : 'hover:bg-slate-50'}`}>
                      <td className="px-4 py-2 text-center" onClick={e => e.stopPropagation()}>
                        <input type="checkbox" checked={r.picked} onChange={() => patch(i, { picked: !r.picked })} className="h-4 w-4 accent-[#2a54c0]" />
                      </td>
                      <td className="px-2 py-2 text-slate-400 tabular-nums">{i + 1}</td>
                      {columns.map(c => c.name === qty ? (
                        <td key={c.name} className="px-2 py-1.5 w-32" onClick={e => e.stopPropagation()}>
                          <input type="number" step="any" min={0} max={r.max ?? undefined} value={r.qty} disabled={!r.picked}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => patch(i, { qty: clampQty(e.target.value, r.max) })}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-right tabular-nums font-medium outline-none focus:border-[#2a54c0] focus:ring-2 focus:ring-[#2a54c0]/15 disabled:bg-slate-50 disabled:text-slate-400" />
                          {r.max !== null && <div className="mt-0.5 text-[10px] text-slate-400 text-right tabular-nums">of {fmt(r.max, c.widget)} left</div>}
                        </td>
                      ) : (
                        <td key={c.name} className={`px-3 py-2 ${NUMERIC.has(c.widget) || c.calc !== undefined ? 'text-right tabular-nums' : c.widget === 'toggle' ? 'text-center' : ''} ${c.widget === 'item' ? 'font-semibold text-slate-700' : 'text-slate-600'}`}>
                          {cellText(c, r)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.length > 0 && <p className="mt-3 px-1 text-[11px] text-slate-400">Click a line to tick it.{qty ? ' Only the quantity can be changed — the rest comes from the reference.' : ''}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3 px-6 py-3.5 border-t border-slate-200 bg-white">
          <span className="text-xs text-slate-500"><b className="text-slate-700">{picked.length}</b> of {list.length} selected</span>
          {err && <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-medium"><AlertTriangle size={13} /> {err}</span>}
          <div className="ml-auto flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-slate-50">Cancel</button>
            <button onClick={apply} disabled={rows === null || picked.length === 0}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-2 shadow-sm disabled:opacity-50" style={{ background: GRADIENT }}>
              <Check size={15} /> Pull {picked.length || ''} line{picked.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
