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
import { useLocation, useParams } from 'react-router-dom';
import { getUserId } from '../lib/auth';
import { readMenuLabel } from '../lib/menuLabels';
import {
  Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText, Package, AlertTriangle,
  Download, Upload, Printer, Search, Calendar, Keyboard,
} from 'lucide-react';
import {
  fetchInvoices, fetchInvoice, createInvoice, updateInvoice, saveInvoiceItems, fetchSubCurrency, fetchCustomerDivisions, fetchCustomerCompanyDivisions, fetchCreditLimit, fetchDivisionsForTxn, fetchEligibleCustomers, addCustomerCompanyDivision,
  fetchLocations, fetchRefFrom, fetchRefCodes, fetchRefNos, fetchRefNoDetail, calcInvoiceTax, openInvoicePdf, confirmInvoice, fetchLineTax,
  fetchLcAmount, fetchExchangeRate, updateCustCompDivnSalesman,
  type InvListRow, type InvItem, type InvHeader, type LineTaxRow, type RefSoItem,
} from '../lib/invoices';
import { listMaster, createMaster, type MasterRow } from '../lib/master';
import { getActiveCompCode, fetchCompParameter } from '../lib/companies';
import { useTxnCode } from '../lib/useTxnCode';
import { registerDirty, clearDirty } from '../lib/dirtyTracker';
import { useTab } from '../lib/tabContext';
import SearchableSelect from './SearchableSelect';
import ItemPicker from './ItemPicker';
import ItemUomPicker from './ItemUomPicker';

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

// Where an invoice references from (INVH_REF_FROM). Kept small; extend as needed.
const REF_FROM_OPTS = [
  { value: 'DIR', label: 'Direct' },
  { value: 'SO', label: 'Sales Order' },
  { value: 'DN', label: 'Delivery Note' },
  { value: 'QT', label: 'Quotation' },
];

type Opt = { value: string; label: string; hint?: string };
const toOpts = (rows: MasterRow[], v: string, l: string): Opt[] =>
  rows.map(r => {
    const code = asStr(r[v]);
    const name = asStr(r[l]);
    return { value: code, label: name ? `${code} - ${name}` : code };
  });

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
  const { pathname } = useLocation();
  const { code, setCode, options: codeOpts, name, needsPick } = useTxnCode('INV', routeCode);

  // Prefer the menu label the user actually clicked (ADM_MENU.MENU_SCR_NAME)
  // over the generic OM_TXN.TXN_NAME — otherwise the button under "Credit
  // Invoices [ESI]" reads "Sales Invoice" because ESI's TXN_NAME is generic in
  // the DB. The label comes from the synchronous cache MainLayout populates
  // when the menus load, so it's available on the very first render (no
  // flicker). Falls back to the tabs strip's localStorage entry (populated
  // after a first visit) if the cache hasn't been written yet.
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

  // OM_TXN.TXN_NAME is loaded async; until it arrives (and unless the menu label
  // supplies a better one), fall back to a neutral "Invoice (CODE)" placeholder
  // rather than a hard-coded map that drifts from the database.
  const title = menuLabel || name || (code ? `Invoice (${code})` : 'Sales Invoice');

  // Persist edit target in the URL (?edit=<id> or ?new=1) so a browser
  // refresh keeps the user on the same document instead of dropping back
  // to the list.
  const initialSearch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const initialEditId = (() => { const v = initialSearch.get('edit'); return v ? Number(v) : null; })();
  const initialIsNew = initialSearch.get('new') === '1';
  const [mode, setMode] = useState<'list' | 'form'>(initialEditId != null || initialIsNew ? 'form' : 'list');
  const [editId, setEditId] = useState<number | null>(initialEditId);
  const syncUrl = (next: { edit?: number | null; newForm?: boolean }) => {
    const u = new URL(window.location.href);
    u.searchParams.delete('edit');
    u.searchParams.delete('new');
    if (next.edit != null) u.searchParams.set('edit', String(next.edit));
    else if (next.newForm) u.searchParams.set('new', '1');
    window.history.replaceState({}, '', u.toString());
  };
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
        division: divn.map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnCode)} - ${asStr(d.divnName)}` })),
        currency: curr.map(c => ({ value: asStr(c.currCode), label: `${asStr(c.currCode)} - ${asStr(c.currName)}` })),
        salesman: toOpts(sm, 'smCode', 'smName'),
        term: toOpts(term, 'termCode', 'termName'),
        country: toOpts(cou, 'couCode', 'couName'),
        location: locn.map(l => ({ value: l.locnCode, label: l.locnName ? `${l.locnCode} - ${l.locnName}` : l.locnCode, hint: l.locnCode })),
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
  useEffect(() => {
    // Don't yank the user off the form on refresh — respect the URL state
    // (?edit=<id> or ?new=1) restored by useState initialisers above.
    const sp = new URLSearchParams(window.location.search);
    if (!sp.get('edit') && sp.get('new') !== '1') setMode('list');
    load();
  }, [load]);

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
    r.status === 2 ? 'Posted' : r.status === 1 ? 'Confirmed' : r.aprStatus === 'A' ? 'Approved' : 'Draft',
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
                  <tr key={r.sysId} onClick={() => { setEditId(r.sysId); setMode('form'); syncUrl({ edit: r.sysId }); }} className="hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-3 font-mono text-slate-700">{r.no || `#${r.sysId}`}</td>
                    <td className="px-4 py-3 text-slate-600">{asStr(r.date).slice(0, 10)}</td>
                    <td className="px-4 py-3 text-slate-700">{r.custName || r.custCode}</td>
                    <td className="px-4 py-3 text-slate-500 hidden md:table-cell">{r.divnCode}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{money(num(r.docTotal))}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-500 hidden md:table-cell">{money(num(r.totTax))}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">{money(num(r.totIncTax))}</td>
                    <td className="px-4 py-3 text-center">
                      {(() => {
                        // INVH_STATUS priority: 2 = Posted (sealed ribbon),
                        // 1 = Confirmed (blue pill with check), else Draft/Approved.
                        if (r.status === 2) {
                          // Minimal verified-tick: a single soft-mint circle
                          // with a light-green check. No label — the column
                          // header ("Status") gives the context and the
                          // icon-only mark keeps the row tidy.
                          return (
                            <span
                              className="inline-flex items-center justify-center h-5 w-5 rounded-full select-none"
                              title="INVH_STATUS = 2 · Posted"
                              aria-label="Posted"
                              style={{
                                background: 'linear-gradient(135deg,#ecfdf5 0%,#d1fae5 100%)',
                                border: '1px solid rgba(5,150,105,0.35)',
                                boxShadow: '0 1px 2px rgba(5,150,105,0.15)',
                                color: '#10b981',
                              }}>
                              <Check size={12} strokeWidth={3.5} />
                            </span>
                          );
                        }
                        if (r.status === 1) {
                          return (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-[#1d4ed8] bg-[#dbeafe] border border-[#93c5fd]"
                              title="INVH_STATUS = 1 · Confirmed">
                              <Check size={10} strokeWidth={3} /> Confirmed
                            </span>
                          );
                        }
                        return (
                          <span className={`px-2 py-0.5 rounded-full text-xs ${r.aprStatus === 'A' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-amber-50 text-amber-600 border border-amber-100'}`}>
                            {r.aprStatus === 'A' ? 'Approved' : 'Draft'}
                          </span>
                        );
                      })()}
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

// Date input that displays "dd-Mon-yyyy" (e.g. 01-Sep-2026) instead of the
// browser's native date format, while still using the native picker under the
// hood. Value in/out stays ISO 'yyyy-mm-dd' so parent state is unchanged.
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function formatPrettyDate(iso: string): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const mi = Number(m[2]) - 1;
  if (mi < 0 || mi > 11) return iso;
  return `${m[3]}-${MONTHS_SHORT[mi]}-${m[1]}`;
}
function PrettyDateInput({ value, onChange, className }:
  { value: string; onChange: (v: string) => void; className: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = ref.current;
    if (!el) return;
    // showPicker is the modern way; falls back to focus + click for older browsers.
    if (typeof el.showPicker === 'function') { try { el.showPicker(); return; } catch { /* fallthrough */ } }
    el.focus(); el.click();
  };
  return (
    <div className="relative">
      <input
        type="text"
        readOnly
        value={formatPrettyDate(value)}
        placeholder="dd-mmm-yyyy"
        onClick={openPicker}
        onFocus={openPicker}
        className={`${className} cursor-pointer`}
      />
      <input
        ref={ref}
        type="date"
        value={value}
        onChange={e => onChange(e.target.value)}
        tabIndex={-1}
        aria-hidden
        className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
      />
    </div>
  );
}

