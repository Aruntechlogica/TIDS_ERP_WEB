// Sales Invoice transaction screen (OT_INVOICE_*). ONE component serves every
// ADM_MENU 'INV' sub-menu — Credit, Cash, Wholesale, Export, Sampling, Delivery
// Note, Debit Note, Service, … — routed as /txn/INV/:txnCode. The txn code sets
// INVH_TXN_CODE and the screen title.
//
// The entry form is tabbed (Invoice Info / Customer Info / Delivery Address Info
// / Record Info) with a live per-currency totals panel and the
// customer credit limit on the side. Adding an invoice is two-step: save the
// header, then a large modal collects the item grid. Editing reuses the same
// form. Numbering and base-unit conversion are deferred server-side; tax IS
// computed from a per-line tax code + %.
import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from 'react';
import { useParams } from 'react-router-dom';
import {
  Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText, Package, AlertTriangle,
  Download, Upload, Printer, Search, Calendar, Keyboard,
} from 'lucide-react';
import {
  fetchInvoices, fetchInvoice, createInvoice, updateInvoice, saveInvoiceItems, fetchSubCurrency,
  fetchLocations, fetchRefFrom, fetchRefCodes, calcInvoiceTax, openInvoicePdf, confirmInvoice, fetchLineTax,
  fetchLcAmount,
  type InvListRow, type InvItem, type InvHeader, type LineTaxRow,
} from '../lib/invoices';
import { listMaster, type MasterRow } from '../lib/master';
import { useTxnCode } from '../lib/useTxnCode';
import SearchableSelect from './SearchableSelect';
import ItemPicker from './ItemPicker';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const BASE_CURR = 'AED';                 // company base currency for the LC column
const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v));
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

// ── Date-filter presets for the list. Returns an inclusive [from, to] as yyyy-mm-dd. ──
type DatePreset = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear' | 'custom';
const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: 'today', label: 'Today' }, { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 Days' }, { key: 'last30', label: 'Last 30 Days' },
  { key: 'thisMonth', label: 'This Month' }, { key: 'lastMonth', label: 'Last Month' },
  { key: 'thisYear', label: 'This Year' }, { key: 'lastYear', label: 'Last Year' },
  { key: 'custom', label: 'Custom Range' },
];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dateRangeFor = (p: DatePreset, from?: string, to?: string): { from: string; to: string } => {
  const now = new Date(); const y = now.getFullYear(); const m = now.getMonth();
  const d0 = (dt: Date) => { dt.setHours(0, 0, 0, 0); return dt; };
  switch (p) {
    case 'today': return { from: iso(now), to: iso(now) };
    case 'yesterday': { const d = d0(new Date()); d.setDate(d.getDate() - 1); return { from: iso(d), to: iso(d) }; }
    case 'last7': { const d = d0(new Date()); d.setDate(d.getDate() - 6); return { from: iso(d), to: iso(now) }; }
    case 'last30': { const d = d0(new Date()); d.setDate(d.getDate() - 29); return { from: iso(d), to: iso(now) }; }
    case 'thisMonth': return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
    case 'lastMonth': return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'thisYear': return { from: iso(new Date(y, 0, 1)), to: iso(new Date(y, 11, 31)) };
    case 'lastYear': return { from: iso(new Date(y - 1, 0, 1)), to: iso(new Date(y - 1, 11, 31)) };
    case 'custom': return { from: from || iso(now), to: to || iso(now) };
  }
};

