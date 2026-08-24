// Child grids for the Item Group form — Sub Groups (OM_ITEM_SUB_GROUP) and
// Divisions (OM_ITEM_GROUP_DIVISION). Mounted via MasterConfig.renderExtra; each
// grid reuses its registered child master, filtered to the current item group.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Loader2, Check, X, AlertTriangle } from 'lucide-react';
import {
  listMaster, createMaster, deleteMaster, rowId, ApiError, type MasterRow,
} from '../../lib/master';
import type { MasterExtraProps } from '../../lib/masters/registry';
import SearchableSelect from '../SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const asStr = (v: unknown) => (v == null ? '' : String(v));

type Tab = 'subgroups' | 'divisions';

export default function ItemGroupChildren({ row, config, isNew }: MasterExtraProps) {
  const igCode = asStr(row[config.keyFields[0]]);
  const blocked = isNew || !igCode;

  const [tab, setTab] = useState<Tab>('subgroups');
  const [subs, setSubs] = useState<MasterRow[]>([]);
  const [divs, setDivs] = useState<MasterRow[]>([]);
  const [companies, setCompanies] = useState<MasterRow[]>([]);
  const [divisions, setDivisions] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [subDraft, setSubDraft] = useState<{ code: string; name: string; shortName: string } | null>(null);
  const [divDraft, setDivDraft] = useState<{ compCode: string; divnCode: string; dft: boolean } | null>(null);

  const load = useCallback(async () => {
    if (blocked) { setSubs([]); setDivs([]); return; }
    setLoading(true); setErr('');
    try {
      const [s, d, comps, divns] = await Promise.all([
        listMaster('itemsubgroup', true), listMaster('itemgroupdivision', true),
        listMaster('company'), listMaster('division'),
      ]);
      setSubs(s.filter(r => asStr(r.isgIgCode) === igCode));
      setDivs(d.filter(r => asStr(r.igdCode) === igCode));
      setCompanies(comps);
      setDivisions(divns);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [blocked, igCode]);

  useEffect(() => { load(); }, [load]);

  const compName = (c: string) => asStr(companies.find(r => asStr(r.compCode) === c)?.compName) || c;
  const divnName = (c: string) => asStr(divisions.find(r => asStr(r.divnCode) === c)?.divnName) || c;

  const compOptions = companies.map(c => ({ value: asStr(c.compCode), label: asStr(c.compName), hint: asStr(c.compCode) }));
  // Divisions for the chosen company (division rows carry divnCompCode).
  const divnOptions = divisions
    .filter(d => !divDraft?.compCode || asStr(d.divnCompCode) === divDraft.compCode)
    .map(d => ({ value: asStr(d.divnCode), label: asStr(d.divnName), hint: asStr(d.divnCode) }));

  const saveSub = async () => {
    if (!subDraft) return;
    if (!subDraft.code.trim()) return setErr('Enter a sub-group code.');
    if (!subDraft.name.trim()) return setErr('Enter a name.');
    if (!subDraft.shortName.trim()) return setErr('Enter a short name.');
    setSaving(true); setErr('');
    try {
      await createMaster('itemsubgroup', {
        isgIgCode: igCode, isgCode: subDraft.code.trim().toUpperCase(),
        isgName: subDraft.name.trim(), isgShortName: subDraft.shortName.trim(), isgFrzFlag: false,
      });
      setSubDraft(null); load();
    } catch (e) { const a = e as ApiError; setErr(a?.field ? a.message : (e as Error).message); }
    finally { setSaving(false); }
  };

  const saveDiv = async () => {
    if (!divDraft) return;
    if (!divDraft.compCode) return setErr('Choose a company.');
    if (!divDraft.divnCode) return setErr('Choose a division.');
    setSaving(true); setErr('');
    try {
      await createMaster('itemgroupdivision', {
        igdCode: igCode, igdCompCode: divDraft.compCode, igdDivnCode: divDraft.divnCode,
        igdDftFlag: divDraft.dft, igdFrzFlag: false,
      });
      setDivDraft(null); load();
    } catch (e) { const a = e as ApiError; setErr(a?.field ? a.message : (e as Error).message); }
    finally { setSaving(false); }
  };

  const removeSub = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('itemsubgroup', rowId(r, ['isgIgCode', 'isgCode'])); load(); }
    catch (e) { setErr((e as Error).message); }
  };
  const removeDiv = async (r: MasterRow) => {
    setErr('');
    try { await deleteMaster('itemgroupdivision', rowId(r, ['igdCode', 'igdCompCode', 'igdDivnCode'])); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const cell = 'w-full px-2 py-1 text-sm rounded-md border border-slate-200 bg-white outline-none focus:border-[#6a96f7] focus:ring-2 focus:ring-[#6a96f7]/10';
  const th = 'px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500';

  const startAdd = () => {
    if (blocked) { setErr('Save the item group first.'); return; }
    setErr('');
    if (tab === 'subgroups') setSubDraft({ code: '', name: '', shortName: '' });
    else setDivDraft({ compCode: '', divnCode: '', dft: false });
  };
  const adding = tab === 'subgroups' ? subDraft != null : divDraft != null;

  return (
    <div className="flex flex-col h-full">
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}

      <div className="flex items-center gap-2 mb-3">
        {(['subgroups', 'divisions'] as Tab[]).map(t => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold ${tab === t ? 'text-white shadow-sm' : 'text-slate-500 bg-slate-100 hover:bg-slate-200'}`}
            style={tab === t ? { background: GRADIENT } : undefined}>
            {t === 'subgroups' ? 'Sub Group' : 'Division'}
          </button>
        ))}
        <button type="button" onClick={startAdd} disabled={adding || blocked}
          className="ml-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
          style={{ background: GRADIENT }}>
          <Plus size={13} /> Add
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-xl border border-slate-200/70">
        {blocked ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 py-10">
            <AlertTriangle size={22} className="text-amber-400" />
            <p className="text-xs text-slate-400 max-w-[240px]">Save the item group first — sub-groups and divisions are stored against it.</p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : tab === 'subgroups' ? (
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
              {subs.length === 0 && !subDraft && (
                <tr><td colSpan={4} className="px-3 py-10 text-center text-xs text-slate-400">No sub-groups yet.</td></tr>
              )}
              {subs.map(r => {
                const id = rowId(r, ['isgIgCode', 'isgCode']);
                const frozen = r.isgFrzFlag === true;
                return (
                  <tr key={id} className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{asStr(r.isgCode)}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{asStr(r.isgName)}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{asStr(r.isgShortName)}</td>
                    <td className="pr-2">
                      <button type="button" onClick={() => removeSub(r)} title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all"><Trash2 size={13} /></button>
                    </td>
                  </tr>
                );
              })}
              {subDraft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2"><input className={`${cell} uppercase`} placeholder="Code" value={subDraft.code} onChange={e => setSubDraft({ ...subDraft, code: e.target.value })} /></td>
                  <td className="px-2 py-2"><input className={cell} placeholder="Name" value={subDraft.name} onChange={e => setSubDraft({ ...subDraft, name: e.target.value })} /></td>
                  <td className="px-2 py-2"><input className={cell} placeholder="Short name" value={subDraft.shortName} onChange={e => setSubDraft({ ...subDraft, shortName: e.target.value })} onKeyDown={e => e.key === 'Enter' && saveSub()} /></td>
                  <td className="pr-2">
                    <div className="flex flex-col gap-1">
                      <button type="button" onClick={saveSub} disabled={saving} title="Save" className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>{saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}</button>
                      <button type="button" onClick={() => { setSubDraft(null); setErr(''); }} title="Cancel" className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white"><X size={12} /></button>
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
                <th className={`${th} text-left`}>Company</th>
                <th className={`${th} text-left`}>Division</th>
                <th className={`${th} text-center w-[80px]`}>Default</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {divs.length === 0 && !divDraft && (
                <tr><td colSpan={4} className="px-3 py-10 text-center text-xs text-slate-400">No divisions yet.</td></tr>
              )}
              {divs.map(r => {
                const id = rowId(r, ['igdCode', 'igdCompCode', 'igdDivnCode']);
                const frozen = r.igdFrzFlag === true;
                return (
                  <tr key={id} className={`group border-b border-slate-100 last:border-0 ${frozen ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}>
                    <td className={`px-3 py-2 text-sm truncate ${frozen ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{compName(asStr(r.igdCompCode))}</td>
                    <td className="px-3 py-2 text-sm text-slate-600 truncate">{divnName(asStr(r.igdDivnCode))}</td>
                    <td className="px-3 py-2 text-center text-xs">{r.igdDftFlag === true ? '✓' : ''}</td>
                    <td className="pr-2">
                      <button type="button" onClick={() => removeDiv(r)} title="Delete"
                        className="p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-all"><Trash2 size={13} /></button>
                    </td>
                  </tr>
                );
              })}
              {divDraft && (
                <tr className="border-t border-[#6a96f7]/40 bg-[#6a96f7]/[0.04]">
                  <td className="px-2 py-2">
                    <SearchableSelect value={divDraft.compCode} onChange={v => setDivDraft({ ...divDraft, compCode: v, divnCode: '' })} options={compOptions} size="sm" placeholder="Company…" />
                  </td>
                  <td className="px-2 py-2">
                    <SearchableSelect value={divDraft.divnCode} onChange={v => setDivDraft({ ...divDraft, divnCode: v })} options={divnOptions} size="sm" placeholder="Division…" emptyText={divDraft.compCode ? 'No divisions' : 'Pick company first'} />
                  </td>
                  <td className="px-2 py-2 text-center">
                    <input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#2a54c0]" checked={divDraft.dft} onChange={e => setDivDraft({ ...divDraft, dft: e.target.checked })} />
                  </td>
                  <td className="pr-2">
                    <div className="flex flex-col gap-1">
                      <button type="button" onClick={saveDiv} disabled={saving} title="Save" className="p-1 rounded text-white disabled:opacity-60" style={{ background: ACCENT }}>{saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}</button>
                      <button type="button" onClick={() => { setDivDraft(null); setErr(''); }} title="Cancel" className="p-1 rounded text-slate-400 hover:text-slate-600 border border-slate-200 bg-white"><X size={12} /></button>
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
