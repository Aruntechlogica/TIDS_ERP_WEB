import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Plus, Loader2, Trash2, Check, X, Package, RefreshCw, Search, ChevronLeft,
} from 'lucide-react';
import {
  fetchMaterialReceipts, fetchMaterialReceipt, createMaterialReceipt,
  updateMaterialReceipt, saveMaterialReceiptItems, deleteMaterialReceipt,
  type MrvListRow, type MrvHeader, type MrvItem,
} from '../lib/materialReceipts';
import { listMaster, type MasterRow } from '../lib/master';
import { fetchLocations } from '../lib/invoices';
import { useTxnCode } from '../lib/useTxnCode';
import SearchableSelect from './SearchableSelect';
import ItemPicker from './ItemPicker';
import ItemUomPicker from './ItemUomPicker';

const asStr = (v: unknown) => v == null ? '' : String(v);
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const GRADIENT = 'linear-gradient(135deg, #6a96f7 0%, #2a54c0 55%, #1e3a8a 100%)';
type Opt = { value: string; label: string; hint?: string };

/** Material Receipt Voucher screen (menu code MRV). */
export default function MaterialReceipt() {
  const { txnCode: routeCode } = useParams<{ txnCode?: string }>();
  const { code, options: codeOpts, name: codeName, needsPick } = useTxnCode('MRV', routeCode);

  const [rows, setRows] = useState<MrvListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [term, setTerm] = useState('');
  const [editId, setEditId] = useState<number | null>(null);
  const [openNew, setOpenNew] = useState(false);

  const load = useCallback(async () => {
    if (!code) return;
    setLoading(true); setErr('');
    try { setRows(await fetchMaterialReceipts(code)); }
    catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [code]);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const t = term.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter(r =>
      String(r.no).includes(t)
      || (r.suppCode ?? '').toLowerCase().includes(t)
      || (r.suppInvRef ?? '').toLowerCase().includes(t));
  }, [rows, term]);

  if (openNew || editId != null) {
    return (
      <MrvForm
        txnCode={code!} txnName={codeName ?? ''}
        editId={editId}
        onBack={() => { setEditId(null); setOpenNew(false); load(); }}
      />
    );
  }

  return (
    <div className="p-6 max-w-[92rem] mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">{codeName || 'Material Receipt Voucher'}</h1>
          <p className="text-sm text-slate-500">Goods received from suppliers (OT_GR_HEAD).</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={term} onChange={e => setTerm(e.target.value)}
              placeholder="Search…"
              className="pl-8 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm w-64 focus:outline-none focus:border-[#6a96f7]" />
          </div>
          <button onClick={() => load()} title="Reload" disabled={loading || !code}
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-700 disabled:opacity-40">
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={15} />}
          </button>
          <button onClick={() => setOpenNew(true)} disabled={!code || needsPick}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-1.5 disabled:opacity-50"
            style={{ background: GRADIENT }}>
            <Plus size={15} /> New {code || 'MRV'}
          </button>
        </div>
      </div>

      {needsPick && codeOpts.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
          Pick a document type to open its list.
          <div className="mt-2 flex flex-wrap gap-2">
            {codeOpts.map(o => (
              <a key={o.value} href={`/txn/MRV/${o.value}`}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#6a96f7] text-xs text-slate-700">
                {o.label}
              </a>
            ))}
          </div>
        </div>
      )}

      {err && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="text-left px-4 py-3 w-24">Doc No.</th>
              <th className="text-left px-4 py-3 w-32">Date</th>
              <th className="text-left px-4 py-3 w-32">Supplier</th>
              <th className="text-left px-4 py-3">Invoice Ref</th>
              <th className="text-left px-4 py-3 w-28">Location</th>
              <th className="text-right px-4 py-3 w-32">Doc Total</th>
              <th className="text-center px-4 py-3 w-20">Status</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400"><Loader2 size={20} className="inline animate-spin" /></td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-400">No records.</td></tr>
            ) : filtered.map(r => (
              <tr key={r.sysId} className="hover:bg-slate-50 cursor-pointer" onClick={() => setEditId(r.sysId)}>
                <td className="px-4 py-2.5 font-medium text-slate-700">{r.no}</td>
                <td className="px-4 py-2.5 text-slate-600">{asStr(r.date).slice(0, 10)}</td>
                <td className="px-4 py-2.5 text-slate-600">{r.suppCode}</td>
                <td className="px-4 py-2.5 text-slate-600">{r.suppInvRef ?? <span className="text-slate-300">—</span>}</td>
                <td className="px-4 py-2.5 text-slate-600">{r.locnCode}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{r.docTotal != null ? money(num(r.docTotal)) : '—'}</td>
                <td className="px-4 py-2.5 text-center">
                  {r.status != null
                    ? <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">Posted</span>
                    : <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 ring-1 ring-slate-200">Draft</span>}
                </td>
                <td className="px-2 py-2.5 text-slate-300"><ChevronLeft size={14} className="rotate-180" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Form (header + inline items grid) ────────────────────────────────────
function MrvForm({ txnCode, txnName, editId, onBack }:
  { txnCode: string; txnName: string; editId: number | null; onBack: () => void }) {
  const emptyHeader = (): MrvHeader => ({
    txnCode, date: today(), refFrom: 'D',
    suppCode: '', locnCode: '', currCode: 'AED', divnCode: '',
    exgeRate: 1,
    suppDelRef: '', suppInvRef: '', suppInvDt: today(),
    discPerc: 0, discVal: 0, remark: '',
  });
  const emptyLine = (): MrvItem => ({ itemCode: '', uomCode: '', qty: 1, qtyLs: 0, rate: 0, foc: false, desc: '', discPerc: 0, discVal: 0 });

  const [h, setH] = useState<MrvHeader>(emptyHeader());
  const [items, setItems] = useState<MrvItem[]>([emptyLine()]);
  const [savedId, setSavedId] = useState<number | null>(editId);
  const [record, setRecord] = useState<{ no?: number; status?: number | null }>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const set = (patch: Partial<MrvHeader>) => setH(p => ({ ...p, ...patch }));

  // Suppliers / Locations / Divisions / Currencies
  const [suppOpts, setSuppOpts] = useState<Opt[]>([]);
  const [locnOpts, setLocnOpts] = useState<Opt[]>([]);
  const [divnOpts, setDivnOpts] = useState<Opt[]>([]);
  const [currOpts, setCurrOpts] = useState<Opt[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [supps, locs, divs, currs] = await Promise.all([
          listMaster('supplier'),
          fetchLocations(),
          listMaster('division'),
          listMaster('currency'),
        ]);
        setSuppOpts((supps as MasterRow[]).map(r => ({ value: asStr(r.suppCode), label: `${asStr(r.suppCode)} - ${asStr(r.suppName)}`, hint: asStr(r.suppCode) })));
        setLocnOpts(locs.map(l => ({ value: l.locnCode, label: `${l.locnCode} - ${l.locnName}` })));
        setDivnOpts((divs as MasterRow[]).map(r => ({ value: asStr(r.divnCode), label: `${asStr(r.divnCode)} - ${asStr(r.divnName)}` })));
        setCurrOpts((currs as MasterRow[]).map(r => ({ value: asStr(r.currCode), label: `${asStr(r.currCode)} - ${asStr(r.currName)}` })));
      } catch (e) { /* ignore master load errors */ }
    })();
  }, []);

  // Load existing doc
  useEffect(() => {
    if (editId == null) return;
    let live = true;
    fetchMaterialReceipt(editId).then(({ header: hh, items: its }) => {
      if (!live) return;
      setH({
        txnCode: hh.txnCode, date: hh.date?.slice(0, 10),
        refFrom: hh.refFrom ?? 'D', refTxnCode: hh.refTxnCode ?? '', refNo: hh.refNo ?? null, refSysId: hh.refSysId ?? null,
        suppCode: hh.suppCode, locnCode: hh.locnCode,
        currCode: hh.currCode ?? 'AED', divnCode: hh.divnCode ?? '',
        exgeRate: hh.exgeRate ?? 1,
        suppDelRef: hh.suppDelRef ?? '', suppInvRef: hh.suppInvRef ?? '',
        suppInvDt: hh.suppInvDt?.slice(0, 10) ?? today(),
        discPerc: hh.discPerc ?? 0, discVal: hh.discVal ?? 0,
        remark: hh.remark ?? '',
      });
      setItems(its.length ? its.map(i => ({
        sysId: i.sysId,
        itemCode: i.itemCode, uomCode: i.uomCode,
        qty: num(i.qty), qtyLs: num(i.qtyLs), rate: num(i.rate),
        foc: i.foc, desc: i.desc, discPerc: num(i.discPerc), discVal: num(i.discVal),
      })) : [emptyLine()]);
      setSavedId(editId);
      setRecord({ no: hh.no, status: hh.status ?? undefined });
    }).catch(e => setErr((e as Error).message));
    return () => { live = false; };
  }, [editId]);

  const confirmed = record.status != null;

  const lineGross = (it: MrvItem) => num(it.qty) * num(it.rate);
  const lineDisc = (it: MrvItem) => num(it.discVal) > 0 ? num(it.discVal) : lineGross(it) * num(it.discPerc) / 100;
  const lineNet = (it: MrvItem) => lineGross(it) - lineDisc(it);
  const totals = useMemo(() => ({
    gross: items.reduce((s, it) => s + lineGross(it), 0),
    disc: items.reduce((s, it) => s + lineDisc(it), 0),
    net: items.reduce((s, it) => s + lineNet(it), 0),
  }), [items]);

  const addLine = () => setItems(p => [...p, emptyLine()]);
  const setLine = (i: number, patch: Partial<MrvItem>) => setItems(p => p.map((it, ix) => ix === i ? { ...it, ...patch } : it));
  const delLine = (i: number) => setItems(p => p.filter((_, ix) => ix !== i));

  async function save() {
    setSaving(true); setErr(''); setOk('');
    try {
      const good = items.filter(it => it.itemCode.trim() && it.uomCode.trim() && num(it.qty) > 0);
      if (!good.length) throw new Error('Add at least one item.');
      if (!h.suppCode) throw new Error('Supplier is required.');
      if (!h.locnCode) throw new Error('Location is required.');
      if (!h.currCode) throw new Error('Currency is required.');
      const payload = { ...h, items: good };
      if (savedId == null) {
        const r = await createMaterialReceipt(payload);
        setSavedId(r.sysId);
        setRecord({ no: r.no, status: undefined });
        setOk(`Saved as MRV #${r.no}.`);
      } else {
        await updateMaterialReceipt(savedId, h);
        await saveMaterialReceiptItems(savedId, good);
        setOk('Updated.');
      }
      setTimeout(() => setOk(''), 3500);
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  }

  async function removeDoc() {
    if (savedId == null) return;
    if (!confirm('Delete this MRV?')) return;
    try { await deleteMaterialReceipt(savedId); onBack(); }
    catch (e) { setErr((e as Error).message); }
  }

  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7]';
  const label = 'text-[11px] uppercase tracking-wide text-slate-400 font-medium';

  return (
    <div className="p-6 max-w-[92rem] mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-700"><ChevronLeft size={18} /></button>
          <div>
            <div className="text-lg font-semibold text-slate-800">{savedId == null ? 'New' : 'Edit'} — {txnName || txnCode}</div>
            {record.no != null && <div className="text-xs text-slate-500">Doc No. <b>{record.no}</b></div>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {savedId != null && !confirmed && (
            <button onClick={removeDoc} title="Delete"
              className="h-9 w-9 flex items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
          )}
          <button onClick={save} disabled={saving || confirmed}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white flex items-center gap-1.5 disabled:opacity-60"
            style={{ background: GRADIENT }}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            {savedId == null ? 'Save' : 'Update'}
          </button>
        </div>
      </div>

      {err && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700 flex items-center gap-2"><X size={14} /> {err}</div>}
      {ok && <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 flex items-center gap-2"><Check size={14} /> {ok}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 grid grid-cols-12 gap-4">
        <div className="col-span-3">
          <label className={label}>Document Date</label>
          <input type="date" className={cell} value={asStr(h.date)} onChange={e => set({ date: e.target.value })} disabled={confirmed} />
        </div>
        <div className="col-span-3">
          <label className={label}>Reference From</label>
          <select className={cell} value={asStr(h.refFrom) || 'D'} onChange={e => set({ refFrom: e.target.value })} disabled={confirmed}>
            <option value="D">Direct</option>
            <option value="PO">Purchase Order</option>
            <option value="SI">Shipment</option>
          </select>
        </div>
        <div className="col-span-3">
          <label className={label}>Supplier *</label>
          <SearchableSelect value={asStr(h.suppCode)} onChange={v => set({ suppCode: v })}
            options={suppOpts} placeholder="Pick supplier…" disabled={confirmed} />
        </div>
        <div className="col-span-3">
          <label className={label}>Location *</label>
          <SearchableSelect value={asStr(h.locnCode)} onChange={v => set({ locnCode: v })}
            options={locnOpts} placeholder="Pick location…" disabled={confirmed} />
        </div>

        <div className="col-span-3">
          <label className={label}>Currency *</label>
          <SearchableSelect value={asStr(h.currCode)} onChange={v => set({ currCode: v })}
            options={currOpts} placeholder="Currency" disabled={confirmed} />
        </div>
        <div className="col-span-3">
          <label className={label}>Exchange Rate</label>
          <input type="number" className={cell} value={asStr(h.exgeRate ?? '')}
            onChange={e => set({ exgeRate: num(e.target.value) || 1 })} disabled={confirmed} />
        </div>
        <div className="col-span-3">
          <label className={label}>Division</label>
          <SearchableSelect value={asStr(h.divnCode)} onChange={v => set({ divnCode: v })}
            options={divnOpts} placeholder="Division" disabled={confirmed} />
        </div>
        <div className="col-span-3">
          <label className={label}>Supplier Del Ref</label>
          <input className={cell} value={asStr(h.suppDelRef)} maxLength={30}
            onChange={e => set({ suppDelRef: e.target.value })} disabled={confirmed} />
        </div>

        <div className="col-span-3">
          <label className={label}>Invoice Reference</label>
          <input className={cell} value={asStr(h.suppInvRef)} maxLength={30}
            onChange={e => set({ suppInvRef: e.target.value })} disabled={confirmed} />
        </div>
        <div className="col-span-3">
          <label className={label}>Invoice Date</label>
          <input type="date" className={cell} value={asStr(h.suppInvDt)}
            onChange={e => set({ suppInvDt: e.target.value })} disabled={confirmed} />
        </div>
        <div className="col-span-6">
          <label className={label}>Remark</label>
          <input className={cell} value={asStr(h.remark)} maxLength={200}
            onChange={e => set({ remark: e.target.value })} disabled={confirmed} />
        </div>
      </div>

      {/* Items */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-800">Items</div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-500">Gross <b className="tabular-nums text-slate-800">{money(totals.gross)}</b></span>
            <span className="text-slate-500">Disc <b className="tabular-nums text-slate-800">{money(totals.disc)}</b></span>
            <span className="text-slate-500">Net <b className="tabular-nums text-slate-900">{money(totals.net)}</b></span>
            <button onClick={addLine} disabled={confirmed}
              className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 text-[#2a54c0] hover:border-[#6a96f7] disabled:opacity-40"><Plus size={14} /></button>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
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
                <th className="px-2 py-2 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0
                ? <tr><td colSpan={12} className="px-2 py-10 text-center text-sm text-slate-400">No lines — click + to add one.</td></tr>
                : items.map((it, i) => (
                <tr key={i}>
                  <td className="px-2 py-1.5 text-slate-400">{i + 1}</td>
                  <td className="px-2 py-1.5"><ItemPicker className={cell} value={it.itemCode} locn={asStr(h.locnCode)}
                    onChange={code => setLine(i, { itemCode: code })}
                    onPick={hh => setLine(i, { itemCode: hh.itemCode, desc: it.desc?.trim() ? it.desc : hh.itemName, uomCode: hh.uomCode?.trim() ? hh.uomCode : it.uomCode })}
                    placeholder="Item code" /></td>
                  <td className="px-2 py-1.5"><input className={cell} value={it.desc ?? ''} maxLength={100} onChange={e => setLine(i, { desc: e.target.value })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5"><ItemUomPicker itemCode={it.itemCode} value={it.uomCode} className={cell} onChange={u => setLine(i, { uomCode: u })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qty)} onChange={e => setLine(i, { qty: num(e.target.value) })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.qtyLs)} onChange={e => setLine(i, { qtyLs: num(e.target.value) })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.rate)} onChange={e => setLine(i, { rate: num(e.target.value) })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5 text-center"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={!!it.foc} onChange={e => setLine(i, { foc: e.target.checked })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(it.discPerc)} onChange={e => setLine(i, { discPerc: num(e.target.value), discVal: 0 })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5"><input type="number" className={`${cell} text-right`} value={asStr(lineDisc(it))} onChange={e => setLine(i, { discVal: num(e.target.value), discPerc: 0 })} disabled={confirmed} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-slate-700">{money(lineNet(it))}</td>
                  <td className="px-2 py-1.5 text-center">{!confirmed && <button onClick={() => delLine(i)} className="p-1 rounded text-slate-300 hover:text-red-600"><Trash2 size={13} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
