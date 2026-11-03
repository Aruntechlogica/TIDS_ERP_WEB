// The designer's "Lists" tab: every dropdown on the screen that picks from a lookup, what it depends
// on (Country → City → Area), and what's wrong — a param nothing feeds (the list is always empty), a
// dependency on a missing field, a chain that loops. "Fix" wires the missing ones from the schema;
// Edit / Try it opens the list itself.
import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ListTree, Loader2, Pencil, Sparkles } from 'lucide-react';
import { tableColumns, type Draft, type Row } from '../../lib/ui/designer';
import { LookupWizard } from './lookup';
import { chainOf, chainProblems, depsOf, paramColumns, suggestDeps } from './lookupDeps';
import { labelOf, str } from './util';

type Edit = (table: string, row: Row, col: string, value: unknown) => void;

export function ListsTab({ draft, edit }: { draft: Draft; edit: Edit }) {
  const [editing, setEditing] = useState<{ field: Row; lookup: Row } | null>(null);
  const [fixing, setFixing] = useState('');
  const sources = draft.sources.map(s => ({ id: str(s.SRC_ID), table: str(s.SRC_TABLE), main: s.SRC_ROLE === 'MAIN' }));
  const header = draft.fields.filter(f => f.FLD_SRC === 'main');

  /** Wire every param nothing feeds yet: the schema's foreign keys first, then column names. */
  const fix = async (src: { id: string; table: string }) => {
    setFixing(src.id);
    try {
      const fks = (await tableColumns(src.table).catch(() => null))?.fks ?? [];
      const fields = draft.fields.filter(f => f.FLD_SRC === src.id);
      const siblings = fields.filter(x => x.FLD_COLUMN).map(x => ({ id: str(x.FLD_ID), column: str(x.FLD_COLUMN) }));
      for (const f of fields.filter(x => x.FLD_LOOKUP && x.FLD_COLUMN)) {
        const lk = draft.lookups.find(l => l.LKP_ID === f.FLD_LOOKUP);
        const have = depsOf(f);
        const unfed = Object.fromEntries(Object.entries(paramColumns(lk)).filter(([p]) => !have.some(d => d.param === p)));
        if (!Object.keys(unfed).length) continue;
        const more = suggestDeps(str(f.FLD_COLUMN), unfed, siblings.filter(s => s.id !== f.FLD_ID), { fks, lookupTable: str(lk?.LKP_SOURCE) });
        if (more.length) edit('UI_FIELD', f, 'FLD_LOOKUP_DEPS', JSON.stringify([...have, ...more]));
      }
    } finally { setFixing(''); }
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div className="flex items-start gap-3">
        <ListTree size={18} className="text-[#2a54c0] mt-0.5" />
        <div className="text-sm text-slate-600">
          Each dropdown picks from a <b>list</b> kept in the database (a table or view, the code it saves, the name it shows, and the rows it offers).
          A list may <b>depend on</b> other fields — Cities of the chosen Country — and then the field is cleared and its list reloads whenever they change.
          The server checks every pick again when a record is saved.
        </div>
      </div>

      {sources.map(src => {
        const fields = draft.fields.filter(f => f.FLD_SRC === src.id && f.FLD_LOOKUP);
        if (!fields.length) return null;
        const all = draft.fields.filter(f => f.FLD_SRC === src.id);
        const problems = chainProblems(all, draft.lookups);
        const label = (id: string) => (id.startsWith('$parent.') ? `Header: ${labelOf(header.find(x => x.FLD_ID === id.slice(8)))}` : labelOf(all.find(x => x.FLD_ID === id)));
        return (
          <section key={src.id} className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-100">
              <span className="text-sm font-semibold text-slate-700">{src.main ? 'Form' : `Grid ${src.id}`}</span>
              <span className="text-[11px] font-mono text-slate-400">{src.table}</span>
              {problems.length > 0 ? (
                <button onClick={() => fix(src)} disabled={!!fixing}
                  className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#6a96f7]/50 text-xs text-[#2a54c0] hover:bg-[#6a96f7]/10 disabled:opacity-50">
                  {fixing === src.id ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Wire missing dependencies
                </button>
              ) : <span className="ml-auto flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 size={13} /> All lists are fed</span>}
            </div>
            <table className="w-full text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                <tr><th className="text-left px-4 py-2 font-medium">Field</th><th className="text-left px-2 py-2 font-medium">List</th><th className="text-left px-2 py-2 font-medium">Depends on</th><th className="w-10" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fields.map(f => {
                  const lk = draft.lookups.find(l => l.LKP_ID === f.FLD_LOOKUP);
                  const chain = chainOf(str(f.FLD_ID), all);
                  const mine = problems.filter(p => p.field === f.FLD_ID);
                  return (
                    <tr key={str(f.FLD_ID)} className="align-top">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-700">{labelOf(f)}</div>
                        {chain.above.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 mt-1 text-[11px] text-slate-400">
                            {[...chain.above, str(f.FLD_ID)].map((id, i) => (
                              <span key={id} className="flex items-center gap-1">{i > 0 && <ArrowRight size={10} />}{label(id)}</span>
                            ))}
                          </div>
                        )}
                        {mine.map(p => <div key={p.message} className="flex gap-1 mt-1 text-[11px] text-red-600"><AlertTriangle size={11} className="shrink-0 mt-0.5" />{p.message}</div>)}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="font-mono text-[12px] text-slate-600">{str(f.FLD_LOOKUP)}</div>
                        <div className="text-[11px] text-slate-400">{lk ? `${str(lk.LKP_SOURCE)} · ${str(lk.LKP_VALUE_COL)} → ${str(lk.LKP_LABEL_COL)} · ${lk.LKP_CACHE === 'NONE' ? 'searched' : 'cached'}` : 'missing'}</div>
                      </td>
                      <td className="px-2 py-2.5 text-[12px] text-slate-600">
                        {depsOf(f).length === 0 ? <span className="text-slate-300">—</span>
                          : depsOf(f).map(d => <div key={d.param}><span className="font-mono text-[11px] text-slate-400">{paramColumns(lk)[d.param] ?? d.param}</span> ← {label(d.field)}</div>)}
                      </td>
                      <td className="px-2 py-2.5">
                        {lk && <button onClick={() => setEditing({ field: f, lookup: lk })} title="Edit / try the list" className="p-1.5 rounded-md text-slate-400 hover:text-[#2a54c0] hover:bg-slate-50"><Pencil size={14} /></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}

      {!draft.fields.some(f => f.FLD_LOOKUP) && <p className="text-sm text-slate-400">No field on this screen picks from a list yet. In the Builder, make a field a Dropdown and choose "From a master".</p>}

      {editing && (
        <LookupWizard draft={draft} initial={editing.lookup} deps={depsOf(editing.field)}
          formFields={draft.fields.filter(x => x.FLD_SRC === editing.field.FLD_SRC && x !== editing.field)}
          headerFields={editing.field.FLD_SRC === 'main' ? [] : header}
          onClose={() => setEditing(null)}
          onCreate={l => {
            for (const [col, v] of Object.entries(l.row)) if (str(v) !== str(editing.lookup[col])) edit('UI_LOOKUP', editing.lookup, col, v);
            const deps = l.deps.length ? JSON.stringify(l.deps) : null;
            if (str(deps) !== str(editing.field.FLD_LOOKUP_DEPS)) edit('UI_FIELD', editing.field, 'FLD_LOOKUP_DEPS', deps);
            setEditing(null);
          }} />
      )}
    </div>
  );
}
