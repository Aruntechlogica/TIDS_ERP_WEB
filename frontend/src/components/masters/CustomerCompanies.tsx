// Per-company credit-limit CHILD GRID for the Customer form. Mounted generically via
// MasterConfig.renderExtra. OM_CUST_COMP is registered as the "customercomp"
// master, so this reuses the generic endpoints.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, AlertTriangle } from 'lucide-react';
import {
  listMaster, createMaster, updateMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import type { MasterExtraProps } from '../../lib/masters/registry';
import SearchableSelect from '../SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const KEY_FIELDS = ['ccoCustCode', 'ccoCompCode'];

const asStr = (v: unknown) => (v == null ? '' : String(v));
const asNum = (v: unknown) => (v == null || v === '' ? 0 : Number(v));

export default function CustomerCompanies({ row, config, isNew }: MasterExtraProps) {
  const custCode = asStr(row[config.keyFields[0]]);

  const [rows, setRows] = useState<MasterRow[]>([]);
  const [companies, setCompanies] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState<MasterRow | null>(null);
  const [saving, setSaving] = useState(false);

  // Which existing row's limit is being edited, and its working value.
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const load = useCallback(async () => {
    if (isNew || !custCode) { setRows([]); return; }
    setLoading(true); setErr('');
    try {
      const [all, comps] = await Promise.all([listMaster('customercomp', true), listMaster('company')]);
      setRows(all.filter(r => asStr(r.ccoCustCode) === custCode));
      setCompanies(comps);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [isNew, custCode]);

  useEffect(() => { load(); }, [load]);

  const compName = (code: string) =>
    asStr(companies.find(c => asStr(c.compCode) === code)?.compName) || code;

  // Companies not yet given a limit for this customer.
  const options = companies
    .filter(c => !rows.some(r => asStr(r.ccoCompCode) === asStr(c.compCode)))
    .map(c => ({ value: asStr(c.compCode), label: asStr(c.compName), hint: asStr(c.compCode) }));

  const save = async () => {
    if (!draft) return;
    if (!asStr(draft.ccoCompCode)) return setErr('Choose a company.');
    setSaving(true); setErr('');
    try {
      await createMaster('customercomp', {
        ccoCustCode: custCode,
        ccoCompCode: draft.ccoCompCode,
        ccoCreditLimit: asNum(draft.ccoCreditLimit),
        ccoFrzFlag: false,
      });
      setDraft(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setSaving(false); }
  };

  /** Commit an inline edit of one row's credit limit. */
  const saveLimit = async (r: MasterRow) => {
    const id = rowId(r, KEY_FIELDS);
    if (asNum(editValue) === asNum(r.ccoCreditLimit)) { setEditing(null); return; }
    setErr('');
    try {
      await updateMaster('customercomp', id, { ...r, ccoCreditLimit: asNum(editValue) });
      setEditing(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    }
  };

  const remove = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('customercomp', rowId(r, KEY_FIELDS)); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const fmt = (n: unknown) => Number(asNum(n)).toLocaleString(undefined, { minimumFractionDigits: 2 });

  // The child is keyed by the customer, so the customer row must exist first.
  const blocked = isNew || !custCode;

  const cell = 'w-full px-2 py-1 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';
  // The grid is table-fixed and the numeric/action columns are pinned narrow, so the
  // company name — and its dropdown on the new row — gets all the remaining width.

  return (
    <div className="flex flex-col h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}

      <div className="flex items-center justify-between mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">Company Credit Limits</h3>
          <p className="text-xs text-slate-400 truncate">{rows.length} compan{rows.length === 1 ? 'y' : 'ies'}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (blocked) { setErr('Save the customer first — credit limits are stored against it.'); return; }
            setErr(''); setDraft({ ccoCompCode: '', ccoCreditLimit: 0 });
          }}
          disabled={!!draft || blocked}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
          style={{ background: GRADIENT }}
        >
          <Plus size={13} /> Add
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
        {blocked ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 py-10">
            <AlertTriangle size={22} className="text-amber-400" />
            <p className="text-xs text-slate-400 max-w-[230px]">
              Save the customer first — credit limits are stored against it.
            </p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10">
              <tr className="border-b border-slate-200">
                <th className={`${th} text-left`}>Company</th>
                <th className={`${th} text-right w-[104px]`}>Credit Limit</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !draft && (
                <tr>
                  <td colSpan={3} className="px-3 py-10 text-center text-xs text-slate-400">
                    No credit limits yet.
                  </td>
                </tr>
              )}

              {rows.map(r => {
                const id = rowId(r, KEY_FIELDS);
                const frozen = r.ccoFrzFlag === true;
                return (
                  <tr key={id} className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      {compName(asStr(r.ccoCompCode))}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {editing === id ? (
                        <input
                          autoFocus
                          type="number"
                          className={`${cell} text-right`}
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          onBlur={() => saveLimit(r)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') saveLimit(r);
                            if (e.key === 'Escape') setEditing(null);
                          }}
                        />
                      ) : (
                        // Click the figure to edit it in place — the usual child-grid gesture.
                        <button
                          type="button"
                          disabled={frozen}
                          onClick={() => { setEditing(id); setEditValue(asStr(r.ccoCreditLimit)); }}
                          className="w-full text-right text-xs font-medium text-slate-600 tabular-nums px-1 py-1 rounded hover:bg-white hover:ring-1 hover:ring-slate-200 disabled:hover:bg-transparent disabled:hover:ring-0"
                        >
                          {fmt(r.ccoCreditLimit)}
                        </button>
                      )}
                    </td>
                    <td className="pr-2">
                      <button
                        type="button"
                        onClick={() => remove(r)}
                        title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {/* New-row editor, inline at the foot of the grid. */}
              {draft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2">
                    <SearchableSelect
                      value={asStr(draft.ccoCompCode)}
                      onChange={v => setDraft({ ...draft, ccoCompCode: v })}
                      options={options}
                      size="sm"
                      placeholder="Company…"
                      emptyText="All companies added"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      className={`${cell} text-right`}
                      type="number"
                      placeholder="0.00"
                      value={asStr(draft.ccoCreditLimit)}
                      onChange={e => setDraft({ ...draft, ccoCreditLimit: e.target.value })}
                      onKeyDown={e => e.key === 'Enter' && save()}
                    />
                  </td>
                  <td className="pr-2">
                    <div className="flex flex-col gap-1">
                      <button type="button" onClick={save} disabled={saving} title="Save"
                        className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      </button>
                      <button type="button" onClick={() => { setDraft(null); setErr(''); }} title="Cancel"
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
  );
}
