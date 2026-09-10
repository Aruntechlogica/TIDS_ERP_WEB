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

      {/* Right-side drawer — mirrors the Customer / Divisions panel style:
          slim header (icon + label + name), card list, sticky gradient "+ Add"
          footer. Same shell for both Payment Terms and Banks. */}
      {!modalTab ? null : (
      <div className="fixed inset-0 z-50 flex" onClick={() => setModalTab(null)}>
        <div className="flex-1 bg-slate-900/30 backdrop-blur-[1px]" />
        <aside onClick={e => e.stopPropagation()}
          className="w-[520px] max-w-[92vw] h-full bg-white shadow-2xl flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg flex items-center justify-center text-white shadow-sm shrink-0" style={{ background: GRADIENT }}>
              <Layers size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{NAV_META[tab].label.toUpperCase()}</p>
              <h4 className="text-sm font-semibold text-slate-800 truncate">{asStr(row[config.displayField ?? config.keyFields[0]]) || suppCode}</h4>
            </div>
            <button type="button" onClick={() => setModalTab(null)}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100">
              <X size={16} />
            </button>
          </div>

          {/* Tab switcher — segmented control so the user can flip between
              Payment Terms and Banks without leaving the drawer. */}
          <div className="px-5 pt-3 pb-2 border-b border-slate-100">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 w-full">
              {(['terms', 'banks'] as Tab[]).map(t => {
                const active = tab === t;
                const meta = NAV_META[t];
                const Icon = meta.icon;
                const count = t === 'terms' ? terms.length : banks.length;
                return (
                  <button key={t} type="button"
                    onClick={() => { setTab(t); setTermDraft(null); setBankDraft(null); setErr(''); }}
                    className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      active ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                    style={active ? { color: meta.accent } : undefined}>
                    <Icon size={13} />
                    {meta.label}
                    {count > 0 && (
                      <span className={`ml-0.5 px-1.5 py-0 rounded-full text-[10px] font-semibold ${active ? 'bg-slate-100 text-slate-600' : 'bg-slate-200 text-slate-500'}`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Body: card list + inline add form */}
          <div className="flex-1 overflow-auto px-5 py-4 space-y-4">
            {blocked ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <AlertTriangle size={22} className="text-amber-400" />
                <p className="text-xs text-slate-400 max-w-[260px]">
                  Save the supplier first — its terms and banks are stored against it.
                </p>
              </div>
            ) : loading ? (
              <div className="flex justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
            ) : tab === 'terms' ? (
              <>
                {terms.length === 0 && termDraft == null ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <AlertTriangle size={20} className="text-amber-400" />
                    <p className="text-xs text-slate-400">No payment terms attached to this supplier yet.</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {terms.map(r => {
                      const id = rowId(r, ['stSuppCode', 'stTermCode']);
                      const frozen = r.stFrzFlag === true;
                      return (
                        <li key={id}
                          className="group px-3 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-[#6a96f7]/50 hover:shadow-sm transition-all">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-medium truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                {termName(asStr(r.stTermCode))}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">Code {asStr(r.stTermCode)}</p>
                            </div>
                            <button type="button" onClick={() => removeTerm(r)} title="Remove"
                              className="p-1.5 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-all">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {termDraft != null && (
                  <div className="rounded-xl border border-[#6a96f7]/40 bg-[#6a96f7]/[0.03] p-4 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2a54c0]">Add payment term</p>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Term</label>
                      <SearchableSelect placeholder="Choose term…" value={termDraft}
                        onChange={v => setTermDraft(v)} options={termOptions}
                        emptyText="All terms added" />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button type="button" onClick={() => { setTermDraft(null); setErr(''); }}
                        className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                        Cancel
                      </button>
                      <button type="button" onClick={saveTerm} disabled={saving}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium text-white shadow-sm disabled:opacity-60"
                        style={{ background: ACCENT }}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                {banks.length === 0 && bankDraft == null ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <AlertTriangle size={20} className="text-amber-400" />
                    <p className="text-xs text-slate-400">No bank accounts attached to this supplier yet.</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {banks.map(r => {
                      const id = rowId(r, ['sbSuppCode', 'sbBnkId']);
                      const frozen = r.sbFrzFlag === true;
                      return (
                        <li key={id}
                          className="group px-3 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-[#6a96f7]/50 hover:shadow-sm transition-all">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-medium truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{asStr(r.sbBnkId)}</p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {asStr(r.sbBranch)}
                                {r.sbAcntNo ? <> · A/C {asStr(r.sbAcntNo)}</> : null}
                              </p>
                            </div>
                            <button type="button" onClick={() => removeBank(r)} title="Remove"
                              className="p-1.5 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 transition-all">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {bankDraft != null && (
                  <div className="rounded-xl border border-[#6a96f7]/40 bg-[#6a96f7]/[0.03] p-4 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2a54c0]">Add bank</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Bank ID</label>
                        <input className={cell} placeholder="Bank id" value={bankDraft.bnkId}
                          onChange={e => setBankDraft({ ...bankDraft, bnkId: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Branch</label>
                        <input className={cell} placeholder="Branch" value={bankDraft.branch}
                          onChange={e => setBankDraft({ ...bankDraft, branch: e.target.value })} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Account No.</label>
                      <input className={cell} placeholder="Account no." value={bankDraft.acntNo}
                        onChange={e => setBankDraft({ ...bankDraft, acntNo: e.target.value })}
                        onKeyDown={e => e.key === 'Enter' && saveBank()} />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button type="button" onClick={() => { setBankDraft(null); setErr(''); }}
                        className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">
                        Cancel
                      </button>
                      <button type="button" onClick={saveBank} disabled={saving}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium text-white shadow-sm disabled:opacity-60"
                        style={{ background: ACCENT }}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Sticky "+ Add" footer — matches CustomerCompanies drawer. Hidden
              while the inline add form is up (it carries its own Save/Cancel). */}
          {!blocked && !adding && (
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60">
              <button type="button" onClick={startAdd}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white shadow-sm hover:brightness-110"
                style={{ background: GRADIENT }}>
                <Plus size={14} /> Add {tab === 'terms' ? 'payment term' : 'bank'}
              </button>
            </div>
          )}
        </aside>
      </div>
      )}
    </div>
  );
}