// ── CSV / print helpers for the item grid (no external library) ──
const CSV_COLS = ['Item', 'Description', 'UOM', 'Qty', 'Rate', 'FOC', 'Disc %', 'Tax %'] as const;
const csvCell = (v: unknown) => { const s = asStr(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const htmlEsc = (v: unknown) => asStr(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
// Split one CSV line, honouring quoted fields that may contain commas or "" escapes.
const parseCsvLine = (line: string): string[] => {
  const out: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
};

const TXN_TITLES: Record<string, string> = {
  ISV: 'Credit Invoice', CSV: 'Cash Invoice', WSV: 'Wholesale Invoice',
  ESV: 'Export Sales Invoice', SMP: 'Sampling Invoice', DN: 'Delivery Note',
  DNT: 'Debit Note', SI: 'Service Invoice', ESI: 'Credit Invoice',
};
const titleFor = (code: string) => TXN_TITLES[code] ?? `Invoice (${code})`;

// Where an invoice references from (INVH_REF_FROM). Kept small; extend as needed.
const REF_FROM_OPTS = [
  { value: 'DIR', label: 'Direct' },
  { value: 'SO', label: 'Sales Order' },
  { value: 'DN', label: 'Delivery Note' },
  { value: 'QT', label: 'Quotation' },
];

type Opt = { value: string; label: string; hint?: string };
const toOpts = (rows: MasterRow[], v: string, l: string): Opt[] =>
  rows.map(r => ({ value: asStr(r[v]), label: asStr(r[l]) || asStr(r[v]) }));

const emptyHeader = (): InvHeader => ({
  txnCode: '', type: 'CR', date: today(),
  refFrom: 'DIR', refTxnCode: '', refNo: null,
  custCode: '', locnCode: '', delLocnCode: '', currCode: '', divnCode: '', termCode: '',
  lpoDt: today(), delDt: today(),
  smCode: '', exgeRate: 1, lpoNo: '', deptCode: '', remark: '',
  custName: '', custPhone: '', custAdd1: '', custAdd2: '', custAdd3: '',
  custCouCode: '', custCitCode: '', custAreCode: '',
  delCustName: '', delAdd1: '', delAdd2: '', delAdd3: '',
  delCouCode: '', delCitCode: '', delAreCode: '',
});

export default function SalesInvoice() {
  const { txnCode: routeCode } = useParams();
  const { code, setCode, options: codeOpts, name, needsPick } = useTxnCode('INV', routeCode);
  // Prefer the real transaction name from OM_TXN; fall back to the local map only
  // until it loads (or if the code isn't in the list).
  const title = code ? (name || titleFor(code)) : 'Sales Invoice';

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editId, setEditId] = useState<number | null>(null);
  const [rows, setRows] = useState<InvListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3500); };

  // List toolbar: free-text search + a date-range filter (see the Date Filter modal).
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<{ from: string; to: string } | null>(null);
  const [showDateFilter, setShowDateFilter] = useState(false);

  // Lookup lists are loaded ONCE here and shared with the form, rather than
  // refetched on every New/Edit open — each list is a full table read, so
  // reloading all seven every time the form mounts is what makes Edit feel slow.
  const [opts, setOpts] = useState<Record<string, Opt[]>>({});
  const [custRows, setCustRows] = useState<MasterRow[]>([]);
  // Raw city/area rows kept so City/Area can be filtered by the chosen Country
  // (and, for Area, the chosen City) — the same cascade as the Customer master.
  const [cityRows, setCityRows] = useState<MasterRow[]>([]);
  const [areaRows, setAreaRows] = useState<MasterRow[]>([]);
  useEffect(() => {
    Promise.all([
      listMaster('customer'), listMaster('division'), listMaster('currency'),
      listMaster('salesman'), listMaster('term'), listMaster('country'), fetchLocations(),
      listMaster('city'), listMaster('area'),
    ]).then(([cust, divn, curr, sm, term, cou, locn, city, area]) => {
      setCustRows(cust);
      setCityRows(city);
      setAreaRows(area);
      setOpts({
        customer: toOpts(cust, 'custCode', 'custName'),
        division: divn.map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnName)} (${asStr(d.compCode)})` })),
        currency: toOpts(curr, 'currCode', 'currName'),
        salesman: toOpts(sm, 'smCode', 'smName'),
        term: toOpts(term, 'termCode', 'termName'),
        country: toOpts(cou, 'couCode', 'couName'),
        location: locn.map(l => ({ value: l.locnCode, label: l.locnName || l.locnCode, hint: l.locnCode })),
      });
    }).catch(e => flash('err', (e as Error).message));
  }, []);

  const load = useCallback(async () => {
    if (!code) { setRows([]); return; }
    setLoading(true);
    try { setRows(await fetchInvoices(code)); }
    catch (e) { flash('err', (e as Error).message); }
    finally { setLoading(false); }
  }, [code]);
  useEffect(() => { setMode('list'); load(); }, [load]);

  // Rows after the search box and date filter are applied — this is what the
  // table renders and what Export/PDF act on, so the output matches the screen.
  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (q && !`${r.no ?? ''} ${r.custName ?? ''} ${r.custCode ?? ''} ${r.divnCode ?? ''}`.toLowerCase().includes(q)) return false;
      if (dateRange) { const d = asStr(r.date).slice(0, 10); if (d < dateRange.from || d > dateRange.to) return false; }
      return true;
    });
  }, [rows, search, dateRange]);

  const LIST_COLS = ['Doc No', 'Date', 'Customer', 'Division', 'Net', 'Tax', 'Total', 'Status'] as const;
  const listRow = (r: InvListRow) => [
    r.no || `#${r.sysId}`, asStr(r.date).slice(0, 10), r.custName || r.custCode, r.divnCode,
    money(num(r.docTotal)), money(num(r.totTax)), money(num(r.totIncTax)),
    r.aprStatus === 'A' ? 'Approved' : 'Draft',
  ];

  const exportListCsv = () => {
    if (!visibleRows.length) return flash('err', 'Nothing to export.');
    const lines = [LIST_COLS.join(',')];
    visibleRows.forEach(r => lines.push(listRow(r).map(csvCell).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${(title || 'invoices').replace(/\s+/g, '_')}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportListPdf = () => {
    if (!visibleRows.length) return flash('err', 'Nothing to print.');
    const w = window.open('', '_blank', 'width=1000,height=700');
    if (!w) return flash('err', 'Pop-up blocked — allow pop-ups to export PDF.');
    const head = LIST_COLS.map(c => `<th>${htmlEsc(c)}</th>`).join('');
    const body = visibleRows.map(r => `<tr>${listRow(r).map((v, i) => `<td class="${i >= 4 && i <= 6 ? 'r' : ''}">${htmlEsc(v)}</td>`).join('')}</tr>`).join('');
    const when = dateRange ? ` &middot; ${dateRange.from} to ${dateRange.to}` : '';
    w.document.write(`<!doctype html><html><head><title>${htmlEsc(title)}</title>
      <style>body{font:12px system-ui,Arial;margin:24px;color:#0f172a}
      h2{margin:0 0 4px}.sub{color:#64748b;margin:0 0 14px;font-size:12px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:5px 8px;text-align:left}
      th{background:#f1f5f9;font-size:10px;text-transform:uppercase}.r{text-align:right}</style></head><body>
      <h2>${htmlEsc(title || 'Invoices')}</h2><p class="sub">${visibleRows.length} record(s)${when}</p>
      <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close(); w.focus(); w.print();
  };

  if (mode === 'form') {
    return (
      <InvoiceForm
        code={code} title={title} editId={editId}
        opts={opts} custRows={custRows} cityRows={cityRows} areaRows={areaRows}
        onBack={() => setMode('list')}
        onSaved={(m, o) => { flash('ok', m); if (!o?.stay) { setMode('list'); load(); } }}
      />
    );
  }

  return (
    <div className="flex flex-col h-full gap-4">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>{toast.msg}</div>
      )}
      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            {needsPick && (
              <div className="w-56">
                <SearchableSelect value={code} onChange={setCode} options={codeOpts} placeholder="Select document type…" />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search here…"
                className="w-52 pl-8 pr-2 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7]" />
            </div>
            <button onClick={() => setShowDateFilter(true)} title="Date Filter"
              className={`h-9 w-9 flex items-center justify-center rounded-full border hover:shadow-sm ${dateRange ? 'text-white border-transparent' : 'border-slate-200 bg-white text-[#e11d74]'}`}
              style={dateRange ? { background: 'linear-gradient(135deg,#e11d74,#a3155a)' } : undefined}><Calendar size={15} /></button>
            <button onClick={exportListCsv} disabled={!visibleRows.length} title="Export to Excel (CSV)" className="h-9 w-9 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40"><Download size={15} /></button>
            <button onClick={exportListPdf} disabled={!visibleRows.length} title="Export PDF" className="h-9 w-9 flex items-center justify-center rounded-full border border-slate-200 bg-white text-rose-600 hover:border-rose-400 hover:shadow-sm disabled:opacity-40"><FileText size={15} /></button>
            <button onClick={load} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
            <button onClick={() => { setEditId(null); setMode('form'); }} disabled={!code} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" style={{ background: GRADIENT }}>
              <Plus size={16} /> {code ? title : 'Invoice'}
            </button>
          </div>
        </div>
        {dateRange && (
          <div className="px-5 py-2 border-b border-slate-100 bg-[#e11d74]/5 flex items-center gap-2 text-xs text-slate-600">
            <Calendar size={13} className="text-[#e11d74]" />
            <span>Date: <strong>{dateRange.from}</strong> → <strong>{dateRange.to}</strong></span>
            <button onClick={() => setDateRange(null)} className="ml-1 text-[#e11d74] hover:underline">clear</button>
          </div>
        )}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : visibleRows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
              <FileText size={28} className="text-slate-300" />
              <p className="text-sm text-slate-400">
                {rows.length > 0 ? 'No records match the search / date filter.'
                  : code ? `No ${title.toLowerCase()} documents yet.` : 'Select a document type to begin.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50/90 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Doc No.</th>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                  <th className="text-left font-medium px-4 py-2.5">Customer</th>
                  <th className="text-left font-medium px-4 py-2.5 hidden md:table-cell">Division</th>
                  <th className="text-right font-medium px-4 py-2.5">Net</th>
                  <th className="text-right font-medium px-4 py-2.5 hidden md:table-cell">Tax</th>
                  <th className="text-right font-medium px-4 py-2.5">Total</th>
                  <th className="text-center font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(r => (
                  <tr key={r.sysId} onClick={() => { setEditId(r.sysId); setMode('form'); }} className="hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3 font-mono text-slate-700">{r.no || `#${r.sysId}`}</td>
                    <td className="px-4 py-3 text-slate-600">{asStr(r.date).slice(0, 10)}</td>
                    <td className="px-4 py-3 text-slate-700">{r.custName || r.custCode}</td>
                    <td className="px-4 py-3 text-slate-500 hidden md:table-cell">{r.divnCode}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{money(num(r.docTotal))}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-500 hidden md:table-cell">{money(num(r.totTax))}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">{money(num(r.totIncTax))}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${r.aprStatus === 'A' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-amber-50 text-amber-600 border border-amber-100'}`}>
                        {r.aprStatus === 'A' ? 'Approved' : 'Draft'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {showDateFilter && (
        <DateFilterModal
          current={dateRange}
          onClose={() => setShowDateFilter(false)}
          onApply={r => { setDateRange(r); setShowDateFilter(false); }}
          onClear={() => { setDateRange(null); setShowDateFilter(false); }}
        />
      )}
    </div>
  );
}

// The list's Date Filter popup: pick a preset (or a custom range) on the Date column.
function DateFilterModal({ current, onClose, onApply, onClear }:
  { current: { from: string; to: string } | null; onClose: () => void;
    onApply: (r: { from: string; to: string }) => void; onClear: () => void }) {
  const [preset, setPreset] = useState<DatePreset>('today');
  const [from, setFrom] = useState(current?.from ?? today());
  const [to, setTo] = useState(current?.to ?? today());
  const apply = () => onApply(preset === 'custom' ? { from, to } : dateRangeFor(preset));

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="relative px-6 py-4 border-b border-slate-100 text-center">
          <h2 className="text-base font-semibold text-slate-800 flex items-center justify-center gap-2"><Calendar size={17} /> Date Filter</h2>
          <button onClick={onClose} className="absolute right-4 top-4 text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>
        <div className="px-6 py-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Filter Type</p>
          <div className="grid grid-cols-2 gap-2">
            {DATE_PRESETS.map(p => (
              <button key={p.key} onClick={() => setPreset(p.key)}
                className={`px-3 py-2.5 rounded-lg text-sm font-medium border ${preset === p.key ? 'text-white border-transparent' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}
                style={preset === p.key ? { background: 'linear-gradient(135deg,#6a96f7,#2a54c0)' } : undefined}>
                {p.label}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-3 mt-4">
              <div><label className="text-xs font-medium text-slate-500 mb-1 block">From</label>
                <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7]" /></div>
              <div><label className="text-xs font-medium text-slate-500 mb-1 block">To</label>
                <input type="date" value={to} onChange={e => setTo(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7]" /></div>
            </div>
          )}
        </div>
        <div className="px-6 py-4 bg-slate-50 flex justify-between gap-3">
          <button onClick={onClear} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-white border border-slate-200">Clear filter</button>
          <div className="flex gap-3">
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white flex items-center gap-2"><X size={15} /> Cancel</button>
            <button onClick={apply} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2" style={{ background: GRADIENT }}><Search size={15} /> Search</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const TABS = ['Invoice Info', 'Customer Info', 'Delivery Address Info', 'Record Info'] as const;
type Tab = typeof TABS[number];

// Best-effort credit-limit lookup: the customer master doesn't expose a single
// canonical field here, so try the common column names and fall back to null.
const creditLimitOf = (row?: MasterRow): number | null => {
  if (!row) return null;
  for (const k of ['custCreditLimit', 'custCrLimit', 'custCreditAmt', 'custCredit', 'custCreditBal']) {
    if (row[k] != null && row[k] !== '') return num(row[k]);
  }
  return null;
};

function InvoiceForm({ code, title, editId, opts, custRows, cityRows, areaRows, onBack, onSaved }:
  { code: string; title: string; editId: number | null;
    opts: Record<string, Opt[]>; custRows: MasterRow[]; cityRows: MasterRow[]; areaRows: MasterRow[];
    onBack: () => void; onSaved: (msg: string, opts?: { stay?: boolean }) => void }) {
  const [h, setH] = useState<InvHeader>(() => ({ ...emptyHeader(), txnCode: code }));
  const [items, setItems] = useState<InvItem[]>([]);
  // LC (base-currency) conversion factor from the DB function GET_LC_AMT. Fetched
  // once per (txnCode, currCode) change; the summary panel multiplies each FC total
  // by it to fill the base-currency column. null = not yet fetched → fall back to
  // the header's own ExgeRate so the panel is never blank.
  const [lcRate, setLcRate] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('Invoice Info');
  const [savedId, setSavedId] = useState<number | null>(editId);
  const [showItems, setShowItems] = useState(false);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});   // per-field "… is required"
  const [record, setRecord] = useState<{ no?: number; aprStatus?: string; status?: number; crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null }>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [refFromOpts, setRefFromOpts] = useState<Opt[]>([]);
  const [refCodeOpts, setRefCodeOpts] = useState<Opt[]>([]);

  // "Ref From" options come from OM_TXN_HARDLINK for this txn code.
  useEffect(() => {
    if (!code) return;
    let live = true;
    fetchRefFrom(code)
      .then(rows => { if (live) setRefFromOpts(rows.map(r => ({ value: r.code, label: r.label }))); })
      .catch(() => { if (live) setRefFromOpts([]); });
    return () => { live = false; };
  }, [code]);

  // GET_LC_AMT rate for (txnCode, currCode). Called with fcAmount = 1 so the
  // returned value IS the multiplier — one round trip covers all four summary rows.
  // Skipped when currency matches the base (LC == FC).
  useEffect(() => {
    if (!code || !h.currCode || h.currCode === BASE_CURR) { setLcRate(null); return; }
    let live = true;
    fetchLcAmount(code, h.currCode, 1)
      .then(r => { if (live) setLcRate(r.lcAmount || null); })
      .catch(() => { if (live) setLcRate(null); });
    return () => { live = false; };
  }, [code, h.currCode]);

  // "Ref Code" options depend on the txn code AND the chosen Ref From (OM_TXN_LINK).
  useEffect(() => {
    if (!code || !h.refFrom) { setRefCodeOpts([]); return; }
    let live = true;
    // Show the exact code (TXNL_PREV_TXN_CODE) as the value/label; the name is a hint.
    fetchRefCodes(code, h.refFrom)
      .then(rows => { if (live) setRefCodeOpts(rows.map(r => ({ value: r.code, label: r.code, hint: r.label }))); })
      .catch(() => { if (live) setRefCodeOpts([]); });
    return () => { live = false; };
  }, [code, h.refFrom]);

  // Load an existing invoice (header + items) into the form. Reused by edit-open
  // and by Cancel (discard unsaved edits).
  const loadInvoice = async (id: number) => {
    const { header, items } = await fetchInvoice(id);
    const { sysId, no, docTotal, totTax, totIncTax, aprStatus, status, crUid, crDt, updUid, updDt, ...rest } = header;
    void sysId; void docTotal; void totTax; void totIncTax;
    setH({ ...emptyHeader(), ...rest, txnCode: header.txnCode || code, date: asStr(header.date).slice(0, 10) });
    setRecord({ no, aprStatus, status, crUid, crDt: asStr(crDt), updUid, updDt: updDt ? asStr(updDt) : null });
    // Line Tax Val is the tax-function value stored on the line (OT_INVOICE_ITEM.
    // INVI_FC_TAX_VAL, written by BuildLinesAsync from TIDS_TAX_CALCULATE). The toggle
    // breakdown separately reads OT_INVOICE_TAX for its per-component rows.
    setItems(items.map(i => ({
      sysId: i.sysId,
      itemCode: i.itemCode, uomCode: i.uomCode, qty: i.qty, rate: i.rate,
      foc: i.foc, desc: i.desc, discPerc: num(i.discPerc),
      taxCode: i.taxCode, taxPerc: num(i.taxPerc), taxVal: num(i.taxVal),
    })));
  };

  // Edit: load the existing invoice header + items.
  useEffect(() => {
    if (editId == null) return;
    loadInvoice(editId).catch(e => setErr((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, code]);

  // NOTE: no document-number preview. With many users creating invoices at once,
  // a previewed number is unreliable — whoever saves first takes it. The number is
  // only ever allocated server-side inside the save transaction, so we show it ONLY
  // after a successful save (the "{title}-{no}" chip at the top and the Doc No box).

  const set = (patch: Partial<InvHeader>) => {
    setH(p => ({ ...p, ...patch }));
    // Clear the inline error on any field the user just edited.
    setFieldErr(fe => {
      const keys = Object.keys(patch);
      if (!keys.some(k => fe[k])) return fe;
      const next = { ...fe }; keys.forEach(k => delete next[k]); return next;
    });
  };

  // City is valid for the chosen Country; Area for the chosen Country+City. Empty
  // parents → empty list, mirroring the Customer master's cascading dropdowns.
  const cityOptsFor = (cou: string): Opt[] =>
    cou ? cityRows.filter(r => asStr(r.citCouCode) === cou)
      .map(r => ({ value: asStr(r.citCode), label: asStr(r.citName) || asStr(r.citCode) })) : [];
  const areaOptsFor = (cou: string, cit: string): Opt[] =>
    (cou && cit) ? areaRows.filter(r => asStr(r.areCouCode) === cou && asStr(r.areCitCode) === cit)
      .map(r => ({ value: asStr(r.areCode), label: asStr(r.areName) || asStr(r.areCode) })) : [];

  // Selecting a customer pulls its name, phone, addresses and salesman from the
  // customer master — the invoice's own copy of the address block.
  const onCustomer = (custCode: string) => {
    const r = custRows.find(x => asStr(x.custCode) === custCode);
    set({
      custCode,
      custName: asStr(r?.custName) || h.custName,
      custPhone: asStr(r?.custPhone),
      custAdd1: asStr(r?.custInvAdd1), custAdd2: asStr(r?.custInvAdd2), custAdd3: asStr(r?.custInvAdd3),
      custCouCode: asStr(r?.custCouCode), custCitCode: asStr(r?.custCitCode), custAreCode: asStr(r?.custAreCode),
      delCustName: asStr(r?.custName),
      delAdd1: asStr(r?.custDelAdd1), delAdd2: asStr(r?.custDelAdd2), delAdd3: asStr(r?.custDelAdd3),
      delCouCode: asStr(r?.custDelCouCode), delCitCode: asStr(r?.custDelCitCode), delAreCode: asStr(r?.custDelAreCode),
      smCode: asStr(r?.custSmCode) || h.smCode,
    });
    // Pull the customer's assigned currency from FM_SUB_CURR (keyed by the
    // customer's sub-account, which mirrors the customer code).
    const sub = asStr(r?.custSubAcntCode) || custCode;
    if (sub) fetchSubCurrency(sub).then(({ currCode }) => set({ currCode })).catch(() => { /* keep manual choice */ });
  };

  const custRow = custRows.find(x => asStr(x.custCode) === h.custCode);
  const creditLimit = creditLimitOf(custRow);

  // Totals from the item grid. Discount is deferred (0). FC = document currency,
  // LC = base (AED) via the exchange rate.
  const rate = num(h.exgeRate) || 1;
  const gross = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
  const disc = items.reduce((s, it) => s + num(it.qty) * num(it.rate) * num(it.discPerc) / 100, 0);
  // Tax applies to the discounted line net.
  const tax = items.reduce((s, it) => { const g = num(it.qty) * num(it.rate); return s + (g - g * num(it.discPerc) / 100) * num(it.taxPerc) / 100; }, 0);
  const net = gross - disc + tax;
  // When the document currency is the base currency, LC and FC are identical, so the
  // summary panel collapses to a single currency column; otherwise it shows both.
  const docCurr = h.currCode || BASE_CURR;
  const sameCurr = docCurr === BASE_CURR;

  // Required header fields and the tab each lives on.
  const REQUIRED: [keyof InvHeader, string, Tab][] = [
    ['divnCode', 'Division', 'Invoice Info'], ['custCode', 'Customer', 'Invoice Info'],
    ['locnCode', 'Location', 'Invoice Info'], ['termCode', 'Term', 'Invoice Info'],
    ['currCode', 'Currency', 'Invoice Info'], ['smCode', 'Salesman', 'Invoice Info'],
  ];

  // Reveal the first invalid field: switch to its tab, scroll it into view, focus it.
  const revealField = (k: string) => {
    const t = REQUIRED.find(([key]) => key === k)?.[2];
    if (t) setTab(t);
    // Two frames: the first lets React paint the newly selected tab, the second
    // runs once the field actually exists in the DOM.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${k}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.querySelector<HTMLElement>('input, textarea, select, button')?.focus();
    }));
  };

  // Validate the header. Each empty required field gets an inline message under it
  // (no banner); the first offending field's tab is opened and the field revealed.
  const checkHeader = (): boolean => {
    const fe: Record<string, string> = {};
    for (const [k, lbl] of REQUIRED) if (!asStr(h[k]).trim()) fe[k as string] = `${lbl} is required.`;
    setFieldErr(fe);
    const bad = Object.keys(fe);
    if (bad.length === 0) return true;
    setErr('');
    revealField(bad[0]);
    return false;
  };

  // Only an inline message with a warning icon marks a missing field — no red
  // border or ring on the box itself.
  const errMsg = (k: string) => fieldErr[k]
    ? <span className="flex items-center gap-1 mt-1 text-[11px] text-red-600"><AlertTriangle size={11} />{fieldErr[k]}</span>
    : null;

  // Save header. New → create then open the Items modal (step two). Edit → update.
  const saveHeader = async () => {
    setErr('');
    if (!checkHeader()) return;
    setSaving(true);
    try {
      if (savedId == null) {
        const r = await createInvoice({ ...h, txnCode: code });
        setSavedId(r.sysId);
        setRecord(p => ({ ...p, no: r.no }));
        setSaving(false);
        setShowItems(true);                 // step two: collect the item grid
      } else {
        await updateInvoice(savedId, { ...h, txnCode: code });
        setSaving(false);
        const msg = `${title} ${record.no || `#${savedId}`} updated.`;
        setOk(msg);
        setTimeout(() => setOk(''), 4000);
        onSaved(msg, { stay: true });
      }
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  // Confirm: run the ERP confirm procedure (posts stock, sets status to CONFIRMED).
  const confirmed = record.status === 2;
  const confirm = async () => {
    if (savedId == null || confirmed) return;
    setErr('');
    setSaving(true);
    try {
      const r = await confirmInvoice(savedId);
      setRecord(p => ({ ...p, status: r.status }));
      setSaving(false);
      setOk(`${title} ${record.no || `#${savedId}`} confirmed.`);
      setTimeout(() => setOk(''), 4000);
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  // Cancel: discard unsaved edits by reloading the saved invoice (new/unsaved → leave).
  const cancelEdits = async () => {
    if (savedId == null) { onBack(); return; }
    setErr('');
    try { await loadInvoice(savedId); } catch (e) { setErr((e as Error).message); }
  };

  // Print: save the latest header first, then open the PDF (so the print reflects edits).
  const updateThenPrint = async () => {
    if (savedId == null) return;
    setErr('');
    if (!checkHeader()) return;
    setSaving(true);
    try {
      await updateInvoice(savedId, { ...h, txnCode: code });
      setSaving(false);
      await openInvoicePdf(savedId);
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const saveItems = async (lines: InvItem[]) => {
    if (savedId == null) return;
    const r = await saveInvoiceItems(savedId, lines);
    setItems(lines);
    // Keep the items window open after saving (the modal refreshes its own grid from
    // the server); just surface the totals and stay on the form.
    onSaved(`${title} ${record.no || `#${savedId}`} saved — ${money(r.totIncTax)} total.`, { stay: true });
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10';
  const ro = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-500 outline-none cursor-not-allowed';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';

  return (
    <div className="flex flex-col h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-md">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      {ok && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md">
          <span className="flex-1">{ok}</span>
          <button onClick={() => setOk('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-3 px-6 py-2 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><ChevronLeft size={16} /></button>
            {savedId != null && record.no != null && record.no > 0 ? (
              <>
                <h1 className="text-sm font-semibold text-slate-800">{editId != null ? 'Edit' : 'New'}</h1>
                <span className="ml-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-white uppercase tracking-wide" style={{ background: GRADIENT }}>
                  {title}-{record.no}
                </span>
              </>
            ) : (
              <h1 className="text-sm font-semibold text-slate-800">{editId != null ? `Edit ${title}` : `Add New ${title} Details`}</h1>
            )}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
            <span className="text-[11px] text-slate-400 uppercase tracking-wide">Net Amount</span>
            <span className="text-base font-semibold text-slate-800 tabular-nums">{money(net)}</span>
          </div>
        </div>

        {/* Body: tabs + side summary */}
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Tab strip — solid-gradient pills matching the Sales Order screen. */}
            <div className="flex items-center gap-2 px-4 pt-3 pb-3 border-b border-slate-100 overflow-x-auto">
              {TABS.map(t => {
                // A dot marks any tab holding an invalid required field, so a hidden
                // error stays discoverable without clicking through every tab.
                const hasErr = REQUIRED.some(([k, , tb]) => tb === t && fieldErr[k as string]);
                const isActive = tab === t;
                return (
                  <button key={t} onClick={() => setTab(t)}
                    className={`relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${
                      isActive ? 'text-white shadow-sm' : 'text-slate-600 border border-slate-200 bg-white hover:border-slate-300'
                    }`}
                    style={isActive ? { background: 'linear-gradient(135deg,#6a96f7,#7c3aed)' } : undefined}>
                    {t}
                    {hasErr && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 overflow-auto px-6 pt-3 pb-3 flex flex-col">
              {tab === 'Invoice Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div><label className={label}>Code</label><input className={ro} value={code} readOnly /></div>
                  <div><label className={label}>Date</label><input type="date" className={field} value={asStr(h.date)} onChange={e => set({ date: e.target.value })} /></div>
                  <div><label className={label}>Ref From</label><SearchableSelect value={asStr(h.refFrom)} onChange={v => set({ refFrom: v })} options={refFromOpts.length ? refFromOpts : REF_FROM_OPTS} placeholder="Enter Reference From" /></div>
                  <div><label className={label}>Ref Code</label><SearchableSelect value={asStr(h.refTxnCode)} onChange={v => set({ refTxnCode: v })} options={refCodeOpts} placeholder="Select…" /></div>
                  <div><label className={label}>Ref No.</label><input type="number" className={field} value={asStr(h.refNo)} onChange={e => set({ refNo: e.target.value === '' ? null : num(e.target.value) })} /></div>
                  <div data-field="divnCode"><label className={label}>Division *</label><SearchableSelect value={asStr(h.divnCode)} onChange={v => set({ divnCode: v })} options={opts.division ?? []} placeholder="Select…" />{errMsg('divnCode')}</div>
                  <div data-field="custCode"><label className={label}>Customer *</label><SearchableSelect value={asStr(h.custCode)} onChange={onCustomer} options={opts.customer ?? []} placeholder="Select…" />{errMsg('custCode')}</div>
                  <div data-field="locnCode"><label className={label}>Location *</label><SearchableSelect value={asStr(h.locnCode)} onChange={v => set({ locnCode: v })} options={opts.location ?? []} placeholder="Select…" />{errMsg('locnCode')}</div>
                  <div data-field="termCode"><label className={label}>Term *</label><SearchableSelect value={asStr(h.termCode)} onChange={v => set({ termCode: v })} options={opts.term ?? []} placeholder="Select…" />{errMsg('termCode')}</div>
                  <div data-field="currCode"><label className={label}>Currency *</label><SearchableSelect value={asStr(h.currCode)} onChange={v => set({ currCode: v })} options={opts.currency ?? []} placeholder="Select…" />{errMsg('currCode')}</div>
                  <div><label className={label}>Exchange Rate</label><input type="number" className={field} value={asStr(h.exgeRate)} onChange={e => set({ exgeRate: num(e.target.value) })} /></div>
                  <div><label className={label}>LPO Date</label><input type="date" className={field} value={asStr(h.lpoDt)} onChange={e => set({ lpoDt: e.target.value })} /></div>
                  <div><label className={label}>Delivery Date</label><input type="date" className={field} value={asStr(h.delDt)} onChange={e => set({ delDt: e.target.value })} /></div>
                  {/* Merged from the former More Info tab. Department / Delivery
                      Location / Type are dropped from the UI — the backend has
                      sensible defaults (delLocnCode → locnCode, type → 'CR'). */}
                  <div data-field="smCode"><label className={label}>Salesman *</label><SearchableSelect value={asStr(h.smCode)} onChange={v => set({ smCode: v })} options={opts.salesman ?? []} placeholder="Select…" />{errMsg('smCode')}</div>
                  <div><label className={label}>LPO No.</label><input className={field} value={asStr(h.lpoNo)} maxLength={20} onChange={e => set({ lpoNo: e.target.value })} /></div>
                  <div className="md:col-span-3"><label className={label}>Remark</label><textarea className={field} rows={2} value={asStr(h.remark)} maxLength={200} onChange={e => set({ remark: e.target.value })} /></div>
                </div>
              )}

              {tab === 'Customer Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div><label className={label}>Customer Name</label><input className={field} value={asStr(h.custName)} maxLength={60} onChange={e => set({ custName: e.target.value })} /></div>
                  <div><label className={label}>Phone</label><input className={field} value={asStr(h.custPhone)} maxLength={15} onChange={e => set({ custPhone: e.target.value })} /></div>
                  <div />
                  <div><label className={label}>Address 1</label><input className={field} value={asStr(h.custAdd1)} maxLength={30} onChange={e => set({ custAdd1: e.target.value })} /></div>
                  <div><label className={label}>Address 2</label><input className={field} value={asStr(h.custAdd2)} maxLength={30} onChange={e => set({ custAdd2: e.target.value })} /></div>
                  <div><label className={label}>Address 3</label><input className={field} value={asStr(h.custAdd3)} maxLength={30} onChange={e => set({ custAdd3: e.target.value })} /></div>
                  <div><label className={label}>Country</label><SearchableSelect value={asStr(h.custCouCode)} onChange={v => set({ custCouCode: v, custCitCode: '', custAreCode: '' })} options={opts.country ?? []} placeholder="Select…" /></div>
                  <div><label className={label}>City</label><SearchableSelect value={asStr(h.custCitCode)} onChange={v => set({ custCitCode: v, custAreCode: '' })} options={cityOptsFor(asStr(h.custCouCode))} placeholder={h.custCouCode ? 'Select…' : 'Pick country first'} /></div>
                  <div><label className={label}>Area</label><SearchableSelect value={asStr(h.custAreCode)} onChange={v => set({ custAreCode: v })} options={areaOptsFor(asStr(h.custCouCode), asStr(h.custCitCode))} placeholder={h.custCitCode ? 'Select…' : 'Pick city first'} /></div>
                </div>
              )}

              {tab === 'Delivery Address Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-3"><label className={label}>Delivery Customer Name</label><input className={field} value={asStr(h.delCustName)} maxLength={60} onChange={e => set({ delCustName: e.target.value })} /></div>
                  <div><label className={label}>Address 1</label><input className={field} value={asStr(h.delAdd1)} maxLength={30} onChange={e => set({ delAdd1: e.target.value })} /></div>
                  <div><label className={label}>Address 2</label><input className={field} value={asStr(h.delAdd2)} maxLength={30} onChange={e => set({ delAdd2: e.target.value })} /></div>
                  <div><label className={label}>Address 3</label><input className={field} value={asStr(h.delAdd3)} maxLength={30} onChange={e => set({ delAdd3: e.target.value })} /></div>
                  <div><label className={label}>Country</label><SearchableSelect value={asStr(h.delCouCode)} onChange={v => set({ delCouCode: v, delCitCode: '', delAreCode: '' })} options={opts.country ?? []} placeholder="Select…" /></div>
                  <div><label className={label}>City</label><SearchableSelect value={asStr(h.delCitCode)} onChange={v => set({ delCitCode: v, delAreCode: '' })} options={cityOptsFor(asStr(h.delCouCode))} placeholder={h.delCouCode ? 'Select…' : 'Pick country first'} /></div>
                  <div><label className={label}>Area</label><SearchableSelect value={asStr(h.delAreCode)} onChange={v => set({ delAreCode: v })} options={areaOptsFor(asStr(h.delCouCode), asStr(h.delCitCode))} placeholder={h.delCitCode ? 'Select…' : 'Pick city first'} /></div>
                </div>
              )}

              {tab === 'Record Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div><label className={label}>Approval Status</label><input className={ro} value={record.aprStatus === 'A' ? 'Approved' : 'Draft'} readOnly /></div>
                  <div><label className={label}>Created By</label><input className={ro} value={record.crUid ?? '—'} readOnly /></div>
                  <div><label className={label}>Created On</label><input className={ro} value={asStr(record.crDt).slice(0, 10) || '—'} readOnly /></div>
                  <div><label className={label}>Updated By</label><input className={ro} value={record.updUid ?? '—'} readOnly /></div>
                  <div><label className={label}>Updated On</label><input className={ro} value={record.updDt ? asStr(record.updDt).slice(0, 10) : '—'} readOnly /></div>
                </div>
              )}

            </div>

            {/* Items opener — pinned outside the scroll region so it is always
                visible without scrolling the form to the bottom. */}
            <div className="shrink-0 border-t border-slate-100 bg-white px-6 py-3 flex items-center gap-3">
              <button
                onClick={() => {
                  // Not saved yet → validate + save the header, which then opens the
                  // items step. Already saved → just re-open the items modal.
                  if (savedId == null) saveHeader();
                  else if (checkHeader()) setShowItems(true);
                }}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-60" style={{ background: GRADIENT }}>
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Package size={15} />} Items <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-white/20">{items.length}</span>
              </button>
              {savedId == null && <p className="text-xs text-slate-400">Clicking Items saves the header, then opens the item lines.</p>}
            </div>
          </div>

          {/* Side summary: per-currency totals + credit limit */}
          <aside className="hidden lg:flex w-72 shrink-0 flex-col gap-4 border-l border-slate-100 bg-slate-50/40 p-5 overflow-auto">
            <div className="rounded-xl overflow-hidden border border-slate-200">
              <div className={`grid ${sameCurr ? 'grid-cols-2' : 'grid-cols-3'} bg-[#4f46e5] text-white text-xs font-semibold uppercase tracking-wide`}>
                <div className="px-3 py-2">Currency</div>
                <div className="px-3 py-2 text-right">{docCurr}</div>
                {!sameCurr && <div className="px-3 py-2 text-right">{BASE_CURR}</div>}
              </div>
              {[
                ['Gross Amount', gross],
                ['Disc. Amount', disc],
                ['Tax Amount', tax],
                ['Net Amount', net],
              ].map(([lbl, fc]) => (
                <div key={lbl as string} className={`grid ${sameCurr ? 'grid-cols-2' : 'grid-cols-3'} text-sm border-t border-slate-100 bg-white`}>
                  <div className="px-3 py-2 text-slate-600">{lbl}</div>
                  <div className="px-3 py-2 text-right tabular-nums text-slate-700">{money(fc as number)}</div>
                  {!sameCurr && <div className="px-3 py-2 text-right tabular-nums text-slate-500">{money((fc as number) * (lcRate ?? rate))}</div>}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Credit Limit</p>
              <p className="mt-1 text-lg font-semibold text-slate-800 tabular-nums">{creditLimit == null ? '—' : money(creditLimit)}</p>
              {custRow && <p className="mt-0.5 text-xs text-slate-400 truncate">{asStr(custRow.custName)}</p>}
              {creditLimit == null && h.custCode && (
                <p className="mt-1 text-[11px] text-amber-500">No credit-limit field on the customer master.</p>
              )}
            </div>
          </aside>
        </div>

        {/* Footer actions — coloured pill buttons */}
        <div className="flex justify-end items-center gap-2.5 px-6 py-2">
          {/* Update / Save (green) */}
          <button onClick={saveHeader} disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm text-white flex items-center gap-1.5 shadow-sm hover:brightness-95 disabled:opacity-60"
            style={{ background: '#22a355' }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {savedId == null ? 'Save' : 'Update'}
          </button>

          {savedId != null && (
            <>
              {/* Confirm (blue → green "Confirmed", disabled once done) */}
              <button onClick={confirm} disabled={saving || confirmed}
                title={confirmed ? 'Already confirmed' : 'Confirm (posts stock)'}
                className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-70"
                style={confirmed
                  ? { background: '#d1fae5', color: '#047857' }
                  : { background: '#dbeafe', color: '#1d4ed8' }}>
                <Check size={15} /> {confirmed ? 'Confirmed' : 'Confirm'}
              </button>

              {/* Print (blue) */}
              <button onClick={updateThenPrint} disabled={saving}
                title="Update then print (PDF)"
                className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
                style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                <Printer size={15} /> Print
              </button>

              {/* Cancel — discard unsaved edits (yellow) */}
              <button onClick={cancelEdits} disabled={saving}
                title="Discard unsaved changes"
                className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
                style={{ background: '#fef3c7', color: '#b45309' }}>
                Cancel
              </button>
            </>
          )}

          {/* Close — leave the form (red) */}
          <button onClick={onBack}
            className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5"
            style={{ background: '#fee2e2', color: '#b91c1c' }}>
            <X size={15} /> Close
          </button>
        </div>
      </div>

      {showItems && savedId != null && (
        <ItemsModal
          title={title}
          sysId={savedId}
          initial={items}
          locn={asStr(h.locnCode)}
          onClose={() => setShowItems(false)}
          onSave={saveItems}
        />
      )}
    </div>
  );
}

// Large modal collecting the item grid — the second step of adding an invoice,
// and the item editor when editing.
function ItemsModal({ title, sysId, initial, locn, onClose, onSave }:
  { title: string; sysId: number; initial: InvItem[]; locn: string; onClose: () => void; onSave: (lines: InvItem[]) => Promise<void> }) {
  // Start with one blank line so the grid opens ready to type, rather than empty.
  const emptyLine = (): InvItem => ({ itemCode: '', uomCode: '', qty: 1, rate: 0, foc: false, desc: '', discPerc: 0, taxVal: 0 });

  // Local draft: the entire grid is mirrored to the browser (localStorage) on every
  // change, so a dropped connection, page refresh or crash mid-entry loses nothing —
  // even lines not yet valid enough to reach the server. Keyed per invoice. On reopen
  // the draft is restored and can be discarded. (Server-side auto-save, below, is the
  // durable copy; this is the offline safety net for the "100 items then connection
  // drops" case.)
  const draftKey = `inv-items-draft:${sysId}`;
  const readDraft = (): InvItem[] | null => {
    try { const raw = localStorage.getItem(draftKey); const d = raw ? JSON.parse(raw) as InvItem[] : null; return d && d.length ? d : null; }
    catch { return null; }
  };
  const clearDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } };

  const [items, setItems] = useState<InvItem[]>(() => readDraft() ?? (initial.length ? initial : [emptyLine()]));
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [err, setErr] = useState('');
  const [showKeys, setShowKeys] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  // Snapshot of the last-saved (or last-loaded) grid, used to detect unsaved
  // edits on close. Updated after each successful Save so a saved-then-closed
  // grid never triggers the prompt.
  const savedSnap = useRef<string>(JSON.stringify(initial));
  // A line counts as "real content" only when the user actually typed something —
  // an untouched blank starter line should not trigger the warning.
  const meaningful = (list: InvItem[]) => list.filter(it =>
    (it.itemCode ?? '').trim() !== '' || (it.desc ?? '').trim() !== '' ||
    (it.uomCode ?? '').trim() !== '' || num(it.rate) !== 0 ||
    num(it.discPerc) !== 0 || !!it.foc);
  // Only compare user-visible fields. `sysId`/`taxVal` etc. are server-assigned
  // after a save, so a re-opened invoice must not look "dirty" just because the
  // baseline lacks them while the freshly-loaded modal state has them.
  const canon = (list: InvItem[]) => meaningful(list).map(it => ({
    itemCode: (it.itemCode ?? '').trim(),
    desc: (it.desc ?? '').trim(),
    uomCode: (it.uomCode ?? '').trim(),
    qty: num(it.qty),
    rate: num(it.rate),
    discPerc: num(it.discPerc),
    foc: !!it.foc,
  }));
  const isDirty = () => JSON.stringify(canon(items)) !== JSON.stringify(canon(JSON.parse(savedSnap.current) as InvItem[]));
  const requestClose = () => { if (isDirty()) setConfirmClose(true); else onClose(); };
  // Tax breakdown, shown INLINE: clicking a saved line's Tax Val toggles an expanded
  // row right under it (accordion) with its OT_INVOICE_TAX components.
  const [taxOpen, setTaxOpen] = useState<{ i: number; rows: LineTaxRow[] | null } | null>(null);
  const toggleTax = async (i: number, it: InvItem) => {
    if (it.sysId == null) return;
    if (taxOpen?.i === i) { setTaxOpen(null); return; }   // collapse
    setTaxOpen({ i, rows: null });                        // expand → loading
    try {
      const rows = await fetchLineTax(sysId, it.sysId!);
      setTaxOpen(v => (v && v.i === i ? { i, rows } : v));  // ignore if collapsed/moved meanwhile
    }
    catch (err) { setErr((err as Error).message); setTaxOpen(null); }
  };

  // Gross (qty × rate) → discount → net. Tax is not a %: the ERP tax function
  // (TIDS_TAX_CALCULATE) returns the value, fetched live per line (see refreshTax).
  const lineGross = (it: InvItem) => num(it.qty) * num(it.rate);
  const lineDisc = (it: InvItem) => lineGross(it) * num(it.discPerc) / 100;
  const lineNet = (it: InvItem) => lineGross(it) - lineDisc(it);
  const lineTax = (it: InvItem) => num(it.taxVal);
  const totals = useMemo(() => ({
    disc: items.reduce((s, it) => s + lineDisc(it), 0),
    net: items.reduce((s, it) => s + lineNet(it), 0),
    tax: items.reduce((s, it) => s + lineTax(it), 0),
  }), [items]);

  const addLine = () => setItems(p => [...p, emptyLine()]);
  const setLine = (i: number, patch: Partial<InvItem>) => setItems(p => p.map((it, ix) => ix === i ? { ...it, ...patch } : it));
  const delLine = (i: number) => setItems(p => p.filter((_, ix) => ix !== i));

  // Ask the server (TIDS_TAX_CALCULATE) for this line's tax value whenever its
  // item / qty / rate / discount changes, and store it on the line.
  const refreshTax = async (i: number, it: InvItem) => {
    if (!it.itemCode.trim() || num(it.qty) <= 0) { setLine(i, { taxVal: 0 }); return; }
    try {
      const r = await calcInvoiceTax(sysId, {
        itemCode: it.itemCode, qty: num(it.qty), rate: num(it.rate), discPerc: num(it.discPerc),
      });
      // Guard against a stale response overwriting a later edit: only apply if the
      // line still has the same item/qty/rate/disc we sent.
      setItems(p => p.map((row, ix) => (ix === i
        && row.itemCode === it.itemCode && num(row.qty) === num(it.qty)
        && num(row.rate) === num(it.rate) && num(row.discPerc) === num(it.discPerc))
        ? { ...row, taxVal: r.taxVal } : row));
    } catch { /* leave the previous value on a transient error */ }
  };
  // Debounce the tax lookup so we don't fire on every keystroke.
  const taxTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const scheduleTax = (i: number, it: InvItem) => {
    clearTimeout(taxTimers.current[i]);
    taxTimers.current[i] = setTimeout(() => refreshTax(i, it), 350);
  };
  // Apply a line edit AND re-fetch its tax with the updated values.
  const setLineTaxed = (i: number, patch: Partial<InvItem>) => {
    setItems(p => {
      const next = p.map((it, ix) => ix === i ? { ...it, ...patch } : it);
      scheduleTax(i, next[i]);
      return next;
    });
  };

  const fileRef = useRef<HTMLInputElement>(null);

  // Enter moves through the line's fields like Tab; Enter on the last field of the
  // last row adds a new line and lands on its first field. The computed cells
  // (Disc Val / Tax Val / Value) have no inputs, so focus skips them naturally.
  const gridRef = useRef<HTMLTableElement>(null);
  const focusNewRow = useRef(false);
  useEffect(() => {
    if (!focusNewRow.current) return;
    focusNewRow.current = false;
    gridRef.current?.querySelector<HTMLElement>('tbody tr:last-child input')?.focus();
  }, [items.length]);

  // Index of the tbody row that contains the given element.
  const rowIndexOf = (el: HTMLElement) => {
    const tr = el.closest('tr');
    const rows = Array.from(gridRef.current?.querySelectorAll('tbody tr') ?? []);
    return tr ? rows.indexOf(tr) : -1;
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    // Alt shortcuts are handled by a window-level listener (see below) so they work
    // from any cell/button and are keyboard-layout independent (e.code, not e.key).
    // Let ItemPicker's own Enter (pick the highlighted item) win first — it calls
    // preventDefault, so on that keystroke we don't also advance.
    if (e.key !== 'Enter' || e.defaultPrevented) return;
    const el = e.target as HTMLElement;
    if (!(el instanceof HTMLInputElement)) return;
    e.preventDefault();
    const inputs = Array.from(gridRef.current?.querySelectorAll<HTMLInputElement>('tbody input') ?? []);
    const idx = inputs.indexOf(el);
    if (idx === -1) return;
    if (idx < inputs.length - 1) {
      const next = inputs[idx + 1];
      next.focus();
      if (next.type === 'text' || next.type === 'number') next.select();
    } else {
      // Last field of the last row → spawn a new line and focus it.
      focusNewRow.current = true;
      addLine();
    }
  };

  // Export the current lines as CSV (opens in Excel). Client-side, nothing leaves the browser.
  const exportCsv = () => {
    const rows = [CSV_COLS.join(',')];
    items.forEach(it => rows.push([
      it.itemCode, it.desc ?? '', it.uomCode, it.qty, it.rate,
      it.foc ? 'Y' : 'N', it.discPerc ?? 0, it.taxPerc ?? 0,
    ].map(csvCell).join(',')));
    const blob = new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${title.replace(/\s+/g, '_')}_items.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Blank template (header row + one example line) so users fill it in and import back.
  const downloadTemplate = () => {
    const example = ['ITEM001', 'Example description', 'PCS', 1, 0, 'N', 0, 0];
    const blob = new Blob(['﻿' + [CSV_COLS.join(','), example.map(csvCell).join(',')].join('\r\n')],
      { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'invoice_items_template.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  // Import lines from a CSV using the same columns as the export. Replaces the grid.
  const importCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return setErr('The file is empty.');
      const start = /item/i.test(lines[0]) ? 1 : 0;   // skip a header row if present
      const parsed: InvItem[] = [];
      for (let i = start; i < lines.length; i++) {
        const c = parseCsvLine(lines[i]);
        if (!(c[0] ?? '').trim()) continue;
        parsed.push({
          itemCode: c[0].trim(), desc: c[1] ?? '', uomCode: (c[2] ?? '').trim(),
          qty: num(c[3]) || 1, rate: num(c[4]), foc: /^\s*y/i.test(c[5] ?? ''),
          discPerc: num(c[6]), taxPerc: num(c[7]),
        });
      }
      if (!parsed.length) return setErr('No item rows found in the file.');
      setItems(parsed);
      setErr('');
      // Fetch each imported line's tax value from the ERP tax function.
      parsed.forEach((it, i) => scheduleTax(i, it));
    };
    reader.readAsText(file);
  };

  // Print just the item grid in a clean printable window.
  const printGrid = () => {
    const w = window.open('', '_blank', 'width=900,height=650');
    if (!w) return setErr('Pop-up blocked — allow pop-ups to print.');
    const body = items.map((it, i) => `<tr>
      <td>${i + 1}</td><td>${htmlEsc(it.itemCode)}</td><td>${htmlEsc(it.desc)}</td>
      <td>${htmlEsc(it.uomCode)}</td><td class="r">${htmlEsc(it.qty)}</td>
      <td class="r">${money(num(it.rate))}</td><td class="c">${it.foc ? 'Y' : ''}</td>
      <td class="r">${htmlEsc(it.discPerc)}</td><td class="r">${money(lineDisc(it))}</td>
      <td class="r">${htmlEsc(it.taxPerc)}</td><td class="r">${money(lineTax(it))}</td>
      <td class="r">${money(lineNet(it))}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><title>${htmlEsc(title)} — Items</title>
      <style>body{font:13px system-ui,Arial;margin:24px;color:#0f172a}
      h2{margin:0 0 12px}table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
      th{background:#f1f5f9;font-size:11px;text-transform:uppercase}
      .r{text-align:right}.c{text-align:center}
      tfoot td{font-weight:600}</style></head><body>
      <h2>${htmlEsc(title)} — Items</h2>
      <table><thead><tr><th>#</th><th>Item</th><th>Description</th><th>UOM</th>
      <th>Qty</th><th>Rate</th><th>FOC</th><th>Disc %</th><th>Disc Val</th><th>Tax %</th><th>Tax Val</th><th>Value</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="11" class="r">Disc</td><td class="r">${money(totals.disc)}</td></tr>
      <tr><td colspan="11" class="r">Net</td><td class="r">${money(totals.net)}</td></tr>
      <tr><td colspan="11" class="r">Tax</td><td class="r">${money(totals.tax)}</td></tr>
      <tr><td colspan="11" class="r">Total</td><td class="r">${money(totals.net + totals.tax)}</td></tr></tfoot>
      </table></body></html>`);
    w.document.close(); w.focus(); w.print();
  };

  const save = async () => {
    setErr('');
    if (items.length === 0) return setErr('Add at least one item.');
    if (items.some(it => !it.itemCode.trim() || !it.uomCode.trim() || num(it.qty) <= 0)) return setErr('Every line needs an item, UOM and quantity.');
    setSaving(true);
    try {
      await onSave(items);
      // Stay open after saving: refresh the grid from the server so sys-ids + tax
      // reflect what was saved (the tax toggle needs the sys-ids), then flag success.
      const { items: serverItems } = await fetchInvoice(sysId);
      setItems(serverItems.length ? serverItems.map(i => ({
        sysId: i.sysId, itemCode: i.itemCode, uomCode: i.uomCode, qty: i.qty, rate: i.rate,
        foc: i.foc, desc: i.desc, discPerc: num(i.discPerc),
        taxCode: i.taxCode, taxPerc: num(i.taxPerc), taxVal: num(i.taxVal),
      })) : [emptyLine()]);
      // Refresh the dirty-check baseline so closing right after Save is silent.
      savedSnap.current = JSON.stringify(serverItems);
      // Clear the draft AFTER updating items so the mirroring effect below doesn't
      // rewrite the just-cleared key with the fresh (server) grid.
      clearDraft();
      setSaving(false);
      const savedCount = serverItems.length;
      setSavedMsg(`${savedCount} item${savedCount === 1 ? '' : 's'} saved — Total ${money(totals.net + totals.tax)}`);
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  // Mirror the grid to the browser on every change (offline safety net). Skip
  // when the current grid already matches the saved baseline — otherwise the
  // post-save server refresh would re-populate the draft we just cleared.
  useEffect(() => {
    try {
      if (JSON.stringify(items) === savedSnap.current) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, JSON.stringify(items));
    } catch { /* quota/private mode */ }
  }, [items, draftKey]);

  // Global shortcut listener for the modal. Uses e.code (physical key) so it is
  // keyboard-layout independent, and lives on window so it fires from any cell or
  // button — not only when focus is inside the grid. Re-created on each items
  // change so the handlers always see the current lines.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ctrl/Cmd + S → save (guard the browser's own Save dialog).
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); if (!saving) save(); return; }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      switch (e.code) {
        case 'KeyN': e.preventDefault(); focusNewRow.current = true; addLine(); break;
        case 'KeyS': e.preventDefault(); if (!saving) save(); break;
        case 'KeyP': e.preventDefault(); if (items.length) printGrid(); break;
        case 'KeyE': e.preventDefault(); if (items.length) exportCsv(); break;
        case 'KeyD': {           // duplicate the current line
          e.preventDefault();
          const i = rowIndexOf(document.activeElement as HTMLElement);
          if (i >= 0) setItems(p => [...p.slice(0, i + 1), { ...p[i] }, ...p.slice(i + 1)]);
          break;
        }
        case 'Delete': {         // delete the current line
          e.preventDefault();
          const i = rowIndexOf(document.activeElement as HTMLElement);
          if (i >= 0) delLine(i);
          break;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items, saving]);   // eslint-disable-line react-hooks/exhaustive-deps

  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7]';

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4">
      {savedMsg && (
        <div className="fixed bottom-6 right-6 z-[140] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md">
          <Check size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{savedMsg}</span>
          <button onClick={() => setSavedMsg('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="w-full max-w-6xl h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-800">{title} — Items</h2>
          </div>
          <button onClick={requestClose} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
          <button onClick={addLine} title="Add item line" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm"><Plus size={16} /></button>
          <button onClick={exportCsv} disabled={!items.length} title="Export to Excel (CSV)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40"><Download size={15} /></button>
          <button onClick={downloadTemplate} title="Download import template" className="h-8 px-2.5 flex items-center gap-1 rounded-full border border-slate-200 bg-white text-slate-500 text-xs hover:border-slate-300 hover:shadow-sm"><FileText size={13} /> Template</button>
          <button onClick={() => fileRef.current?.click()} title="Import from CSV (fill the template first)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#7c3aed] hover:border-[#a855f7] hover:shadow-sm"><Upload size={15} /></button>
          <button onClick={printGrid} disabled={!items.length} title="Print items" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:shadow-sm disabled:opacity-40"><Printer size={15} /></button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ''; }} />

          {/* Keyboard shortcuts help */}
          <div className="relative">
            <button onClick={() => setShowKeys(v => !v)} title="Keyboard shortcuts"
              className={`h-8 w-8 flex items-center justify-center rounded-full border bg-white hover:shadow-sm ${showKeys ? 'border-[#6a96f7] text-[#2a54c0]' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
              <Keyboard size={15} />
            </button>
            {showKeys && (
              <>
                <div className="fixed inset-0 z-[120]" onClick={() => setShowKeys(false)} />
                <div className="absolute left-0 top-10 z-[130] w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-3 text-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5"><Keyboard size={14} /> Shortcuts</span>
                    <button onClick={() => setShowKeys(false)} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>
                  </div>
                  <ul className="space-y-1.5 text-slate-600">
                    {[
                      ['Enter', 'Move to the next field'],
                      ['Enter (last cell)', 'Add a new item line'],
                      ['Alt + N', 'Add a new item line'],
                      ['Alt + D', 'Duplicate the current line'],
                      ['Alt + Delete', 'Delete the current line'],
                      ['Ctrl + S / Alt + S', 'Save items'],
                      ['Alt + P', 'Print items'],
                      ['Alt + E', 'Export to Excel (CSV)'],
                      ['↑ / ↓', 'Move in the item search'],
                      ['Esc', 'Close the item search'],
                    ].map(([k, d]) => (
                      <li key={k} className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">{d}</span>
                        <kbd className="shrink-0 px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 text-[11px] font-mono text-slate-700">{k}</kbd>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>

          <span className="ml-1 text-xs text-slate-400">{items.length} line{items.length === 1 ? '' : 's'}</span>
          {savedMsg && <span className="text-xs text-emerald-600 flex items-center gap-1"><Check size={12} /> {savedMsg}</span>}
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <table ref={gridRef} onKeyDown={onGridKey} className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-2 py-2 text-left w-10">#</th>
                <th className="px-2 py-2 text-left w-32">Item *</th>
                <th className="px-2 py-2 text-left min-w-[16rem]">Description</th>
                <th className="px-2 py-2 text-left w-20">UOM *</th>
                <th className="px-2 py-2 text-right w-24">Qty *</th>
                <th className="px-2 py-2 text-right w-28">Rate</th>
                <th className="px-2 py-2 text-center w-12">FOC</th>
                <th className="px-2 py-2 text-right w-16">Disc %</th>
                <th className="px-2 py-2 text-right w-24">Disc Val</th>
                <th className="px-2 py-2 text-right w-24">Tax Val</th>
                <th className="px-2 py-2 text-right w-28">Value</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr><td colSpan={12} className="px-2 py-10 text-center text-sm text-slate-400">No lines — click the + to add one.</td></tr>
              ) : items.map((it, i) => (
                <Fragment key={i}>
                <tr className={taxOpen?.i === i ? 'bg-[#2a54c0]/5' : ''}>
                  <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                  <td className="px-2 py-1.5"><ItemPicker className={cell} value={it.itemCode} locn={locn} onChange={code => setLineTaxed(i, { itemCode: code })} onPick={h => setLineTaxed(i, { itemCode: h.itemCode, desc: it.desc?.trim() ? it.desc : h.itemName, uomCode: h.uomCode?.trim() ? h.uomCode : it.uomCode })} placeholder="Item code" /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={100} onChange={e => setLine(i, { desc: e.target.value })} /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.uomCode} maxLength={3} onChange={e => setLine(i, { uomCode: e.target.value.toUpperCase() })} placeholder="UOM" /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLineTaxed(i, { qty: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLineTaxed(i, { rate: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.discPerc)} onChange={e => setLineTaxed(i, { discPerc: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{money(lineDisc(it))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {it.sysId != null
                      ? <button type="button" onClick={() => toggleTax(i, it)} title="Toggle tax breakdown"
                          className={`inline-flex items-center gap-1 font-medium tabular-nums ${taxOpen?.i === i ? 'text-[#e11d74]' : 'text-[#2a54c0] hover:text-[#e11d74]'}`}>
                          <ChevronLeft size={12} className={`transition-transform ${taxOpen?.i === i ? '-rotate-90' : 'rotate-0'}`} />
                          {money(lineTax(it))}
                        </button>
                      : <span className="text-slate-500">{money(lineTax(it))}</span>}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{money(lineNet(it))}</td>
                  <td className="px-2 py-1.5 text-center"><button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button></td>
                </tr>
                {taxOpen?.i === i && (
                  <tr>
                    <td colSpan={12} className="p-0 border-b border-slate-100">
                      <InlineTax rows={taxOpen.rows} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-6 text-sm">
            <span className="text-slate-500">Disc <b className="tabular-nums text-slate-800">{money(totals.disc)}</b></span>
            <span className="text-slate-500">Net <b className="tabular-nums text-slate-800">{money(totals.net)}</b></span>
            <span className="text-slate-500">Tax <b className="tabular-nums text-slate-800">{money(totals.tax)}</b></span>
            <span className="text-slate-500">Total <b className="tabular-nums text-slate-900">{money(totals.net + totals.tax)}</b></span>
          </div>
          <div className="flex items-center gap-3">
            {err && <span className="text-sm text-red-600">{err}</span>}
            <button onClick={requestClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Close</button>
            <button onClick={save} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Items
            </button>
          </div>
        </div>
      </div>

      {confirmClose && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setConfirmClose(false)}>
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-500" />
              <h3 className="text-sm font-semibold text-slate-800">Unsaved changes</h3>
            </div>
            <p className="px-5 py-4 text-sm text-slate-600">
              You have edits that haven’t been saved. Do you want to save your items before closing?
            </p>
            <div className="flex justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setConfirmClose(false)} className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Keep editing</button>
              <button onClick={() => { setConfirmClose(false); onClose(); }} className="px-3.5 py-2 rounded-lg text-sm font-medium text-red-700 bg-red-50 border border-red-100 hover:bg-red-100">Discard</button>
              <button onClick={async () => { setConfirmClose(false); await save(); onClose(); }} disabled={saving} className="px-4 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save & close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline tax breakdown — an accordion strip that expands under the item row (not a
// floating popover). Styled as a mini "tax receipt": mono figures, dotted leaders.
function InlineTax({ rows }: { rows: LineTaxRow[] | null }) {
  // Show INVX_LC_VAL (local-currency tax value) for each component and the total.
  const total = (rows ?? []).reduce((s, r) => s + num(r.lcVal), 0);
  return (
    <div className="px-4 py-3">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {/* Body */}
        <div className="px-4 py-2.5">
          {rows == null ? (
            <div className="py-2 flex items-center gap-2 text-slate-400 text-[12px]">
              <Loader2 size={14} className="animate-spin" /> loading…
            </div>
          ) : rows.length === 0 ? (
            <div className="py-2 text-slate-400 text-[11px] italic">
              No tax components on this line — they appear after confirm.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {rows.map(r => (
                <div key={r.sysId} className="flex items-center gap-2.5 text-[12px]">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2a54c0]/10 text-[#2a54c0] font-bold text-[11px] tracking-wide shrink-0">
                    {r.taxCode}
                  </span>
                  <span className="text-slate-600 tabular-nums whitespace-nowrap">
                    {num(r.taxPerc)}% <span className="text-slate-300">×</span> {money(num(r.taxableAmt))}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap px-1.5 py-0.5 rounded bg-slate-50 border border-slate-100">
                    GL {r.mainAcnt}{r.subAcnt ? ` / ${r.subAcnt}` : ''}
                  </span>
                  <span className="flex-1 border-b border-dotted border-slate-200" />
                  <span className="tabular-nums font-semibold text-slate-800 whitespace-nowrap">{money(num(r.lcVal))}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Total footer */}
        <div className="flex items-center justify-end gap-2.5 px-4 py-2 bg-slate-50 border-t border-slate-100">
          <span className="text-[10px] uppercase tracking-[0.15em] text-slate-400 font-semibold">Total Tax</span>
          <span className="text-[15px] font-bold tabular-nums text-slate-900">{money(total)}</span>
        </div>
      </div>
    </div>
  );
}