function InvoiceForm({ code, title, editId, opts, custRows, cityRows, areaRows, onBack, onSaved, onIdChange }:
  { code: string; title: string; editId: number | null;
    opts: Record<string, Opt[]>; custRows: MasterRow[]; cityRows: MasterRow[]; areaRows: MasterRow[];
    onBack: () => void; onSaved: (msg: string, opts?: { stay?: boolean }) => void;
    onIdChange?: (id: number) => void }) {
  const { key: tabKey } = useTab();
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
  // Item Pull modal: only enabled once a Ref No is picked (we know the source
  // SO sysId from refNoIndex). Independent of the main Items modal — pulling
  // just replaces the invoice's item grid; the user still opens Items to save.
  const [showItemPull, setShowItemPull] = useState(false);
  // Bumped on every successful pull so the modal remounts and refetches
  // `remainingQty` on next open — otherwise stale seed shows "wrong qty first
  // time, correct after close+reopen".
  const [pullNonce, setPullNonce] = useState(0);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});   // per-field "… is required"
  const [record, setRecord] = useState<{ no?: number; aprStatus?: string; status?: number; printStatus?: number | null; crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null }>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [refFromOpts, setRefFromOpts] = useState<Opt[]>([]);
  const [refCodeOpts, setRefCodeOpts] = useState<Opt[]>([]);
  // Ref No dropdown: pending Sales Orders for the selected Ref Code. Keyed by
  // the SO sysId so a pick can fetch the full SO for auto-populate.
  const [refNoOpts, setRefNoOpts] = useState<Opt[]>([]);
  const [refNoIndex, setRefNoIndex] = useState<Record<string, number>>({}); // "SO_NO" → sysId
  // Division codes attached to the selected customer (OM_CUST_COMP_DIVN). Null
  // until a customer is picked; empty array = customer has no attached divisions.
  const [custDivnCodes, setCustDivnCodes] = useState<string[] | null>(null);
  // Term codes the customer is entitled to (OM_CUST_PAYMENT_TERM). Null until
  // a customer is picked; empty array = customer has no configured terms
  // (drop the filter in that case so the full catalog remains usable).
  const [custTermCodes, setCustTermCodes] = useState<string[] | null>(null);
  // Currency codes attached to the customer via FM_SUB_CURR — the same set
  // shown on Customer → Currency. Null until fetched; empty = no currencies
  // configured (in which case we fall back to the full catalog).
  const [custCurrCodes, setCustCurrCodes] = useState<string[] | null>(null);
  // Salesmen this customer has on OM_CUST_COMP_DIVN for the active company
  // (and, when a division is picked, that division only). Null until fetched;
  // empty array = customer has no attachments (fall back to the full list).
  const [custSmCodes, setCustSmCodes] = useState<string[] | null>(null);
  // Effective credit limit from OM_CUST_COMP / OM_CUST_COMP_DIVN. null until fetched.
  const [creditInfo, setCreditInfo] = useState<{ limit: number; source: 'division' | 'company' | 'none' } | null>(null);

  // OM_COMP_PARAMETER PARA_CODE='CPMTH' is the company's current accounting month
  // as 'YYYYMM'. When today is past the end of that month (e.g. CPMTH=202608 but
  // it's September) a NEW invoice pre-fills its Date with the last day of the
  // CPMTH month instead of today, so the header lands inside the open period.
  // The picker itself is left unrestricted — the user asked for the auto-fill
  // only. Existing invoices keep their saved date; LPO / Delivery are untouched.
  useEffect(() => {
    if (editId != null) return;
    const comp = getActiveCompCode();
    if (!comp) return;
    let live = true;
    fetchCompParameter(comp, 'CPMTH')
      .then(({ value }) => {
        if (!live || !value) return;
        const raw = value.trim();
        if (!/^\d{6}$/.test(raw)) return;
        const y = Number(raw.slice(0, 4));
        const m = Number(raw.slice(4, 6));
        if (!y || m < 1 || m > 12) return;
        const now = new Date();
        const curY = now.getFullYear();
        const curM = now.getMonth() + 1;
        const afterCpmth = curY > y || (curY === y && curM > m);
        if (!afterCpmth) return;
        const lastDay = new Date(y, m, 0).getDate();               // day-0 of next month = last day of month
        const iso = `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${lastDay.toString().padStart(2, '0')}`;
        setH(prev => (prev.date && prev.date > iso ? { ...prev, date: iso } : prev));
      })
      .catch(() => { /* no CPMTH configured → skip */ });
    return () => { live = false; };
  }, [editId]);

  // Load the customer's attached divisions (OM_CUST_COMP_DIVN) whenever the
  // customer changes. If the currently selected division isn't in the list,
  // clear it so the field never shows a value the customer can't use.
  useEffect(() => {
    if (!h.custCode) { setCustDivnCodes(null); return; }
    let live = true;
    fetchCustomerDivisions(h.custCode)
      .then(rows => {
        if (!live) return;
        const codes = rows.map(r => r.divnCode);
        setCustDivnCodes(codes);
        if (h.divnCode && !codes.includes(h.divnCode)) set({ divnCode: '' });
      })
      .catch(() => { if (live) setCustDivnCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode]);

  // Load the customer's configured payment terms (OM_CUST_PAYMENT_TERM) so the
  // Term dropdown lists only those. Falls back to the full catalog if the
  // customer has none configured — a stricter empty-means-nothing rule would
  // block existing customers whose terms haven't been seeded yet.
  const reloadCustTerms = useCallback(async (custCode: string): Promise<string[]> => {
    if (!custCode) { setCustTermCodes(null); return []; }
    const rows = await listMaster('custpaymentterm', true);
    const codes = Array.from(new Set(
      rows.filter(r => asStr(r.cptCustCode) === custCode)
          .map(r => asStr(r.cptTermCode))
          .filter(Boolean),
    ));
    setCustTermCodes(codes);
    return codes;
  }, []);

  useEffect(() => {
    if (!h.custCode) { setCustTermCodes(null); return; }
    let live = true;
    reloadCustTerms(h.custCode)
      .then(codes => {
        if (!live) return;
        // Single-code pool always wins (avoids the split-tick issue where
        // clearing a stale value in one effect run left the auto-pick branch
        // to never fire because deps hadn't changed).
        if (codes.length === 1) set({ termCode: codes[0] });
        else if (h.termCode && codes.length > 0 && !codes.includes(h.termCode)) set({ termCode: '' });
      })
      .catch(() => { if (live) setCustTermCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode]);

  // Load the customer's attached currencies (FM_SUB_CURR). The customer's
  // sub-account mirrors the customer code by default — use custSubAcntCode
  // when set, else the customer code itself, matching the Customer master.
  const custSubAcnt = useCallback((custCode: string): string => {
    const cr = custRows.find(x => asStr(x.custCode) === custCode);
    return asStr(cr?.custSubAcntCode) || custCode;
  }, [custRows]);
  const reloadCustCurrs = useCallback(async (custCode: string): Promise<string[]> => {
    if (!custCode) { setCustCurrCodes(null); return []; }
    const sub = custSubAcnt(custCode);
    const rows = await listMaster('custsubcurr', true);
    const codes = Array.from(new Set(
      rows.filter(r => asStr(r.scurrSubAcntCode) === sub)
          .map(r => asStr(r.scurrCurrCode))
          .filter(Boolean),
    ));
    setCustCurrCodes(codes);
    return codes;
  }, [custSubAcnt]);

  useEffect(() => {
    if (!h.custCode) { setCustCurrCodes(null); return; }
    let live = true;
    reloadCustCurrs(h.custCode)
      .then(codes => {
        if (!live) return;
        // Same single-code-wins rule as Term / Salesman.
        if (codes.length === 1) set({ currCode: codes[0] });
        else if (h.currCode && codes.length > 0 && !codes.includes(h.currCode)) set({ currCode: '' });
      })
      .catch(() => { if (live) setCustCurrCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode]);

  const reloadCustSms = useCallback(async (custCode: string, divnCode: string): Promise<string[]> => {
    const comp = getActiveCompCode();
    if (!custCode || !comp) { setCustSmCodes(null); return []; }
    const rows = await fetchCustomerCompanyDivisions(custCode, comp);
    const scoped = divnCode ? rows.filter(r => r.divnCode === divnCode) : rows;
    const codes = Array.from(new Set(scoped.map(r => asStr(r.smCode)).filter(Boolean)));
    setCustSmCodes(codes);
    return codes;
  }, []);

  // Load salesmen the customer is attached to on OM_CUST_COMP_DIVN for the
  // active company (and the picked division, when one is chosen). Refires
  // whenever customer or division change.
  useEffect(() => {
    if (!h.custCode) { setCustSmCodes(null); return; }
    let live = true;
    reloadCustSms(h.custCode, h.divnCode)
      .then(codes => {
        if (!live) return;
        // Single-code pool always wins — this also handles the case where
        // the previous branch would have cleared a stale smCode and then
        // needed a second effect run to auto-pick.
        if (codes.length === 1) set({ smCode: codes[0] });
        else if (h.smCode && codes.length > 0 && !codes.includes(h.smCode)) set({ smCode: '' });
      })
      .catch(() => { if (live) setCustSmCodes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.custCode, h.divnCode]);

  // Live credit-limit lookup. Refires when the customer OR division changes so
  // the panel reflects the division-specific limit whenever one is chosen.
  useEffect(() => {
    if (!h.custCode) { setCreditInfo(null); return; }
    let live = true;
    fetchCreditLimit(h.custCode, h.divnCode || undefined, code || undefined, h.date || undefined)
      .then(r => { if (live) setCreditInfo({ limit: r.creditLimit, source: r.source }); })
      .catch(() => { if (live) setCreditInfo(null); });
    return () => { live = false; };
  }, [h.custCode, h.divnCode, code, h.date]);

  // Eligible customers for the selected division (OM_CUSTOMER ⋈ OM_CUST_COMP_DIVN
  // filtered by comp + div + pay-type='CR'). Null until a division is picked;
  // empty array = the division has no active customer attachments.
  const [eligibleCustCodes, setEligibleCustCodes] = useState<string[] | null>(null);
  const reloadEligible = useCallback(async (divnCode: string) => {
    if (!divnCode) { setEligibleCustCodes(null); return [] as string[]; }
    try {
      // Pass compCode explicitly so the fetch always matches the active company
      // even if the server's fallback disagrees (mismatch would make a just-
      // attached customer look like it wasn't attached).
      const comp = getActiveCompCode() ?? undefined;
      const rows = await fetchEligibleCustomers(divnCode, comp);
      const codes = rows.map(r => r.custCode);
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

  // Quick-attach modal state: attach an EXISTING customer to the (active company,
  // selected division) pair without leaving the invoice form. Fires the same
  // endpoint the Customer master's Company Credit Limits panel uses.
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachDraft, setAttachDraft] = useState<{ custCode: string; smCode: string; creditLimit: string }>({ custCode: '', smCode: '', creditLimit: '' });
  const [attachSaving, setAttachSaving] = useState(false);
  const [attachErr, setAttachErr] = useState('');
  const openAttach = () => { setAttachDraft({ custCode: '', smCode: '', creditLimit: '' }); setAttachErr(''); setAttachOpen(true); };
  const submitAttach = async () => {
    const comp = getActiveCompCode();
    if (!comp) { setAttachErr('No active company. Pick one from the header.'); return; }
    if (!attachDraft.custCode) { setAttachErr('Choose a customer.'); return; }
    if (!attachDraft.smCode) { setAttachErr('Choose a salesman.'); return; }
    setAttachSaving(true); setAttachErr('');
    try {
      const justAttached = attachDraft.custCode;
      await addCustomerCompanyDivision(justAttached, comp, {
        divnCode: h.divnCode, smCode: attachDraft.smCode,
        creditLimit: attachDraft.creditLimit === '' ? null : num(attachDraft.creditLimit),
        payType: 'CR',
      });
      const codes = await reloadEligible(h.divnCode);
      // Guarantee the just-attached customer is visible + selected, even if the
      // reload hasn't picked up the freshly-committed row yet (server cache /
      // read-after-write timing). Merging locally + selecting is safe: the next
      // real reload will normalise and the DB is already the source of truth.
      if (!codes.includes(justAttached)) {
        setEligibleCustCodes(prev => (prev ? [...prev, justAttached] : [justAttached]));
      }
      onCustomer(justAttached);
      setAttachOpen(false);
    } catch (e) { setAttachErr((e as Error).message); }
    finally { setAttachSaving(false); }
  };

  // ── Attach-a-term modal — seeds a row in OM_CUST_PAYMENT_TERM for the
  //    currently-picked customer so the Term dropdown lists it going forward. ──
  const [termAttachOpen, setTermAttachOpen] = useState(false);
  const [termAttachDraft, setTermAttachDraft] = useState('');
  const [termAttachSaving, setTermAttachSaving] = useState(false);
  const [termAttachErr, setTermAttachErr] = useState('');
  const openTermAttach = () => { setTermAttachDraft(''); setTermAttachErr(''); setTermAttachOpen(true); };
  const submitTermAttach = async () => {
    if (!h.custCode) { setTermAttachErr('Pick a customer first.'); return; }
    if (!termAttachDraft) { setTermAttachErr('Choose a term.'); return; }
    const comp = getActiveCompCode();
    if (!comp) { setTermAttachErr('No active company. Pick one from the header.'); return; }
    setTermAttachSaving(true); setTermAttachErr('');
    try {
      // Shape mirrors Customer master → Payment Details (savePayTerm in
      // CustomerCompanies.tsx): compCode required, division optional,
      // FrzFlag as a boolean the master's isYnFlag converts to 'N'/'Y'.
      await createMaster('custpaymentterm', {
        cptCustCode: h.custCode,
        cptCompCode: comp,
        cptDivnCode: h.divnCode || null,
        cptTermCode: termAttachDraft,
        cptFrzFlag: false,
      });
      const codes = await reloadCustTerms(h.custCode);
      if (!codes.includes(termAttachDraft)) setCustTermCodes(prev => (prev ? [...prev, termAttachDraft] : [termAttachDraft]));
      set({ termCode: termAttachDraft });
      setTermAttachOpen(false);
    } catch (e) { setTermAttachErr((e as Error).message); }
    finally { setTermAttachSaving(false); }
  };

  // ── Attach-a-currency modal — seeds FM_SUB_CURR for the customer's sub-account
  //    so the Currency dropdown lists it going forward. Mirrors the Customer
  //    master's Currency panel (CustomerCompanies.tsx addCurrency). ──
  const [currAttachOpen, setCurrAttachOpen] = useState(false);
  const [currAttachDraft, setCurrAttachDraft] = useState('');
  const [currAttachSaving, setCurrAttachSaving] = useState(false);
  const [currAttachErr, setCurrAttachErr] = useState('');
  const openCurrAttach = () => { setCurrAttachDraft(''); setCurrAttachErr(''); setCurrAttachOpen(true); };
  const submitCurrAttach = async () => {
    if (!h.custCode) { setCurrAttachErr('Pick a customer first.'); return; }
    if (!currAttachDraft) { setCurrAttachErr('Choose a currency.'); return; }
    setCurrAttachSaving(true); setCurrAttachErr('');
    try {
      // Same payload shape as CustomerCompanies.addCurrency — sub-account
      // mirrors CustCode when custSubAcntCode is blank; FrzFlag is a boolean
      // the master's isYnFlag converts to 'N'/'Y'.
      await createMaster('custsubcurr', {
        scurrSubAcntCode: custSubAcnt(h.custCode),
        scurrCurrCode: currAttachDraft,
        scurrFrzFlag: false,
      });
      const codes = await reloadCustCurrs(h.custCode);
      if (!codes.includes(currAttachDraft)) setCustCurrCodes(prev => (prev ? [...prev, currAttachDraft] : [currAttachDraft]));
      set({ currCode: currAttachDraft });
      // Match the Currency onChange behaviour so Exchange Rate refreshes.
      if (currAttachDraft === BASE_CURR) set({ exgeRate: 1 });
      else fetchExchangeRate(currAttachDraft).then(r => set({ exgeRate: r.rate })).catch(() => { /* keep manual */ });
      setCurrAttachOpen(false);
    } catch (e) { setCurrAttachErr((e as Error).message); }
    finally { setCurrAttachSaving(false); }
  };

  // ── Attach-a-salesman modal. OM_CUST_COMP_DIVN has ONE salesman per
  //    (comp, cust, divn), so "attach" here UPDATEs CCDO_SM_CODE for the
  //    current customer + division and (mirroring CustomerCompanies'
  //    attachSalesmanToDivision) seeds OM_SALESMAN_COMP / _DIVN so the
  //    salesman is in the org-wide pool for that (comp, divn). ──
  const [smAttachOpen, setSmAttachOpen] = useState(false);
  const [smAttachDraft, setSmAttachDraft] = useState('');
  const [smAttachSaving, setSmAttachSaving] = useState(false);
  const [smAttachErr, setSmAttachErr] = useState('');
  const openSmAttach = () => { setSmAttachDraft(''); setSmAttachErr(''); setSmAttachOpen(true); };
  const submitSmAttach = async () => {
    if (!h.divnCode) { setSmAttachErr('Pick a division first.'); return; }
    if (!smAttachDraft) { setSmAttachErr('Choose a salesman.'); return; }
    const comp = getActiveCompCode();
    if (!comp) { setSmAttachErr('No active company. Pick one from the header.'); return; }
    setSmAttachSaving(true); setSmAttachErr('');
    try {
      // OM_CUST_COMP_DIVN keeps one CCDO_SM_CODE per (comp, cust, divn), so
      // this is an UPDATE rather than an insert. The endpoint also seeds the
      // org-wide OM_SALESMAN_COMP / _DIVN rows (mirroring CustomerCompanies'
      // attachSalesmanToDivision) so the salesman is valid for the (comp, divn).
      await updateCustCompDivnSalesman(h.custCode, comp, h.divnCode, smAttachDraft);
      await reloadCustSms(h.custCode, h.divnCode);
      set({ smCode: smAttachDraft });
      setSmAttachOpen(false);
    } catch (e) { setSmAttachErr((e as Error).message); }
    finally { setSmAttachSaving(false); }
  };

  // Divisions for the txn: server first looks in OM_TXN_DIVISION for
  // (compCode, txnCode); if no rows there, falls back to FM_DIVISION for the
  // company. Null while loading; empty array means the txn has no divisions.
  const [txnDivnOpts, setTxnDivnOpts] = useState<Opt[] | null>(null);
  useEffect(() => {
    if (!code) return;
    let live = true;
    fetchDivisionsForTxn(code)
      .then(res => { if (live) setTxnDivnOpts(res.rows.map(r => ({ value: r.divnCode, label: `${r.divnCode} - ${r.divnName}` }))); })
      .catch(() => { if (live) setTxnDivnOpts([]); });
    return () => { live = false; };
  }, [code]);

  // Division options: start from the txn-scoped list (falls back to the master
  // list while it loads), then narrow to the customer's attached divisions when
  // one has been picked.
  const baseDivnOpts = txnDivnOpts ?? (opts.division ?? []);
  // Division is the first pick in the flow — leave the full list available so
  // the user can always change it. Customer-specific filtering happens on the
  // Customer dropdown (via `eligibleCustCodes`), not on Division.
  const divisionOpts: Opt[] = baseDivnOpts;

  // "Ref From" options come from OM_TXN_HARDLINK for this txn code.
  useEffect(() => {
    if (!code) return;
    let live = true;
    fetchRefFrom(code)
      .then(rows => {
        if (!live) return;
        const opts = rows.map(r => ({ value: r.code, label: r.label }));
        setRefFromOpts(opts);
        // Default Ref From to the Direct entry as soon as options land, so the
        // field shows "DIRECT" instead of blank when the seeded 'DIR' value
        // does not literally match a server-supplied code (e.g. 'DIRECT').
        setH(prev => {
          const cur = asStr(prev.refFrom).toUpperCase();
          const curMatches = opts.some(o => o.value.toUpperCase() === cur);
          if (curMatches && cur !== '') return prev;
          const direct = opts.find(o => o.value.toUpperCase() === 'DIRECT'
                                     || o.value.toUpperCase() === 'DIR'
                                     || o.label.toUpperCase() === 'DIRECT');
          if (!direct) return prev;
          return { ...prev, refFrom: direct.value, refTxnCode: '', refNo: null };
        });
      })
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

  // "Ref No" options: pending Sales Orders for the selected Ref Code. Loaded on
  // demand and cleared when Ref Code is empty. The value shown is the SO doc
  // number; the map remembers the sysId so we can fetch the full SO on pick.
  // On an edit of a saved invoice, the fetched list only contains SOs that
  // still have un-invoiced qty — so a fully-consumed reference (INVH_REF_NO)
  // would render as an empty select. To keep the saved value visible, we
  // prepend a synthetic option for it if the pending list doesn't include it.
  useEffect(() => {
    if (!h.refTxnCode) { setRefNoOpts([]); setRefNoIndex({}); return; }
    let live = true;
    fetchRefNos(h.refTxnCode)
      .then(rows => {
        if (!live) return;
        const idx: Record<string, number> = {};
        const opts: Opt[] = rows.map(r => {
          const key = asStr(r.no);
          idx[key] = r.sysId;
          return { value: key, label: `${r.no}` };
        });
        // Preserve the saved Ref No — if the referenced SO is no longer pending
        // (fully invoiced), it won't be in `rows`; keep it visible so the edit
        // screen doesn't render an empty select.
        const savedKey = asStr(h.refNo);
        if (savedKey && !opts.some(o => o.value === savedKey)) {
          opts.unshift({ value: savedKey, label: savedKey });
        }
        setRefNoOpts(opts);
        setRefNoIndex(idx);
      })
      .catch(() => {
        if (!live) return;
        // Network / permission failure — still show the saved value so the
        // user can see what the invoice is linked to.
        const savedKey = asStr(h.refNo);
        setRefNoOpts(savedKey ? [{ value: savedKey, label: savedKey }] : []);
        setRefNoIndex({});
      });
    return () => { live = false; };
  }, [h.refTxnCode, h.refNo]);

  // Ref No pick → fetch the SO (header + items) and copy every SO field onto the
  // invoice form. Only touches Ref-related fields plus the ones the SO carries;
  // any invoice-only field (dept, delLocnCode, invoice-specific address) is left
  // as the user has it. Item rows come from the SO with taxVal cleared — the
  // invoice's own tax pipeline (calcInvoiceTax) fills those in.
  const applyRefNo = async (noKey: string) => {
    const sysId = refNoIndex[noKey];
    if (sysId == null) { set({ refNo: noKey === '' ? null : num(noKey) }); return; }
    try {
      const { header: s, items: si } = await fetchRefNoDetail(sysId);
      set({
        refNo: Number(noKey) || null,
        custCode: s.custCode || h.custCode,
        custName: asStr(s.custName) || h.custName,
        custPhone: asStr(s.custPhone),
        custAdd1: asStr(s.custAdd1), custAdd2: asStr(s.custAdd2), custAdd3: asStr(s.custAdd3),
        custCouCode: asStr(s.custCouCode), custCitCode: asStr(s.custCitCode), custAreCode: asStr(s.custAreCode),
        delAdd1: asStr(s.delAdd1), delAdd2: asStr(s.delAdd2), delAdd3: asStr(s.delAdd3),
        locnCode: s.locnCode || h.locnCode,
        currCode: s.currCode || h.currCode,
        divnCode: s.divnCode || h.divnCode,
        smCode: s.smCode || h.smCode,
        termCode: s.termCode || h.termCode,
        exgeRate: num(s.exgeRate) || h.exgeRate,
        lpoNo: asStr(s.lpoNo),
        lpoDt: asStr(s.lpoDt).slice(0, 10) || h.lpoDt,
        delDt: asStr(s.delDt).slice(0, 10) || h.delDt,
        remark: asStr(s.remark),
      });
      // Items are NOT auto-pulled here — the user picks them explicitly with
      // the "Item Pull" button, which opens ItemPullModal against this SO. The
      // caller can still see how many lines the SO has via `si.length` if we
      // need to badge the button; for now we just enable it by presence of
      // refSoSysId (set below).
      void si;
    } catch (e) {
      setErr((e as Error).message);
      // Even on error, keep the picked number so the field reflects the choice.
      set({ refNo: Number(noKey) || null });
    }
  };

  // Load an existing invoice (header + items) into the form. Reused by edit-open
  // and by Cancel (discard unsaved edits).
  const loadInvoice = async (id: number) => {
    const { header, items } = await fetchInvoice(id);
    const { sysId, no, docTotal, totTax, totIncTax, aprStatus, status, printStatus, crUid, crDt, updUid, updDt, ...rest } = header;
    void sysId; void docTotal; void totTax; void totIncTax;
    // Server returns full ISO timestamps ("2025-01-15T00:00:00"); <input type="date">
    // needs "YYYY-MM-DD" or it renders empty. Trim every date-ish field before setting.
    setH({
      ...emptyHeader(), ...rest,
      txnCode: header.txnCode || code,
      date: asStr(header.date).slice(0, 10),
      lpoDt: asStr(rest.lpoDt).slice(0, 10),
      delDt: asStr(rest.delDt).slice(0, 10),
    });
    setRecord({ no, aprStatus, status, printStatus: printStatus ?? null, crUid, crDt: asStr(crDt), updUid, updDt: updDt ? asStr(updDt) : null });
    // Line Tax Val is the tax-function value stored on the line (OT_INVOICE_ITEM.
    // INVI_FC_TAX_VAL, written by BuildLinesAsync from TIDS_TAX_CALCULATE). The toggle
    // breakdown separately reads OT_INVOICE_TAX for its per-component rows.
    setItems(items.map(i => ({
      sysId: i.sysId,
      itemCode: i.itemCode, uomCode: i.uomCode, qty: i.qty, qtyLs: i.qtyLs ?? 0, rate: i.rate,
      foc: i.foc, desc: i.desc, discPerc: num(i.discPerc), discVal: num(i.discVal),
      taxCode: i.taxCode, taxPerc: num(i.taxPerc), taxVal: num(i.taxVal),
      // Preserve the SO source link so a subsequent re-save doesn't drop the
      // reference on lines that were originally pulled from an SO.
      soiSysId: (i as InvItem & { soiSysId?: number | null }).soiSysId ?? null,
    })));
  };

  // Edit: load the existing invoice header + items.
  useEffect(() => {
    if (editId == null) return;
    loadInvoice(editId).catch(e => setErr((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, code]);

  // Register the tab with the dirty tracker when a fresh invoice has been
  // typed into but not yet saved, or when the Items modal is open with
  // edits in flight. Company Switcher / closing the tab / sign-out consult
  // this to prompt before dropping the tab's state.
  useEffect(() => {
    const id = `invoice-form-${savedId ?? 'new'}`;
    const label = `${title}${record.no ? ` #${record.no}` : ' (new — not saved)'}`;
    const isDirty = (savedId == null && (!!h.custCode || items.length > 0)) || showItems;
    if (isDirty) registerDirty(id, label, tabKey);
    else clearDirty(id, tabKey);
    return () => clearDirty(id, tabKey);
  }, [savedId, title, record.no, h.custCode, items.length, showItems, tabKey]);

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
      .map(r => {
        const code = asStr(r.citCode);
        const name = asStr(r.citName);
        return { value: code, label: name ? `${code} - ${name}` : code };
      }) : [];
  const areaOptsFor = (cou: string, cit: string): Opt[] =>
    (cou && cit) ? areaRows.filter(r => asStr(r.areCouCode) === cou && asStr(r.areCitCode) === cit)
      .map(r => {
        const code = asStr(r.areCode);
        const name = asStr(r.areName);
        return { value: code, label: name ? `${code} - ${name}` : code };
      }) : [];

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
    // Currency: intentionally NOT auto-picked here — the reload effect on
    // custCurrCodes picks it only when the customer has exactly one attached
    // currency, so multi-currency customers get an explicit choice instead.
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
        onIdChange?.(r.sysId);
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

  // Print: save the latest header first (skipped when the doc is confirmed —
  // it is locked from edits), open the PDF, then reload so the button reflects
  // the bumped INVH_PRINT_STATUS.
  const updateThenPrint = async () => {
    if (savedId == null) return;
    setErr('');
    setSaving(true);
    try {
      if (!confirmed) {
        if (!checkHeader()) { setSaving(false); return; }
        await updateInvoice(savedId, { ...h, txnCode: code });
      }
      setSaving(false);
      await openInvoicePdf(savedId);
      try { await loadInvoice(savedId); } catch { /* ignore refresh errors */ }
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const saveItems = async (lines: InvItem[]) => {
    if (savedId == null) return undefined;
    const r = await saveInvoiceItems(savedId, lines);
    // Prefer the server-echoed grid (has fresh sys-ids + taxVal) over the outgoing
    // lines; fall back to the outgoing set if the server did not echo them.
    setItems(r.items ?? lines);
    // Keep the items window open after saving (the modal refreshes its own grid from
    // the server); just surface the totals and stay on the form.
    onSaved(`${title} ${record.no || `#${savedId}`} saved — ${money(r.totIncTax)} total.`, { stay: true });
    return r;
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
            {/* POSTED — INVH_STATUS = 2. Modern glass pill with a soft
                emerald glow: reads as a status mark without pretending to be
                a rubber-stamp. A tiny pulse dot signals "live" state. */}
            {savedId != null && record.no != null && record.no > 0 && record.status === 2 && (
              <span
                className="relative inline-flex items-center gap-2 pl-2.5 pr-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 select-none"
                style={{
                  background: 'linear-gradient(135deg,#ecfdf5 0%,#d1fae5 100%)',
                  border: '1px solid rgba(5,150,105,0.35)',
                  borderRadius: '9999px',
                  boxShadow:
                    '0 1px 2px rgba(5,150,105,0.15), 0 4px 12px rgba(5,150,105,0.10), inset 0 1px 0 rgba(255,255,255,0.6)',
                }}>
                <span aria-hidden className="relative flex items-center justify-center">
                  <span
                    className="absolute h-2 w-2 rounded-full bg-emerald-400"
                    style={{ animation: 'ping 1.6s cubic-bezier(0,0,0.2,1) infinite', opacity: 0.75 }}
                  />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Posted
              </span>
            )}
            {/* Net Amount pill — mirrors the POSTED chip: pill shape,
                gradient tint, soft glow. Slate palette so it reads as
                neutral info while sitting beside the emerald status chip. */}
            <div
              className="inline-flex items-center gap-2.5 pl-3 pr-4 py-1"
              style={{
                background: 'linear-gradient(135deg,#f8fafc 0%,#eef2f7 100%)',
                border: '1px solid rgba(100,116,139,0.25)',
                borderRadius: '9999px',
                boxShadow:
                  '0 1px 2px rgba(15,23,42,0.06), 0 4px 12px rgba(15,23,42,0.05), inset 0 1px 0 rgba(255,255,255,0.7)',
              }}>
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Net Amount</span>
              <span className="text-base font-bold text-slate-800 tabular-nums">{money(net)}</span>
            </div>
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
                    className={`relative flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                      isActive ? 'text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                    }`}
                    style={isActive ? { background: 'linear-gradient(135deg,#6a96f7,#2a54c0)' } : undefined}>
                    {t}
                    {hasErr && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 overflow-auto px-6 pt-6 pb-6 flex flex-col">
              <fieldset disabled={confirmed} style={{ display: 'contents' }}>
              {tab === 'Invoice Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div><label className={label}>Code</label><input className={ro} value={code} readOnly /></div>
                  <div><label className={label}>Date</label><PrettyDateInput className={field} value={asStr(h.date)} onChange={v => set({ date: v })} /></div>
                  {(() => {
                    const rfOpts = refFromOpts.length ? refFromOpts : REF_FROM_OPTS;
                    const rf = asStr(h.refFrom).toUpperCase();
                    const rfLabel = (rfOpts.find(o => o.value.toUpperCase() === rf)?.label ?? '').toUpperCase();
                    // "Direct" covers every common encoding: 'DIR'/'DIRECT' as value,
                    // or an option whose LABEL is Direct (server-supplied lists).
                    const refIsDirect = rf === 'DIR' || rf === 'DIRECT' || rfLabel === 'DIRECT';
                    return <>
                      <div><label className={label}>Ref From</label><SearchableSelect value={asStr(h.refFrom)} onChange={v => {
                        // Switching Ref From invalidates every field a previous
                        // Ref No auto-populated (customer / term / currency /
                        // salesman / addresses / LPO / delivery date / remark)
                        // and the item grid. Clear them so a stale value from
                        // the old reference can't be saved. Ref Code + Ref No
                        // are always cleared too.
                        if (v.toUpperCase() === asStr(h.refFrom).toUpperCase()) { set({ refFrom: v }); return; }
                        set({
                          refFrom: v, refTxnCode: '', refNo: null,
                          custCode: '', custName: '', custPhone: '',
                          custAdd1: '', custAdd2: '', custAdd3: '',
                          custCouCode: '', custCitCode: '', custAreCode: '',
                          delAdd1: '', delAdd2: '', delAdd3: '',
                          locnCode: '', currCode: '', divnCode: '',
                          smCode: '', termCode: '', exgeRate: 1,
                          lpoNo: '', lpoDt: today(), delDt: today(),
                          remark: '',
                        });
                        setItems([]);
                      }} options={rfOpts} placeholder="Enter Reference From" autoPickSingle disabled={savedId != null} /></div>
                      <div><label className={label}>Ref Code</label><SearchableSelect value={asStr(h.refTxnCode)} onChange={v => {
                        // Same reset rule as Ref From: switching Ref Code
                        // invalidates the previously-populated fields + items.
                        if (v.toUpperCase() === asStr(h.refTxnCode).toUpperCase()) { set({ refTxnCode: v }); return; }
                        set({
                          refTxnCode: v, refNo: null,
                          custCode: '', custName: '', custPhone: '',
                          custAdd1: '', custAdd2: '', custAdd3: '',
                          custCouCode: '', custCitCode: '', custAreCode: '',
                          delAdd1: '', delAdd2: '', delAdd3: '',
                          locnCode: '', currCode: '', divnCode: '',
                          smCode: '', termCode: '', exgeRate: 1,
                          lpoNo: '', lpoDt: today(), delDt: today(),
                          remark: '',
                        });
                        setItems([]);
                      }} options={refCodeOpts} placeholder="Select…" disabled={refIsDirect || savedId != null} /></div>
                      <div><label className={label}>Ref No.</label>
                        {refIsDirect
                          ? <input type="number" className={field} value={asStr(h.refNo)} disabled onChange={() => {}} />
                          : <SearchableSelect value={asStr(h.refNo)} onChange={v => applyRefNo(v)}
                              options={refNoOpts} placeholder={h.refTxnCode ? 'Select a document…' : 'Pick Ref Code first'}
                              disabled={!h.refTxnCode || savedId != null}
                              emptyText={h.refTxnCode ? 'No pending documents' : 'No options'} />}
                      </div>
                    </>;
                  })()}
                  <div data-field="divnCode"><label className={label}>Division *</label><SearchableSelect value={asStr(h.divnCode)} onChange={v => {
  // Switching Division invalidates every downstream pick — the eligible
  // customer set changes, and with it the customer's own term / currency /
  // salesman lists. Clear them so a stale selection can't be saved.
  if (v !== h.divnCode) set({ divnCode: v, custCode: '', termCode: '', currCode: '', smCode: '' });
  else set({ divnCode: v });
}} options={divisionOpts} placeholder="Select…" disabled={savedId != null} />{errMsg('divnCode')}</div>
                  <div data-field="custCode">
                    <label className={label}>Customer *</label>
                    <SearchableSelect value={asStr(h.custCode)} onChange={onCustomer}
                      options={eligibleCustCodes == null ? (opts.customer ?? []) : (opts.customer ?? []).filter(o => eligibleCustCodes.includes(o.value))}
                      placeholder={h.divnCode ? 'Select…' : 'Pick division first'} disabled={!h.divnCode || savedId != null}
                      emptyText={h.divnCode ? 'No customers attached to this division yet' : 'No options'}
                      emptyAction={h.divnCode ? { label: 'Attach a customer to this division', onClick: openAttach } : undefined} />
                    {errMsg('custCode')}
                  </div>
                  <div data-field="locnCode"><label className={label}>Location *</label><SearchableSelect
                    value={asStr(h.locnCode)}
                    onChange={v => set({ locnCode: v })}
                    options={opts.location ?? []}
                    placeholder="Select…"
                    // Once the header is saved, item stock (and lookups keyed on
                    // location) are all tied to this Location — changing it now
                    // would leave items pointing to stock at a different store.
                    disabled={savedId != null}
                  />{errMsg('locnCode')}</div>
                  <div data-field="termCode"><label className={label}>Term *</label><SearchableSelect value={asStr(h.termCode)} onChange={v => set({ termCode: v })} options={(() => {
  const all = opts.term ?? [];
  // Filter to the customer's configured terms (OM_CUST_PAYMENT_TERM).
  // `null` = still loading → show all so the field isn't blank. Empty array
  // = customer has no terms seeded → keep it empty so the "+ Attach a term"
  // action inside the dropdown is the obvious next step (same behaviour
  // regardless of which INV sub-menu / customer combination is open).
  if (!h.custCode || custTermCodes == null) return all;
  return all.filter(o => custTermCodes.includes(o.value));
})()} placeholder={h.custCode ? 'Select…' : 'Pick customer first'} disabled={!h.custCode || savedId != null}
  emptyText={h.custCode ? 'No terms attached to this customer yet' : 'No options'}
  emptyAction={h.custCode ? { label: 'Attach a term to this customer', onClick: openTermAttach } : undefined} />{errMsg('termCode')}</div>
                  <div data-field="currCode"><label className={label}>Currency *</label><SearchableSelect value={asStr(h.currCode)} onChange={v => {
  set({ currCode: v });
  // Auto-populate Exchange Rate from FM_EXCHANGE_RATE (today's active sell rate).
  // Base currency short-circuits to 1 without a round trip.
  if (!v) return;
  if (v === BASE_CURR) { set({ exgeRate: 1 }); return; }
  fetchExchangeRate(v).then(r => set({ exgeRate: r.rate })).catch(() => { /* keep manual value */ });
}} options={(() => {
  const all = opts.currency ?? [];
  // Same rule as Term: `null` = still loading → show all. Empty = customer
  // has none seeded → keep the list empty so "+ Attach a currency" is the
  // clear action instead of silently showing the full catalog.
  if (!h.custCode || custCurrCodes == null) return all;
  return all.filter(o => custCurrCodes.includes(o.value));
})()} placeholder={h.custCode ? 'Select…' : 'Pick customer first'} disabled={!h.custCode || savedId != null}
  emptyText={h.custCode ? 'No currencies attached to this customer yet' : 'No options'}
  emptyAction={h.custCode ? { label: 'Attach a currency to this customer', onClick: openCurrAttach } : undefined} />{errMsg('currCode')}</div>
                  <div><label className={label}>Exchange Rate</label><input type="number" className={field} value={asStr(h.exgeRate)} disabled readOnly /></div>
                  <div><label className={label}>LPO Date</label><PrettyDateInput className={field} value={asStr(h.lpoDt)} onChange={v => set({ lpoDt: v })} /></div>
                  <div><label className={label}>Delivery Date</label><PrettyDateInput className={field} value={asStr(h.delDt)} onChange={v => set({ delDt: v })} /></div>
                  {/* Merged from the former More Info tab. Department / Delivery
                      Location / Type are dropped from the UI — the backend has
                      sensible defaults (delLocnCode → locnCode, type → 'CR'). */}
                  <div data-field="smCode"><label className={label}>Salesman *</label><SearchableSelect value={asStr(h.smCode)} onChange={v => set({ smCode: v })} options={(() => {
  const all = opts.salesman ?? [];
  // Filter to the customer's default salesman (CCDO_SM_CODE on
  // OM_CUST_COMP_DIVN). Only one salesman per (comp, cust, divn) — the
  // "Attach" action in the dropdown UPDATEs that field to swap it.
  if (!h.custCode || custSmCodes == null || custSmCodes.length === 0) return all;
  return all.filter(o => custSmCodes.includes(o.value));
})()} placeholder={h.custCode ? 'Select…' : 'Pick customer first'} disabled={!h.custCode || savedId != null}
  emptyAction={h.custCode && h.divnCode && (custSmCodes == null || custSmCodes.length === 0)
    ? { label: 'Attach a salesman to this customer', onClick: openSmAttach } : undefined} />{errMsg('smCode')}</div>
                  <div><label className={label}>LPO No.</label><input className={field} value={asStr(h.lpoNo)} maxLength={20} onChange={e => set({ lpoNo: e.target.value })} /></div>
                </div>
              )}

              {tab === 'Customer Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2"><label className={label}>Customer Name</label><input className={ro} value={asStr(h.custName)} readOnly /></div>
                  <div><label className={label}>Phone</label><input className={field} value={asStr(h.custPhone)} maxLength={15} onChange={e => set({ custPhone: e.target.value })} /></div>
                  <div><label className={label}>Address 1</label><input className={field} value={asStr(h.custAdd1)} maxLength={30} onChange={e => set({ custAdd1: e.target.value })} /></div>
                  <div><label className={label}>Address 2</label><input className={field} value={asStr(h.custAdd2)} maxLength={30} onChange={e => set({ custAdd2: e.target.value })} /></div>
                  <div><label className={label}>Address 3</label><input className={field} value={asStr(h.custAdd3)} maxLength={30} onChange={e => set({ custAdd3: e.target.value })} /></div>
                  <div><label className={label}>Country</label><SearchableSelect value={asStr(h.custCouCode)} onChange={v => set({ custCouCode: v, custCitCode: '', custAreCode: '' })} options={opts.country ?? []} placeholder="Select…" disabled /></div>
                  <div><label className={label}>City</label><SearchableSelect value={asStr(h.custCitCode)} onChange={v => set({ custCitCode: v, custAreCode: '' })} options={cityOptsFor(asStr(h.custCouCode))} placeholder={h.custCouCode ? 'Select…' : 'Pick country first'} disabled /></div>
                  <div><label className={label}>Area</label><SearchableSelect value={asStr(h.custAreCode)} onChange={v => set({ custAreCode: v })} options={areaOptsFor(asStr(h.custCouCode), asStr(h.custCitCode))} placeholder={h.custCitCode ? 'Select…' : 'Pick city first'} disabled /></div>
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
                  <div className="md:col-span-3"><label className={label}>Remark</label><textarea className={field} rows={3} value={asStr(h.remark)} maxLength={200} onChange={e => set({ remark: e.target.value })} /></div>
                </div>
              )}
              </fieldset>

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

            {(() => {
              if (!h.custCode) return null;
              return (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Credit Limit</p>
                  {creditInfo == null ? (
                    <p className="mt-1 text-sm text-slate-400 italic">Calculating…</p>
                  ) : (
                    <>
                      <p className="mt-1 text-lg font-semibold text-slate-800 tabular-nums">
                        {money(creditInfo.limit)}
                      </p>
                      {custRow && <p className="mt-0.5 text-xs text-slate-400 truncate">{asStr(custRow.custName)}</p>}
                    </>
                  )}
                </div>
              );
            })()}
          </aside>
        </div>

        {/* Footer actions — coloured pill buttons */}
        <div className="flex justify-end items-center gap-2.5 px-6 py-2">
          {/* Items opener — sits on the left of the action bar, same row as Save. */}
          <button
            onClick={() => {
              if (savedId == null) saveHeader();
              else if (checkHeader()) setShowItems(true);
            }}
            disabled={saving}
            className="mr-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-60"
            style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Package size={15} />} Items <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-white/20">{items.length}</span>
          </button>
          {/* Item Pull — shown only when the Ref No points to a known SO. Pulls
              its items into the invoice's grid (user picks which lines + qty). */}
          {(() => {
            const soSysId = h.refNo != null ? refNoIndex[asStr(h.refNo)] ?? null : null;
            if (soSysId == null || confirmed) return null;
            return (
              <button
                onClick={() => setShowItemPull(true)}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-[#2a54c0] bg-white border border-[#2a54c0]/30 hover:bg-[#2a54c0]/5 shadow-sm disabled:opacity-60"
                title="Pull items from the referenced Sales Order">
                <Download size={15} /> Item Pull
              </button>
            );
          })()}

          {/* Update / Save (green) — hidden after confirm since the doc is locked */}
          {!confirmed && (
            <button onClick={saveHeader} disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm text-white flex items-center gap-1.5 shadow-sm hover:brightness-95 disabled:opacity-60"
              style={{ background: '#22a355' }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {savedId == null ? 'Save' : 'Update'}
            </button>
          )}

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

              {/* Print (blue) — reads "Printed" once INVH_PRINT_STATUS ≥ 1 */}
              <button onClick={updateThenPrint} disabled={saving}
                title={(record.printStatus ?? 0) > 0 ? 'Reprint (PDF)' : 'Print (PDF)'}
                className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
                style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                <Printer size={15} /> {(record.printStatus ?? 0) > 0 ? 'Printed' : 'Print'}
              </button>

              {/* Cancel — discard unsaved edits (yellow). Hidden once the
                  invoice is confirmed since the header is locked from edits
                  and there's nothing left to discard. */}
              {!confirmed && (
                <button onClick={cancelEdits} disabled={saving}
                  title="Discard unsaved changes"
                  className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
                  style={{ background: '#fef3c7', color: '#b45309' }}>
                  Cancel
                </button>
              )}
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
          readOnly={confirmed}
          onClose={() => setShowItems(false)}
          onSave={saveItems}
        />
      )}

      {showItemPull && h.refNo != null && refNoIndex[asStr(h.refNo)] != null && (
        <ItemPullModal
          key={pullNonce}
          soSysId={refNoIndex[asStr(h.refNo)]!}
          soNo={num(h.refNo)}
          onClose={() => setShowItemPull(false)}
          onApply={async pulled => {
            // Merge by soiSysId — if a line from this SO is already on the
            // invoice, ADD to its qty instead of appending a duplicate row
            // (backend SaveItems is full-replace; duplicate soiSysIds would
            // reinsert two INVI rows and trip the remaining-qty guard on the
            // next pull as "requested qty N exceeds remaining M"). Lines
            // without soiSysId (manually added) are appended as-is.
            const merged = [...items];
            for (const p of pulled) {
              const soi = p.soiSysId;
              const idx = soi != null ? merged.findIndex(x => x.soiSysId === soi) : -1;
              if (idx >= 0) merged[idx] = { ...merged[idx], qty: num(merged[idx].qty) + num(p.qty) };
              else merged.push(p);
            }
            setItems(merged);
            try {
              if (savedId != null) await saveItems(merged);
              setShowItemPull(false);
              // Force a fresh fetch of remainingQty next time the modal opens.
              setPullNonce(n => n + 1);
            } catch (e) {
              setErr((e as Error).message);
              // Roll back the client-side merge so the user can retry.
              setItems(items);
            }
          }}
        />
      )}

      {/* Quick-attach: wire an existing customer to the current (company, division)
          without leaving the invoice form. Uses the same endpoint the Customer
          master's Company Credit Limits panel calls, and ensures the parent
          OM_CUST_COMP row exists in the same call. */}
      {attachOpen && (() => {
        const activeComp = getActiveCompCode() ?? '';
        const divRow = (txnDivnOpts ?? []).find(d => d.value === h.divnCode);
        const divLabel = divRow?.label ?? h.divnCode;
        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
            onClick={() => !attachSaving && setAttachOpen(false)}>
            <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
              onClick={e => e.stopPropagation()}>
              {/* Gradient banner header */}
              <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
                <div className="flex items-start gap-4">
                  <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0">
                    <Package size={20} className="text-white" />
                  </div>
                  <div className="min-w-0 flex-1 text-white">
                    <h3 className="text-base font-semibold">Attach customer to division</h3>
                    <p className="text-[12px] text-white/80 mt-0.5">Creates the company + division link so the customer becomes eligible on this invoice.</p>
                  </div>
                  <button type="button" onClick={() => !attachSaving && setAttachOpen(false)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0">
                    <X size={16} />
                  </button>
                </div>
                {/* Context chips — always visible so the user is never guessing which company/division they're attaching to */}
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Company</span>
                    <span className="font-semibold">{activeComp || '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Division</span>
                    <span className="font-semibold">{divLabel || '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Pay type</span>
                    <span className="font-semibold">CR (Credit)</span>
                  </span>
                </div>
              </div>

              {/* Body */}
              <div className="px-6 py-5 space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Customer <span className="text-red-500">*</span></label>
                  <SearchableSelect value={attachDraft.custCode}
                    onChange={v => setAttachDraft(p => ({ ...p, custCode: v }))}
                    options={(opts.customer ?? []).filter(o => !(eligibleCustCodes ?? []).includes(o.value))}
                    placeholder="Search & pick a customer…"
                    emptyText="All customers already attached" />
                  <p className="mt-1 text-[11px] text-slate-400">Only customers not already attached to this division are shown.</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Salesman <span className="text-red-500">*</span></label>
                    <SearchableSelect value={attachDraft.smCode}
                      onChange={v => setAttachDraft(p => ({ ...p, smCode: v }))}
                      options={opts.salesman ?? []}
                      placeholder="Pick salesman…" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Credit Limit</label>
                    <input type="number" className={field} placeholder="0.00"
                      value={attachDraft.creditLimit}
                      onChange={e => setAttachDraft(p => ({ ...p, creditLimit: e.target.value }))} />
                    <p className="mt-1 text-[11px] text-slate-400">Leave blank for 0.</p>
                  </div>
                </div>

                {attachErr && (
                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                    <span className="flex-1">{attachErr}</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/60">
                <span />
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => !attachSaving && setAttachOpen(false)}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                    Cancel
                  </button>
                  <button type="button" onClick={submitAttach} disabled={attachSaving}
                    className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105"
                    style={{ background: GRADIENT }}>
                    {attachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Attach-a-term modal — inserts an OM_CUST_PAYMENT_TERM row for the
          current customer (scoped to active company + optional division), then
          reloads the term list and selects the new term. */}
      {termAttachOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => !termAttachSaving && setTermAttachOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
            onClick={e => e.stopPropagation()}>
            <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
              <div className="flex items-start gap-4">
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0">
                  <Package size={20} className="text-white" />
                </div>
                <div className="min-w-0 flex-1 text-white">
                  <h3 className="text-base font-semibold">Attach term to this customer</h3>
                </div>
                <button type="button" onClick={() => !termAttachSaving && setTermAttachOpen(false)}
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0">
                  <X size={16} />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Customer</span>
                  <span className="font-semibold">{h.custCode || '—'}</span>
                </span>
                {h.divnCode && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                    <span className="uppercase tracking-wider text-white/70">Division</span>
                    <span className="font-semibold">{h.divnCode}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Term <span className="text-red-500">*</span></label>
                <SearchableSelect value={termAttachDraft} onChange={setTermAttachDraft}
                  options={(opts.term ?? []).filter(o => !(custTermCodes ?? []).includes(o.value))}
                  placeholder="Search & pick a term…"
                  emptyText="All terms already attached" />
                <p className="mt-1 text-[11px] text-slate-400">Only terms not already attached to this customer are shown.</p>
              </div>
              {termAttachErr && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  <span className="flex-1">{termAttachErr}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
              <button type="button" onClick={() => !termAttachSaving && setTermAttachOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={submitTermAttach} disabled={termAttachSaving}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105"
                style={{ background: GRADIENT }}>
                {termAttachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Attach-a-currency modal — mirrors CustomerCompanies' Currency panel:
          inserts an FM_SUB_CURR row for the customer's sub-account, reloads
          the customer's allowed currencies, and selects the new one. */}
      {currAttachOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => !currAttachSaving && setCurrAttachOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
            onClick={e => e.stopPropagation()}>
            <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
              <div className="flex items-start gap-4">
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0">
                  <Package size={20} className="text-white" />
                </div>
                <div className="min-w-0 flex-1 text-white">
                  <h3 className="text-base font-semibold">Attach currency to this customer</h3>
                </div>
                <button type="button" onClick={() => !currAttachSaving && setCurrAttachOpen(false)}
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0">
                  <X size={16} />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Customer</span>
                  <span className="font-semibold">{h.custCode || '—'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Sub-Acnt</span>
                  <span className="font-semibold">{h.custCode ? custSubAcnt(h.custCode) : '—'}</span>
                </span>
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Currency <span className="text-red-500">*</span></label>
                <SearchableSelect value={currAttachDraft} onChange={setCurrAttachDraft}
                  options={(opts.currency ?? []).filter(o => !(custCurrCodes ?? []).includes(o.value))}
                  placeholder="Search & pick a currency…"
                  emptyText="All currencies already attached" />
                <p className="mt-1 text-[11px] text-slate-400">Only currencies not already attached to this customer are shown.</p>
              </div>
              {currAttachErr && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  <span className="flex-1">{currAttachErr}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
              <button type="button" onClick={() => !currAttachSaving && setCurrAttachOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={submitCurrAttach} disabled={currAttachSaving}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105"
                style={{ background: GRADIENT }}>
                {currAttachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Attach-a-salesman modal — reassigns CCDO_SM_CODE on OM_CUST_COMP_DIVN
          and seeds the org-wide salesman ↔ (comp, divn) pool, mirroring the
          Customer master's attachSalesmanToDivision. */}
      {smAttachOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
          onClick={() => !smAttachSaving && setSmAttachOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden ring-1 ring-black/5"
            onClick={e => e.stopPropagation()}>
            <div className="relative px-6 py-5" style={{ background: GRADIENT }}>
              <div className="flex items-start gap-4">
                <div className="h-11 w-11 rounded-xl flex items-center justify-center bg-white/20 backdrop-blur-sm ring-1 ring-white/30 shrink-0">
                  <Package size={20} className="text-white" />
                </div>
                <div className="min-w-0 flex-1 text-white">
                  <h3 className="text-base font-semibold">Attach salesman to this customer</h3>
                </div>
                <button type="button" onClick={() => !smAttachSaving && setSmAttachOpen(false)}
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/15 shrink-0">
                  <X size={16} />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Customer</span>
                  <span className="font-semibold">{h.custCode || '—'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/15 text-white ring-1 ring-white/25">
                  <span className="uppercase tracking-wider text-white/70">Division</span>
                  <span className="font-semibold">{h.divnCode || '—'}</span>
                </span>
              </div>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Salesman <span className="text-red-500">*</span></label>
                <SearchableSelect value={smAttachDraft} onChange={setSmAttachDraft}
                  options={(opts.salesman ?? []).filter(o => !(custSmCodes ?? []).includes(o.value))}
                  placeholder="Search & pick a salesman…"
                  emptyText="All salesmen already attached" />
                <p className="mt-1 text-[11px] text-slate-400">Reassigns the salesman on this customer's (company, division) row.</p>
              </div>
              {smAttachErr && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-red-700 text-xs">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  <span className="flex-1">{smAttachErr}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/60">
              <button type="button" onClick={() => !smAttachSaving && setSmAttachOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={submitSmAttach} disabled={smAttachSaving}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-60 flex items-center gap-2 hover:brightness-105"
                style={{ background: GRADIENT }}>
                {smAttachSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Attach
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Large modal collecting the item grid — the second step of adding an invoice,
// and the item editor when editing.
function ItemsModal({ title, sysId, initial, locn, readOnly = false, onClose, onSave }:
  { title: string; sysId: number; initial: InvItem[]; locn: string; readOnly?: boolean; onClose: () => void;
    onSave: (lines: InvItem[]) => Promise<{ items?: (InvItem & { sysId: number })[] } | undefined> }) {
  // While another tab is in front this modal is hidden with it — and its shortcuts are off.
  const { active: tabActive } = useTab();
  // Start with one blank line so the grid opens ready to type, rather than empty.
  const emptyLine = (): InvItem => ({ itemCode: '', uomCode: '', qty: 1, qtyLs: 0, rate: 0, foc: false, desc: '', discPerc: 0, discVal: 0, taxVal: 0 });

  // No localStorage draft — the server is the sole source of truth. A stale
  // draft was reappearing after rows were deleted directly in the DB. Any
  // legacy drafts left by earlier versions are cleared on mount below.
  const [items, setItems] = useState<InvItem[]>(() => initial.length ? initial : [emptyLine()]);
  useEffect(() => {
    try { localStorage.removeItem(`inv-items-draft:${sysId}`); } catch { /* ignore */ }
  }, [sysId]);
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
    qtyLs: num(it.qtyLs),
    rate: num(it.rate),
    discPerc: num(it.discPerc),
    discVal: num(it.discVal),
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
  // Disc Val entered directly by the user wins — Disc % stays at whatever they
  // typed (usually 0) and is NOT back-calculated from the value.
  const lineDisc = (it: InvItem) => num(it.discVal) > 0
    ? num(it.discVal)
    : lineGross(it) * num(it.discPerc) / 100;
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
    // The tax function takes a percentage — convert a direct Disc Val entry into
    // the equivalent percent so the taxable net still matches lineNet().
    const g = lineGross(it);
    const effPerc = num(it.discVal) > 0 && g > 0
      ? (num(it.discVal) / g) * 100
      : num(it.discPerc);
    try {
      const r = await calcInvoiceTax(sysId, {
        itemCode: it.itemCode, uomCode: it.uomCode,
        qty: num(it.qty), qtyLs: num(it.qtyLs),
        rate: num(it.rate), discPerc: effPerc,
      });
      // Guard against a stale response overwriting a later edit: only apply if the
      // line still has the same item/qty/rate/disc we sent.
      setItems(p => p.map((row, ix) => (ix === i
        && row.itemCode === it.itemCode && num(row.qty) === num(it.qty)
        && num(row.rate) === num(it.rate) && num(row.discPerc) === num(it.discPerc)
        && num(row.discVal) === num(it.discVal))
        ? { ...row, taxVal: r.taxVal } : row));
    } catch { /* leave the previous value on a transient error */ }
  };
  // Debounce the tax lookup so we don't fire on every keystroke.
  const taxTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const scheduleTax = (i: number, it: InvItem) => {
    clearTimeout(taxTimers.current[i]);
    taxTimers.current[i] = setTimeout(() => refreshTax(i, it), 350);
  };

  // On first open of the modal, seed the Tax Val column for any line that
  // came back from the server with taxVal = 0 (or missing). Common when the
  // invoice was saved with a client-supplied 0 before the tax pipeline was
  // wired up, or when OT_INVOICE_TAX rows exist but INVI_FC_TAX_VAL is stale.
  // Runs once per (sysId) — subsequent edits use scheduleTax through
  // setLineTaxed, so this doesn't fight live edits.
  const taxSeededFor = useRef<number | null>(null);
  useEffect(() => {
    if (taxSeededFor.current === sysId) return;
    taxSeededFor.current = sysId;
    items.forEach((it, i) => {
      if ((it.itemCode ?? '').trim() && num(it.qty) > 0 && num(it.taxVal) === 0) {
        scheduleTax(i, it);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sysId]);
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
      const r = await onSave(items);
      // Prefer the server-echoed grid from the SaveItems response — it has the
      // fresh sys-ids and taxVal we need for the tax toggle, and drops the extra
      // fetchInvoice round-trip the modal used to make on every save.
      const serverItems = r?.items ?? [];
      setItems(serverItems.length ? serverItems.map(i => ({
        sysId: i.sysId, itemCode: i.itemCode, uomCode: i.uomCode, qty: i.qty, qtyLs: i.qtyLs ?? 0, rate: i.rate,
        foc: i.foc, desc: i.desc, discPerc: num(i.discPerc), discVal: num(i.discVal),
        taxCode: i.taxCode, taxPerc: num(i.taxPerc), taxVal: num(i.taxVal),
      })) : [emptyLine()]);
      // Refresh the dirty-check baseline so closing right after Save is silent.
      savedSnap.current = JSON.stringify(serverItems);
      setSaving(false);
      const savedCount = serverItems.length;
      setSavedMsg(`${savedCount} item${savedCount === 1 ? '' : 's'} saved — Total ${money(totals.net + totals.tax)}`);
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  // (Removed) The old localStorage draft mirror caused stale item lines to
  // reappear after direct DB deletes. The server is the sole source of truth.

  // Global shortcut listener for the modal. Uses e.code (physical key) so it is
  // keyboard-layout independent, and lives on window so it fires from any cell or
  // button — not only when focus is inside the grid. Re-created on each items
  // change so the handlers always see the current lines.
  useEffect(() => {
    if (!tabActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (readOnly) return;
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
  }, [items, saving, tabActive]);   // eslint-disable-line react-hooks/exhaustive-deps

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
      <div className="w-full max-w-[80rem] h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-800">{title} — Items</h2>
          </div>
          <button onClick={requestClose} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
          {!readOnly && <button onClick={addLine} title="Add item line" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm"><Plus size={16} /></button>}
          <button onClick={exportCsv} disabled={!items.length} title="Export to Excel (CSV)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40"><Download size={15} /></button>
          {!readOnly && <button onClick={downloadTemplate} title="Download import template" className="h-8 px-2.5 flex items-center gap-1 rounded-full border border-slate-200 bg-white text-slate-500 text-xs hover:border-slate-300 hover:shadow-sm"><FileText size={13} /> Template</button>}
          {!readOnly && <button onClick={() => fileRef.current?.click()} title="Import from CSV (fill the template first)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#a855f7] hover:shadow-sm"><Upload size={15} /></button>}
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

        <div className={`flex-1 min-h-0 overflow-auto ${readOnly ? '[&_input]:pointer-events-none [&_input]:bg-slate-50 [&_input]:text-slate-500' : ''}`}>
          <table ref={gridRef} onKeyDown={onGridKey} className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-2 py-2 text-left w-10">#</th>
                <th className="px-2 py-2 text-left w-32">Item *</th>
                <th className="px-2 py-2 text-left min-w-[16rem]">Description</th>
                <th className="px-2 py-2 text-left w-24">UOM *</th>
                <th className="px-2 py-2 text-right w-24">Qty *</th>
                <th className="px-2 py-2 text-right w-20">Loose</th>
                <th className="px-2 py-2 text-right w-28">Rate</th>
                <th className="px-2 py-2 text-center w-12">FOC</th>
                <th className="px-2 py-2 text-right w-24">Disc %</th>
                <th className="px-2 py-2 text-right w-28">Disc Val</th>
                <th className="px-2 py-2 text-right w-28">Value</th>
                <th className="px-2 py-2 text-right w-24">Tax Val</th>
                <th className="px-2 py-2 text-right w-28">Total</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr><td colSpan={14} className="px-2 py-10 text-center text-sm text-slate-400">No lines — click the + to add one.</td></tr>
              ) : items.map((it, i) => (
                <Fragment key={i}>
                <tr className={taxOpen?.i === i ? 'bg-[#2a54c0]/5' : ''}>
                  <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                  <td className="px-2 py-1.5"><ItemPicker className={cell} value={it.itemCode} locn={locn} onChange={code => setLineTaxed(i, { itemCode: code })} onPick={h => {
                    // Switching to a DIFFERENT item: overwrite the auto-fillable
                    // fields (desc / uom / rate / discount) so the line reflects
                    // the newly picked item — previously desc & uom were kept
                    // from the prior item, and rate was left as manually typed.
                    // Re-picking the SAME item preserves any manual edits.
                    const isSwitch = it.itemCode !== h.itemCode;
                    if (isSwitch) setLineTaxed(i, {
                      itemCode: h.itemCode,
                      desc: h.itemName,
                      uomCode: h.uomCode ?? '',
                      rate: 0, discPerc: 0, taxVal: 0,
                    });
                    else setLineTaxed(i, {
                      itemCode: h.itemCode,
                      desc: it.desc?.trim() ? it.desc : h.itemName,
                      uomCode: h.uomCode?.trim() ? h.uomCode : it.uomCode,
                    });
                  }} placeholder="Item code" /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={100} onChange={e => setLine(i, { desc: e.target.value })} /></td>
                  <td className="px-2 py-1.5"><ItemUomPicker itemCode={it.itemCode} value={it.uomCode} className={cell} onChange={u => setLine(i, { uomCode: u })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLineTaxed(i, { qty: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qtyLs)} onChange={e => setLine(i, { qtyLs: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLineTaxed(i, { rate: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.discPerc)} onChange={e => setLineTaxed(i, { discPerc: num(e.target.value), discVal: 0 })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(lineDisc(it))} onChange={e => setLineTaxed(i, { discVal: num(e.target.value), discPerc: 0 })} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{money(lineNet(it))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {it.sysId != null
                      ? <button type="button" onClick={() => toggleTax(i, it)} title="Toggle tax breakdown"
                          className={`inline-flex items-center gap-1 font-medium tabular-nums ${taxOpen?.i === i ? 'text-[#e11d74]' : 'text-[#2a54c0] hover:text-[#e11d74]'}`}>
                          <ChevronLeft size={12} className={`transition-transform ${taxOpen?.i === i ? '-rotate-90' : 'rotate-0'}`} />
                          {money(lineTax(it))}
                        </button>
                      : <span className="text-slate-500">{money(lineTax(it))}</span>}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-medium text-slate-800">{money(lineNet(it) + lineTax(it))}</td>
                  <td className="px-2 py-1.5 text-center">{!readOnly && <button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button>}</td>
                </tr>
                {taxOpen?.i === i && (
                  <tr>
                    <td colSpan={14} className="p-0 border-b border-slate-100">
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
            {!readOnly && (
              <button onClick={save} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Items
              </button>
            )}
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

// ── Item Pull modal ────────────────────────────────────────────────────────
// Shown from the Sales Invoice header when a Ref No (SO) is selected. Lists
// every line on that SO with a checkbox and an editable qty. All other fields
// are read-only. Save returns the picked lines to the caller which sets them
// as the invoice's items.
function ItemPullModal({ soSysId, soNo, onClose, onApply }:
  { soSysId: number; soNo: number; onClose: () => void; onApply: (items: InvItem[]) => void }) {
  const [rows, setRows] = useState<{ src: RefSoItem; qty: number; picked: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    fetchRefNoDetail(soSysId)
      .then(d => {
        if (!live) return;
        // Backend excludes fully-pulled lines, but keep a client-side filter
        // as belt-and-braces in case the DB trigger hasn't run yet or the
        // response was served before the last save committed. Seed qty from
        // remainingQty (never from 0).
        const eligible = d.items.filter(i => num(i.remainingQty) > 0);
        setRows(eligible.map(i => ({ src: i, qty: num(i.remainingQty), picked: false })));
      })
      .catch(e => { if (live) setErr((e as Error).message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [soSysId]);

  const allPicked = rows.length > 0 && rows.every(r => r.picked);
  const somePicked = rows.some(r => r.picked);
  const toggleAll = () => setRows(p => p.map(r => ({ ...r, picked: !allPicked })));
  const toggleOne = (i: number) => setRows(p => p.map((r, ix) => ix === i ? { ...r, picked: !r.picked } : r));
  // Cap edit to the remaining pull-eligible qty. Negative or NaN clamps to 0.
  const setQty = (i: number, q: number) => setRows(p => p.map((r, ix) => {
    if (ix !== i) return r;
    const max = num(r.src.remainingQty);
    const clamped = Math.max(0, Math.min(q, max));
    return { ...r, qty: clamped };
  }));

  const apply = () => {
    // Filter to explicitly ticked rows only. Unpicked rows must NEVER reach
    // the invoice grid, even if their qty was pre-seeded from remainingQty.
    const picked = rows.filter(r => r.picked === true);
    if (picked.length === 0) { setErr('Select at least one item using the checkbox.'); return; }
    // Every picked row needs a positive qty. Zero or negative → user needs to
    // enter a qty before we can pull it.
    const noQty = picked.find(r => !(num(r.qty) > 0));
    if (noQty) {
      setErr(`Item ${noQty.src.itemCode}: enter a qty greater than 0.`);
      return;
    }
    // Belt-and-braces cap check (setQty already clamps to remainingQty).
    const over = picked.find(r => num(r.qty) > num(r.src.remainingQty));
    if (over) {
      setErr(`Item ${over.src.itemCode}: qty exceeds remaining ${money(num(over.src.remainingQty))}.`);
      return;
    }
    // Map SO lines → invoice InvItem shape. taxVal left undefined so the server
    // computes it via TIDS_TAX_CALCULATE on Save Items. `qty` uses `num(r.qty)`
    // (not `r.qty`) so the payload is always a plain number, never a string
    // an earlier onChange might have left behind.
    const payload: InvItem[] = picked.map(r => ({
      itemCode: r.src.itemCode,
      uomCode: r.src.uomCode,
      qty: num(r.qty),
      rate: num(r.src.rate),
      foc: !!r.src.foc,
      desc: asStr(r.src.desc),
      discPerc: num(r.src.discPerc),
      // Carry the source SO line id so the server can stamp INVI_SOI_SYS_ID.
      soiSysId: r.src.sysId,
    }));
    // Diagnostic log — keeps a record of exactly what left the modal so a
    // future "wrong qty saved" report can be compared against the network
    // panel and the server-side incoming payload.
    console.info('[Item Pull → invoice]', payload.map(x => ({
      itemCode: x.itemCode, qty: x.qty, soiSysId: x.soiSysId,
    })));
    onApply(payload);
  };

  const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pickedRows = rows.filter(r => r.picked);
  // Live line values scale linearly with qty; tax is prorated the same way so
  // the totals track edits in the modal without a second server round trip.
  const lineTaxOf = (r: { src: RefSoItem; qty: number }) =>
    num(r.src.qty) > 0 ? num(r.src.taxVal) * (r.qty / num(r.src.qty)) : 0;
  const lineNetOf = (r: { src: RefSoItem; qty: number }) => r.qty * num(r.src.rate);
  const pickedTotal = pickedRows.reduce((s, r) => s + lineNetOf(r), 0);
  const pickedTax = pickedRows.reduce((s, r) => s + lineTaxOf(r), 0);
  const roCell = 'w-full h-9 px-2.5 rounded-lg bg-transparent text-slate-600 text-[13px] cursor-default select-none';
  const qtyCell = 'w-full h-9 px-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[#2a54c0] focus:ring-2 focus:ring-[#2a54c0]/15 text-[13px] tabular-nums text-right font-medium text-slate-800 disabled:bg-slate-50 disabled:text-slate-300';

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-6xl max-h-[88vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col ring-1 ring-black/5" onClick={e => e.stopPropagation()}>
        {/* Header — gradient band with SO context and a strong title */}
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
                <div className="text-white text-lg font-semibold leading-tight">Sales Order #{soNo}</div>
              </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition"><X size={18} /></button>
          </div>
          {/* Metrics strip */}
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
              Loading SO items…
            </div>
          ) : rows.length === 0 ? (
            <div className="p-16 flex flex-col items-center gap-2 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center">
                <Package size={20} className="text-slate-400" />
              </div>
              <div className="text-sm font-medium text-slate-600">Nothing left to pull</div>
              <div className="text-xs text-slate-400">Every line on this Sales Order has already been fully invoiced.</div>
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
                      const lineVal = r.qty * num(r.src.rate);
                      return (
                        <tr key={i}
                          onClick={() => toggleOne(i)}
                          className={`cursor-pointer transition-colors ${r.picked
                            ? 'bg-[#2a54c0]/5 hover:bg-[#2a54c0]/10'
                            : 'hover:bg-slate-50'}`}>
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
                              // Select-all on focus AND click so any keystroke
                              // replaces the pre-seeded value instead of being
                              // appended to it. Prevents the "typed 1 but saved
                              // 21 → clamped back to 2" trap.
                              onFocus={e => e.currentTarget.select()}
                              onClick={e => (e.currentTarget as HTMLInputElement).select()}
                              title={`Remaining: ${money(num(r.src.remainingQty))} of ${money(num(r.src.orderedQty))} ordered`} />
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
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">{money(lineTaxOf(r))}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-700">{money(lineVal + lineTaxOf(r))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[11px] text-slate-400 px-1">
                Tip: click any row to toggle its selection. Only the Qty column can be edited — all other values come from the Sales Order.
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
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 transition">Cancel</button>
            <button onClick={apply} disabled={loading || !somePicked}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition hover:brightness-110"
              style={{ background: GRADIENT }}>
              <Check size={15} /> Pull {pickedRows.length > 0 && <span className="ml-0.5">{pickedRows.length}</span>} item{pickedRows.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
