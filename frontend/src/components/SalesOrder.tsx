// Sales Order transaction screen: a list, and an entry form with an item grid.
// A transaction, not a master — document numbering, base-unit conversion and tax
// are deferred (see SalesOrderController), so this is a working data-entry cut.
import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Loader2, RefreshCw, Trash2, ChevronLeft, Check, X, FileText } from 'lucide-react';
import {
  fetchSalesOrders, createSalesOrder, type SoListRow, type SoItem,
} from '../lib/salesOrders';
import { listMaster, type MasterRow } from '../lib/master';
import { useTxnCode } from '../lib/useTxnCode';
import SearchableSelect from './SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const asStr = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v));
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

type Opt = { value: string; label: string };
const toOpts = (rows: MasterRow[], v: string, l: string): Opt[] =>
  rows.map(r => ({ value: asStr(r[v]), label: asStr(r[l]) || asStr(r[v]) }));

export default function SalesOrder() {
  const { txnCode: routeCode } = useParams();
  // Locked to the menu's MENU_TXN_CODE when present; otherwise the user picks
  // the document type from OM_TXN (TXN_TYPE = 'SO').
  const { code, setCode, options: codeOpts, needsPick } = useTxnCode('SO', routeCode);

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
            {/* Menu carried a MENU_TXN_CODE → show it read-only; otherwise let the
                user choose the document type from OM_TXN. */}
            {needsPick ? (
              <div className="w-56">
                <SearchableSelect value={code} onChange={setCode} options={codeOpts} placeholder="Select document type…" />
              </div>
            ) : code ? (
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#2a54c0]/10 text-[#2a54c0] border border-[#2a54c0]/20">{code}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} title="Refresh" className="p-2 text-slate-400 hover:text-slate-600"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
            <button onClick={() => setMode('new')} disabled={needsPick && !code} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" style={{ background: GRADIENT }}>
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

function SalesOrderForm({ txnCode, onBack, onSaved }: { txnCode: string; onBack: () => void; onSaved: (msg: string) => void }) {
  const [h, setH] = useState({
    date: today(), custCode: '', locnCode: '', currCode: '', divnCode: '',
    smCode: '', termCode: '', lpoNo: '', lpoDt: today(), lcNo: '', remark: '',
  });
  const [items, setItems] = useState<SoItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  // Lookups from the masters already built.
  const [opts, setOpts] = useState<Record<string, Opt[]>>({});
  useEffect(() => {
    Promise.all([
      listMaster('customer'), listMaster('division'), listMaster('currency'),
      listMaster('salesman'), listMaster('term'),
    ]).then(([cust, divn, curr, sm, term]) => setOpts({
      customer: toOpts(cust, 'custCode', 'custName'),
      division: divn.map(d => ({ value: asStr(d.divnCode), label: `${asStr(d.divnName)} (${asStr(d.compCode)})` })),
      currency: toOpts(curr, 'currCode', 'currName'),
      salesman: toOpts(sm, 'smCode', 'smName'),
      term: toOpts(term, 'termCode', 'termName'),
    })).catch(e => setErr((e as Error).message));
  }, []);

  const set = (k: keyof typeof h, v: string) => setH(p => ({ ...p, [k]: v }));
  const net = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0);

  const addLine = () => setItems(p => [...p, { itemCode: '', uomCode: '', qty: 1, rate: 0, foc: false, desc: '' }]);
  const setLine = (i: number, patch: Partial<SoItem>) => setItems(p => p.map((it, ix) => ix === i ? { ...it, ...patch } : it));
  const delLine = (i: number) => setItems(p => p.filter((_, ix) => ix !== i));

  const submit = async () => {
    setErr('');
    for (const [k, label] of [['custCode', 'Customer'], ['locnCode', 'Location'], ['currCode', 'Currency'], ['divnCode', 'Division'], ['smCode', 'Salesman'], ['termCode', 'Terms']] as const) {
      if (!h[k].trim()) return setErr(`${label} is required.`);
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
  const label = 'text-xs font-medium text-slate-500 mb-1 block';
  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7]';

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
              <h1 className="text-base font-semibold text-slate-800">New Sales Order</h1>
              <p className="text-xs text-slate-400">Sales Orders / New</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-400 uppercase tracking-wide">Net Amount</p>
            <p className="text-lg font-semibold text-slate-800 tabular-nums">{money(net)}</p>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-6">
          {/* Header */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><label className={label}>Doc Date</label><input type="date" className={field} value={h.date} onChange={e => set('date', e.target.value)} /></div>
            <div><label className={label}>Division *</label><SearchableSelect value={h.divnCode} onChange={v => set('divnCode', v)} options={opts.division ?? []} placeholder="Select…" /></div>
            <div><label className={label}>Location *</label><input className={field} value={h.locnCode} maxLength={4} onChange={e => set('locnCode', e.target.value.toUpperCase())} placeholder="Location code" /></div>
            <div><label className={label}>Customer *</label><SearchableSelect value={h.custCode} onChange={v => set('custCode', v)} options={opts.customer ?? []} placeholder="Select…" /></div>
            <div><label className={label}>Currency *</label><SearchableSelect value={h.currCode} onChange={v => set('currCode', v)} options={opts.currency ?? []} placeholder="Select…" /></div>
            <div><label className={label}>Salesman *</label><SearchableSelect value={h.smCode} onChange={v => set('smCode', v)} options={opts.salesman ?? []} placeholder="Select…" /></div>
            <div><label className={label}>Terms *</label><SearchableSelect value={h.termCode} onChange={v => set('termCode', v)} options={opts.term ?? []} placeholder="Select…" /></div>
            <div><label className={label}>LPO No.</label><input className={field} value={h.lpoNo} maxLength={20} onChange={e => set('lpoNo', e.target.value)} /></div>
            <div><label className={label}>LPO Date</label><input type="date" className={field} value={h.lpoDt} onChange={e => set('lpoDt', e.target.value)} /></div>
          </div>

          {/* Items */}
          <div>
            <h3 className="text-sm font-semibold text-slate-700 mb-2">Items</h3>
            <div className="rounded-lg border border-slate-200/70 overflow-hidden">
              {/* Grid toolbar — the round + adds a line, matching the legacy screen. */}
              <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/60">
                <button
                  onClick={addLine}
                  title="Add item line"
                  className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-white text-[#2a54c0] hover:border-[#6a96f7] hover:shadow-sm transition-all"
                >
                  <Plus size={16} />
                </button>
                <span className="text-xs text-slate-400">{items.length} line{items.length === 1 ? '' : 's'}</span>
              </div>
              <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-2 py-2 text-left w-10">#</th>
                    <th className="px-2 py-2 text-left">Item *</th>
                    <th className="px-2 py-2 text-left">Description</th>
                    <th className="px-2 py-2 text-left w-20">UOM *</th>
                    <th className="px-2 py-2 text-right w-24">Qty *</th>
                    <th className="px-2 py-2 text-right w-28">Rate</th>
                    <th className="px-2 py-2 text-center w-14">FOC</th>
                    <th className="px-2 py-2 text-right w-28">Value</th>
                    <th className="px-2 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr><td colSpan={9} className="px-2 py-6 text-center text-xs text-slate-400">No lines — click “Add line”.</td></tr>
                  ) : items.map((it, i) => (
                    <tr key={i}>
                      <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                      <td className="px-2 py-1.5"><input className={cell} value={it.itemCode} maxLength={20} onChange={e => setLine(i, { itemCode: e.target.value.toUpperCase() })} placeholder="Item code" /></td>
                      <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={60} onChange={e => setLine(i, { desc: e.target.value })} /></td>
                      <td className="px-2 py-1.5"><input className={cell} value={it.uomCode} maxLength={3} onChange={e => setLine(i, { uomCode: e.target.value.toUpperCase() })} placeholder="UOM" /></td>
                      <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLine(i, { qty: num(e.target.value) })} /></td>
                      <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLine(i, { rate: num(e.target.value) })} /></td>
                      <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} /></td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">{money(num(it.qty) * num(it.rate))}</td>
                      <td className="px-2 py-1.5 text-center"><button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={onBack} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white">Cancel</button>
          <button onClick={submit} disabled={saving} className="px-5 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60" style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Order
          </button>
        </div>
      </div>
    </div>
  );
}
