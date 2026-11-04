// Child grids for the Item form: UOM (OM_ITEM_UOM), Barcode (OM_ITEM_UOM_BARCODE)
// and Suppliers (OM_SUPP_ITEM). Mounted via MasterConfig.renderExtra; each grid
// reuses its generic child-master endpoints, filtered to the current item.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, AlertTriangle, Layers, Ruler, Barcode as BarcodeIcon, Truck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  listMaster, createMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import { getActiveCompCode } from '../../lib/companies';
import type { MasterExtraProps } from '../../lib/masters/registry';
import SearchableSelect from '../SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const asStr = (v: unknown) => (v == null ? '' : String(v));
const asNum = (v: unknown) => (v == null || v === '' ? 0 : Number(v));
const today = () => new Date().toISOString().slice(0, 10);

type Tab = 'uom' | 'barcode' | 'suppliers';
// Rail meta — same look as CustomerCompanies / DivisionDepartments / SupplierChildren.
const NAV_META: Record<Tab, { label: string; icon: LucideIcon; accent: string; tint: string }> = {
  uom:       { label: 'UOM',       icon: Ruler,       accent: '#2a54c0', tint: '#eef3ff' },
  barcode:   { label: 'Barcode',   icon: BarcodeIcon, accent: '#7c3aed', tint: '#f1ebff' },
  suppliers: { label: 'Suppliers', icon: Truck,       accent: '#0ea5a4', tint: '#e6fbfa' },
};

/**
 * Lists the metadata engine now serves as CHILD grids of the Item screen (by source id,
 * db/ui/seed/master_children.sql and item_suppliers.sql). When the published screen has that grid,
 * MasterForm shows it on the same rail and this panel hides its own copy; with all three there, the
 * seed switches the panel off altogether.
 */
const MOVED: Partial<Record<Tab, string>> = { uom: 'uoms', barcode: 'barcodes', suppliers: 'suppliers' };

