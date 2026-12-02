// Sales / Customer Return transaction screen (OT_CUST_SALE_RET_*). ONE component
// serves every ADM_MENU 'SARTN' sub-menu — Credit Return [CRN], … — routed as
// /txn/SARTN/:txnCode. Visually mirrors SalesInvoice.tsx: same list card, same
// tabbed form shell, same header toolbar (search / date filter / CSV / PDF /
// refresh / New), same PrettyDateInput + SearchableSelect fields, same side
// summary panel, same footer button strip and Items modal.
//
// DEFERRED vs the invoice screen (backend endpoints not built for returns yet):
//   • Tax panel / OT_CUST_SALE_RET_TAX writes — Net = Gross − Disc for now.
//   • Credit-limit panel (invoice endpoint is reused, so it will show once wired).
//   • Confirm / Print (PROC_TIDS_OPR_CONFIRM + FastReport) — buttons hidden.
//   • Item-pull from the source Invoice — TODO once /api/sales-returns/ref-nos
//     is ported from Invoice.
//   • Term / currency / salesman quick-attach modals — mirror from Invoice when
//     the sales-return workflow needs them.
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText, Package,
  Download, Search, Calendar, Printer, Link2, Upload, AlertTriangle,
} from 'lucide-react';
import {
  fetchSalesReturns, fetchSalesReturn, createSalesReturn, updateSalesReturn,
  saveSalesReturnItems, deleteSalesReturn, salesReturnTaxCalc,
  openSalesReturnPdf, fetchReturnRefNos, fetchReturnRefNoDetail, fetchReturnRefCodes,
  confirmSalesReturn,
  type SrListRow, type SrItem, type SrHeader, type ReturnRefNoRow,
} from '../lib/salesReturns';
// Master-lookup endpoints are shared with the Invoice module — they query
// OM_LOCATION / OM_TXN_DIVISION / OM_CUSTOMER / FM_EXCHANGE_RATE / GET_LC_AMT,
// none of which are invoice-table-specific — so reuse them here.
import {
  fetchLocations, fetchDivisionsForTxn, fetchEligibleCustomers,
  fetchCreditLimit, fetchExchangeRate, fetchLcAmount, fetchCustomerDivisions,
  fetchCustomerCompanyDivisions, fetchRefFrom,
} from '../lib/invoices';
import { listMaster, type MasterRow } from '../lib/master';
import { getActiveCompCode } from '../lib/companies';
import { useTxnCode } from '../lib/useTxnCode';
import { registerDirty, clearDirty } from '../lib/dirtyTracker';
import { useTab } from '../lib/tabContext';
import { readMenuLabel } from '../lib/menuLabels';
import { getUserId } from '../lib/auth';
import SearchableSelect from './SearchableSelect';
import ItemPicker from './ItemPicker';
import ItemUomPicker from './ItemUomPicker';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const BASE_CURR = 'AED';

