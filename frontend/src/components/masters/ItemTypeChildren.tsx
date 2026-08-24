// Sub-type child grid for the Item Type form — OM_ITEM_SUB_TYPE. Mounted via
// MasterConfig.renderExtra; reuses the generic "itemsubtype" master endpoints,
// filtered to the current item type.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, AlertTriangle } from 'lucide-react';
import {
  listMaster, createMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import type { MasterExtraProps } from '../../lib/masters/registry';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const asStr = (v: unknown) => (v == null ? '' : String(v));

export default function ItemTypeChildren({ row, config, isNew }: MasterExtraProps) {
  const itCode = asStr(row[config.keyFields[0]]);
  const blocked = isNew || !itCode;

  const [rows, setRows] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<{ code: string; name: string; shortName: string } | null>(null);

  const load = useCallback(async () => {
    if (blocked) { setRows([]); return; }
    setLoading(true); setErr('');
    try {
      const all = await listMaster('itemsubtype', true);
      setRows(all.filter(r => asStr(r.istItCode) === itCode));
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [blocked, itCode]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!draft) return;
    if (!draft.code.trim()) return setErr('Enter a sub-type code.');
    if (!draft.name.trim()) return setErr('Enter a name.');
    if (!draft.shortName.trim()) return setErr('Enter a short name.');
    setSaving(true); setErr('');
    try {
      await createMaster('itemsubtype', {
        istItCode: itCode, istCode: draft.code.trim().toUpperCase(),
        istName: draft.name.trim(), istShortName: draft.shortName.trim(), istFrzFlag: false,
      });
      setDraft(null);
      load();
    } catch (e) {
      const a = e as ApiError;
      setErr(a?.field ? a.message : (e as Error).message);
    } finally { setSaving(false); }
  };

  const remove = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('itemsubtype', rowId(r, ['istItCode', 'istCode'])); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const cell = 'w-full px-2 py-1 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';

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
          <h3 className="text-sm font-semibold text-slate-800">Sub Types</h3>
          <p className="text-xs text-slate-400 truncate">{rows.length} sub-type{rows.length === 1 ? '' : 's'}</p>
        </div>
        <button
          type="button"
          onClick={() => { if (blocked) { setErr('Save the item type first.'); return; } setErr(''); setDraft({ code: '', name: '', shortName: '' }); }}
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
            <p className="text-xs text-slate-400 max-w-[230px]">Save the item type first — sub-types are stored against it.</p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : (
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10">
              <tr className="border-b border-slate-200">
                <th className={`${th} text-left w-[90px]`}>Code</th>
                <th className={`${th} text-left`}>Name</th>
                <th className={`${th} text-left`}>Short Name</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !draft && (
                <tr><td colSpan={4} className="px-3 py-10 text-center text-xs text-slate-400">No sub-types yet.</td></tr>
              )}
              {rows.map(r => {
                const id = rowId(r, ['istItCode', 'istCode']);
                const frozen = r.istFrzFlag === true;
                return (
                  <tr key={id} className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{asStr(r.istCode)}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{asStr(r.istName)}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{asStr(r.istShortName)}</td>
                    <td className="pr-2">
                      <button type="button" onClick={() => remove(r)} title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {draft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2">
                    <input className={`${cell} uppercase`} placeholder="Code" value={draft.code}
                      onChange={e => setDraft({ ...draft, code: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={cell} placeholder="Name" value={draft.name}
                      onChange={e => setDraft({ ...draft, name: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={cell} placeholder="Short name" value={draft.shortName}
                      onChange={e => setDraft({ ...draft, shortName: e.target.value })}
                      onKeyDown={e => e.key === 'Enter' && save()} />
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
