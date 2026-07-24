// Department child grid for the Division form. Mounted generically via
// MasterConfig.renderExtra, so nothing here touches other master screens.
//
// Departments are a registered master in their own right ("department", keyed by
// company + division + department code), so this grid reuses the same generic
// endpoints instead of needing bespoke ones.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, RotateCcw } from 'lucide-react';
import {
  listMaster, createMaster, updateMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import type { MasterExtraProps } from '../../lib/masters/registry';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const KEY_FIELDS = ['compCode', 'divnCode', 'deptCode'];

const asStr = (v: unknown) => (v == null ? '' : String(v));

const blankRow = (compCode: string, divnCode: string): MasterRow => ({
  compCode, divnCode, deptCode: '', deptName: '', deptShortName: '',
  deptHeader: '', deptIncharge: '', frzFlag: false,
});

export default function DivisionDepartments({ row, isNew }: MasterExtraProps) {
  const compCode = asStr(row.compCode);
  const divnCode = asStr(row.divnCode);

  const [rows, setRows] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState<MasterRow | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // The generic list endpoint returns every department, so the parent filter is
  // applied here. Fine at master-data volumes; a server-side filter would be the
  // next step if FM_DEPARTMENT ever grows large.
  const load = useCallback(async () => {
    if (isNew || !compCode || !divnCode) { setRows([]); return; }
    setLoading(true); setErr('');
    try {
      const all = await listMaster('department', true);
      setRows(all.filter(d => asStr(d.compCode) === compCode && asStr(d.divnCode) === divnCode));
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [isNew, compCode, divnCode]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!draft) return;
    // FM_DEPARTMENT declares CODE/NAME/SHORT_NAME/HEADER NOT NULL. Oracle stores an
    // empty string AS NULL, so a blank box here fails with ORA-01400 rather than
    // saving '' — every NOT NULL column has to be checked before sending.
    const fe: Record<string, string> = {};
    for (const [field, label] of [
      ['deptCode', 'Code'], ['deptName', 'Name'],
      ['deptShortName', 'Short name'], ['deptHeader', 'Header'],
    ] as const) {
      if (!asStr(draft[field]).trim()) fe[field] = `${label} is required.`;
    }
    setFieldErr(fe);
    if (Object.keys(fe).length > 0) {
      setErr(Object.keys(fe).length === 1
        ? Object.values(fe)[0]
        : `Please fill ${Object.keys(fe).length} required fields.`);
      return;
    }

    setSaving(true); setErr('');
    try {
      const existing = rows.find(r => asStr(r.deptCode) === asStr(draft.deptCode));
      if (existing) await updateMaster('department', rowId(draft, KEY_FIELDS), draft);
      else await createMaster('department', draft);
      setDraft(null);
      load();
    } catch (e) { showSaveError(e); }
    finally { setSaving(false); }
  };

  /**
   * A save rejected by the database: when the server names a field, show it under
   * that input (see MasterController.SaveError). Only errors that belong to no
   * field fall back to the toast.
   */
  const showSaveError = (e: unknown) => {
    const err = e as ApiError;
    const labels: Record<string, string> = {
      deptCode: 'Code', deptName: 'Name', deptShortName: 'Short name',
      deptHeader: 'Header', deptIncharge: 'In-charge',
    };
    const f = err?.field;
    if (f && labels[f]) {
      setFieldErr(prev => ({ ...prev, [f]: err.message.replace(new RegExp(`^${f}\b`), labels[f]) }));
      setErr('');
    } else {
      setErr((e as Error).message);
    }
  };

  const setField = (name: string, v: string | boolean) => {
    setDraft(d => (d ? { ...d, [name]: v } : d));
    setFieldErr(prev => (prev[name] ? { ...prev, [name]: '' } : prev));
  };

  const remove = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('department', rowId(r, KEY_FIELDS)); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  // Delete freezes rather than removes, so a frozen department is restored by
  // clearing the flag — not re-created (its row is still there).
  const restore = async (r: MasterRow) => {
    setErr('');
    try { await updateMaster('department', rowId(r, KEY_FIELDS), { ...r, frzFlag: false }); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const cell = 'w-full px-2 py-1.5 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const cellCls = (n: string) => fieldErr[n] ? `${cell} border-red-400 bg-red-50/40` : cell;
  const fieldMsg = (n: string) => fieldErr[n]
    ? <span className="block mt-0.5 text-[10px] text-red-600">{fieldErr[n]}</span>
    : null;

  return (
    <div className="flex flex-col h-full">
      {/* Field problems appear under their input; only errors that belong to no
          field (network, conflicts) surface here, out of the form's way. */}
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}
      <div className="flex items-center justify-between mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">Departments</h3>
          <p className="text-xs text-slate-400 truncate">{divnCode ? `${rows.length} under ${divnCode}` : "No division yet"}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isNew || !compCode || !divnCode) {
              setErr(isNew
                ? 'Save the division first — departments are stored against it.'
                : 'Enter the company and division code first.');
              return;
            }
            setErr(''); setFieldErr({}); setDraft(blankRow(compCode, divnCode));
          }}
          disabled={!!draft}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
          style={{ background: GRADIENT }}
        >
          <Plus size={13} /> Add
        </button>
      </div>


      <div className="flex-1 overflow-auto -mx-1 px-1">
        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : rows.length === 0 && !draft ? (
          <p className="text-center text-xs text-slate-400 py-10">No departments yet.</p>
        ) : (
          <div className="space-y-1.5">
            {rows.map(r => (
              <div key={rowId(r, KEY_FIELDS)}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200/70 ${r.frzFlag === true ? 'bg-slate-50' : 'bg-white'}`}>
                <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-500">{asStr(r.deptCode)}</span>
                <span className={`min-w-0 flex-1 text-sm truncate ${r.frzFlag === true ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                  {asStr(r.deptName)}
                </span>
                {r.frzFlag === true ? (
                  <button
                    type="button"
                    onClick={() => restore(r)}
                    title={`Restore ${asStr(r.deptName)}`}
                    className="shrink-0 flex items-center gap-1 px-1.5 py-1 rounded text-[10px] font-medium text-emerald-700 border border-emerald-200 hover:bg-emerald-50 transition-all"
                  >
                    <RotateCcw size={11} /> Unfreeze
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => remove(r)}
                    title={`Freeze ${asStr(r.deptName)}`}
                    className="shrink-0 p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-amber-600 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}

            {draft && (
              <div className="rounded-lg border border-[#6a96f7]/40 bg-[#6a96f7]/[0.04] p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input className={cellCls('deptCode')} placeholder="Code *" maxLength={6} autoFocus
                      value={asStr(draft.deptCode)}
                      onChange={e => setField('deptCode', e.target.value.toUpperCase())} />
                    {fieldMsg('deptCode')}
                  </div>
                  <div>
                    <input className={cellCls('deptShortName')} placeholder="Short name *" maxLength={15}
                      value={asStr(draft.deptShortName)}
                      onChange={e => setField('deptShortName', e.target.value)} />
                    {fieldMsg('deptShortName')}
                  </div>
                </div>
                <div>
                  <input className={cellCls('deptName')} placeholder="Name *" maxLength={30}
                    value={asStr(draft.deptName)}
                    onChange={e => setField('deptName', e.target.value)} />
                  {fieldMsg('deptName')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input className={cellCls('deptHeader')} placeholder="Header *" maxLength={10}
                      value={asStr(draft.deptHeader)}
                      onChange={e => setField('deptHeader', e.target.value)} />
                    {fieldMsg('deptHeader')}
                  </div>
                  <div>
                    <input className={cell} placeholder="In-charge" maxLength={15}
                      value={asStr(draft.deptIncharge)}
                      onChange={e => setField('deptIncharge', e.target.value)} />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" className="h-3.5 w-3.5 rounded border-slate-300 accent-[#2a54c0]"
                    checked={draft.frzFlag === true}
                    onChange={e => setDraft({ ...draft, frzFlag: e.target.checked })} />
                  Freeze?
                </label>
                <div className="flex justify-end gap-2 pt-0.5">
                  <button type="button" onClick={() => { setDraft(null); setErr(''); setFieldErr({}); }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 bg-white">
                    Cancel
                  </button>
                  <button type="button" onClick={save} disabled={saving}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-60"
                    style={{ background: ACCENT }}>
                    {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