const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v));
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const htmlEsc = (v: unknown) => asStr(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const csvCell = (v: unknown) => { const s = asStr(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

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

// ── Pretty date input (dd-Mon-yyyy display, native picker under the hood) ──
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function formatPrettyDate(iso: string): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const mi = Number(m[2]) - 1;
  if (mi < 0 || mi > 11) return iso;
  return `${m[3]}-${MONTHS_SHORT[mi]}-${m[1]}`;
}
function PrettyDateInput({ value, onChange, className, disabled }:
  { value: string; onChange: (v: string) => void; className: string; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = ref.current; if (!el || disabled) return;
    if (typeof el.showPicker === 'function') { try { el.showPicker(); return; } catch { /* fallthrough */ } }
    el.focus(); el.click();
  };
  return (
    <div className="relative">
      <input type="text" readOnly disabled={disabled}
        value={formatPrettyDate(value)} placeholder="dd-mmm-yyyy"
        onClick={openPicker} onFocus={openPicker}
        className={`${className} cursor-pointer`} />
      <input ref={ref} type="date" value={value} onChange={e => onChange(e.target.value)} disabled={disabled}
        tabIndex={-1} aria-hidden className="absolute inset-0 w-full h-full opacity-0 pointer-events-none" />
    </div>
  );
}

// ── Opt / row shapers, matching SalesInvoice ────────────────────────────
type Opt = { value: string; label: string; hint?: string };
const toOpts = (rows: MasterRow[], v: string, l: string): Opt[] =>
  rows.map(r => {
    const code = asStr(r[v]); const name = asStr(r[l]);
    return { value: code, label: name ? `${code} - ${name}` : code };
  });

// A return typically references either a Direct entry or a source Invoice.
const emptyHeader = (): SrHeader => ({
  txnCode: '', date: today(),
  refFrom: 'D', refTxnCode: '', refNo: null, refSysId: null,
  custCode: '', locnCode: '', delLocnCode: '', currCode: '', divnCode: '',
  smCode: '', exgeRate: 1, remark: '', resCode: '', custRef: '',
});

// ─────────────────────────────────────────────────────────────────────────
export default function SalesReturn() {
  const { txnCode: routeCode } = useParams();
  const { pathname } = useLocation();
  const { code, setCode, options: codeOpts, name, needsPick } = useTxnCode('SARTN', routeCode);

  // Prefer the ADM_MENU label the user actually clicked over the generic OM_TXN name.
  const menuLabel = (() => {
    const base = pathname.match(/^(\/txn\/[^/]+\/[^/]+)/)?.[1] ?? pathname;
    const stripCode = (s: string) => s.replace(/\s*\[[^\]]+\]\s*$/, '').trim();
    const fromCache = readMenuLabel(base);
    if (fromCache) return stripCode(fromCache);
    try {
      const uid = getUserId(); if (!uid) return '';
      const tabs = JSON.parse(localStorage.getItem(`erp.tabs.${uid}`) || '[]') as { path: string; label: string }[];
      const hit = tabs.find(t => t.path === base);
      return hit ? stripCode(hit.label) : '';
    } catch { return ''; }
  })();
  const title = menuLabel || name || (code ? `Return (${code})` : 'Sales Return');

  // URL-persisted edit target: refresh keeps the user on the same document.
  const initialSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const initialEditId = (() => { const v = initialSearch.get('edit'); return v ? Number(v) : null; })();
  const initialIsNew = initialSearch.get('new') === '1';
  const [mode, setMode] = useState<'list' | 'form'>(initialEditId != null || initialIsNew ? 'form' : 'list');
  const [editId, setEditId] = useState<number | null>(initialEditId);
  const syncUrl = (next: { edit?: number | null; newForm?: boolean }) => {
    const u = new URL(window.location.href);
    u.searchParams.delete('edit'); u.searchParams.delete('new');
    if (next.edit != null) u.searchParams.set('edit', String(next.edit));
    else if (next.newForm) u.searchParams.set('new', '1');
    window.history.replaceState({}, '', u.toString());
  };

  const [rows, setRows] = useState<SrListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3500); };

  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<{ from: string; to: string } | null>(null);
  const [showDateFilter, setShowDateFilter] = useState(false);

  // Shared lookup pool — loaded once, passed to the form.
  const [opts, setOpts] = useState<Record<string, Opt[]>>({});
  const [custRows, setCustRows] = useState<MasterRow[]>([]);
  useEffect(() => {
    Promise.all([
      listMaster('customer'), listMaster('division'), listMaster('currency'),
      listMaster('salesman'), listMaster('country'), listMaster('reason'), fetchLocations(),
    ]).then(([cust, divn, curr, sm, cou, res, locn]) => {
      setCustRows(cust);
      setOpts({
        customer: toOpts(cust, 'custCode', 'custName'),
        division: divn.map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnCode)} - ${asStr(d.divnName)}` })),
        currency: curr.map(c => ({ value: asStr(c.currCode), label: `${asStr(c.currCode)} - ${asStr(c.currName)}` })),
        salesman: toOpts(sm, 'smCode', 'smName'),
        country: toOpts(cou, 'couCode', 'couName'),
        reason: toOpts(res, 'resCode', 'resName'),
        location: locn.map(l => ({ value: l.locnCode, label: l.locnName ? `${l.locnCode} - ${l.locnName}` : l.locnCode, hint: l.locnCode })),
      });
    }).catch(e => flash('err', (e as Error).message));
  }, []);

  const load = useCallback(async () => {
    if (!code) { setRows([]); return; }
    setLoading(true);
    try { setRows(await fetchSalesReturns(code)); }
    catch (e) { flash('err', (e as Error).message); }
    finally { setLoading(false); }
  }, [code]);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (!sp.get('edit') && sp.get('new') !== '1') setMode('list');
    load();
  }, [load]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (q && !`${r.no ?? ''} ${r.custCode ?? ''} ${r.divnCode ?? ''}`.toLowerCase().includes(q)) return false;
      if (dateRange) { const d = asStr(r.date).slice(0, 10); if (d < dateRange.from || d > dateRange.to) return false; }
      return true;
    });
  }, [rows, search, dateRange]);

  const LIST_COLS = ['Doc No', 'Date', 'Customer', 'Division', 'Location', 'Total', 'Status'] as const;
  const listRow = (r: SrListRow) => [
    r.no || `#${r.sysId}`, asStr(r.date).slice(0, 10), r.custCode, r.divnCode ?? '', r.locnCode,
    money(num(r.docTotal)),
    r.status === 2 ? 'Posted' : r.status === 1 ? 'Confirmed' : r.aprStatus === 'A' ? 'Approved' : 'Draft',
  ];

  const exportListCsv = () => {
    if (!visibleRows.length) return flash('err', 'Nothing to export.');
    const lines = [LIST_COLS.join(',')];
    visibleRows.forEach(r => lines.push(listRow(r).map(csvCell).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${(title || 'returns').replace(/\s+/g, '_')}.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  const exportListPdf = () => {
    if (!visibleRows.length) return flash('err', 'Nothing to print.');
    const w = window.open('', '_blank', 'width=1000,height=700');
    if (!w) return flash('err', 'Pop-up blocked — allow pop-ups to export PDF.');
    const head = LIST_COLS.map(c => `<th>${htmlEsc(c)}</th>`).join('');
    const body = visibleRows.map(r => `<tr>${listRow(r).map((v, i) => `<td class="${i === 5 ? 'r' : ''}">${htmlEsc(v)}</td>`).join('')}</tr>`).join('');
    const when = dateRange ? ` &middot; ${dateRange.from} to ${dateRange.to}` : '';
    w.document.write(`<!doctype html><html><head><title>${htmlEsc(title)}</title>
      <style>body{font:12px system-ui,Arial;margin:24px;color:#0f172a}
      h2{margin:0 0 4px}.sub{color:#64748b;margin:0 0 14px;font-size:12px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:5px 8px;text-align:left}
      th{background:#f1f5f9;font-size:10px;text-transform:uppercase}.r{text-align:right}</style></head><body>
      <h2>${htmlEsc(title || 'Returns')}</h2><p class="sub">${visibleRows.length} record(s)${when}</p>
      <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close(); w.focus(); w.print();
  };

  if (mode === 'form') {
    return (
      <ReturnForm
        code={code} title={title} editId={editId}
        opts={opts} custRows={custRows}
        onBack={() => { setMode('list'); setEditId(null); syncUrl({}); }}
        onIdChange={(id) => { setEditId(id); syncUrl({ edit: id }); }}
        onSaved={(m, o) => { flash('ok', m); if (!o?.stay) { setMode('list'); setEditId(null); syncUrl({}); load(); } }}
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
            <button onClick={() => { setEditId(null); setMode('form'); syncUrl({ newForm: true }); }} disabled={!code} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" style={{ background: GRADIENT }}>
              <Plus size={16} /> {code ? title : 'Return'}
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
                  <th className="text-left font-medium px-4 py-2.5 hidden md:table-cell">Location</th>
                  <th className="text-right font-medium px-4 py-2.5">Total</th>
                  <th className="text-center font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(r => (
                  <tr key={r.sysId} onClick={() => { setEditId(r.sysId); setMode('form'); syncUrl({ edit: r.sysId }); }} className="hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3 font-mono text-slate-700">{r.no || `#${r.sysId}`}</td>
                    <td className="px-4 py-3 text-slate-600">{asStr(r.date).slice(0, 10)}</td>
                    <td className="px-4 py-3 text-slate-700">{r.custCode}</td>
                    <td className="px-4 py-3 text-slate-500 hidden md:table-cell">{r.divnCode ?? ''}</td>
                    <td className="px-4 py-3 text-slate-500 hidden md:table-cell">{r.locnCode}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">{money(num(r.docTotal))}</td>
                    <td className="px-4 py-3 text-center">
                      {r.status === 2 ? (
                        <span className="relative inline-flex items-center gap-1 pl-2 pr-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white"
                          style={{
                            background: 'linear-gradient(135deg,#0f766e 0%,#10b981 55%,#34d399 100%)',
                            clipPath: 'polygon(0 0, 100% 0, calc(100% - 6px) 50%, 100% 100%, 0 100%)',
                            boxShadow: '0 1px 4px rgba(16,185,129,0.35)',
                          }}>
                          <Check size={9} strokeWidth={3.5} /> Posted
                        </span>
                      ) : r.status === 1 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-[#1d4ed8] bg-[#dbeafe] border border-[#93c5fd]">
                          <Check size={10} strokeWidth={3} /> Confirmed
                        </span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-xs ${r.aprStatus === 'A' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-amber-50 text-amber-600 border border-amber-100'}`}>
                          {r.aprStatus === 'A' ? 'Approved' : 'Draft'}
                        </span>
                      )}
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

// ── Date filter modal (identical to SalesInvoice's) ─────────────────────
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

// ── Form ────────────────────────────────────────────────────────────────
const TABS = ['Return Info', 'Customer Info', 'Record Info'] as const;
type Tab = typeof TABS[number];

function ReturnForm({ code, title, editId, opts, custRows, onBack, onSaved, onIdChange }:
  { code: string; title: string; editId: number | null;
    opts: Record<string, Opt[]>; custRows: MasterRow[];
    onBack: () => void; onSaved: (msg: string, opts?: { stay?: boolean }) => void;
    onIdChange?: (id: number) => void }) {

  const [h, setH] = useState<SrHeader>(() => ({ ...emptyHeader(), txnCode: code }));
  const [items, setItems] = useState<SrItem[]>([]);
  const [loadedTax, setLoadedTax] = useState<number>(0);
  const [lcRate, setLcRate] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('Return Info');
  const [savedId, setSavedId] = useState<number | null>(editId);
  const [showItems, setShowItems] = useState(false);
  const [record, setRecord] = useState<{ no?: number; aprStatus?: string; status?: number; printStatus?: number | null; crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null }>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [txnDivnOpts, setTxnDivnOpts] = useState<Opt[] | null>(null);
  const [rfOpts, setRfOpts] = useState<Opt[]>([]);
  const [refCodeOpts, setRefCodeOpts] = useState<Opt[]>([]);
  const [refNoOpts, setRefNoOpts] = useState<Opt[]>([]);
  const refNoIndex = useRef<Record<string, ReturnRefNoRow>>({});

  const refIsDirect = (() => {
    const rf = asStr(h.refFrom).toUpperCase();
    const rfLabel = (rfOpts.find(o => o.value.toUpperCase() === rf)?.label ?? '').toUpperCase();
    return rf === 'D' || rf === 'DIR' || rf === 'DIRECT' || rfLabel === 'DIRECT';
  })();
  // When a source invoice is picked, its customer / location / currency / salesman
  // drive the return header — lock those fields to keep the return in sync.
  const refLocked = !refIsDirect && h.refSysId != null;
  const [custDivnCodes, setCustDivnCodes] = useState<string[] | null>(null);
  const [eligibleCustCodes, setEligibleCustCodes] = useState<string[] | null>(null);
  const [custCurrCodes, setCustCurrCodes] = useState<string[] | null>(null);
  const [custSmCodes, setCustSmCodes] = useState<string[] | null>(null);
  const [creditInfo, setCreditInfo] = useState<{ limit: number; source: 'division' | 'company' | 'none' } | null>(null);

  const set = (patch: Partial<SrHeader>) => setH(prev => ({ ...prev, ...patch }));
  const { key: tabKey } = useTab();
  useEffect(() => { registerDirty('sales-return', 'Sales Return', tabKey); return () => clearDirty('sales-return', tabKey); }, [tabKey]);

  // Load an existing doc into the form.
  useEffect(() => {
    if (editId == null) return;
    let live = true;
    fetchSalesReturn(editId).then(({ header: hh, items: its, totTax: tt }) => {
      if (!live) return;
      setH({
        txnCode: hh.txnCode, date: hh.date?.slice(0, 10),
        refFrom: hh.refFrom, refTxnCode: hh.refTxnCode ?? '', refNo: hh.refNo ?? null, refSysId: hh.refSysId ?? null,
        custCode: hh.custCode, locnCode: hh.locnCode, delLocnCode: hh.delLocnCode ?? '',
        currCode: hh.currCode, divnCode: hh.divnCode ?? '',
        smCode: hh.smCode, exgeRate: hh.exgeRate ?? 1,
        remark: hh.remark ?? '', resCode: hh.resCode ?? '', custRef: hh.custRef ?? '',
      });
      setItems(its);
      setLoadedTax(tt ?? its.reduce((s, i: any) => s + Number(i?.tax ?? 0), 0));
      setSavedId(editId);
      setRecord({
        no: hh.no, aprStatus: hh.aprStatus, status: hh.status ?? undefined,
        printStatus: hh.printStatus, crUid: hh.crUid, crDt: hh.crDt,
        updUid: hh.updUid, updDt: hh.updDt,
      });
    }).catch(e => setErr((e as Error).message));
    return () => { live = false; };
  }, [editId]);

  // Divisions attached to the current txn (OM_TXN_DIVISION), falls back to FM_DIVISION.
  useEffect(() => {
    if (!code) { setTxnDivnOpts(null); return; }
    let live = true;
    const comp = getActiveCompCode() ?? undefined;
    fetchDivisionsForTxn(code, comp)
      .then(res => { if (live) setTxnDivnOpts(res.rows.map(d => ({ value: d.divnCode, label: `${d.divnCode} - ${d.divnName}` }))); })
      .catch(() => { if (live) setTxnDivnOpts(null); });
    return () => { live = false; };
  }, [code]);
  const divisionOpts = txnDivnOpts ?? opts.division ?? [];

  // Ref From options (OM_TXN_HARDLINK) — server-driven, same as SalesInvoice.
  useEffect(() => {
    if (!code) { setRfOpts([]); return; }
    let live = true;
    fetchRefFrom(code)
      .then(rows => { if (live) setRfOpts(rows.map(r => ({ value: r.code, label: r.label }))); })
      .catch(() => { if (live) setRfOpts([]); });
    return () => { live = false; };
  }, [code]);

  // Ref No options: eligible posted invoices for the chosen Ref Code (per the
  // legacy Ref No query — filtered by comp, txn, INVH_STATUS > 0, and un-returned qty).
  useEffect(() => {
    if (!h.refTxnCode || refIsDirect) { setRefNoOpts([]); refNoIndex.current = {}; return; }
    let live = true;
    fetchReturnRefNos(h.refTxnCode, savedId)
      .then(rows => {
        if (!live) return;
        const idx: Record<string, ReturnRefNoRow> = {};
        rows.forEach(r => { idx[String(r.no)] = r; });
        refNoIndex.current = idx;
        setRefNoOpts(rows.map(r => ({
          value: String(r.no),
          label: `${r.no} - ${r.custCode}${r.custName ? ' (' + r.custName + ')' : ''}`,
        })));
      })
      .catch(() => { if (live) { setRefNoOpts([]); refNoIndex.current = {}; } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.refTxnCode, refIsDirect, savedId]);

  // Rehydrate refSysId when loading an existing return that has refNo but no
  // refSysId (older rows / imported data). Uses the refNoIndex once ref-nos loads.
  useEffect(() => {
    if (h.refSysId != null || h.refNo == null) return;
    const row = refNoIndex.current[String(h.refNo)];
    if (row) set({ refSysId: row.sysId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refNoOpts, h.refNo, h.refSysId]);

  // Applying a Ref No populates header fields from the picked invoice.
  const applyRefNo = (val: string) => {
    const row = refNoIndex.current[val];
    if (!row) { set({ refNo: null, refSysId: null }); return; }
    set({
      refNo: row.no, refSysId: row.sysId,
      divnCode: row.divnCode || h.divnCode,
      custCode: row.custCode || h.custCode,
      locnCode: row.locnCode || h.locnCode,
      currCode: row.currCode || h.currCode,
      smCode: row.smCode || h.smCode,
    });
  };

  // Ref Code options for a return: previous txn codes (OM_TXN_LINK ⋈ OM_TXN)
  // for CSRH_TXN_CODE. Cleared when Ref From is Direct.
  useEffect(() => {
    if (!code || refIsDirect) { setRefCodeOpts([]); return; }
    let live = true;
    fetchReturnRefCodes(code)
      .then(rows => { if (live) setRefCodeOpts(rows.map(r => ({ value: r.code, label: r.label }))); })
      .catch(() => { if (live) setRefCodeOpts([]); });
    return () => { live = false; };
  }, [code, refIsDirect]);

  // Customer's attached divisions.
  useEffect(() => {
    if (!h.custCode) { setCustDivnCodes(null); return; }
    let live = true;
    fetchCustomerDivisions(h.custCode)
      .then(r => { if (live) setCustDivnCodes(r.map(x => x.divnCode)); })
      .catch(() => { if (live) setCustDivnCodes([]); });
    return () => { live = false; };
  }, [h.custCode]);

  // Auto-pick when a dropdown has exactly one option.
  useEffect(() => {
    if (savedId != null) return;
    if (!h.divnCode && divisionOpts.length === 1) set({ divnCode: divisionOpts[0].value });
  }, [divisionOpts, h.divnCode, savedId]);
  useEffect(() => {
    if (savedId != null) return;
    const custs = eligibleCustCodes == null ? (opts.customer ?? []) : (opts.customer ?? []).filter(o => eligibleCustCodes.includes(o.value));
    if (!h.custCode && custs.length === 1) onCustomer(custs[0].value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.customer, eligibleCustCodes, h.custCode, savedId]);
  useEffect(() => {
    if (savedId != null) return;
    if (!h.locnCode && (opts.location?.length ?? 0) === 1) set({ locnCode: opts.location![0].value });
  }, [opts.location, h.locnCode, savedId]);
  useEffect(() => {
    if (!h.resCode && (opts.reason?.length ?? 0) === 1) set({ resCode: opts.reason![0].value });
  }, [opts.reason, h.resCode]);

  // Customer's attached currencies via FM_SUB_CURR (sub-account mirrors cust code).
  useEffect(() => {
    if (!h.custCode) { setCustCurrCodes(null); return; }
    let live = true;
    const cr = custRows.find(x => asStr(x.custCode) === h.custCode);
    const sub = asStr(cr?.custSubAcntCode) || h.custCode;
    listMaster('custsubcurr', true).then(rows => {
      if (!live) return;
      const codes = Array.from(new Set(
        rows.filter(r => asStr(r.scurrSubAcntCode) === sub)
            .map(r => asStr(r.scurrCurrCode)).filter(Boolean)
      ));
      setCustCurrCodes(codes);
      if (codes.length === 1) set({ currCode: codes[0] });
      else if (h.currCode && codes.length > 0 && !codes.includes(h.currCode)) set({ currCode: '' });
    }).catch(() => { if (live) setCustCurrCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode, custRows]);

  // Customer's attached salesmen via OM_CUST_COMP_DIVN (scoped to division).
  useEffect(() => {
    const comp = getActiveCompCode();
    if (!h.custCode || !comp) { setCustSmCodes(null); return; }
    let live = true;
    fetchCustomerCompanyDivisions(h.custCode, comp).then(rows => {
      if (!live) return;
      const scoped = h.divnCode ? rows.filter(r => r.divnCode === h.divnCode) : rows;
      const codes = Array.from(new Set(scoped.map(r => asStr(r.smCode)).filter(Boolean)));
      setCustSmCodes(codes);
      if (codes.length === 1) set({ smCode: codes[0] });
      else if (h.smCode && codes.length > 0 && !codes.includes(h.smCode)) set({ smCode: '' });
    }).catch(() => { if (live) setCustSmCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode, h.divnCode]);

  // Eligible customers for the division.
  const reloadEligible = useCallback(async (divn: string): Promise<string[]> => {
    if (!divn) { setEligibleCustCodes(null); return []; }
    const comp = getActiveCompCode() ?? undefined;
    try {
      const r = await fetchEligibleCustomers(divn, comp);
      const codes = r.map(x => x.custCode);
      setEligibleCustCodes(codes);
      return codes;
    } catch { setEligibleCustCodes([]); return []; }
  }, []);
  useEffect(() => {
    if (!h.divnCode) { setEligibleCustCodes(null); return; }
    let live = true;
    reloadEligible(h.divnCode).then(codes => {
      if (!live) return;
      if (h.custCode && !codes.includes(h.custCode)) set({ custCode: '' });
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.divnCode, reloadEligible]);

  // Item-pull modal state.
  const [pullOpen, setPullOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const runConfirm = async () => {
    if (savedId == null) return;
    setConfirming(true); setErr('');
    try {
      const r = await confirmSalesReturn(savedId);
      setRecord(p => ({ ...p, status: r.status ?? 2 }));
    } catch (e) { setErr((e as Error).message); }
    finally { setConfirming(false); }
  };

  const runPrint = async () => {
    if (savedId == null) return;
    setPrinting(true);
    try { await openSalesReturnPdf(savedId); setRecord(p => ({ ...p, printStatus: Math.min((p.printStatus ?? 0) + 1, 2) })); }
    catch (e) { setErr((e as Error).message); }
    finally { setPrinting(false); }
  };

  // Credit-limit panel — same endpoint as invoice.
  useEffect(() => {
    if (!h.custCode) { setCreditInfo(null); return; }
    let live = true;
    fetchCreditLimit(h.custCode, h.divnCode || undefined, code || undefined, h.date || undefined)
      .then(r => { if (live) setCreditInfo({ limit: r.creditLimit, source: r.source }); })
      .catch(() => { if (live) setCreditInfo(null); });
    return () => { live = false; };
  }, [h.custCode, h.divnCode, code, h.date]);

  // Auto-fill address fields on customer pick.
  const custRow = useMemo(() => custRows.find(r => asStr(r.custCode) === h.custCode), [custRows, h.custCode]);
  const onCustomer = (v: string) => {
    set({ custCode: v });
    const cr = custRows.find(x => asStr(x.custCode) === v);
    if (cr) {
      set({
        custRef: asStr(cr.custRef) || h.custRef,
        delLocnCode: h.delLocnCode || h.locnCode,
      });
    }
  };

  // LC factor for the summary panel.
  useEffect(() => {
    if (!code || !h.currCode) { setLcRate(null); return; }
    if (h.currCode === BASE_CURR) { setLcRate(1); return; }
    let live = true;
    fetchLcAmount(code, h.currCode, 1).then(r => { if (live) setLcRate(r.lcAmount); }).catch(() => { if (live) setLcRate(null); });
    return () => { live = false; };
  }, [code, h.currCode]);

  const docCurr = h.currCode || BASE_CURR;
  const sameCurr = docCurr === BASE_CURR;
  const rate = num(h.exgeRate) || 1;

  const gross = items.reduce((s, i) => s + num(i.qty) * num(i.rate), 0);
  const disc = items.reduce((s, i) => s + num(i.qty) * num(i.rate) * (num(i.discPerc) / 100), 0);
  // Line taxes are written by a DB trigger after items are saved, so we display
  // the value the server just handed back rather than recomputing on the client.
  const tax = loadedTax;
  const net = gross - disc + tax;

  const confirmed = record.status != null;

  // ── Validation, save flows ──
  function checkHeader(): boolean {
    const e: Record<string, string> = {};
    if (!h.divnCode) e.divnCode = 'Division is required';
    if (!h.custCode) e.custCode = 'Customer is required';
    if (!h.locnCode) e.locnCode = 'Location is required';
    if (!h.currCode) e.currCode = 'Currency is required';
    if (!h.smCode) e.smCode = 'Salesman is required';
    setFieldErr(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0];
      const el = document.querySelector(`[data-field="${first}"]`);
      if (el && 'scrollIntoView' in el) (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTab('Return Info');
      return false;
    }
    return true;
  }

  async function saveHeader() {
    if (!checkHeader()) return;
    setSaving(true); setErr('');
    try {
      const payload: SrHeader = { ...h, txnCode: code };
      if (savedId == null) {
        const r = await createSalesReturn(payload);
        setSavedId(r.sysId);
        setRecord(p => ({ ...p, no: r.no }));
        onIdChange?.(r.sysId);
        onSaved('Return saved.', { stay: true });
      } else {
        const r = await updateSalesReturn(savedId, payload);
        setRecord(p => ({ ...p, no: r.no }));
        onSaved('Return updated.', { stay: true });
      }
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  }

  async function saveItems(newItems: SrItem[]) {
    if (savedId == null) throw new Error('Save the header first.');
    const r = await saveSalesReturnItems(savedId, newItems);
    // Refetch so the trigger-inserted OT_CUST_SALE_RET_TAX rows land in the UI.
    let echoed: SrItem[] | undefined;
    try {
      const fresh = await fetchSalesReturn(savedId);
      setItems(fresh.items);
      setLoadedTax(fresh.totTax ?? fresh.items.reduce((s, i: any) => s + Number(i?.tax ?? 0), 0));
      echoed = fresh.items;
    } catch { setItems(newItems); }
    // No parent toast — the items modal shows its own inline + corner toast
    // (matches cash invoice / SO). Pull-flow callers still see the fresh
    // grid without an in-page banner.
    return echoed ? { ...r, items: echoed } : r;
  }

  function cancelEdits() { onBack(); }

  async function removeDoc() {
    if (savedId == null) return;
    if (!confirm('Delete this return?')) return;
    try { await deleteSalesReturn(savedId); onSaved('Return deleted.'); }
    catch (e) { setErr((e as Error).message); }
  }

  // ── Field-error helper (matches SalesInvoice) ──
  const errMsg = (name: string) => fieldErr[name]
    ? <p className="mt-0.5 text-[11px] text-red-600">{fieldErr[name]}</p>
    : null;

  const label = 'text-xs font-medium text-slate-500 mb-1 block';
  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10';
  const ro = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 text-slate-600 outline-none';

  return (
    <div className="flex flex-col h-full gap-4">
      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><ChevronLeft size={16} /></button>
            {editId != null || (savedId != null && record.no != null && record.no > 0) ? (
              <>
                <h1 className="text-sm font-semibold text-slate-800">Edit</h1>
                {record.no != null && record.no > 0 && (
                  <span className="ml-1 inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-[0.14em] text-[#2a54c0] shadow-sm ring-1 ring-[#c7d7fd]"
                    style={{ background: 'linear-gradient(135deg,#eef4ff,#e0e9ff 55%,#eee6ff)' }}>
                    {title}-{record.no}
                  </span>
                )}
              </>
            ) : (
              <h1 className="text-sm font-semibold text-slate-800">Add New {title} Details</h1>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* POSTED — CSRH_STATUS = 2. Stamp chip matching SalesInvoice. */}
            {savedId != null && record.no != null && record.no > 0 && record.status === 2 && (
              <span
                className="relative inline-flex items-center gap-2 pl-3 pr-4 py-1.5 text-[13px] font-extrabold uppercase tracking-[0.28em] text-emerald-800 select-none"
                style={{
                  background:
                    'repeating-linear-gradient(45deg, rgba(16,185,129,0.12) 0 6px, rgba(16,185,129,0.04) 6px 12px)',
                  border: '2px double #059669',
                  borderRadius: '2px',
                  boxShadow:
                    '0 0 0 2px #ecfdf5, 0 2px 6px rgba(5,150,105,0.25), inset 0 0 0 1px rgba(255,255,255,0.5)',
                  textShadow: '0 1px 0 rgba(255,255,255,0.6)',
                }}>
                <span
                  aria-hidden
                  className="flex items-center justify-center h-5 w-5 rounded-full bg-emerald-600 text-white shadow-sm"
                  style={{ boxShadow: '0 0 0 2px rgba(255,255,255,0.7)' }}>
                  <Check size={12} strokeWidth={4} />
                </span>
                Posted
              </span>
            )}
            {savedId != null && record.status !== 2 && (
              <button onClick={removeDoc}
                className="h-9 w-9 flex items-center justify-center rounded-full border border-slate-200 bg-white text-red-600 hover:border-red-400 hover:shadow-sm"
                title="Delete this return"><Trash2 size={15} /></button>
            )}
          </div>
        </div>

        {err && (
          <div className="mx-5 mt-3 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-sm text-red-700">{err}</div>
        )}

        {/* Tabs + body split, with side summary on lg+ */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-100 bg-slate-50/50">
              {TABS.map(t => {
                const isActive = tab === t;
                return (
                  <button key={t} onClick={() => setTab(t)}
                    className={`relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                      isActive ? 'text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                    }`}
                    style={isActive ? { background: 'linear-gradient(135deg,#6a96f7,#7c3aed)' } : undefined}>
                    {t}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-auto px-5 py-5">
              <fieldset disabled={confirmed} className="space-y-3">

                {tab === 'Return Info' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div><label className={label}>Date</label>
                      <PrettyDateInput className={field} value={asStr(h.date)} onChange={v => set({ date: v })} disabled={savedId != null} />
                    </div>
                    <div><label className={label}>Ref From</label>
                      <SearchableSelect value={asStr(h.refFrom)} onChange={v => set({ refFrom: v, refTxnCode: '', refNo: null, refSysId: null })}
                        options={rfOpts} placeholder="Select…" disabled={savedId != null} />
                    </div>
                    <div><label className={label}>Ref Code</label>
                      <SearchableSelect value={asStr(h.refTxnCode)}
                        onChange={v => set({ refTxnCode: v, refNo: null, refSysId: null })}
                        options={refCodeOpts} placeholder="Select…"
                        disabled={refIsDirect || savedId != null} />
                    </div>
                    <div><label className={label}>Ref No.</label>
                      {refIsDirect
                        ? <input type="text" className={ro} value="" readOnly />
                        : <SearchableSelect value={asStr(h.refNo)} onChange={applyRefNo}
                            options={refNoOpts}
                            placeholder={h.refTxnCode ? 'Select invoice…' : 'Pick Ref Code first'}
                            disabled={!h.refTxnCode || savedId != null}
                            emptyText="No invoices with un-returned qty" />}
                    </div>

                    <div data-field="divnCode"><label className={label}>Division *</label>
                      <SearchableSelect value={asStr(h.divnCode)}
                        onChange={v => { if (v !== h.divnCode) set({ divnCode: v, custCode: '', currCode: '', smCode: '' }); else set({ divnCode: v }); }}
                        options={divisionOpts} placeholder="Select…" disabled={savedId != null || refLocked} />
                      {errMsg('divnCode')}
                    </div>

                    <div data-field="custCode">
                      <label className={label}>Customer *</label>
                      <SearchableSelect value={asStr(h.custCode)} onChange={onCustomer}
                        options={eligibleCustCodes == null
                          ? (opts.customer ?? [])
                          : (opts.customer ?? []).filter(o => eligibleCustCodes.includes(o.value))}
                        placeholder={h.divnCode ? 'Select…' : 'Pick division first'}
                        disabled={!h.divnCode || savedId != null || refLocked}
                        emptyText={h.divnCode ? 'No customers attached to this division yet' : 'No options'} />
                      {errMsg('custCode')}
                    </div>

                    <div data-field="locnCode"><label className={label}>Location *</label>
                      <SearchableSelect value={asStr(h.locnCode)} onChange={v => set({ locnCode: v })}
                        options={opts.location ?? []} placeholder="Select…" disabled={savedId != null || refLocked} />
                      {errMsg('locnCode')}
                    </div>

                    <div data-field="currCode"><label className={label}>Currency *</label>
                      <SearchableSelect value={asStr(h.currCode)} onChange={v => {
                        set({ currCode: v });
                        if (!v) return;
                        if (v === BASE_CURR) { set({ exgeRate: 1 }); return; }
                        fetchExchangeRate(v).then(r => set({ exgeRate: r.rate })).catch(() => { /* keep manual */ });
                      }} options={custCurrCodes == null
                          ? (opts.currency ?? [])
                          : (opts.currency ?? []).filter(o => custCurrCodes.includes(o.value))}
                        placeholder={h.custCode ? 'Select…' : 'Pick customer first'}
                        disabled={savedId != null || refLocked}
                        emptyText={h.custCode ? 'No currencies attached to this customer yet' : 'No options'} />
                      {errMsg('currCode')}
                    </div>

                    <div><label className={label}>Exchange Rate</label>
                      <input type="number" className={ro} value={asStr(h.exgeRate)} readOnly />
                    </div>

                    <div data-field="smCode"><label className={label}>Salesman *</label>
                      <SearchableSelect value={asStr(h.smCode)} onChange={v => set({ smCode: v })}
                        options={custSmCodes == null
                          ? (opts.salesman ?? [])
                          : (opts.salesman ?? []).filter(o => custSmCodes.includes(o.value))}
                        placeholder={h.custCode ? 'Select…' : 'Pick customer first'}
                        disabled={savedId != null || refLocked}
                        emptyText={h.custCode ? 'No salesmen attached to this customer yet' : 'No options'} />
                      {errMsg('smCode')}
                    </div>

                    <div><label className={label}>Reason (Header)</label>
                      <SearchableSelect value={asStr(h.resCode)} onChange={v => set({ resCode: v })}
                        options={opts.reason ?? []} placeholder="Select…" />
                    </div>

                  </div>
                )}

                {tab === 'Customer Info' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-3"><label className={label}>Customer Name</label>
                      <input className={ro} value={asStr(custRow?.custName)} readOnly /></div>
                    <div><label className={label}>Phone</label>
                      <input className={ro} value={asStr(custRow?.custPhone)} readOnly /></div>
                    <div className="md:col-span-2"><label className={label}>Address</label>
                      <input className={ro} value={[custRow?.custInvAdd1, custRow?.custInvAdd2, custRow?.custInvAdd3].filter(Boolean).join(', ')} readOnly /></div>
                  </div>
                )}

                {tab === 'Record Info' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div><label className={label}>Approval Status</label>
                      <input className={ro} value={record.aprStatus === 'A' ? 'Approved' : 'Draft'} readOnly /></div>
                    <div><label className={label}>Doc Status</label>
                      <input className={ro} value={record.status == null ? 'Draft' : record.status === 2 ? 'Posted' : `#${record.status}`} readOnly /></div>
                    <div><label className={label}>Created By</label>
                      <input className={ro} value={record.crUid ?? '—'} readOnly /></div>
                    <div><label className={label}>Created On</label>
                      <input className={ro} value={asStr(record.crDt).slice(0, 10) || '—'} readOnly /></div>
                    <div><label className={label}>Updated By</label>
                      <input className={ro} value={record.updUid ?? '—'} readOnly /></div>
                    <div><label className={label}>Updated On</label>
                      <input className={ro} value={record.updDt ? asStr(record.updDt).slice(0, 10) : '—'} readOnly /></div>
                    <div className="md:col-span-3"><label className={label}>Remark</label>
                      <textarea className={field} rows={3} maxLength={200} value={asStr(h.remark)} onChange={e => set({ remark: e.target.value })} />
                    </div>
                  </div>
                )}

              </fieldset>
            </div>
          </div>

          {/* Side summary — per-currency totals + credit limit */}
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

            {h.custCode && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Credit Limit</p>
                {creditInfo == null
                  ? <p className="mt-1 text-sm text-slate-400 italic">Calculating…</p>
                  : <>
                      <p className="mt-1 text-lg font-semibold text-slate-800 tabular-nums">{money(creditInfo.limit)}</p>
                      {custRow && <p className="mt-0.5 text-xs text-slate-400 truncate">{asStr(custRow.custName)}</p>}
                    </>}
              </div>
            )}
          </aside>
        </div>

        {/* Footer actions — same colour language as SalesInvoice */}
        <div className="flex justify-end items-center gap-2.5 px-6 py-2">
          <button
            onClick={() => { if (savedId == null) saveHeader(); else if (checkHeader()) setShowItems(true); }}
            disabled={saving}
            className="mr-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-60"
            style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Package size={15} />}
            Items <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-white/20">{items.length}</span>
          </button>

          {!confirmed && !refIsDirect && (
            <button onClick={() => {
              if (h.refSysId == null) {
                if (h.refNo != null) {
                  const row = refNoIndex.current[String(h.refNo)];
                  if (row) { set({ refSysId: row.sysId }); setPullOpen(true); return; }
                }
                setErr('Pick a Ref No first (the source invoice).');
                return;
              }
              setPullOpen(true);
            }} disabled={saving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm disabled:opacity-60"
              title={savedId == null ? 'Save the header first — items will be attached after' : 'Pull lines from a posted invoice'}>
              <Link2 size={15} /> Item Pull
            </button>
          )}

          {!confirmed && (
            <button onClick={saveHeader} disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm text-white flex items-center gap-1.5 hover:brightness-95 disabled:opacity-60"
              style={{ background: '#22a355' }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {savedId == null ? 'Save' : 'Update'}
            </button>
          )}

          {savedId != null && (
            <button onClick={runConfirm} disabled={confirming || confirmed || items.length === 0}
              title={confirmed ? 'Already confirmed' : items.length === 0 ? 'Add items before confirming' : 'Confirm (posts stock)'}
              className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm text-white flex items-center gap-1.5 disabled:opacity-60"
              style={{ background: confirmed ? '#059669' : '#2a54c0' }}>
              {confirming ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {confirmed ? 'Confirmed' : 'Confirm'}
            </button>
          )}

          {savedId != null && (
            <button onClick={runPrint} disabled={printing}
              title={(record.printStatus ?? 0) > 0 ? 'Reprint (PDF)' : 'Print (PDF)'}
              className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
              style={{ background: '#dbeafe', color: '#1d4ed8' }}>
              {printing ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
              {(record.printStatus ?? 0) > 0 ? 'Printed' : 'Print'}
            </button>
          )}

          {savedId != null && !confirmed && (
            <button onClick={cancelEdits} disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
              style={{ background: '#fef3c7', color: '#b45309' }}>
              Cancel
            </button>
          )}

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
          initial={items}
          locn={asStr(h.locnCode)}
          reasonOpts={opts.reason ?? []}
          readOnly={confirmed}
          sysId={savedId}
          onClose={() => setShowItems(false)}
          onSave={async its => await saveItems(its)}
        />
      )}

      {pullOpen && h.refSysId != null && (
        <ItemPullModal
          invSysId={h.refSysId} invNo={h.refNo ?? 0}
          onClose={() => setPullOpen(false)}
          onApply={async (pulled) => {
            // Backend ValidateItems rejects any line without a reason. Header
            // reason feeds every pulled line, so it MUST be set before pull.
            if (!h.resCode) {
              throw new Error('Pick a header Reason first — every pulled line inherits it.');
            }
            const newLines: SrItem[] = pulled.map(p => ({
              itemCode: p.itemCode, uomCode: p.uomCode,
              qty: p.qty, qtyLs: p.qtyLs,
              rate: p.rate, discPerc: p.discPerc, discVal: p.discVal,
              desc: p.desc, resCode: h.resCode!, inviSysId: p.inviSysId,
            }));
            if (savedId == null) setItems([...items, ...newLines]);
            else await saveItems([...items, ...newLines]);
            setPullOpen(false);
          }}
        />
      )}
    </div>
  );
}

// ── Item Pull modal — Sales Invoice's design, adapted for returns. ──────
function ItemPullModal({ invSysId, invNo, onClose, onApply }:
  { invSysId: number; invNo: number; onClose: () => void;
    onApply: (rows: { itemCode: string; uomCode: string; qty: number; qtyLs: number | null; rate: number; discPerc: number | null; discVal: number | null; desc: string; inviSysId: number }[]) => Promise<void> }) {
  type Src = { sysId: number; itemCode: string; uomCode: string; qty: number; qtyLs: number | null; rate: number; discPerc: number | null; discVal: number | null; fcVal: number | null; foc: boolean; taxVal: number | null; desc: string | null; remainingQty: number; invoicedQty: number };
  const [rows, setRows] = useState<{ src: Src; qty: number; picked: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    fetchReturnRefNoDetail(invSysId)
      .then(d => {
        if (!live) return;
        const eligible = d.items.filter(i => num(i.remainingQty) > 0);
        setRows(eligible.map(i => ({ src: i, qty: num(i.remainingQty), picked: false })));
      })
      .catch(e => { if (live) setErr((e as Error).message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [invSysId]);

  const allPicked = rows.length > 0 && rows.every(r => r.picked);
  const somePicked = rows.some(r => r.picked);
  const toggleAll = () => setRows(p => p.map(r => ({ ...r, picked: !allPicked })));
  const toggleOne = (i: number) => setRows(p => p.map((r, ix) => ix === i ? { ...r, picked: !r.picked } : r));
  const setQty = (i: number, q: number) => setRows(p => p.map((r, ix) => {
    if (ix !== i) return r;
    const max = num(r.src.remainingQty);
    return { ...r, qty: Math.max(0, Math.min(q, max)) };
  }));

  const apply = async () => {
    const picked = rows.filter(r => r.picked);
    if (!picked.length) { setErr('Select at least one item using the checkbox.'); return; }
    const noQty = picked.find(r => !(num(r.qty) > 0));
    if (noQty) { setErr(`Item ${noQty.src.itemCode}: enter a qty greater than 0.`); return; }
    const over = picked.find(r => num(r.qty) > num(r.src.remainingQty));
    if (over) { setErr(`Item ${over.src.itemCode}: qty exceeds remaining ${money(num(over.src.remainingQty))}.`); return; }
    setApplying(true); setErr('');
    try {
      // Prorate the invoice-line disc/tax to the requested return qty so the
      // grid preview and the DB trigger line up. Same pattern the invoice
      // pull uses to prorate its SO line's tax.
      //
      // qtyLs is deliberately 0 for pulled lines: the modal's "of N left"
      // remaining figure is base-unit (INVI_QTY_BU), and the trigger checks
      // CSRI_QTY_BU against that, so setting qtyLs > 0 would inflate qtyBu
      // via FN_GET_QTY_BU and trip ORA-20351 "Returning quantity exceeds…".
      await onApply(picked.map(r => {
        const ratio = num(r.src.qty) > 0 ? r.qty / num(r.src.qty) : 1;
        return {
          itemCode: r.src.itemCode, uomCode: r.src.uomCode,
          qty: num(r.qty), qtyLs: 0,
          rate: num(r.src.rate),
          discPerc: r.src.discPerc,
          discVal: r.src.discVal != null ? Math.round(num(r.src.discVal) * ratio * 1000) / 1000 : null,
          desc: asStr(r.src.desc),
          inviSysId: r.src.sysId,
        };
      }));
    } catch (e) { setErr((e as Error).message); }
    finally { setApplying(false); }
  };

  const pickedRows = rows.filter(r => r.picked);
  // Prorate line values against the source invoice line so the modal preview
  // matches what will actually be written for the requested return qty.
  const lineTaxOf = (r: { src: Src; qty: number }) =>
    num(r.src.qty) > 0 ? num(r.src.taxVal) * (r.qty / num(r.src.qty)) : 0;
  const lineNetOf = (r: { src: Src; qty: number }) =>
    num(r.src.qty) > 0 ? num(r.src.fcVal ?? r.src.qty * num(r.src.rate)) * (r.qty / num(r.src.qty))
                       : r.qty * num(r.src.rate);
  const pickedTotal = pickedRows.reduce((s, r) => s + lineNetOf(r), 0);
  const pickedTax = pickedRows.reduce((s, r) => s + lineTaxOf(r), 0);
  const roCell = 'w-full h-9 px-2.5 rounded-lg bg-transparent text-slate-600 text-[13px] cursor-default select-none';
  const qtyCell = 'w-full h-9 px-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2a54c0] focus:ring-2 focus:ring-[#2a54c0]/15 text-[13px] tabular-nums text-right font-medium text-slate-800 disabled:bg-slate-50 disabled:text-slate-300';

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4" onClick={() => !applying && onClose()}>
      <div className="w-full max-w-6xl max-h-[88vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col ring-1 ring-black/5" onClick={e => e.stopPropagation()}>
        {/* Header — gradient band */}
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #6a96f7 0%, #2a54c0 55%, #1e3a8a 100%)' }}>
          <div className="absolute inset-0 opacity-20 pointer-events-none"
            style={{ backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(255,255,255,.35) 0, transparent 40%), radial-gradient(circle at 90% 80%, rgba(255,255,255,.25) 0, transparent 45%)' }} />
          <div className="relative flex items-center justify-between px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center ring-1 ring-white/20">
                <Download size={18} className="text-white" />
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-widest text-white/70 font-semibold">Item Pull</div>
                <div className="text-white text-lg font-semibold leading-tight">Invoice #{invNo}</div>
              </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition"><X size={18} /></button>
          </div>
          <div className="relative px-6 pb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-white text-xs font-medium ring-1 ring-white/15">
              <Package size={12} /> {rows.length} available
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-white text-xs font-medium ring-1 ring-white/15">
              <Check size={12} /> {pickedRows.length} selected
            </span>
            {pickedRows.length > 0 && (
              <>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-white text-xs font-medium ring-1 ring-white/15">
                  Tax <span className="tabular-nums">{money(pickedTax)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#1e3a8a] text-xs font-semibold shadow-sm">
                  Total <span className="tabular-nums">{money(pickedTotal + pickedTax)}</span>
                </span>
              </>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button onClick={toggleAll} type="button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition backdrop-blur ring-1 ring-white/15">
                {allPicked ? 'Clear all' : 'Select all'}
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-auto bg-slate-50/40">
          {loading ? (
            <div className="p-16 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <div className="w-10 h-10 rounded-full bg-white shadow-sm ring-1 ring-slate-200 flex items-center justify-center">
                <Loader2 size={18} className="animate-spin text-[#2a54c0]" />
              </div>
              Loading invoice items…
            </div>
          ) : rows.length === 0 ? (
            <div className="p-16 flex flex-col items-center gap-2 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center">
                <Package size={20} className="text-slate-400" />
              </div>
              <div className="text-sm font-medium text-slate-600">Nothing left to pull</div>
              <div className="text-xs text-slate-400">Every line on this invoice has already been fully returned.</div>
            </div>
          ) : (
            <div className="p-4">
              <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-hidden">
                <table className="w-full text-[13px]">
                  <thead className="bg-gradient-to-b from-slate-50 to-slate-100/60 text-[11px] uppercase tracking-widest text-slate-500 sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 text-center w-12">
                        <input type="checkbox" checked={allPicked}
                          ref={el => { if (el) el.indeterminate = !allPicked && somePicked; }}
                          onChange={toggleAll}
                          className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0] cursor-pointer" />
                      </th>
                      <th className="px-2 py-3 text-left w-10 font-semibold">#</th>
                      <th className="px-3 py-3 text-left w-36 font-semibold">Item</th>
                      <th className="px-3 py-3 text-left min-w-[18rem] font-semibold">Description</th>
                      <th className="px-3 py-3 text-left w-20 font-semibold">UOM</th>
                      <th className="px-3 py-3 text-right w-28 font-semibold">Qty</th>
                      <th className="px-3 py-3 text-right w-28 font-semibold">Rate</th>
                      <th className="px-3 py-3 text-center w-14 font-semibold">FOC</th>
                      <th className="px-3 py-3 text-right w-20 font-semibold">Disc %</th>
                      <th className="px-3 py-3 text-right w-24 font-semibold">Tax Val</th>
                      <th className="px-3 py-3 text-right w-28 font-semibold">Line Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r, i) => {
                      const lineNet = lineNetOf(r);
                      const lineTax = lineTaxOf(r);
                      return (
                        <tr key={i} onClick={() => toggleOne(i)}
                          className={`cursor-pointer transition-colors ${r.picked ? 'bg-[#2a54c0]/5 hover:bg-[#2a54c0]/10' : 'hover:bg-slate-50'}`}>
                          <td className="px-4 py-2 text-center" onClick={e => e.stopPropagation()}>
                            <input type="checkbox" checked={r.picked} onChange={() => toggleOne(i)}
                              className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0] cursor-pointer" />
                          </td>
                          <td className="px-2 py-2 text-slate-400 tabular-nums">{i + 1}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[12px] font-semibold ${r.picked ? 'bg-[#2a54c0]/10 text-[#1e3a8a]' : 'bg-slate-100 text-slate-700'}`}>
                              {r.src.itemCode}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-700 truncate max-w-[24rem]" title={asStr(r.src.desc)}>{asStr(r.src.desc) || <span className="text-slate-300 italic">—</span>}</td>
                          <td className="px-3 py-2"><div className={roCell}>{r.src.uomCode}</div></td>
                          <td className="px-2 py-2" onClick={e => e.stopPropagation()}>
                            <input type="number" className={qtyCell} value={asStr(r.qty)}
                              disabled={!r.picked}
                              min={0} max={num(r.src.remainingQty)} step="any"
                              onChange={e => setQty(i, num(e.target.value))}
                              onFocus={e => e.currentTarget.select()}
                              onClick={e => (e.currentTarget as HTMLInputElement).select()}
                              title={`Remaining: ${money(num(r.src.remainingQty))} of ${money(num(r.src.invoicedQty))} invoiced`} />
                            <div className="mt-0.5 text-[10px] text-slate-400 text-right tabular-nums">
                              of {money(num(r.src.remainingQty))} left
                            </div>
                          </td>
                          <td className="px-3 py-2"><div className={`${roCell} text-right tabular-nums`}>{money(num(r.src.rate))}</div></td>
                          <td className="px-3 py-2 text-center">
                            {r.src.foc
                              ? <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">FOC</span>
                              : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-3 py-2"><div className={`${roCell} text-right tabular-nums`}>{num(r.src.discPerc) > 0 ? `${num(r.src.discPerc)}%` : <span className="text-slate-300">—</span>}</div></td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">{money(lineTax)}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-700">{money(lineNet + lineTax)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[11px] text-slate-400 px-1">
                Tip: click any row to toggle its selection. Only the Qty column can be edited — all other values come from the invoice.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-200 bg-white">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#2a54c0]/10 text-[#2a54c0] flex items-center justify-center text-xs font-bold tabular-nums">
                {pickedRows.length}
              </div>
              <div className="text-xs text-slate-500 leading-tight">
                <div className="font-semibold text-slate-700">{pickedRows.length} of {rows.length}</div>
                <div>item{pickedRows.length === 1 ? '' : 's'} selected</div>
              </div>
            </div>
            {err && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-medium ring-1 ring-red-100">
                <AlertTriangle size={13} /> {err}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} disabled={applying} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 transition">Cancel</button>
            <button onClick={apply} disabled={loading || !somePicked || applying}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition hover:brightness-110"
              style={{ background: GRADIENT }}>
              {applying ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />} Pull {pickedRows.length > 0 && <span className="ml-0.5">{pickedRows.length}</span>} item{pickedRows.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Items modal — grid + totals footer, styled like SalesInvoice's ──────
function ItemsModal({ title, initial, locn, reasonOpts, readOnly, sysId, onClose, onSave }:
  { title: string; initial: SrItem[]; locn: string; reasonOpts: Opt[]; readOnly: boolean;
    sysId: number; onClose: () => void;
    onSave: (rows: SrItem[]) => Promise<{ items?: SrItem[] } | void> }) {
  const keyCounter = useRef(0);
  const nextKey = () => `k${++keyCounter.current}`;
  const [rows, setRows] = useState<(SrItem & { _k: string; tax?: number })[]>(() =>
    (initial.length ? initial : [emptyLine()]).map(r => ({ ...r, tax: (r as any).tax ?? 0, _k: nextKey() })));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  function emptyLine(): SrItem { return { itemCode: '', uomCode: '', qty: 1, qtyLs: 0, rate: 0, discPerc: 0, discVal: 0, desc: '', resCode: '' }; }
  const addRow = () => setRows(rs => [...rs, { ...emptyLine(), _k: nextKey() }]);

  const lineDiscOf = (r: SrItem) => num(r.discVal) > 0
    ? num(r.discVal)
    : num(r.qty) * num(r.rate) * num(r.discPerc) / 100;
  const lineNetOf = (r: SrItem) => num(r.qty) * num(r.rate) - lineDiscOf(r);
  const total = rows.reduce((s, r) => s + lineNetOf(r), 0);

  // Debounced per-line live tax preview — mirrors SalesInvoice's tax-calc pipe.
  const taxTimers = useRef<Record<string, number>>({});
  function scheduleTaxCalc(key: string, line: SrItem) {
    if (readOnly) return;
    if (!line.itemCode || num(line.qty) <= 0 || num(line.rate) <= 0) {
      setRows(prev => prev.map(r => r._k === key ? { ...r, tax: 0 } : r));
      return;
    }
    // Translate a direct Disc Val into the equivalent percent so the server's
    // taxable net matches lineNet() when the user typed Disc Val.
    const g = num(line.qty) * num(line.rate);
    const effPerc = num(line.discVal) > 0 && g > 0
      ? (num(line.discVal) / g) * 100
      : num(line.discPerc);
    window.clearTimeout(taxTimers.current[key]);
    taxTimers.current[key] = window.setTimeout(async () => {
      try {
        const res = await salesReturnTaxCalc(sysId, {
          itemCode: asStr(line.itemCode), uomCode: asStr(line.uomCode),
          qty: num(line.qty), qtyLs: num(line.qtyLs),
          rate: num(line.rate), discPerc: effPerc,
        });
        setRows(prev => prev.map(r => r._k === key ? { ...r, tax: res.taxVal } : r));
      } catch { /* ignore preview failures */ }
    }, 350);
  }

  const upd = (ix: number, patch: Partial<SrItem>) =>
    setRows(prev => prev.map((r, i) => {
      if (i !== ix) return r;
      const merged = { ...r, ...patch };
      const taxRelevant = 'itemCode' in patch || 'qty' in patch || 'rate' in patch || 'discPerc' in patch || 'discVal' in patch;
      if (taxRelevant) scheduleTaxCalc(r._k, merged);
      return merged;
    }));

  async function save() {
    setSaving(true); setErr('');
    try {
      const good = rows.filter(r => r.itemCode && r.uomCode && num(r.qty) > 0);
      if (!good.length) throw new Error('Add at least one item.');
      if (good.some(r => !r.resCode)) throw new Error('Reason is required on every line.');
      const clean = good.map(({ _k: _drop, ...rest }) => rest);
      const r = await onSave(clean);
      // Rehydrate with the server echo when available so fresh sysIds land on
      // the grid — mirrors the cash invoice / SO modals.
      const echoed = (r && 'items' in r ? r.items : undefined) as SrItem[] | undefined;
      const next = echoed && echoed.length ? echoed : clean;
      setRows(next.map(row => ({ ...row, tax: (row as any).tax ?? 0, _k: nextKey() })));
      const n = next.length;
      setSavedMsg(`${n} item${n === 1 ? '' : 's'} saved — Total ${money(total)}`);
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={() => !saving && onClose()}>
      {savedMsg && (
        <div className="fixed bottom-6 right-6 z-[140] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-emerald-600 text-white text-sm max-w-md" onClick={e => e.stopPropagation()}>
          <Check size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{savedMsg}</span>
          <button onClick={() => setSavedMsg('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="w-full max-w-[80rem] h-[85vh] bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5 flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-800">{title} — Items</h2>
          <button onClick={onClose} disabled={saving}
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>

        {/* Toolbar — round action buttons */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
          <button onClick={() => addRow()} disabled={readOnly}
            title="Add item line"
            className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm disabled:opacity-40"><Plus size={16} /></button>
          <button disabled={!rows.length} title="Export to Excel"
            className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40"><Download size={15} /></button>
          <button title="Download import template"
            className="h-8 px-2.5 flex items-center gap-1 rounded-full border border-slate-200 bg-white text-slate-500 text-xs hover:border-slate-300 hover:shadow-sm"><FileText size={13} /> Template</button>
          <button title="Import from CSV"
            className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#7c3aed] hover:border-[#a855f7] hover:shadow-sm"><Upload size={15} /></button>
          <button disabled={!rows.length} title="Print items"
            className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:shadow-sm disabled:opacity-40"><Printer size={15} /></button>
          <span className="ml-1 text-xs text-slate-400">{rows.length} line{rows.length === 1 ? '' : 's'}</span>
          {savedMsg && <span className="text-xs text-emerald-600 flex items-center gap-1"><Check size={12} /> {savedMsg}</span>}
          {err && <span className="ml-2 text-xs text-red-600">{err}</span>}
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="text-left px-3 py-2 w-28">Item *</th>
                <th className="text-left px-3 py-2 w-56">Item Name</th>
                <th className="text-left px-3 py-2 w-24">UOM *</th>
                <th className="text-right px-3 py-2 w-24">Qty *</th>
                <th className="text-right px-3 py-2 w-20">Loose</th>
                <th className="text-right px-3 py-2 w-28">Rate</th>
                <th className="text-right px-3 py-2 w-24">Disc %</th>
                <th className="text-right px-3 py-2 w-28">Disc Val</th>
                <th className="text-left px-3 py-2 w-36">Reason *</th>
                {/* <th className="text-left px-3 py-2 min-w-[16rem]">Description</th> */}
                <th className="text-right px-3 py-2 w-28">Value</th>
                <th className="text-right px-3 py-2 w-24">Tax</th>
                <th className="text-right px-3 py-2 w-28">Total</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, ix) => {
                const val = lineNetOf(r);
                const tax = num((r as any).tax);
                return (
                  <tr key={r._k} className="hover:bg-slate-50/60">
                    <td className="px-3 py-1.5">
                      <ItemPicker value={r.itemCode} locn={locn}
                        onChange={code => upd(ix, { itemCode: code })}
                        onPick={hit => upd(ix, { itemCode: hit.itemCode, uomCode: hit.uomCode ?? r.uomCode, itemName: hit.itemName, desc: r.desc || hit.itemName })}
                        className="w-full px-2 py-1 text-sm rounded border border-slate-200 outline-none focus:border-[#6a96f7]" />
                    </td>
                    <td className="px-3 py-1.5 text-slate-700 truncate" title={asStr(r.itemName) || asStr(r.desc)}>
                      {asStr(r.itemName) || asStr(r.desc)}
                    </td>
                    <td className="px-3 py-1.5">
                      <ItemUomPicker itemCode={asStr(r.itemCode)} value={asStr(r.uomCode)}
                        className="w-full px-2 py-1 text-sm rounded border border-slate-200 outline-none focus:border-[#6a96f7]"
                        onChange={u => upd(ix, { uomCode: u })} disabled={readOnly} />
                    </td>
                    <td className="px-3 py-1.5">
                      <input type="number" className="w-full px-2 py-1 text-sm text-right rounded border border-slate-200 outline-none focus:border-[#6a96f7] tabular-nums"
                        value={asStr(r.qty)} onChange={e => upd(ix, { qty: num(e.target.value) })} readOnly={readOnly} />
                    </td>
                    <td className="px-3 py-1.5">
                      <input type="number" className="w-full px-2 py-1 text-sm text-right rounded border border-slate-200 outline-none focus:border-[#6a96f7] tabular-nums"
                        value={asStr(r.qtyLs)} onChange={e => upd(ix, { qtyLs: num(e.target.value) })} readOnly={readOnly} />
                    </td>
                    <td className="px-3 py-1.5">
                      <input type="number" className="w-full px-2 py-1 text-sm text-right rounded border border-slate-200 outline-none focus:border-[#6a96f7] tabular-nums"
                        value={asStr(r.rate)} onChange={e => upd(ix, { rate: num(e.target.value) })} readOnly={readOnly} />
                    </td>
                    <td className="px-3 py-1.5">
                      <input type="number" className="w-full px-2 py-1 text-sm text-right rounded border border-slate-200 outline-none focus:border-[#6a96f7] tabular-nums"
                        value={asStr(r.discPerc)} onChange={e => upd(ix, { discPerc: num(e.target.value), discVal: 0 })} readOnly={readOnly} />
                    </td>
                    <td className="px-3 py-1.5">
                      <input type="number" className="w-full px-2 py-1 text-sm text-right rounded border border-slate-200 outline-none focus:border-[#6a96f7] tabular-nums"
                        value={asStr(lineDiscOf(r))} onChange={e => upd(ix, { discVal: num(e.target.value), discPerc: 0 })} readOnly={readOnly} />
                    </td>
                    <td className="px-3 py-1.5">
                      <SearchableSelect value={asStr(r.resCode)} onChange={v => upd(ix, { resCode: v })}
                        options={reasonOpts} placeholder="Select…" />
                    </td>
                    {/* <td className="px-3 py-1.5">
                      <input className="w-full px-2 py-1 text-sm rounded border border-slate-200 outline-none focus:border-[#6a96f7]"
                        value={asStr(r.desc)} onChange={e => upd(ix, { desc: e.target.value })} readOnly={readOnly} />
                    </td> */}
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-700">{money(val)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{money(tax)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums font-medium text-slate-800">{money(val + tax)}</td>
                    <td className="px-3 py-1.5 text-center">
                      {rows.length > 1 && !readOnly && (
                        <button onClick={() => setRows(rows.filter((_, i) => i !== ix))}
                          className="p-1 rounded hover:bg-red-50 text-red-600" title="Remove row">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-end px-6 py-3 border-t border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-500">Net Total:
              <span className="ml-2 text-base font-semibold text-slate-800 tabular-nums">{money(total)}</span>
            </span>
            <button onClick={onClose} disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
              Close
            </button>
            {!readOnly && (
              <button onClick={save} disabled={saving}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105"
                style={{ background: GRADIENT }}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save Items
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
