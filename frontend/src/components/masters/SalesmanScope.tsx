// Company / division assignment panel for the Salesman form. Mounted generically
// via MasterConfig.renderExtra, so nothing here affects other master screens.
//
// Both children are registered masters in their own right — "salesmancomp"
// (OM_SALESMAN_COMP) and "salesmancompdivn" (OM_SALESMAN_COMP_DIVN) — so this
// panel reuses the generic endpoints rather than needing bespoke ones.
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Trash2, Loader2, X, ChevronRight, Building2, RotateCcw } from 'lucide-react';
import {
  listMaster, createMaster, updateMaster, deleteMaster, rowId, type MasterRow,
} from '../../lib/master';
import type { MasterExtraProps } from '../../lib/masters/registry';
import SearchableSelect from '../SearchableSelect';

const ACCENT = '#2a54c0';
const ACCENT_LIGHT = '#6a96f7';
const GRADIENT = `linear-gradient(135deg, ${ACCENT_LIGHT}, ${ACCENT})`;
const COMP_KEYS = ['smcCode', 'smcCompCode'];
const DIVN_KEYS = ['smcdCode', 'smcdCompCode', 'smcdDivnCode'];

const asStr = (v: unknown) => (v == null ? '' : String(v));

export default function SalesmanScope({ row, config, isNew }: MasterExtraProps) {
  const smCode = asStr(row[config.keyFields[0]]);

  const [comps, setComps] = useState<MasterRow[]>([]);
  const [divns, setDivns] = useState<MasterRow[]>([]);
  const [allComps, setAllComps] = useState<MasterRow[]>([]);
  const [allDivns, setAllDivns] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [addComp, setAddComp] = useState('');
  const [addDivnFor, setAddDivnFor] = useState<string | null>(null);
  const [addDivn, setAddDivn] = useState('');
  const [busy, setBusy] = useState(false);

  // The generic list endpoints return every row, so the salesman filter is applied
  // here. Fine at master-data volumes; a server-side filter is the next step if
  // these tables ever grow large.
  const load = useCallback(async () => {
    if (isNew || !smCode) { setComps([]); setDivns([]); return; }
    setLoading(true); setErr('');
    try {
      const [c, d, ac, ad] = await Promise.all([
        listMaster('salesmancomp', true), listMaster('salesmancompdivn', true),
        listMaster('company'), listMaster('division'),
      ]);
      setComps(c.filter(x => asStr(x.smcCode) === smCode));
      setDivns(d.filter(x => asStr(x.smcdCode) === smCode));
      setAllComps(ac);
      setAllDivns(ad);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  }, [isNew, smCode]);

  useEffect(() => { load(); }, [load]);

  const compName = useCallback(
    (code: string) => asStr(allComps.find(c => asStr(c.compCode) === code)?.compName) || code,
    [allComps]);
  const divnName = useCallback(
    (comp: string, code: string) =>
      asStr(allDivns.find(d => asStr(d.compCode) === comp && asStr(d.divnCode) === code)?.divnName) || code,
    [allDivns]);

  // Only offer companies that aren't assigned yet.
  const compOptions = useMemo(() => {
    const taken = new Set(comps.map(c => asStr(c.smcCompCode)));
    return allComps
      .filter(c => !taken.has(asStr(c.compCode)))
      .map(c => ({ value: asStr(c.compCode), label: asStr(c.compName), hint: asStr(c.compCode) }));
  }, [allComps, comps]);

  // Divisions belonging to this company that the salesman doesn't already have.
  const divnOptions = useCallback((comp: string) => {
    const taken = new Set(divns.filter(d => asStr(d.smcdCompCode) === comp).map(d => asStr(d.smcdDivnCode)));
    return allDivns
      .filter(d => asStr(d.compCode) === comp && !taken.has(asStr(d.divnCode)))
      .map(d => ({ value: asStr(d.divnCode), label: asStr(d.divnName), hint: asStr(d.divnCode) }));
  }, [allDivns, divns]);

  const assignComp = async () => {
    // Assignments are keyed by the salesman, so the row must exist first — a
    // typed-but-unsaved code would fail on the foreign key.
    if (isNew || !smCode) {
      setErr(isNew
        ? 'Save the salesman first — assignments are stored against it.'
        : 'Enter a salesman code first.');
      return;
    }
    if (!addComp) return;
    setBusy(true); setErr('');
    try {
      await createMaster('salesmancomp', { smcCode: smCode, smcCompCode: addComp, smcFrzFlag: false });
      setAddComp('');
      load();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const assignDivn = async (comp: string) => {
    if (!addDivn) return;
    setBusy(true); setErr('');
    try {
      await createMaster('salesmancompdivn', {
        smcdCode: smCode, smcdCompCode: comp, smcdDivnCode: addDivn, smcdFrzFlag: false,
      });
      setAddDivn(''); setAddDivnFor(null);
      load();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  // Removing a company takes its division rows with it — leaving them would
  // strand divisions under a company the salesman no longer has.
  const removeComp = async (r: MasterRow) => {
    const comp = asStr(r.smcCompCode);
    setBusy(true); setErr('');
    try {
      for (const d of divns.filter(x => asStr(x.smcdCompCode) === comp)) {
        await deleteMaster('salesmancompdivn', rowId(d, DIVN_KEYS));
      }
      await deleteMaster('salesmancomp', rowId(r, COMP_KEYS));
      load();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  // Freeze/restore rather than add/remove: the row survives a "delete", so the
  // way back is clearing the flag, not creating it again.
  const restoreComp = async (r: MasterRow) => {
    setBusy(true); setErr('');
    try { await updateMaster('salesmancomp', rowId(r, COMP_KEYS), { ...r, smcFrzFlag: false }); load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const restoreDivn = async (r: MasterRow) => {
    setBusy(true); setErr('');
    try { await updateMaster('salesmancompdivn', rowId(r, DIVN_KEYS), { ...r, smcdFrzFlag: false }); load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const removeDivn = async (r: MasterRow) => {
    setBusy(true); setErr('');
    try { await deleteMaster('salesmancompdivn', rowId(r, DIVN_KEYS)); load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-slate-800">Companies &amp; Divisions</h3>
        <p className="text-xs text-slate-400">{comps.length} compan{comps.length === 1 ? 'y' : 'ies'} assigned</p>
      </div>

      {/* Assignments are dropdown-driven, so there are no fields to annotate —
          failures surface as a toast rather than a banner in the panel. */}
      {err && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-start gap-2 px-4 py-3 rounded-lg shadow-lg bg-red-600 text-white text-sm max-w-sm">
          <span className="flex-1">{err}</span>
          <button onClick={() => setErr('')} className="text-white/70 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* Assign a company */}
      <div className="flex items-end gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <SearchableSelect
            value={addComp}
            onChange={setAddComp}
            options={compOptions}
            size="sm"
            placeholder="Add company…"
            emptyText="All companies assigned"
          />
        </div>
        <button
          type="button" onClick={assignComp} disabled={!addComp || busy}
          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white shadow-sm disabled:opacity-50"
          style={{ background: GRADIENT }}
        >
          <Plus size={13} /> Add
        </button>
      </div>

      <div className="flex-1 overflow-auto -mx-1 px-1">
        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
        ) : comps.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-10">No companies assigned yet.</p>
        ) : (
          <div className="space-y-1.5">
            {comps.map(c => {
              const comp = asStr(c.smcCompCode);
              const kids = divns.filter(d => asStr(d.smcdCompCode) === comp);
              const isOpen = open[comp] ?? true;
              return (
                <div key={rowId(c, COMP_KEYS)} className="rounded-lg border border-slate-200/70 bg-white overflow-hidden">
                  <div className="group flex items-center gap-1.5 px-2 py-2">
                    <button type="button" onClick={() => setOpen(o => ({ ...o, [comp]: !isOpen }))}
                      className="shrink-0 p-0.5 rounded text-slate-400 hover:text-[#2a54c0]">
                      <ChevronRight size={13} className={`transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    </button>
                    <Building2 size={13} className="shrink-0 text-slate-400" />
                    <span className={`min-w-0 flex-1 text-sm truncate ${c.smcFrzFlag === true ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      {compName(comp)}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">{kids.length}</span>
                    {c.smcFrzFlag === true ? (
                      <button type="button" onClick={() => restoreComp(c)} disabled={busy}
                        title={`Restore ${compName(comp)}`}
                        className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-emerald-700 border border-emerald-200 hover:bg-emerald-50 transition-all">
                        <RotateCcw size={10} /> Unfreeze
                      </button>
                    ) : (
                      <button type="button" onClick={() => removeComp(c)} disabled={busy}
                        title={`Freeze ${compName(comp)}`}
                        className="shrink-0 p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-amber-600 transition-all">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/40 px-2 py-1.5 space-y-1">
                      {kids.map(d => (
                        <div key={rowId(d, DIVN_KEYS)} className="group flex items-center gap-2 pl-5 pr-1 py-1">
                          <span className={`min-w-0 flex-1 text-xs truncate ${d.smcdFrzFlag === true ? 'text-slate-400 line-through' : 'text-slate-600'}`}>
                            {divnName(comp, asStr(d.smcdDivnCode))}
                          </span>
                          {d.smcdFrzFlag === true ? (
                            <button type="button" onClick={() => restoreDivn(d)} disabled={busy}
                              title="Restore division"
                              className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-emerald-700 border border-emerald-200 hover:bg-emerald-50 transition-all">
                              <RotateCcw size={10} /> Unfreeze
                            </button>
                          ) : (
                            <button type="button" onClick={() => removeDivn(d)} disabled={busy}
                              title="Freeze division"
                              className="shrink-0 p-1 rounded text-slate-300 opacity-0 group-hover:opacity-100 hover:text-amber-600 transition-all">
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      ))}

                      {addDivnFor === comp ? (
                        <div className="flex items-end gap-1.5 pl-5 pr-1 pb-1">
                          <div className="flex-1 min-w-0">
                            <SearchableSelect
                              value={addDivn} onChange={setAddDivn}
                              options={divnOptions(comp)} size="sm"
                              placeholder="Division…" emptyText="No divisions left"
                            />
                          </div>
                          <button type="button" onClick={() => assignDivn(comp)} disabled={!addDivn || busy}
                            className="shrink-0 px-2 py-1 rounded-md text-[11px] font-medium text-white disabled:opacity-50"
                            style={{ background: ACCENT }}>
                            Add
                          </button>
                          <button type="button" onClick={() => { setAddDivnFor(null); setAddDivn(''); }}
                            className="shrink-0 p-1 text-slate-400 hover:text-slate-600"><X size={12} /></button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => { setAddDivnFor(comp); setAddDivn(''); }}
                          className="flex items-center gap-1 pl-5 py-1 text-[11px] text-slate-400 hover:text-[#2a54c0]">
                          <Plus size={11} /> Add division
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
