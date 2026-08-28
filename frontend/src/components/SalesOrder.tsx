// Sales Order transaction screen (OT_SO_*). Item grid styled to match the
// Sales Invoice item design — ItemPicker, toolbar (Add / CSV / Template / Import
// / Print / shortcuts), rich column set, Enter-navigation, localStorage draft,
// and a per-currency totals footer. Tax is still deferred server-side, so the
// Tax column is intentionally absent here.
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText,
  Download, Upload, Printer, Keyboard, Package,
} from 'lucide-react';
import {
  fetchSalesOrders, createSalesOrder, type SoListRow, type SoItem,
} from '../lib/salesOrders';
// Location list (OM_LOCN) is shared with invoices — reuse the existing helper
// rather than duplicating it in salesOrders.ts.
import { fetchLocations } from '../lib/invoices';
import { listMaster, type MasterRow } from '../lib/master';
import { useTxnCode } from '../lib/useTxnCode';
import SearchableSelect from './SearchableSelect';
import ItemPicker from './ItemPicker';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v));
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

const CSV_COLS = ['Item', 'Description', 'UOM', 'Qty', 'Rate', 'FOC', 'Disc %'] as const;
const csvCell = (v: unknown) => { const s = asStr(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const htmlEsc = (v: unknown) => asStr(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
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

type Opt = { value: string; label: string };
const toOpts = (rows: MasterRow[], v: string, l: string): Opt[] =>
  rows.map(r => ({ value: asStr(r[v]), label: asStr(r[l]) || asStr(r[v]) }));

export default function SalesOrder() {
  const { txnCode: routeCode } = useParams();
  const { code } = useTxnCode('SO', routeCode);

  const [mode, setMode] = useState<'list' | 'new'>('list');
  const [rows, setRows] = useState<SoListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const flash = (kind: 'ok' | 'err', msg: string) => { setToast({ kind, msg }); setTimeout(() => setToast(null), 3500); };

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await fetchSalesOrders()); }
    catch (e) { flash('err', (e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (mode === 'new') {
    return <SalesOrderForm txnCode={code} onBack={() => setMode('list')} onSaved={m => { flash('ok', m); setMode('list'); load(); }} />;
  }

  return (
    <div className="flex flex-col h-full gap-4">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100] px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>{toast.msg}</div>
      )}
      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden min-h-0">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-700">Sales Orders <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-slate-100 text-slate-500">{rows.length}</span></h3>
            {code ? (
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#2a54c0]/10 text-[#2a54c0] border border-[#2a54c0]/20">{code}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
            <button onClick={() => setMode('new')} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm" style={{ background: GRADIENT }}>
              <Plus size={16} /> New Sales Order
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-slate-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : rows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
              <FileText size={28} className="text-slate-300" />
              <p className="text-sm text-slate-400">No sales orders yet.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50/90 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Doc No.</th>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                  <th className="text-left font-medium px-4 py-2.5">Customer</th>
                  <th className="text-left font-medium px-4 py-2.5 hidden md:table-cell">Division</th>
                  <th className="text-right font-medium px-4 py-2.5">Total</th>
                  <th className="text-center font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(r => (
                  <tr key={r.sysId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-slate-700">{r.no || `#${r.sysId}`}</td>
                    <td className="px-4 py-3 text-slate-600">{asStr(r.date).slice(0, 10)}</td>
                    <td className="px-4 py-3 text-slate-700">{r.custCode}</td>
                    <td className="px-4 py-3 text-slate-500 hidden md:table-cell">{r.divnCode}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{money(num(r.docTotal))}</td>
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

const SO_TABS = ['Sales Order Info', 'More Info', 'Customer Address', 'Customer Delivery Address', 'Record Info'] as const;
type SoTab = typeof SO_TABS[number];

// Company base currency — the LC column in the summary aside falls back to this
// when the header's currency matches (LC == FC → collapse to a single column).
const BASE_CURR = 'AED';

// Best-effort credit-limit lookup on the customer master. Mirrors the invoice
// screen's helper: the field name isn't standardised, so try the common ones.
const creditLimitOf = (row?: MasterRow): number | null => {
  if (!row) return null;
  for (const k of ['custCreditLimit', 'custCrLimit', 'custCreditAmt', 'custCredit', 'custCreditBal']) {
    if (row[k] != null && row[k] !== '') return num(row[k]);
  }
  return null;
};

function SalesOrderForm({ txnCode, onBack, onSaved }: { txnCode: string; onBack: () => void; onSaved: (msg: string) => void }) {
  const [h, setH] = useState({
    date: today(), custCode: '', locnCode: '', currCode: '', divnCode: '',
    smCode: '', termCode: '', lpoNo: '', lpoDt: today(), delDt: today(), lcNo: '', remark: '',
    exgeRate: 1,
    custName: '', custPhone: '',
    custAdd1: '', custAdd2: '', custAdd3: '',
    custCouCode: '', custCitCode: '', custAreCode: '',
    delAdd1: '', delAdd2: '', delAdd3: '',
  });
  const [items, setItems] = useState<SoItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [showItems, setShowItems] = useState(false);
  const [tab, setTab] = useState<SoTab>('Sales Order Info');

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
        location: locn.map(l => ({ value: l.locnCode, label: l.locnName || l.locnCode })),
      });
    }).catch(e => setErr((e as Error).message));
  }, []);

  const set = (patch: Partial<typeof h>) => setH(p => ({ ...p, ...patch }));

  // Selecting a customer pulls its master snapshot onto the header (same shape
  // as the invoice's onCustomer handler).
  const onCustomer = (custCode: string) => {
    const r = custRows.find(x => asStr(x.custCode) === custCode);
    set({
      custCode,
      custName: asStr(r?.custName) || h.custName,
      custPhone: asStr(r?.custPhone),
      custAdd1: asStr(r?.custInvAdd1), custAdd2: asStr(r?.custInvAdd2), custAdd3: asStr(r?.custInvAdd3),
      custCouCode: asStr(r?.custCouCode), custCitCode: asStr(r?.custCitCode), custAreCode: asStr(r?.custAreCode),
      delAdd1: asStr(r?.custDelAdd1), delAdd2: asStr(r?.custDelAdd2), delAdd3: asStr(r?.custDelAdd3),
      smCode: asStr(r?.custSmCode) || h.smCode,
    });
  };

  const submit = async () => {
    setErr('');
    for (const [k, label] of [['custCode', 'Customer'], ['locnCode', 'Location'], ['currCode', 'Currency'], ['divnCode', 'Division'], ['smCode', 'Salesman'], ['termCode', 'Terms']] as const) {
      if (!h[k].trim()) { setTab('Sales Order Info'); return setErr(`${label} is required.`); }
    }
    if (items.length === 0) return setErr('Add at least one item.');
    if (items.some(it => !it.itemCode.trim() || !it.uomCode.trim() || num(it.qty) <= 0)) return setErr('Every line needs an item, UOM and quantity.');

    setSaving(true);
    try {
      const r = await createSalesOrder({ txnCode, ...h, items });
      onSaved(`Sales order saved (${r.no || `#${r.sysId}`}).`);
    } catch (e) { setErr((e as Error).message); setSaving(false); }
  };

  const field = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/60 outline-none focus:bg-white focus:border-[#6a96f7] focus:ring-4 focus:ring-[#6a96f7]/10';
  const ro = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-100 text-slate-500 outline-none cursor-not-allowed';
  const label = 'text-xs font-medium text-slate-500 mb-1 block';

  const gross = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
  const disc = items.reduce((s, it) => s + num(it.qty) * num(it.rate) * num(it.discPerc) / 100, 0);
  const net = gross - disc;

  const tabBtn = (t: SoTab) => (
    <button key={t} onClick={() => setTab(t)}
      className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${
        tab === t ? 'text-white shadow-sm' : 'text-slate-600 border border-slate-200 bg-white hover:border-slate-300'
      }`} style={tab === t ? { background: 'linear-gradient(135deg,#6a96f7,#7c3aed)' } : undefined}>
      {t}
    </button>
  );

  return (
    <div className="flex flex-col h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-md">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><ChevronLeft size={18} /></button>
            <div>
              <h1 className="text-base font-semibold text-slate-800">Add New Sales Order Details</h1>
              <p className="text-xs text-slate-400">Sales Orders / New</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
            <span className="text-[11px] text-slate-400 uppercase tracking-wide">Net Amount</span>
            <span className="text-base font-semibold text-slate-800 tabular-nums">{money(net)}</span>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex items-center gap-2 overflow-x-auto">
              {SO_TABS.map(tabBtn)}
            </div>

            <div className="flex-1 min-h-0 overflow-auto p-6 space-y-6">
          {tab === 'Sales Order Info' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><label className={label}>Code</label><input className={ro} value={txnCode || 'SO'} readOnly /></div>
              <div><label className={label}>Doc No.</label><input className={ro} value="0" readOnly /></div>
              <div><label className={label}>Doc Date</label><input type="date" className={field} value={h.date} onChange={e => set({ date: e.target.value })} /></div>
              <div><label className={label}>Division *</label><SearchableSelect value={h.divnCode} onChange={v => set({ divnCode: v })} options={opts.division ?? []} placeholder="Select…" /></div>
              <div><label className={label}>Location *</label><SearchableSelect value={h.locnCode} onChange={v => set({ locnCode: v })} options={opts.location ?? []} placeholder="Select…" /></div>
              <div><label className={label}>Customer *</label><SearchableSelect value={h.custCode} onChange={onCustomer} options={opts.customer ?? []} placeholder="Select…" /></div>
              <div><label className={label}>Currency *</label><SearchableSelect value={h.currCode} onChange={v => set({ currCode: v })} options={opts.currency ?? []} placeholder="Select…" /></div>
              <div><label className={label}>LPO No.</label><input className={field} value={h.lpoNo} maxLength={20} onChange={e => set({ lpoNo: e.target.value })} /></div>
              <div><label className={label}>LPO Date</label><input type="date" className={field} value={h.lpoDt} onChange={e => set({ lpoDt: e.target.value })} /></div>
            </div>
          )}

          {tab === 'More Info' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><label className={label}>Salesman *</label><SearchableSelect value={h.smCode} onChange={v => set({ smCode: v })} options={opts.salesman ?? []} placeholder="Select…" /></div>
              <div><label className={label}>Term Code *</label><SearchableSelect value={h.termCode} onChange={v => set({ termCode: v })} options={opts.term ?? []} placeholder="Select…" /></div>
              <div><label className={label}>Delivery Date</label><input type="date" className={field} value={h.delDt} onChange={e => set({ delDt: e.target.value })} /></div>
              <div className="md:col-span-3"><label className={label}>Remarks</label><textarea className={field} rows={3} value={h.remark} maxLength={200} onChange={e => set({ remark: e.target.value })} /></div>
            </div>
          )}

          {tab === 'Customer Address' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className={label}>Customer Name</label><input className={field} value={h.custName} maxLength={60} onChange={e => set({ custName: e.target.value })} /></div>
              <div><label className={label}>PO Box</label><input className={field} value={h.custAdd1} maxLength={30} onChange={e => set({ custAdd1: e.target.value })} /></div>
              <div><label className={label}>Landmark</label><input className={field} value={h.custAdd2} maxLength={30} onChange={e => set({ custAdd2: e.target.value })} /></div>
              <div><label className={label}>Street Name</label><input className={field} value={h.custAdd3} maxLength={30} onChange={e => set({ custAdd3: e.target.value })} /></div>
              <div><label className={label}>Phone</label><input className={field} value={h.custPhone} maxLength={15} onChange={e => set({ custPhone: e.target.value })} /></div>
              <div><label className={label}>Country</label><SearchableSelect value={h.custCouCode} onChange={v => set({ custCouCode: v })} options={opts.country ?? []} placeholder="Select…" /></div>
            </div>
          )}

          {tab === 'Customer Delivery Address' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className={label}>Del. PO Box</label><input className={field} value={h.delAdd1} maxLength={30} onChange={e => set({ delAdd1: e.target.value })} /></div>
              <div><label className={label}>Del. Landmark</label><input className={field} value={h.delAdd2} maxLength={30} onChange={e => set({ delAdd2: e.target.value })} /></div>
              <div><label className={label}>Del. Street Name</label><input className={field} value={h.delAdd3} maxLength={30} onChange={e => set({ delAdd3: e.target.value })} /></div>
            </div>
          )}

          {tab === 'Record Info' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div><label className={label}>Approval Status</label><input className={ro} value="Draft" readOnly /></div>
              <div><label className={label}>Created By</label><input className={ro} value="—" readOnly /></div>
              <div><label className={label}>Created On</label><input className={ro} value="—" readOnly /></div>
            </div>
          )}

          <div>
            <button onClick={() => setShowItems(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white shadow-sm"
              style={{ background: GRADIENT }}>
              <Package size={15} /> Items <span className="ml-1 px-1.5 py-0.5 rounded-md text-xs bg-white/20">{items.length}</span>
            </button>
            <p className="mt-1.5 text-xs text-slate-400">Opens the item grid — the order is saved from the footer.</p>
          </div>
            </div>
          </div>

          {/* Side summary: per-currency totals + credit limit, matching the
              invoice screen. Tax is 0 for now (deferred server-side). */}
          {(() => {
            const custRow = custRows.find(x => asStr(x.custCode) === h.custCode);
            const creditLimit = creditLimitOf(custRow);
            const rate = num(h.exgeRate) || 1;
            const tax = 0;
            const docCurr = h.currCode || BASE_CURR;
            const sameCurr = docCurr === BASE_CURR;
            return (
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
                    ['Net Amount', net + tax],
                  ].map(([lbl, fc]) => (
                    <div key={lbl as string} className={`grid ${sameCurr ? 'grid-cols-2' : 'grid-cols-3'} text-sm border-t border-slate-100 bg-white`}>
                      <div className="px-3 py-2 text-slate-600">{lbl}</div>
                      <div className="px-3 py-2 text-right tabular-nums text-slate-700">{money(fc as number)}</div>
                      {!sameCurr && <div className="px-3 py-2 text-right tabular-nums text-slate-500">{money((fc as number) * rate)}</div>}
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
            );
          })()}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={onBack} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
          <button onClick={submit} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Order
          </button>
        </div>
      </div>

      {showItems && (
        <SoItemsModal
          title="Sales Order"
          initial={items}
          locn={h.locnCode}
          onClose={() => setShowItems(false)}
          onApply={next => { setItems(next); setShowItems(false); }}
        />
      )}
    </div>
  );
}

// Items in a modal — same shell as the invoice items modal. There is no
// per-item server save for SO yet; "Save Items" applies the grid back to the
// parent form, which persists everything on Save Order.
function SoItemsModal({ title, initial, locn, onClose, onApply }:
  { title: string; initial: SoItem[]; locn: string; onClose: () => void; onApply: (lines: SoItem[]) => void }) {
  const emptyLine = (): SoItem => ({ itemCode: '', uomCode: '', qty: 1, rate: 0, foc: false, desc: '', discPerc: 0 });
  const [items, setItems] = useState<SoItem[]>(() => (initial.length ? initial : [emptyLine()]));
  const [confirmClose, setConfirmClose] = useState(false);
  const savedSnap = useRef<string>(JSON.stringify(initial));
  const meaningful = (list: SoItem[]) => list.filter(it =>
    (it.itemCode ?? '').trim() !== '' || (it.desc ?? '').trim() !== '' ||
    (it.uomCode ?? '').trim() !== '' || num(it.rate) !== 0 ||
    num(it.discPerc) !== 0 || !!it.foc);
  const canon = (list: SoItem[]) => meaningful(list).map(it => ({
    itemCode: (it.itemCode ?? '').trim(), desc: (it.desc ?? '').trim(),
    uomCode: (it.uomCode ?? '').trim(), qty: num(it.qty), rate: num(it.rate),
    discPerc: num(it.discPerc), foc: !!it.foc,
  }));
  const isDirty = () => JSON.stringify(canon(items)) !== JSON.stringify(canon(JSON.parse(savedSnap.current) as SoItem[]));
  const requestClose = () => { if (isDirty()) setConfirmClose(true); else onClose(); };
  const [showKeys, setShowKeys] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLTableElement>(null);
  const focusNewRow = useRef(false);

  const addLine = () => setItems(p => [...p, emptyLine()]);
  const setLine = (i: number, patch: Partial<SoItem>) => setItems(p => p.map((it, ix) => ix === i ? { ...it, ...patch } : it));
  const delLine = (i: number) => setItems(p => p.filter((_, ix) => ix !== i));

  const lineGross = (it: SoItem) => num(it.qty) * num(it.rate);
  const lineDisc = (it: SoItem) => lineGross(it) * num(it.discPerc) / 100;
  const lineNet = (it: SoItem) => lineGross(it) - lineDisc(it);

  useEffect(() => {
    if (!focusNewRow.current) return;
    focusNewRow.current = false;
    gridRef.current?.querySelector<HTMLElement>('tbody tr:last-child input')?.focus();
  }, [items.length]);

  const rowIndexOf = (el: HTMLElement) => {
    const tr = el.closest('tr');
    const rows = Array.from(gridRef.current?.querySelectorAll('tbody tr') ?? []);
    return tr ? rows.indexOf(tr) : -1;
  };

  const onGridKey = (e: React.KeyboardEvent) => {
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
      focusNewRow.current = true;
      addLine();
    }
  };

  const exportCsv = () => {
    if (!items.length) return;
    const rows = [CSV_COLS.join(',')];
    items.forEach(it => rows.push([
      it.itemCode, it.desc ?? '', it.uomCode, it.qty, it.rate,
      it.foc ? 'Y' : 'N', it.discPerc ?? 0,
    ].map(csvCell).join(',')));
    const blob = new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'sales_order_items.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadTemplate = () => {
    const example = ['ITEM001', 'Example description', 'PCS', 1, 0, 'N', 0];
    const blob = new Blob(['﻿' + [CSV_COLS.join(','), example.map(csvCell).join(',')].join('\r\n')],
      { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'sales_order_items_template.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return setErr('The file is empty.');
      const start = /item/i.test(lines[0]) ? 1 : 0;
      const parsed: SoItem[] = [];
      for (let i = start; i < lines.length; i++) {
        const c = parseCsvLine(lines[i]);
        if (!(c[0] ?? '').trim()) continue;
        parsed.push({
          itemCode: c[0].trim(), desc: c[1] ?? '', uomCode: (c[2] ?? '').trim(),
          qty: num(c[3]) || 1, rate: num(c[4]), foc: /^\s*y/i.test(c[5] ?? ''),
          discPerc: num(c[6]),
        });
      }
      if (!parsed.length) return setErr('No item rows found in the file.');
      setItems(parsed);
      setErr('');
    };
    reader.readAsText(file);
  };

  const printGrid = () => {
    if (!items.length) return;
    const w = window.open('', '_blank', 'width=900,height=650');
    if (!w) return setErr('Pop-up blocked — allow pop-ups to print.');
    const body = items.map((it, i) => `<tr>
      <td>${i + 1}</td><td>${htmlEsc(it.itemCode)}</td><td>${htmlEsc(it.desc)}</td>
      <td>${htmlEsc(it.uomCode)}</td><td class="r">${htmlEsc(it.qty)}</td>
      <td class="r">${money(num(it.rate))}</td><td class="c">${it.foc ? 'Y' : ''}</td>
      <td class="r">${htmlEsc(it.discPerc)}</td><td class="r">${money(lineDisc(it))}</td>
      <td class="r">${money(lineNet(it))}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><title>Sales Order — Items</title>
      <style>body{font:13px system-ui,Arial;margin:24px;color:#0f172a}
      h2{margin:0 0 12px}table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
      th{background:#f1f5f9;font-size:11px;text-transform:uppercase}
      .r{text-align:right}.c{text-align:center}tfoot td{font-weight:600}</style></head><body>
      <h2>Sales Order — Items</h2>
      <table><thead><tr><th>#</th><th>Item</th><th>Description</th><th>UOM</th>
      <th>Qty</th><th>Rate</th><th>FOC</th><th>Disc %</th><th>Disc Val</th><th>Value</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="9" class="r">Disc</td><td class="r">${money(totals.disc)}</td></tr>
      <tr><td colspan="9" class="r">Total</td><td class="r">${money(totals.net)}</td></tr></tfoot>
      </table></body></html>`);
    w.document.close(); w.focus(); w.print();
  };

  // Alt shortcuts + delete/duplicate; parallels the invoice grid's window listener.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      switch (e.code) {
        case 'KeyN': e.preventDefault(); focusNewRow.current = true; addLine(); break;
        case 'KeyP': e.preventDefault(); printGrid(); break;
        case 'KeyE': e.preventDefault(); exportCsv(); break;
        case 'KeyD': {
          e.preventDefault();
          const i = rowIndexOf(document.activeElement as HTMLElement);
          if (i >= 0) setItems(p => [...p.slice(0, i + 1), { ...p[i] }, ...p.slice(i + 1)]);
          break;
        }
        case 'Delete': {
          e.preventDefault();
          const i = rowIndexOf(document.activeElement as HTMLElement);
          if (i >= 0) delLine(i);
          break;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items]);   // eslint-disable-line react-hooks/exhaustive-deps

  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7]';

  const totals = useMemo(() => {
    const gross = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);
    const disc = items.reduce((s, it) => s + num(it.qty) * num(it.rate) * num(it.discPerc) / 100, 0);
    return { gross, disc, net: gross - disc };
  }, [items]);

  const applyItems = () => {
    const rows = meaningful(items);
    if (rows.some(it => !it.itemCode.trim() || !it.uomCode.trim() || num(it.qty) <= 0)) {
      setErr('Every line needs an item, UOM and quantity.');
      return;
    }
    setErr('');
    savedSnap.current = JSON.stringify(rows);
    onApply(rows);
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-6xl h-[85vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-800">{title} — Items</h2>
          <button onClick={requestClose} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-700"><X size={18} /></button>
        </div>

        {/* Toolbar — round action buttons matching the invoice modal */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
          <button onClick={addLine} title="Add item line (Alt+N)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm"><Plus size={16} /></button>
          <button onClick={exportCsv} disabled={!items.length} title="Export to Excel (Alt+E)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-600 hover:border-emerald-400 hover:shadow-sm disabled:opacity-40"><Download size={15} /></button>
          <button onClick={downloadTemplate} title="Download import template" className="h-8 px-2.5 flex items-center gap-1 rounded-full border border-slate-200 bg-white text-slate-500 text-xs hover:border-slate-300 hover:shadow-sm"><FileText size={13} /> Template</button>
          <button onClick={() => fileRef.current?.click()} title="Import from CSV" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#7c3aed] hover:border-[#a855f7] hover:shadow-sm"><Upload size={15} /></button>
          <button onClick={printGrid} disabled={!items.length} title="Print (Alt+P)" className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:shadow-sm disabled:opacity-40"><Printer size={15} /></button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ''; }} />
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
                      ['Alt + P', 'Print items'],
                      ['Alt + E', 'Export to Excel (CSV)'],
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
          {err && <span className="ml-2 text-xs text-red-600">{err}</span>}
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <table ref={gridRef} onKeyDown={onGridKey} className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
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
                <th className="px-2 py-2 text-right w-28">Value</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr><td colSpan={11} className="px-2 py-10 text-center text-sm text-slate-400">No lines — click the + to add one.</td></tr>
              ) : items.map((it, i) => (
                <tr key={i}>
                  <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    <ItemPicker className={cell} value={it.itemCode} locn={locn}
                      onChange={code => setLine(i, { itemCode: code })}
                      onPick={h => setLine(i, {
                        itemCode: h.itemCode,
                        desc: it.desc?.trim() ? it.desc : h.itemName,
                        uomCode: h.uomCode?.trim() ? h.uomCode : it.uomCode,
                      })}
                      placeholder="Item code" />
                  </td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={100} onChange={e => setLine(i, { desc: e.target.value })} /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.uomCode} maxLength={3} onChange={e => setLine(i, { uomCode: e.target.value.toUpperCase() })} placeholder="UOM" /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLine(i, { qty: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLine(i, { rate: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.discPerc)} onChange={e => setLine(i, { discPerc: num(e.target.value) })} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{money(lineDisc(it))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{money(lineNet(it))}</td>
                  <td className="px-2 py-1.5 text-center"><button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <div className="flex items-center gap-6 text-sm">
            <span className="text-slate-500">Disc <b className="tabular-nums text-slate-800">{money(totals.disc)}</b></span>
            <span className="text-slate-500">Net <b className="tabular-nums text-slate-800">{money(totals.net)}</b></span>
            <span className="text-slate-500">Total <b className="tabular-nums text-slate-900">{money(totals.net)}</b></span>
          </div>
          <div className="flex items-center gap-3">
            {err && <span className="text-sm text-red-600">{err}</span>}
            <button onClick={requestClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Close</button>
            <button onClick={applyItems} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2" style={{ background: GRADIENT }}>
              <Check size={15} /> Save Items
            </button>
          </div>
        </div>
      </div>

      {confirmClose && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setConfirmClose(false)}>
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 text-sm font-semibold text-slate-800">Unsaved changes</div>
            <p className="px-5 py-4 text-sm text-slate-600">You have edits that haven’t been applied. Discard them?</p>
            <div className="flex justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setConfirmClose(false)} className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Keep editing</button>
              <button onClick={() => { setConfirmClose(false); onClose(); }} className="px-3.5 py-2 rounded-lg text-sm font-medium text-red-700 bg-red-50 border border-red-100 hover:bg-red-100">Discard</button>
              <button onClick={() => { setConfirmClose(false); applyItems(); }} className="px-4 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2" style={{ background: GRADIENT }}>
                <Check size={14} /> Save Items
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
