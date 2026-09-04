// Child grids for the Supplier form — Payment Terms (OM_SUPP_TERM) and Banks
// (OM_SUPP_BANK). Mounted generically via MasterConfig.renderExtra; each grid
// reuses the generic master endpoints for its registered child ("supplierterm" /
// "supplierbank"), filtered to the current supplier.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, AlertTriangle, Layers, Wallet, Landmark } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  listMaster, createMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import type { MasterExtraProps } from '../../lib/masters/registry';
import SearchableSelect from '../SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;

const asStr = (v: unknown) => (v == null ? '' : String(v));

type Tab = 'terms' | 'banks';
// Rail meta — same design as the customer / division / salesman masters.
const NAV_META: Record<Tab, { label: string; icon: LucideIcon; accent: string; tint: string }> = {
  terms: { label: 'Payment Terms', icon: Wallet,   accent: '#2a54c0', tint: '#eef3ff' },
  banks: { label: 'Banks',         icon: Landmark, accent: '#0ea5a4', tint: '#e6fbfa' },
};

export default function SupplierChildren({ row, config, isNew }: MasterExtraProps) {
  const suppCode = asStr(row[config.keyFields[0]]);
  const blocked = isNew || !suppCode;

  const [tab, setTab] = useState<Tab>('terms');
  // null = no modal open; the rail sets the tab and opens simultaneously.
  const [modalTab, setModalTab] = useState<Tab | null>(null);
  const [terms, setTerms] = useState<MasterRow[]>([]);      // this supplier's OM_SUPP_TERM rows
  const [banks, setBanks] = useState<MasterRow[]>([]);      // this supplier's OM_SUPP_BANK rows
  const [termList, setTermList] = useState<MasterRow[]>([]); // all OM_TERM, for the dropdown
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline "add" drafts, one per grid.
  const [termDraft, setTermDraft] = useState<string | null>(null);
  const [bankDraft, setBankDraft] = useState<{ bnkId: string; branch: string; acntNo: string } | null>(null);

  const load = useCallback(async () => {
    if (blocked) { setTerms([]); setBanks([]); return; }
    setLoading(true); setErr('');
    try {
      const [t, b, allTerms] = await Promise.all([
        listMaster('supplierterm', true), listMaster('supplierbank', true), listMaster('term'),
      ]);
      setTerms(t.filter(r => asStr(r.stSuppCode) === suppCode));
      setBanks(b.filter(r => asStr(r.sbSuppCode) === suppCode));
      setTermList(allTerms);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [blocked, suppCode]);

  useEffect(() => { if (modalTab) load(); }, [modalTab, load]);

  const termName = (code: string) =>
    asStr(termList.find(r => asStr(r.termCode) === code)?.termName) || code;

  // Terms not yet attached to this supplier.
  const termOptions = termList
    .filter(t => !terms.some(r => asStr(r.stTermCode) === asStr(t.termCode)))
    .map(t => ({ value: asStr(t.termCode), label: asStr(t.termName), hint: asStr(t.termCode) }));

  const saveTerm = async () => {
    if (!termDraft) return setErr('Choose a term.');
    setSaving(true); setErr('');
    try {
      await createMaster('supplierterm', { stSuppCode: suppCode, stTermCode: termDraft, stFrzFlag: false });
      setTermDraft(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setSaving(false); }
  };

  const saveBank = async () => {
    if (!bankDraft) return;
    if (!bankDraft.bnkId.trim()) return setErr('Enter a bank id.');
    if (!bankDraft.branch.trim()) return setErr('Enter a branch.');
    setSaving(true); setErr('');
    try {
      await createMaster('supplierbank', {
        sbSuppCode: suppCode, sbBnkId: bankDraft.bnkId.trim(),
        sbBranch: bankDraft.branch.trim(), sbAcntNo: bankDraft.acntNo.trim(), sbFrzFlag: false,
      });
      setBankDraft(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setSaving(false); }
  };

  const removeTerm = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('supplierterm', rowId(r, ['stSuppCode', 'stTermCode'])); load(); }
    catch (e) { setErr((e as Error).message); }
  };
  const removeBank = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('supplierbank', rowId(r, ['sbSuppCode', 'sbBnkId'])); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const cell = 'w-full px-2 py-1 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';

  const startAdd = () => {
    if (blocked) { setErr('Save the supplier first — its terms and banks are stored against it.'); return; }
    setErr('');
    if (tab === 'terms') setTermDraft('');
    else setBankDraft({ bnkId: '', branch: '', acntNo: '' });
  };
  const adding = tab === 'terms' ? termDraft != null : bankDraft != null;

  const rowCount = tab === 'terms' ? terms.length : banks.length;

  return (
    // Same shell used by CustomerCompanies / DivisionDepartments / SalesmanScope.
    <div className="-m-5 bg-white px-3 pt-3 flex flex-col min-h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* Rail — one pill per child grid. Clicking opens the centred modal. */}
      <nav className="flex flex-col gap-2 w-full">
        {(['terms', 'banks'] as Tab[]).map(t => {
          const active = modalTab === t;
          const meta = NAV_META[t];
          const Icon = meta.icon;
          const count = t === 'terms' ? terms.length : banks.length;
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
          className="relative w-[620px] max-w-[92vw] h-[min(560px,85vh)] bg-white shadow-2xl rounded-2xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white shadow-sm shrink-0" style={{ background: GRADIENT }}>
              <Layers size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Supplier</p>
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
            <p className="text-xs text-slate-400 max-w-[240px]">
              Save the supplier first — its terms and banks are stored against it.
            </p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : tab === 'terms' ? (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10">
              <tr className="border-b border-slate-200">
                <th className={`${th} text-left`}>Payment Term</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {terms.length === 0 && termDraft == null && (
                <tr><td colSpan={2} className="px-3 py-10 text-center text-xs text-slate-400">No payment terms yet.</td></tr>
              )}
              {terms.map(r => {
                const id = rowId(r, ['stSuppCode', 'stTermCode']);
                const frozen = r.stFrzFlag === true;
                return (
                  <tr key={id} className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      {termName(asStr(r.stTermCode))}
                    </td>
                    <td className="pr-2">
                      <button type="button" onClick={() => removeTerm(r)} title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {termDraft != null && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2">
                    <SearchableSelect
                      value={termDraft}
                      onChange={v => setTermDraft(v)}
                      options={termOptions}
                      size="sm"
                      placeholder="Term…"
                      emptyText="All terms added"
                    />
                  </td>
                  <td className="pr-2">
                    <div className="flex flex-col gap-1">
                      <button type="button" onClick={saveTerm} disabled={saving} title="Save"
                        className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      </button>
                      <button type="button" onClick={() => { setTermDraft(null); setErr(''); }} title="Cancel"
                        className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white">
                        <X size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10">
              <tr className="border-b border-slate-200">
                <th className={`${th} text-left`}>Bank ID</th>
                <th className={`${th} text-left`}>Branch</th>
                <th className={`${th} text-left`}>Account No.</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {banks.length === 0 && bankDraft == null && (
                <tr><td colSpan={4} className="px-3 py-10 text-center text-xs text-slate-400">No bank accounts yet.</td></tr>
              )}
              {banks.map(r => {
                const id = rowId(r, ['sbSuppCode', 'sbBnkId']);
                const frozen = r.sbFrzFlag === true;
                return (
                  <tr key={id} className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{asStr(r.sbBnkId)}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{asStr(r.sbBranch)}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{asStr(r.sbAcntNo)}</td>
                    <td className="pr-2">
                      <button type="button" onClick={() => removeBank(r)} title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {bankDraft != null && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2">
                    <input className={cell} placeholder="Bank id" value={bankDraft.bnkId}
                      onChange={e => setBankDraft({ ...bankDraft, bnkId: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={cell} placeholder="Branch" value={bankDraft.branch}
                      onChange={e => setBankDraft({ ...bankDraft, branch: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={cell} placeholder="Account no." value={bankDraft.acntNo}
                      onChange={e => setBankDraft({ ...bankDraft, acntNo: e.target.value })}
                      onKeyDown={e => e.key === 'Enter' && saveBank()} />
                  </td>
                  <td className="pr-2">
                    <div className="flex flex-col gap-1">
                      <button type="button" onClick={saveBank} disabled={saving} title="Save"
                        className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      </button>
                      <button type="button" onClick={() => { setBankDraft(null); setErr(''); }} title="Cancel"
                        className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white">
                        <X size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}
