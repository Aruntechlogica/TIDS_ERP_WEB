// Editable line grid for metadata documents (a LINE source of a published screen). Columns,
// widgets, formulas and totals come from the definition; rows live in the form's
// _lines[source]. Formula columns show their result as the user types — the server
// recomputes every one on save (and a hook may replace it, e.g. with PROC_CALC_VALUE).
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, FileDown, Filter, Keyboard, Plus, Printer, Search, Sheet, Trash2, Upload } from 'lucide-react';
import ItemPicker from './ItemPicker';
import ItemUomPicker from './ItemUomPicker';
import PrettyDateInput from './PrettyDateInput';
import LineDetail from './LineDetail';
import type { GridColumn, GridConfig } from '../lib/masters/registry';
import { cellValue, columnTotal } from '../lib/ui/grid';
import { applyChange, depKey, isAbort, type DepMap } from '../lib/ui/lookups';

type Row = Record<string, unknown>;

const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const fmt = (v: number, widget: string) =>
  v.toLocaleString(undefined, widget === 'money' ? { minimumFractionDigits: 2, maximumFractionDigits: 3 } : { maximumFractionDigits: 3 });

const depField = (col: GridColumn, param: string) => col.deps?.find(d => d.param === param)?.field;
const NUMERIC = ['number', 'money', 'qty'];

/** One CSV field, quoted when it has to be. */
const csvCell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Rows of a CSV text (quoted fields, doubled quotes, CRLF or LF). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some(c => c.trim())) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some(c => c.trim())) rows.push(row);
  return rows;
}

// Columns keep a usable width and the grid scrolls sideways, rather than squeezing inputs.
const WIDTHS: Record<string, number> = { item: 170, uom: 100, text: 170, textarea: 200, select: 130, number: 90, qty: 90, money: 110, toggle: 56, date: 140 };
const minWidth = (c: GridColumn) => c.width ?? WIDTHS[c.widget] ?? 120;

