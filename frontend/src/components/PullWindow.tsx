// The pull window of a metadata document (FLD_PULL with "window": true) — the Sales Invoice's "Item Pull":
// the referenced document's open lines (a Sales Order's lines still to invoice), each with a tick and an
// editable quantity capped at what is left. Columns, labels and formulas are the target grid's own, so the
// window shows the line value the grid will show. The rules live in lib/ui/pull.ts.
//
// With references (FLD_PULL.refs) the window pulls from several documents: on the left the document's
// references (a Sales Invoice's Sales Orders, kept in OT_INVOICE_REF), with "Add" for more; on the right
// the open lines of the one clicked. With `stayOpen` (the document saves after every pull) the window stays
// open after a pull and reads what is left again.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Download, FileText, Loader2, Package, Plus, X } from 'lucide-react';
import type { GridColumn, GridConfig, PullRefOption } from '../lib/masters/registry';
import { cellValue } from '../lib/ui/grid';
import { addableRefs, clampQty, pickedLines, pullProblem, pullRows, refLabel, type PullRow } from '../lib/ui/pull';

type Row = Record<string, unknown>;

const GRADIENT = 'linear-gradient(135deg, #6a96f7 0%, #2a54c0 55%, #1e3a8a 100%)';
const NUMERIC = new Set(['number', 'money', 'qty']);
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const fmt = (v: unknown, widget: string) =>
  num(v).toLocaleString(undefined, widget === 'money' ? { minimumFractionDigits: 2, maximumFractionDigits: 3 } : { maximumFractionDigits: 3 });
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The references side of the window (FLD_PULL.refs). */
export interface PullWindowRefs {
  title: string;
  /** The Add button's text ("Add sales order"). */
  add: string;
  /** The hidden references grid: its visible columns name a reference the list no longer offers. */
  grid: GridConfig;
  /** The document's references, as saved. */
  rows: Row[];
  /** The reference field whose value the lines list reads (the order's id). */
  key: string;
  /** How many lines of the document came from a reference (0 = it may be removed). */
  linesFrom: (ref: Row) => number;
  /** The documents that may be added (the ones already referenced included; the window leaves those out). */
  options: () => Promise<PullRefOption[]>;
  onAdd: (option: PullRefOption) => Promise<void>;
  onRemove: (ref: Row) => Promise<void>;
}

