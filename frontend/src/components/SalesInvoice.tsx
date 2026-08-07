// Sales Invoice transaction screen (OT_INVOICE_*). ONE component serves every
// ADM_MENU 'INV' sub-menu — Credit, Cash, Wholesale, Export, Sampling, Delivery
// Note, Debit Note, Service, … — routed as /txn/INV/:txnCode. The txn code sets
// INVH_TXN_CODE and the screen title.
//
// The entry form is tabbed (Invoice Info / More Info / Customer Info / Delivery
// Address Info / Record Info) with a live per-currency totals panel and the
// customer credit limit on the side. Adding an invoice is two-step: save the
// header, then a large modal collects the item grid. Editing reuses the same
// form. Numbering and base-unit conversion are deferred server-side; tax IS
// computed from a per-line tax code + %.
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText, Package, AlertTriangle,
} from 'lucide-react';
import {
  fetchInvoices, fetchInvoice, createInvoice, updateInvoice, saveInvoiceItems, fetchSubCurrency,
  fetchNextInvoiceNo, fetchLocations, fetchRefFrom, fetchRefCodes,
  type InvListRow, type InvItem, type InvHeader,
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

  // Lookup lists are loaded ONCE here and shared with the form, rather than
  // refetched on every New/Edit open — each list is a full table read, so
  // reloading all seven every time the form mounts is what makes Edit feel slow.
  const [opts, setOpts] = useState<Record<string, Opt[]>>({});
  const [custRows, setCustRows] = useState<MasterRow[]>([]);
  useEffect(() => {
    Promise.all([
      listMaster('customer'), listMaster('division'), listMaster('currency'),
      listMaster('salesman'), listMaster('term'), listMaster('country'), fetchLocations(),
    ]).then(([cust, divn, curr, sm, term, cou, locn]) => {
      setCustRows(cust);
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

  if (mode === 'form') {
    return (
      <InvoiceForm
        code={code} title={title} editId={editId}
        opts={opts} custRows={custRows}
        onBack={() => setMode('list')}
        onSaved={m => { flash('ok', m); setMode('list'); load(); }}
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
            <button onClick={load} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
            <button onClick={() => { setEditId(null); setMode('form'); }} disabled={!code} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" style={{ background: GRADIENT }}>
              <Plus size={16} /> {code ? title : 'Invoice'}
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : rows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
              <FileText size={28} className="text-slate-300" />
              <p className="text-sm text-slate-400">{code ? `No ${title.toLowerCase()} documents yet.` : 'Select a document type to begin.'}</p>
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
                {rows.map(r => (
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
    </div>
  );
}

const TABS = ['Invoice Info', 'More Info', 'Customer Info', 'Delivery Address Info', 'Record Info'] as const;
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

function InvoiceForm({ code, title, editId, opts, custRows, onBack, onSaved }:
  { code: string; title: string; editId: number | null;
    opts: Record<string, Opt[]>; custRows: MasterRow[];
    onBack: () => void; onSaved: (msg: string) => void }) {
  const [h, setH] = useState<InvHeader>(() => ({ ...emptyHeader(), txnCode: code }));
  const [items, setItems] = useState<InvItem[]>([]);
  const [tab, setTab] = useState<Tab>('Invoice Info');
  const [savedId, setSavedId] = useState<number | null>(editId);
  const [showItems, setShowItems] = useState(false);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});   // per-field "… is required"
  const [record, setRecord] = useState<{ no?: number; aprStatus?: string; crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null }>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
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

  // Edit: load the existing invoice header + items.
  useEffect(() => {
    if (editId == null) return;
    fetchInvoice(editId).then(({ header, items }) => {
      const { sysId, no, docTotal, totTax, totIncTax, aprStatus, crUid, crDt, updUid, updDt, ...rest } = header;
      void sysId; void docTotal; void totTax; void totIncTax;
      setH({ ...emptyHeader(), ...rest, txnCode: header.txnCode || code, date: asStr(header.date).slice(0, 10) });
      setRecord({ no, aprStatus, crUid, crDt: asStr(crDt), updUid, updDt: updDt ? asStr(updDt) : null });
      setItems(items.map(i => ({
        itemCode: i.itemCode, uomCode: i.uomCode, qty: i.qty, rate: i.rate,
        foc: i.foc, desc: i.desc, taxCode: i.taxCode ?? '', taxPerc: num(i.taxPerc),
      })));
    }).catch(e => setErr((e as Error).message));
  }, [editId, code]);

  // New invoice: preview the next document number so the Doc No box shows the
  // number this invoice will get, instead of 0. Read-only — it is only truly
  // reserved on save, where the server allocates it inside the transaction.
  useEffect(() => {
    if (editId != null || !code) return;
    let live = true;
    fetchNextInvoiceNo(code)
      .then(r => { if (live && r.no) setRecord(p => (p.no ? p : { ...p, no: r.no })); })
      .catch(() => { /* leave it at 0 — preview is best-effort */ });
    return () => { live = false; };
  }, [editId, code]);

  const set = (patch: Partial<InvHeader>) => {
    setH(p => ({ ...p, ...patch }));
    // Clear the inline error on any field the user just edited.
    setFieldErr(fe => {
      const keys = Object.keys(patch);
      if (!keys.some(k => fe[k])) return fe;
      const next = { ...fe }; keys.forEach(k => delete next[k]); return next;
    });
  };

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
  const disc = 0;
  const tax = items.reduce((s, it) => s + (num(it.qty) * num(it.rate)) * num(it.taxPerc) / 100, 0);
  const net = gross - disc + tax;

  // Required header fields and the tab each lives on.
  const REQUIRED: [keyof InvHeader, string, Tab][] = [
    ['divnCode', 'Division', 'Invoice Info'], ['custCode', 'Customer', 'Invoice Info'],
    ['locnCode', 'Location', 'Invoice Info'], ['termCode', 'Term', 'Invoice Info'],
    ['currCode', 'Currency', 'Invoice Info'], ['smCode', 'Salesman', 'More Info'],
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
        onSaved(`${title} ${record.no || `#${savedId}`} updated.`);
      }
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const saveItems = async (lines: InvItem[]) => {
    if (savedId == null) return;
    const r = await saveInvoiceItems(savedId, lines);
    setItems(lines);
    setShowItems(false);
    onSaved(`${title} ${record.no || `#${savedId}`} saved — ${money(r.totIncTax)} total.`);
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
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-3 px-6 py-2 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><ChevronLeft size={16} /></button>
            <h1 className="text-sm font-semibold text-slate-800">{editId != null ? `Edit ${title}` : `Add New ${title} Details`}</h1>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
            <span className="text-[11px] text-slate-400 uppercase tracking-wide">Net Amount</span>
            <span className="text-base font-semibold text-slate-800 tabular-nums">{money(net)}</span>
          </div>
        </div>

        {/* Body: tabs + side summary */}
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Tab strip */}
            <div className="flex items-center gap-1 px-4 pt-3 border-b border-slate-100 overflow-x-auto">
              {TABS.map(t => {
                // A dot marks any tab holding an invalid required field, so a hidden
                // error stays discoverable without clicking through every tab.
                const hasErr = REQUIRED.some(([k, , tb]) => tb === t && fieldErr[k as string]);
                return (
                  <button key={t} onClick={() => setTab(t)}
                    className={`relative flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap ${tab === t ? 'text-[#2a54c0] border-b-2 border-[#2a54c0]' : 'text-slate-500 hover:text-slate-700'}`}>
                    {t}
                    {hasErr && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 overflow-auto px-6 pt-3 pb-2 flex flex-col">
              {tab === 'Invoice Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div><label className={label}>Code</label><input className={ro} value={code} readOnly /></div>
                  <div><label className={label}>Doc No</label><input className={ro} value={record.no ?? 0} readOnly /></div>
                  <div><label className={label}>Date</label><input type="date" className={field} value={asStr(h.date)} onChange={e => set({ date: e.target.value })} /></div>
                  <div><label className={label}>Ref From</label><SearchableSelect value={asStr(h.refFrom)} onChange={v => set({ refFrom: v })} options={refFromOpts.length ? refFromOpts : REF_FROM_OPTS} placeholder="Enter Reference From" /></div>
                  <div><label className={label}>Ref Code</label><SearchableSelect value={asStr(h.refTxnCode)} onChange={v => set({ refTxnCode: v })} options={refCodeOpts} placeholder="Select…" /></div>
                  <div><label className={label}>Ref No.</label><input type="number" className={field} value={asStr(h.refNo)} onChange={e => set({ refNo: e.target.value === '' ? null : num(e.target.value) })} /></div>
                  <div data-field="divnCode"><label className={label}>Division *</label><SearchableSelect value={asStr(h.divnCode)} onChange={v => set({ divnCode: v })} options={opts.division ?? []} placeholder="Select…" />{errMsg('divnCode')}</div>
                  <div data-field="custCode"><label className={label}>Customer *</label><SearchableSelect value={asStr(h.custCode)} onChange={onCustomer} options={opts.customer ?? []} placeholder="Select…" />{errMsg('custCode')}</div>
                  <div data-field="locnCode"><label className={label}>Location *</label><SearchableSelect value={asStr(h.locnCode)} onChange={v => set({ locnCode: v })} options={opts.location ?? []} placeholder="Select…" />{errMsg('locnCode')}</div>
                  <div data-field="termCode"><label className={label}>Term *</label><SearchableSelect value={asStr(h.termCode)} onChange={v => set({ termCode: v })} options={opts.term ?? []} placeholder="Select…" />{errMsg('termCode')}</div>
                  <div data-field="currCode"><label className={label}>Currency *</label><SearchableSelect value={asStr(h.currCode)} onChange={v => set({ currCode: v })} options={opts.currency ?? []} placeholder="Select…" />{errMsg('currCode')}</div>
                  <div><label className={label}>LPO Date</label><input type="date" className={field} value={asStr(h.lpoDt)} onChange={e => set({ lpoDt: e.target.value })} /></div>
                  <div><label className={label}>Delivery Date</label><input type="date" className={field} value={asStr(h.delDt)} onChange={e => set({ delDt: e.target.value })} /></div>
                </div>
              )}

              {tab === 'More Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div data-field="smCode"><label className={label}>Salesman *</label><SearchableSelect value={asStr(h.smCode)} onChange={v => set({ smCode: v })} options={opts.salesman ?? []} placeholder="Select…" />{errMsg('smCode')}</div>
                  <div><label className={label}>Exchange Rate</label><input type="number" className={field} value={asStr(h.exgeRate)} onChange={e => set({ exgeRate: num(e.target.value) })} /></div>
                  <div><label className={label}>LPO No.</label><input className={field} value={asStr(h.lpoNo)} maxLength={20} onChange={e => set({ lpoNo: e.target.value })} /></div>
                  <div><label className={label}>Department</label><input className={field} value={asStr(h.deptCode)} maxLength={6} onChange={e => set({ deptCode: e.target.value.toUpperCase() })} /></div>
                  <div><label className={label}>Delivery Location</label><input className={field} value={asStr(h.delLocnCode)} maxLength={4} onChange={e => set({ delLocnCode: e.target.value.toUpperCase() })} /></div>
                  <div><label className={label}>Type</label><input className={field} value={asStr(h.type)} maxLength={2} onChange={e => set({ type: e.target.value.toUpperCase() })} /></div>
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
                  <div><label className={label}>Country</label><SearchableSelect value={asStr(h.custCouCode)} onChange={v => set({ custCouCode: v })} options={opts.country ?? []} placeholder="Select…" /></div>
                  <div><label className={label}>City</label><input className={field} value={asStr(h.custCitCode)} maxLength={5} onChange={e => set({ custCitCode: e.target.value.toUpperCase() })} /></div>
                  <div><label className={label}>Area</label><input className={field} value={asStr(h.custAreCode)} maxLength={5} onChange={e => set({ custAreCode: e.target.value.toUpperCase() })} /></div>
                </div>
              )}

              {tab === 'Delivery Address Info' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-3"><label className={label}>Delivery Customer Name</label><input className={field} value={asStr(h.delCustName)} maxLength={60} onChange={e => set({ delCustName: e.target.value })} /></div>
                  <div><label className={label}>Address 1</label><input className={field} value={asStr(h.delAdd1)} maxLength={30} onChange={e => set({ delAdd1: e.target.value })} /></div>
                  <div><label className={label}>Address 2</label><input className={field} value={asStr(h.delAdd2)} maxLength={30} onChange={e => set({ delAdd2: e.target.value })} /></div>
                  <div><label className={label}>Address 3</label><input className={field} value={asStr(h.delAdd3)} maxLength={30} onChange={e => set({ delAdd3: e.target.value })} /></div>
                  <div><label className={label}>Country</label><SearchableSelect value={asStr(h.delCouCode)} onChange={v => set({ delCouCode: v })} options={opts.country ?? []} placeholder="Select…" /></div>
                  <div><label className={label}>City</label><input className={field} value={asStr(h.delCitCode)} maxLength={5} onChange={e => set({ delCitCode: e.target.value.toUpperCase() })} /></div>
                  <div><label className={label}>Area</label><input className={field} value={asStr(h.delAreCode)} maxLength={5} onChange={e => set({ delAreCode: e.target.value.toUpperCase() })} /></div>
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

              {/* Items opener pushed to the bottom of the tab body to use the space */}
              <div className="mt-auto pt-2">
                <button
                  onClick={() => {
                    // Not saved yet → validate + save the header, which then opens the
                    // items step. Already saved → just re-open the items modal.
                    if (savedId == null) saveHeader();
                    else if (checkHeader()) setShowItems(true);
                  }}
                  disabled={saving}
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium text-white shadow-sm disabled:opacity-60" style={{ background: GRADIENT }}>
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Package size={15} />} Items <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-white/20">{items.length}</span>
                </button>
                {savedId == null && <p className="mt-1.5 text-xs text-slate-400">Clicking Items saves the header, then opens the item lines.</p>}
              </div>
            </div>
          </div>

          {/* Side summary: per-currency totals + credit limit */}
          <aside className="hidden lg:flex w-72 shrink-0 flex-col gap-4 border-l border-slate-100 bg-slate-50/40 p-5 overflow-auto">
            <div className="rounded-xl overflow-hidden border border-slate-200">
              <div className="grid grid-cols-3 bg-[#e11d74] text-white text-xs font-semibold uppercase tracking-wide">
                <div className="px-3 py-2">Currency</div>
                <div className="px-3 py-2 text-right">{BASE_CURR}</div>
                <div className="px-3 py-2 text-right">{h.currCode || '"'}</div>
              </div>
              {[
                ['Gross Amount', gross],
                ['Disc. Amount', disc],
                ['Tax Amount', tax],
                ['Net Amount', net],
              ].map(([lbl, fc]) => (
                <div key={lbl as string} className="grid grid-cols-3 text-sm border-t border-slate-100 bg-white">
                  <div className="px-3 py-2 text-slate-600">{lbl}</div>
                  <div className="px-3 py-2 text-right tabular-nums text-slate-500">{money((fc as number) * rate)}</div>
                  <div className="px-3 py-2 text-right tabular-nums text-slate-700">{money(fc as number)}</div>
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

        {/* Footer actions — buttons only, no full-width bar */}
        <div className="flex justify-end gap-3 px-6 py-1.5">
          <button onClick={onBack} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
          <button onClick={saveHeader} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {savedId == null ? 'Save & Add Items' : 'Update Invoice'}
          </button>
        </div>
      </div>

      {showItems && savedId != null && (
        <ItemsModal
          title={title}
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
function ItemsModal({ title, initial, locn, onClose, onSave }:
  { title: string; initial: InvItem[]; locn: string; onClose: () => void; onSave: (lines: InvItem[]) => Promise<void> }) {
  // Start with one blank line so the grid opens ready to type, rather than empty.
  const emptyLine = (): InvItem => ({ itemCode: '', uomCode: '', qty: 1, rate: 0, foc: false, desc: '', taxCode: '', taxPerc: 0 });
  const [items, setItems] = useState<InvItem[]>(initial.length ? initial : [emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const lineNet = (it: InvItem) => num(it.qty) * num(it.rate);
  const lineTax = (it: InvItem) => lineNet(it) * num(it.taxPerc) / 100;
  const totals = useMemo(() => ({
    net: items.reduce((s, it) => s + lineNet(it), 0),
    tax: items.reduce((s, it) => s + lineTax(it), 0),
  }), [items]);

  const addLine = () => setItems(p => [...p, emptyLine()]);
  const setLine = (i: number, patch: Partial<InvItem>) => setItems(p => p.map((it, ix) => ix === i ? { ...it, ...patch } : it));
  const delLine = (i: number) => setItems(p => p.filter((_, ix) => ix !== i));

  const save = async () => {
    setErr('');
    if (items.length === 0) return setErr('Add at least one item.');
    if (items.some(it => !it.itemCode.trim() || !it.uomCode.trim() || num(it.qty) <= 0)) return setErr('Every line needs an item, UOM and quantity.');
    if (items.some(it => num(it.taxPerc) > 0 && !(it.taxCode ?? '').trim())) return setErr('A line with a tax % also needs a tax code.');
    setSaving(true);
    try { await onSave(items); } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7]';

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-6xl h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-800">{title} — Items</h2>
          </div>
          <button onClick={onClose} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
          <button onClick={addLine} title="Add item line" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm"><Plus size={16} /></button>
          <span className="text-xs text-slate-400">{items.length} line{items.length === 1 ? '' : 's'}</span>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-2 py-2 text-left w-10">#</th>
                <th className="px-2 py-2 text-left">Item *</th>
                <th className="px-2 py-2 text-left">Description</th>
                <th className="px-2 py-2 text-left w-20">UOM *</th>
                <th className="px-2 py-2 text-right w-24">Qty *</th>
                <th className="px-2 py-2 text-right w-28">Rate</th>
                <th className="px-2 py-2 text-center w-12">FOC</th>
                <th className="px-2 py-2 text-left w-20">Tax</th>
                <th className="px-2 py-2 text-right w-16">Tax %</th>
                <th className="px-2 py-2 text-right w-24">Tax Val</th>
                <th className="px-2 py-2 text-right w-28">Value</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr><td colSpan={12} className="px-2 py-10 text-center text-sm text-slate-400">No lines — click the + to add one.</td></tr>
              ) : items.map((it, i) => (
                <tr key={i}>
                  <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                  <td className="px-2 py-1.5"><ItemPicker className={cell} value={it.itemCode} locn={locn} onChange={code => setLine(i, { itemCode: code })} onPick={h => setLine(i, { itemCode: h.itemCode, desc: it.desc?.trim() ? it.desc : h.itemName, uomCode: h.uomCode?.trim() ? h.uomCode : it.uomCode })} placeholder="Item code" /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={100} onChange={e => setLine(i, { desc: e.target.value })} /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.uomCode} maxLength={3} onChange={e => setLine(i, { uomCode: e.target.value.toUpperCase() })} placeholder="UOM" /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLine(i, { qty: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLine(i, { rate: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.taxCode ?? ''} maxLength={5} onChange={e => setLine(i, { taxCode: e.target.value.toUpperCase() })} placeholder="Code" /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.taxPerc)} onChange={e => setLine(i, { taxPerc: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{money(lineTax(it))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{money(lineNet(it))}</td>
                  <td className="px-2 py-1.5 text-center"><button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-6 text-sm">
            <span className="text-slate-500">Net <b className="tabular-nums text-slate-800">{money(totals.net)}</b></span>
            <span className="text-slate-500">Tax <b className="tabular-nums text-slate-800">{money(totals.tax)}</b></span>
            <span className="text-slate-500">Total <b className="tabular-nums text-slate-900">{money(totals.net + totals.tax)}</b></span>
          </div>
          <div className="flex items-center gap-3">
            {err && <span className="text-sm text-red-600">{err}</span>}
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Close</button>
            <button onClick={save} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Items
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