export default function MetaGrid({ grid, rows, parent, disabled, errors, onChange, docId }: {
  grid: GridConfig;
  rows: Row[];
  parent: Row;
  disabled?: boolean;
  /** The stored document these lines belong to (null while new): what a line's breakdown is read for. */
  docId?: string | null;
  /** "rowIndex.field" → message, from the last save attempt. */
  errors?: Record<string, string>;
  onChange: (rows: Row[]) => void;
}) {
  // Line lookups load per column and per value of what they depend on (another cell of the row, or a
  // header field): a list without deps (the return reason) is one load for every row; a dependent one
  // is loaded once for each distinct parent value and shared by the rows that have it.
  const [loaded, setLoaded] = useState<Record<string, { value: string; label: string }[]>>({});
  const requested = useRef(new Set<string>());
  const aborts = useRef<AbortController[]>([]);
  const paramsOf = (col: GridColumn, row: Row) => Object.fromEntries((col.lookup?.deps ?? []).map(d => [d.param,
    asStr(d.field.startsWith('$parent.') ? parent[d.field.slice(8)] : row[d.field])]));
  const listKey = (col: GridColumn, row: Row) => `${col.name}|${depKey(Object.values(paramsOf(col, row)))}`;
  useEffect(() => () => { aborts.current.forEach(a => a.abort()); requested.current.clear(); }, [grid.columns]);
  useEffect(() => {
    for (const c of grid.columns.filter(x => x.lookup))
      for (const row of rows.length ? rows : [{}]) {
        const params = paramsOf(c, row);
        if (Object.values(params).some(v => !v)) continue;   // a parent is empty: nothing to offer yet
        const key = listKey(c, row);
        if (requested.current.has(key)) continue;
        requested.current.add(key);
        const ctrl = new AbortController();
        aborts.current.push(ctrl);
        c.lookup!.load(params, ctrl.signal)
          .then(opts => setLoaded(prev => ({ ...prev, [key]: opts })))
          .catch(e => { if (!isAbort(e)) requested.current.delete(key); /* the select stays empty; tried again on the next change */ });
      }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid.columns, rows, parent]);

  // Within a row, a cell whose list depends on another cell is cleared when that cell changes.
  const rowDeps: DepMap = useMemo(() => Object.fromEntries(grid.columns.filter(c => c.lookup?.deps.length)
    .map(c => [c.name, c.lookup!.deps.map(d => d.field).filter(f => !f.startsWith('$'))])), [grid.columns]);
  const set = (i: number, patch: Row) => onChange(rows.map((r, j) => {
    if (j !== i) return r;
    let next = { ...r };
    for (const [k, v] of Object.entries(patch)) next = applyChange(next, k, v, rowDeps);
    return next;
  }));
  const add = () => onChange([...rows, grid.newRow()]);
  const remove = (i: number) => { setDetail(null); onChange(rows.filter((_, j) => j !== i)); };

  // A cell's breakdown, open under its line (one at a time, as on the old invoice page): rows read for the stored
  // line, or worked out from the line itself. A line not saved yet has nothing stored to show.
  const [detail, setDetail] = useState<{ i: number; col: string; rows: unknown[][] | null; error?: string } | null>(null);
  const lineKey = (row: Row) => (grid.keys ?? []).map(k => asStr(row[k])).join('~');
  const hasDetail = (col: GridColumn, row: Row) => !!col.detail
    && ((!!col.detail.derive && num(shown(col, row)) !== 0) || (!!col.detail.load && !!docId && (grid.keys?.length ?? 0) > 0 && (grid.keys ?? []).every(k => asStr(row[k]) !== '')));
  const toggleDetail = (col: GridColumn, row: Row, i: number) => {
    if (detail?.i === i && detail.col === col.name) { setDetail(null); return; }
    const d = col.detail!;
    if (d.derive || !d.load || !docId) { setDetail({ i, col: col.name, rows: [] }); return; }
    setDetail({ i, col: col.name, rows: null });
    d.load(docId, lineKey(row))
      .then(r => setDetail(cur => (cur?.i === i && cur.col === col.name ? { ...cur, rows: r } : cur)))
      .catch(e => setDetail(cur => (cur?.i === i && cur.col === col.name ? { ...cur, rows: [], error: (e as Error).message } : cur)));
  };
  const shown = (col: GridColumn, row: Row) => (col.calc !== undefined ? cellValue(col, row, parent) : row[col.name]);
  const totals = grid.columns.filter(c => c.total === 'SUM');

  // Toolbar: search over every column, an optional filter row (one box per column), Excel (CSV)
  // export, print, and CSV import into new lines. Rows keep their real index for edits.
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const shownText = (c: GridColumn, row: Row) => {
    const v = c.calc !== undefined ? cellValue(c, row, parent) : row[c.name];
    if (c.widget === 'toggle') return v === true ? 'Y' : 'N';
    if (v == null || v === '') return '';
    return NUMERIC.includes(c.widget) || c.calc !== undefined ? fmt(num(v), c.widget) : String(v);
  };
  const needle = search.trim().toLowerCase();
  const visible = rows.map((row, i) => ({ row, i })).filter(({ row }) =>
    (!needle || grid.columns.some(c => shownText(c, row).toLowerCase().includes(needle)))
    && grid.columns.every(c => !filters[c.name]?.trim() || shownText(c, row).toLowerCase().includes(filters[c.name].trim().toLowerCase())));

  const exportCsv = () => {
    const lines = [['Sl.No.', ...grid.columns.map(c => c.label)], ...rows.map((r, i) => [String(i + 1), ...grid.columns.map(c => shownText(c, r))])];
    const blob = new Blob(['﻿' + lines.map(l => l.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${grid.title}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const print = () => {
    const esc = (v: string) => v.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!doctype html><title>${esc(grid.title)}</title><style>body{font:12px system-ui,sans-serif}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:left}th{background:#f1f5f9}</style>`
      + `<h3>${esc(grid.title)}</h3><table><tr><th>Sl.No.</th>${grid.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr>`
      + rows.map((r, i) => `<tr><td>${i + 1}</td>${grid.columns.map(c => `<td>${esc(shownText(c, r))}</td>`).join('')}</tr>`).join('') + '</table>');
    w.document.close();
    w.focus();
    w.print();
  };
  /** CSV with a header row; columns match by label or field id. Read-only and formula columns are left to the form. */
  const importCsv = async (file: File) => {
    const [head, ...data] = parseCsv(await file.text());
    if (!head) return;
    const key = (x: string) => x.trim().toLowerCase();
    const cols = head.map(h => grid.columns.find(c => !c.readOnly && c.calc === undefined && (key(c.label) === key(h) || key(c.name) === key(h))));
    const added = data.map(cells => {
      const r = grid.newRow();
      cells.forEach((v, k) => {
        const c = cols[k];
        if (!c || v.trim() === '') return;
        r[c.name] = c.widget === 'toggle' ? ['y', 'yes', 'true', '1'].includes(key(v))
          : NUMERIC.includes(c.widget) ? Number(v.replace(/,/g, '')) : v.trim();
      });
      return r;
    });
    if (added.length) onChange([...rows, ...added]);
  };
  // A blank file to fill in and import back: the importable columns' headers and one example line.
  const downloadTemplate = () => {
    const cols = grid.columns.filter(c => !c.readOnly && c.calc === undefined);
    const example = cols.map(c => (c.widget === 'toggle' ? 'N' : NUMERIC.includes(c.widget) ? (c.widget === 'qty' ? '1' : '0') : ''));
    const blob = new Blob(['\uFEFF' + [cols.map(c => c.label), example].map(l => l.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${grid.title} - import template.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  // Keyboard, as on the old document pages: Enter moves to the next cell (Shift+Enter back); Enter on the
  // last cell adds a line and lands in it. Alt+N adds a line, Alt+E exports, Alt+P prints.
  const gridRef = useRef<HTMLDivElement>(null);
  const [showKeys, setShowKeys] = useState(false);
  const cellsOf = () => Array.from(gridRef.current?.querySelectorAll<HTMLElement>(
    'tbody input:not([disabled]):not([type=checkbox]):not([type=hidden]), tbody select:not([disabled])') ?? []);
  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'n' && !disabled) { e.preventDefault(); add(); requestAnimationFrame(() => focusNewLine()); }
      else if (k === 'e') { e.preventDefault(); exportCsv(); }
      else if (k === 'p') { e.preventDefault(); print(); }
      return;
    }
    if (e.key !== 'Enter' || e.defaultPrevented) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return;
    const cells = cellsOf();
    const at = cells.indexOf(target);
    if (at < 0) return;
    e.preventDefault();
    if (e.shiftKey) { cells[Math.max(0, at - 1)]?.focus(); return; }
    if (at < cells.length - 1) { cells[at + 1].focus(); return; }
    if (disabled) return;
    add();
    requestAnimationFrame(() => focusNewLine());
  };
  const focusNewLine = () => { const c = cellsOf(); c[Math.max(0, c.length - countEditable())]?.focus(); };
  // How many cells a fresh line has, to land on its first one.
  const countEditable = () => Math.max(1, grid.columns.filter(c => !c.readOnly && !(c.calc !== undefined)).length);

  const tool = 'h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-[#6a96f7] hover:text-[#2a54c0] hover:shadow-sm disabled:opacity-40';

  const cell = 'w-full px-2 py-1.5 text-[13px] rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/15 disabled:bg-slate-50 disabled:text-slate-500';

  const render = (col: GridColumn, row: Row, i: number) => {
    const v = row[col.name];
    // A "new only" cell (a CHILD row's key) is typed on a new row and locked once the row is stored (_key).
    const off = disabled || col.readOnly || (col.newOnly && typeof row._key === 'string');
    const bad = errors?.[`${i}.${col.name}`] ? ' border-red-400 bg-red-50/40' : '';
    if (col.readOnly && hasDetail(col, row)) {
      const open = detail?.i === i && detail.col === col.name;
      const r = shown(col, row);
      return (
        <button type="button" onClick={() => toggleDetail(col, row, i)} title={col.detail!.title ?? 'Show the breakdown'}
          className={`w-full flex items-center justify-end gap-1 px-2 py-1.5 text-[13px] font-medium tabular-nums ${open ? 'text-[#e11d74]' : 'text-[#2a54c0] hover:text-[#e11d74]'}`}>
          <ChevronRight size={12} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
          {r == null || r === '' ? '—' : fmt(num(r), col.widget)}
        </button>
      );
    }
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
      case 'select': {
        const opts = col.options ?? loaded[listKey(col, row)] ?? [];
        // A stored value the list doesn't offer (any more, or for this parent) stays visible, marked.
        const stray = asStr(v) && !opts.some(o => o.value === asStr(v)) && (col.options || loaded[listKey(col, row)]);
        return (
          <select className={cell + bad + (stray ? ' border-amber-400' : '')} value={asStr(v)} disabled={off}
            title={stray ? `${asStr(v)} is not in this list` : undefined} onChange={e => set(i, { [col.name]: e.target.value })}>
            <option value=""></option>
            {stray && <option value={asStr(v)}>{asStr(v)} (not in list)</option>}
            {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
      }
      case 'date':
        return <PrettyDateInput className={cell + bad} value={asStr(v).slice(0, 10)} disabled={off}
          onChange={d => set(i, { [col.name]: d || null })} />;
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
    <div ref={gridRef} onKeyDown={onGridKey} className="rounded-xl border border-slate-200 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 py-3 border-b border-slate-100 bg-slate-50/60">
        <button type="button" onClick={add} disabled={disabled} title="Add line (Alt+N)" className={tool}><Plus size={16} /></button>
        <button type="button" onClick={exportCsv} title="Export to Excel (Alt+E)" className={tool}><Sheet size={15} /></button>
        <button type="button" onClick={print} title="Print lines (Alt+P)" className={tool}><Printer size={15} /></button>
        <button type="button" onClick={() => setShowFilters(v => !v)} title="Filter by column"
          className={`${tool} ${showFilters ? 'text-[#2a54c0] bg-[#6a96f7]/10' : ''}`}><Filter size={15} /></button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={disabled} title="Import lines from a CSV file (header row = column names)" className={tool}><Upload size={15} /></button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importCsv(f); }} />
        <button type="button" onClick={downloadTemplate} title="Download import template" className={tool}><FileDown size={15} /></button>
        <div className="relative">
          <button type="button" onClick={() => setShowKeys(v => !v)} title="Keyboard shortcuts" className={`${tool} ${showKeys ? 'text-[#2a54c0] bg-[#6a96f7]/10' : ''}`}><Keyboard size={15} /></button>
          {showKeys && (
            <div className="absolute left-0 top-10 z-30 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-3 text-xs text-slate-600 space-y-1.5">
              {[['Enter', 'next cell; on the last cell, a new line'], ['Shift+Enter', 'previous cell'], ['Alt+N', 'add a line'],
                ['Alt+E', 'export to Excel'], ['Alt+P', 'print the lines']].map(([k, what]) => (
                <div key={k} className="flex gap-2"><kbd className="shrink-0 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono text-[11px]">{k}</kbd><span>{what}</span></div>
              ))}
            </div>
          )}
        </div>
        <div className="ml-auto flex items-center rounded-full border border-slate-200 bg-white pl-3 pr-1 focus-within:border-[#6a96f7]">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search"
            className="w-40 sm:w-56 py-1.5 text-[13px] bg-transparent outline-none" />
          <span className="h-6 w-px bg-slate-200 mx-1" />
          <Search size={15} className="mx-1.5 text-slate-400" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-[13px]">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-2 py-2 w-14 text-right font-medium whitespace-nowrap">Sl.No.</th>
              {grid.columns.map(c => (
                <th key={c.name} title={c.help} className={`px-2 py-2 font-medium whitespace-nowrap ${['number', 'money', 'qty'].includes(c.widget) || c.calc !== undefined ? 'text-right' : c.widget === 'toggle' ? 'text-center' : 'text-left'}`}
                  style={{ minWidth: minWidth(c) }}>
                  {c.label}{c.required && ' *'}
                </th>
              ))}
              <th className="w-8" />
            </tr>
            {showFilters && (
              <tr className="bg-white normal-case tracking-normal">
                <th />
                {grid.columns.map(c => (
                  <th key={c.name} className="px-1.5 py-1 font-normal">
                    <input value={filters[c.name] ?? ''} onChange={e => setFilters(prev => ({ ...prev, [c.name]: e.target.value }))}
                      placeholder="Filter" className="w-full px-2 py-1 text-xs rounded-md border border-slate-200 outline-none focus:border-[#6a96f7]" />
                  </th>
                ))}
                <th />
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map(({ row, i }) => (
              <Fragment key={i}>
              <tr className={`align-top ${detail?.i === i ? 'bg-[#2a54c0]/5' : ''}`}>
                <td className="px-2 py-2.5 text-xs text-right text-slate-400 tabular-nums">{i + 1}</td>
                {grid.columns.map(c => <td key={c.name} className="px-1.5 py-1" style={{ minWidth: minWidth(c) }}>{render(c, row, i)}</td>)}
                <td className="px-1 py-1.5 text-right">
                  {!disabled && (
                    <button type="button" onClick={() => remove(i)} title="Remove line" className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50">
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
              {detail?.i === i && (() => {
                const col = grid.columns.find(c => c.name === detail.col);
                if (!col?.detail) return null;
                const d = col.detail;
                const byName = (n: string) => grid.columns.find(c => c.name === n) ?? grid.hiddenCalcs?.find(c => c.name === n);
                const val = (n: string) => { const c = byName(n); return num(c ? shown(c, row) : row[n]); };
                return (
                  <tr>
                    <td colSpan={grid.columns.length + 2} className="p-0 border-b border-slate-100">
                      <LineDetail detail={d} rows={detail.rows} error={detail.error}
                        derived={d.derive ? { base: val(d.derive.base), part: val(d.derive.part) } : undefined} />
                    </td>
                  </tr>
                );
              })()}
              </Fragment>
            ))}
            {visible.length === 0 && (
              <tr><td colSpan={grid.columns.length + 2} className="px-3 py-6 text-left text-sm font-medium text-slate-500">
                {rows.length === 0 ? 'No records to display' : 'No lines match the search.'}
              </td></tr>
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
    </div>
  );
}