export default function ItemChildren({ row, config, isNew }: MasterExtraProps) {
  const itemCode = asStr(row[config.keyFields[0]]);
  const blocked = isNew || !itemCode;
  const tabs = (['uom', 'barcode', 'suppliers'] as Tab[]).filter(t => !(MOVED[t] && config.grids?.some(g => g.source === MOVED[t])));

  const [tab, setTab] = useState<Tab>('uom');
  const [modalTab, setModalTab] = useState<Tab | null>(null);
  const [uoms, setUoms] = useState<MasterRow[]>([]);
  const [barcodes, setBarcodes] = useState<MasterRow[]>([]);
  const [suppItems, setSuppItems] = useState<MasterRow[]>([]);
  const [uomList, setUomList] = useState<MasterRow[]>([]);
  const [suppList, setSuppList] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [uomDraft, setUomDraft] = useState<{ uom: string; units: string; maxLoose: string } | null>(null);
  const [bcDraft, setBcDraft] = useState<{ uom: string; bar: string } | null>(null);
  const [siDraft, setSiDraft] = useState<{ supp: string; uom: string; eff: string; rate: string } | null>(null);

  const load = useCallback(async () => {
    if (blocked) { setUoms([]); setBarcodes([]); setSuppItems([]); return; }
    setLoading(true); setErr('');
    try {
      const [iu, bc, si, um, sp] = await Promise.all([
        listMaster('itemuom', true), listMaster('itemuombarcode', true), listMaster('supplieritem', true),
        listMaster('uom'), listMaster('supplier'),
      ]);
      setUoms(iu.filter(r => asStr(r.iuItemCode) === itemCode));
      setBarcodes(bc.filter(r => asStr(r.iubItemCode) === itemCode));
      setSuppItems(si.filter(r => asStr(r.siItemCode) === itemCode));
      setUomList(um); setSuppList(sp);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [blocked, itemCode]);

  useEffect(() => { if (modalTab) load(); }, [modalTab, load]);

  const uomName = (c: string) => asStr(uomList.find(r => asStr(r.uomCode) === c)?.uomName) || c;
  const suppName = (c: string) => asStr(suppList.find(r => asStr(r.suppCode) === c)?.suppName) || c;
  const uomOpts = (exclude: MasterRow[], key: string) => uomList
    .filter(u => !exclude.some(r => asStr(r[key]) === asStr(u.uomCode)))
    .map(u => ({ value: asStr(u.uomCode), label: asStr(u.uomName), hint: asStr(u.uomCode) }));
  const allUomOpts = uomList.map(u => ({ value: asStr(u.uomCode), label: asStr(u.uomName), hint: asStr(u.uomCode) }));
  const suppOpts = suppList.map(s => ({ value: asStr(s.suppCode), label: asStr(s.suppName), hint: asStr(s.suppCode) }));

  const wrap = async (fn: () => Promise<void>) => {
    setSaving(true); setErr('');
    try { await fn(); load(); }
    catch (e) { const a = e as ApiError; setErr(a?.field ? a.message : (e as Error).message); }
    finally { setSaving(false); }
  };

  const saveUom = () => { if (!uomDraft?.uom) return setErr('Choose a UOM.'); wrap(async () => {
    await createMaster('itemuom', { iuItemCode: itemCode, iuUomCode: uomDraft.uom, iuUnits: asNum(uomDraft.units), iuMaxLoose: asNum(uomDraft.maxLoose), iuFrzFlag: false });
    setUomDraft(null);
  }); };
  const saveBc = () => {
    if (!itemCode.trim()) return setErr('Item code missing — save the item first, then add barcodes.');
    if (!bcDraft?.uom) return setErr('Choose a UOM.');
    if (!bcDraft.bar.trim()) return setErr('Enter a barcode.');
    wrap(async () => {
      await createMaster('itemuombarcode', { iubItemCode: itemCode.trim(), iubUomCode: bcDraft.uom, iubBarCode: bcDraft.bar.trim() });
      setBcDraft(null);
    });
  };
  const saveSi = () => {
    if (!siDraft?.supp) return setErr('Choose a supplier.');
    if (!siDraft.uom) return setErr('Choose a UOM.');
    if (!siDraft.eff) return setErr('Pick an effective-from date.');
    const comp = getActiveCompCode();
    if (!comp) return setErr('No active company — switch company first.');
    wrap(async () => {
      await createMaster('supplieritem', { siSuppCode: siDraft.supp, siItemCode: itemCode, siCompCode: comp, siUomCode: siDraft.uom, siEffFrmDt: siDraft.eff, siRate: asNum(siDraft.rate), siFrzFlag: false });
      setSiDraft(null);
    });
  };

  const del = (key: string, r: MasterRow, keys: string[]) => wrap(async () => { await deleteMaster(key, rowId(r, keys)); });

  const cell = 'w-full px-2 py-1 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';
  const delBtn = (onClick: () => void) => (
    <button type="button" onClick={onClick} title="Delete" className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all"><Trash2 size={13} /></button>
  );
  const saveCancel = (onSave: () => void, onCancel: () => void) => (
    <div className="flex flex-col gap-1">
      <button type="button" onClick={onSave} disabled={saving} title="Save" className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>{saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}</button>
      <button type="button" onClick={onCancel} title="Cancel" className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white"><X size={12} /></button>
    </div>
  );

  const startAdd = () => {
    if (blocked) { setErr('Save the item first.'); return; }
    setErr('');
    if (tab === 'uom') setUomDraft({ uom: '', units: '1', maxLoose: '0' });
    else if (tab === 'barcode') setBcDraft({ uom: '', bar: '' });
    else setSiDraft({ supp: '', uom: '', eff: today(), rate: '0' });
  };
  const adding = tab === 'uom' ? uomDraft != null : tab === 'barcode' ? bcDraft != null : siDraft != null;

  const rowCount = tab === 'uom' ? uoms.length : tab === 'barcode' ? barcodes.length : suppItems.length;

  return (
    // Same shell as the other masters (rail + centred modal).
    <div className="-m-5 bg-white px-3 pt-3 flex flex-col min-h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* Rail — one pill per child grid. */}
      <nav className="flex flex-col gap-2 w-full">
        {tabs.map(t => {
          const active = modalTab === t;
          const meta = NAV_META[t];
          const Icon = meta.icon;
          const count = t === 'uom' ? uoms.length : t === 'barcode' ? barcodes.length : suppItems.length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => { setTab(t); setModalTab(t); }}
              className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all border ${
                active ? 'text-white shadow-md border-transparent' : 'text-slate-700 bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
              }`}
              style={active ? { background: `linear-gradient(135deg, ${meta.accent}, ${meta.accent}cc)` } : undefined}
            >
              <span className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center"
                style={active ? { background: 'rgba(255,255,255,0.22)', color: 'white' } : { background: meta.tint, color: meta.accent }}>
                <Icon size={14} />
              </span>
              <span className="truncate">{meta.label}</span>
              {count > 0 && (
                <span className={`ml-auto shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {!modalTab ? null : (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-6" onClick={() => setModalTab(null)}>
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]" />
        <aside onClick={e => e.stopPropagation()}
          className="relative w-[640px] max-w-[92vw] h-[min(600px,85vh)] bg-white shadow-2xl rounded-2xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white shadow-sm shrink-0" style={{ background: GRADIENT }}>
              <Layers size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Item</p>
              <h4 className="text-sm font-semibold text-slate-800 truncate">{NAV_META[tab].label}</h4>
            </div>
            <button type="button" onClick={() => setModalTab(null)}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100">
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 flex flex-col px-5 py-4 overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs text-slate-400">{rowCount} row{rowCount === 1 ? '' : 's'}</p>
              <button type="button" onClick={startAdd} disabled={adding || blocked}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
                style={{ background: GRADIENT }}>
                <Plus size={13} /> Add
              </button>
            </div>

            <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
        {blocked ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 py-10">
            <AlertTriangle size={22} className="text-amber-400" />
            <p className="text-xs text-slate-400 max-w-[240px]">Save the item first — these are stored against it.</p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : tab === 'uom' ? (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10"><tr className="border-b border-slate-200">
              <th className={`${th} text-left`}>UOM</th><th className={`${th} text-right w-[90px]`}>Units</th><th className={`${th} text-right w-[90px]`}>Max Loose</th><th className="w-8" />
            </tr></thead>
            <tbody>
              {uoms.length === 0 && !uomDraft && <tr><td colSpan={4} className="px-3 py-10 text-center text-xs text-slate-400">No UOMs yet.</td></tr>}
              {uoms.map(r => { const id = rowId(r, ['iuItemCode', 'iuUomCode']); return (
                <tr key={id} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                  <td className="px-3 py-2 text-sm text-slate-700 truncate">{uomName(asStr(r.iuUomCode))}</td>
                  <td className="px-3 py-2 text-right text-sm text-slate-600 tabular-nums">{asStr(r.iuUnits)}</td>
                  <td className="px-3 py-2 text-right text-sm text-slate-600 tabular-nums">{asStr(r.iuMaxLoose)}</td>
                  <td className="pr-2">{delBtn(() => del('itemuom', r, ['iuItemCode', 'iuUomCode']))}</td>
                </tr>); })}
              {uomDraft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2"><SearchableSelect value={uomDraft.uom} onChange={v => setUomDraft({ ...uomDraft, uom: v })} options={uomOpts(uoms, 'iuUomCode')} size="sm" placeholder="UOM…" /></td>
                  <td className="px-2 py-2"><input className={`${cell} text-right`} type="number" value={uomDraft.units} onChange={e => setUomDraft({ ...uomDraft, units: e.target.value })} /></td>
                  <td className="px-2 py-2"><input className={`${cell} text-right`} type="number" value={uomDraft.maxLoose} onChange={e => setUomDraft({ ...uomDraft, maxLoose: e.target.value })} onKeyDown={e => e.key === 'Enter' && saveUom()} /></td>
                  <td className="pr-2">{saveCancel(saveUom, () => { setUomDraft(null); setErr(''); })}</td>
                </tr>)}
            </tbody>
          </table>
        ) : tab === 'barcode' ? (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10"><tr className="border-b border-slate-200">
              <th className={`${th} text-left w-[120px]`}>UOM</th><th className={`${th} text-left`}>Barcode</th><th className="w-8" />
            </tr></thead>
            <tbody>
              {barcodes.length === 0 && !bcDraft && <tr><td colSpan={3} className="px-3 py-10 text-center text-xs text-slate-400">No barcodes yet.</td></tr>}
              {barcodes.map(r => { const id = rowId(r, ['iubSysId']); return (
                <tr key={id} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                  <td className="px-3 py-2 text-sm text-slate-700 truncate">{uomName(asStr(r.iubUomCode))}</td>
                  <td className="px-3 py-2 text-sm text-slate-600 truncate font-mono">{asStr(r.iubBarCode)}</td>
                  <td className="pr-2">{delBtn(() => del('itemuombarcode', r, ['iubSysId']))}</td>
                </tr>); })}
              {bcDraft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2"><SearchableSelect value={bcDraft.uom} onChange={v => setBcDraft({ ...bcDraft, uom: v })} options={allUomOpts} size="sm" placeholder="UOM…" /></td>
                  <td className="px-2 py-2"><input className={cell} placeholder="Barcode" value={bcDraft.bar} onChange={e => setBcDraft({ ...bcDraft, bar: e.target.value })} onKeyDown={e => e.key === 'Enter' && saveBc()} /></td>
                  <td className="pr-2">{saveCancel(saveBc, () => { setBcDraft(null); setErr(''); })}</td>
                </tr>)}
            </tbody>
          </table>
        ) : (
          <div>
            {/* Add form — stacked, because five fields don't fit one narrow table row. */}
            {siDraft && (
              <div className="p-3 border-b border-slate-200 bg-[#6a96f7]/[0.05]">
                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2">
                    <label className="text-[11px] font-medium text-slate-500">Supplier</label>
                    <SearchableSelect value={siDraft.supp} onChange={v => setSiDraft({ ...siDraft, supp: v })} options={suppOpts} size="sm" placeholder="Supplier…" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">UOM</label>
                    <SearchableSelect value={siDraft.uom} onChange={v => setSiDraft({ ...siDraft, uom: v })} options={allUomOpts} size="sm" placeholder="UOM…" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Eff. From</label>
                    <input className={cell} type="date" value={siDraft.eff} onChange={e => setSiDraft({ ...siDraft, eff: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Rate</label>
                    <input className={`${cell} text-right`} type="number" value={siDraft.rate} onChange={e => setSiDraft({ ...siDraft, rate: e.target.value })} onKeyDown={e => e.key === 'Enter' && saveSi()} />
                  </div>
                  <div className="col-span-2 flex justify-end gap-2 pt-1">
                    <button type="button" onClick={() => { setSiDraft(null); setErr(''); }} className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-500 border border-slate-200 bg-white">Cancel</button>
                    <button type="button" onClick={saveSi} disabled={saving} className="px-3 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-60 flex items-center gap-1.5" style={{ background: ACCENT }}>
                      {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
                    </button>
                  </div>
                </div>
              </div>
            )}
            {/* Two-line list, not a 5-column table — the panel is too narrow for that. */}
            <div>
              {suppItems.length === 0 && !siDraft && <div className="px-3 py-10 text-center text-xs text-slate-400">No suppliers yet.</div>}
              {suppItems.map(r => { const id = rowId(r, ['siSuppCode', 'siItemCode', 'siCompCode', 'siUomCode', 'siEffFrmDt']); return (
                <div key={id} className="group flex items-center gap-2 px-3 py-2 border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-slate-700 truncate">{suppName(asStr(r.siSuppCode))}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {uomName(asStr(r.siUomCode))} · from {asStr(r.siEffFrmDt)} · rate {asStr(r.siRate)}
                    </div>
                  </div>
                  {delBtn(() => del('supplieritem', r, ['siSuppCode', 'siItemCode', 'siCompCode', 'siUomCode', 'siEffFrmDt']))}
                </div>); })}
            </div>
          </div>
        )}
      </div>
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}