export default function PullWindow({ title, subtitle, grid, parent, qty, qtyLs, load, onClose, onApply, stayOpen, saves, refs }: {
  title: string;
  subtitle: string;
  grid: GridConfig;
  /** The document's header — for formulas that read it ($parent.…). */
  parent: Row;
  /** The editable quantity column. */
  qty?: string;
  /** The loose quantity that comes with it. */
  qtyLs?: string;
  /** The open lines — of the reference picked on the left, with references. */
  load: (ref?: Row) => Promise<Row[]>;
  onClose: () => void;
  /** The ticked lines (and the reference they come from). A rejected promise is shown in the window. */
  onApply: (lines: Row[], ref?: Row) => void | Promise<void>;
  /** Stay open after a pull and read the lines again (the document was saved in between). */
  stayOpen?: boolean;
  /** Each pull is saved at once (false in the designer's Preview). */
  saves?: boolean;
  refs?: PullWindowRefs;
}) {
  const [rows, setRows] = useState<PullRow[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<'' | 'pull' | 'add' | 'remove'>('');
  const [done, setDone] = useState('');
  // Bumped after a pull or a reference change: what is left is read again.
  const [tick, setTick] = useState(0);

  // ── References ──
  const refKey = refs?.key ?? '';
  const refRows = useMemo(() => refs?.rows ?? [], [refs?.rows]);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedRef = refs ? refRows.find(r => String(r[refKey] ?? '') === selected) : undefined;
  const [options, setOptions] = useState<PullRefOption[] | null>(refs ? null : []);
  const [optionsTick, setOptionsTick] = useState(0);
  const [adding, setAdding] = useState('');

  // The first reference is open at first; a removed one gives way to the first left.
  useEffect(() => {
    if (!refs) return;
    if (selected === null || !refRows.some(r => String(r[refKey] ?? '') === selected))
      setSelected(refRows.length ? String(refRows[0][refKey] ?? '') : null);
  }, [refs, refRows, refKey, selected]);

  // The documents that may still be added, read again after every reference change.
  useEffect(() => {
    if (!refs) return;
    let live = true;
    refs.options().then(o => { if (live) setOptions(o); }).catch(e => { if (live) { setOptions([]); setErr(message(e)); } });
    return () => { live = false; };
  }, [optionsTick]);   // eslint-disable-line react-hooks/exhaustive-deps

  const labels = useMemo(() => new Map((options ?? []).map(o => [String(o.row[refKey] ?? o.value), o.label])), [options, refKey]);
  const refColumns = refs?.grid.columns.map(c => c.name) ?? [];
  const nameOf = (r: Row) => refLabel(r, refKey, labels, refColumns);
  const addable = refs && options ? addableRefs(options, refRows, refKey) : [];

  // The open lines: read when the window opens (or another reference is picked), and again after a pull.
  useEffect(() => {
    if (refs && !selectedRef) { setRows(refs && refRows.length === 0 ? [] : null); return; }
    let live = true;
    setRows(null);
    load(selectedRef).then(lines => { if (live) setRows(pullRows(lines, qty, qtyLs)); })
      .catch(e => { if (live) { setErr(message(e)); setRows([]); } });
    return () => { live = false; };
  }, [selected, tick, refRows.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  // The grid's columns that the reference fills, plus its formulas (the line value) — in the grid's order.
  const columns = useMemo<GridColumn[]>(() => {
    const filled = new Set((rows ?? []).flatMap(r => Object.keys(r.line)));
    return grid.columns.filter(c => filled.has(c.name) || (c.calc !== undefined && c.readOnly));
  }, [grid, rows]);

  // A line as the grid would hold it: its defaults, the reference's values, the chosen quantity.
  const shown = (r: PullRow): Row => ({ ...grid.newRow(parent), ...r.line, ...(qty ? { [qty]: r.qty } : {}) });
  const valueOf = (c: GridColumn, r: PullRow) => cellValue(c, shown(r), parent);
  const label = (r: PullRow) => String(r.line[columns.find(c => c.widget === 'item')?.name ?? columns[0]?.name ?? ''] ?? 'A line');

  const list = rows ?? [];
  const picked = list.filter(r => r.picked);
  const allPicked = list.length > 0 && picked.length === list.length;
  const totals = columns.filter(c => c.total);
  const patch = (i: number, p: Partial<PullRow>) => setRows(rs => (rs ?? []).map((r, ix) => (ix === i ? { ...r, ...p } : r)));
  const toggleAll = () => setRows(rs => (rs ?? []).map(r => ({ ...r, picked: !allPicked })));

  const flash = (text: string) => { setDone(text); setTimeout(() => setDone(''), 3000); };

  const apply = async () => {
    const problem = pullProblem(list, qty, label, qtyLs);
    if (problem) { setErr(problem); return; }
    setErr('');
    const lines = pickedLines(list, qty);
    if (!stayOpen) { onApply(lines, selectedRef); return; }
    setBusy('pull');
    try {
      await onApply(lines, selectedRef);
      flash(`${lines.length} line${lines.length === 1 ? '' : 's'} pulled${saves ? ' and saved' : ' (Preview: nothing is saved)'}.`);
      setTick(t => t + 1);
    } catch (e) { setErr(message(e)); }
    finally { setBusy(''); }
  };

  const addRef = async (value: string) => {
    const option = addable.find(o => o.value === value);
    if (!refs || !option) return;
    setErr(''); setBusy('add'); setAdding(value);
    try {
      await refs.onAdd(option);
      setSelected(String(option.row[refKey] ?? option.value));
      setOptionsTick(t => t + 1);
    } catch (e) { setErr(message(e)); }
    finally { setBusy(''); setAdding(''); }
  };

  const removeRef = async (ref: Row) => {
    if (!refs) return;
    setErr(''); setBusy('remove');
    try {
      await refs.onRemove(ref);
      setOptionsTick(t => t + 1);
    } catch (e) { setErr(message(e)); }
    finally { setBusy(''); }
  };

  const cellText = (c: GridColumn, r: PullRow) => {
    const v = valueOf(c, r);
    if (c.widget === 'toggle') return v === true || v === 'Y' ? <Check size={14} className="inline text-emerald-600" /> : <span className="text-slate-300">—</span>;
    if (NUMERIC.has(c.widget) || c.calc !== undefined) return fmt(v, c.widget);
    const s = v == null ? '' : String(v);
    return s || <span className="text-slate-300">—</span>;
  };

  const heading = refs ? (selectedRef ? nameOf(selectedRef) : refs.title) : subtitle;
  const locked = busy !== '';

  // ── The lines of the open reference ──
  const linesPane = (
    <div className="flex-1 min-w-0 min-h-0 overflow-auto bg-slate-50/40 p-4">
      {refs && refRows.length === 0 ? (
        <div className="py-16 flex flex-col items-center gap-2 text-center">
          <FileText size={22} className="text-slate-300" />
          <div className="text-sm font-medium text-slate-600">No {refs.title.toLowerCase()} yet</div>
          <div className="text-xs text-slate-400">Use “{refs.add}” on the left to add one.</div>
        </div>
      ) : rows === null ? (
        <div className="py-16 flex flex-col items-center gap-3 text-slate-400 text-sm"><Loader2 size={20} className="animate-spin text-[#2a54c0]" /> Loading lines…</div>
      ) : list.length === 0 ? (
        <div className="py-16 flex flex-col items-center gap-2 text-center">
          <Package size={22} className="text-slate-300" />
          <div className="text-sm font-medium text-slate-600">Nothing left to pull</div>
          <div className="text-xs text-slate-400">Every line of {heading} is already used.</div>
        </div>
      ) : (
        <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">
                  <input type="checkbox" checked={allPicked} onChange={toggleAll} disabled={locked}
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
                <tr key={i} onClick={() => !locked && patch(i, { picked: !r.picked })}
                  className={`cursor-pointer ${r.picked ? 'bg-[#2a54c0]/5 hover:bg-[#2a54c0]/10' : 'hover:bg-slate-50'}`}>
                  <td className="px-4 py-2 text-center" onClick={e => e.stopPropagation()}>
                    <input type="checkbox" checked={r.picked} disabled={locked} onChange={() => patch(i, { picked: !r.picked })} className="h-4 w-4 accent-[#2a54c0]" />
                  </td>
                  <td className="px-2 py-2 text-slate-400 tabular-nums">{i + 1}</td>
                  {columns.map(c => c.name === qty ? (
                    <td key={c.name} className="px-2 py-1.5 w-32" onClick={e => e.stopPropagation()}>
                      <input type="number" step="any" min={0} max={r.max ?? undefined} value={r.qty} disabled={!r.picked || locked}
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
  );

  // ── The references (left) ──
  const refsPane = refs && (
    <aside className="w-72 shrink-0 border-r border-slate-200 bg-white flex flex-col min-h-0">
      <div className="px-4 pt-4 pb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">{refs.title} <span className="text-slate-400">({refRows.length})</span></div>
      <div className="flex-1 min-h-0 overflow-auto px-3 pb-3 space-y-1.5">
        {refRows.map(r => {
          const id = String(r[refKey] ?? '');
          const on = id === selected;
          const used = refs.linesFrom(r);
          return (
            <div key={id} onClick={() => !locked && setSelected(id)}
              className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer ring-1 transition-colors ${on ? 'bg-[#2a54c0]/[0.07] ring-[#2a54c0]/40' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}>
              <FileText size={15} className={on ? 'text-[#2a54c0]' : 'text-slate-400'} />
              <div className="min-w-0 flex-1">
                <div className={`text-[13px] font-semibold truncate ${on ? 'text-[#1e3a8a]' : 'text-slate-700'}`}>{nameOf(r)}</div>
                <div className="text-[11px] text-slate-400">{used > 0 ? `${used} line${used === 1 ? '' : 's'} on this document` : 'No lines pulled yet'}</div>
              </div>
              {used === 0 && (
                <button type="button" title="Remove this reference" disabled={locked}
                  onClick={e => { e.stopPropagation(); void removeRef(r); }}
                  className="p-1 rounded-md text-slate-300 hover:text-red-600 hover:bg-red-50 disabled:opacity-40">
                  <X size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="border-t border-slate-200 p-3">
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1.5"><Plus size={12} /> {refs.add}</label>
        <select value={adding} disabled={locked || options === null || addable.length === 0}
          onChange={e => { if (e.target.value) void addRef(e.target.value); }}
          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-[13px] outline-none focus:border-[#2a54c0] focus:ring-2 focus:ring-[#2a54c0]/15 disabled:bg-slate-50 disabled:text-slate-400">
          <option value="">{options === null ? 'Loading…' : addable.length === 0 ? 'Nothing else open' : 'Choose…'}</option>
          {addable.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {busy === 'add' && <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500"><Loader2 size={11} className="animate-spin" /> {saves ? 'Adding and saving…' : 'Adding…'}</div>}
        {busy === 'remove' && <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500"><Loader2 size={11} className="animate-spin" /> Removing…</div>}
      </div>
    </aside>
  );

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4" onClick={() => !locked && onClose()}>
      <div className={`w-full ${refs ? 'max-w-7xl' : 'max-w-6xl'} max-h-[88vh] ${refs ? 'h-[88vh]' : ''} bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col ring-1 ring-black/5`} onClick={e => e.stopPropagation()}>
        <div className="relative px-6 py-4" style={{ background: GRADIENT }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center ring-1 ring-white/20"><Download size={18} className="text-white" /></div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-widest text-white/70 font-semibold">{title}</div>
              <div className="text-white text-lg font-semibold leading-tight truncate">{heading}</div>
            </div>
            <button onClick={onClose} disabled={locked} className="ml-auto p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-40"><X size={18} /></button>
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
              <button type="button" onClick={toggleAll} disabled={locked} className="ml-auto px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium disabled:opacity-50">
                {allPicked ? 'Clear all' : 'Select all'}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          {refsPane}
          {linesPane}
        </div>

        <div className="flex flex-wrap items-center gap-3 px-6 py-3.5 border-t border-slate-200 bg-white">
          <span className="text-xs text-slate-500"><b className="text-slate-700">{picked.length}</b> of {list.length} selected</span>
          {err && <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-medium"><AlertTriangle size={13} /> {err}</span>}
          {!err && done && <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-medium"><Check size={13} /> {done}</span>}
          <div className="ml-auto flex items-center gap-2">
            <button onClick={onClose} disabled={locked} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-50">
              {stayOpen ? 'Close' : 'Cancel'}
            </button>
            <button onClick={() => void apply()} disabled={rows === null || picked.length === 0 || locked}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-2 shadow-sm disabled:opacity-50" style={{ background: GRADIENT }}>
              {busy === 'pull' ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Pull {picked.length || ''} line{picked.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
