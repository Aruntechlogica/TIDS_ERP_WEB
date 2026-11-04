// Screen Designer → "Masters from tables": the master menus that have no metadata screen yet, each with
// the table it maintains, made into screens in one sitting. Each ticked row is one call to
// POST /api/ui/designer/masters/from-table — the Master template, lookups for the table's foreign keys,
// the menu links and (optionally) Publish — run one after another so every row reports as it finishes.
// Running it again is harmless: a screen that exists is left as it is.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, ExternalLink, Loader2, Plus, Rocket, Table2 } from 'lucide-react';
import { Modal } from './controls';
import { GRADIENT, input } from './util';
import { findTables, masterFromTable, type MasterFromTableResult } from '../../lib/ui/designer';
import { MASTER_CANDIDATES, parseMenus, rowProblem, suggestScreenId, type Confidence } from '../../lib/ui/masterCatalog';

type Row = {
  key: string; on: boolean; title: string; table: string; screenId: string; menus: string;
  confidence: Confidence; note?: string; running?: boolean; result?: MasterFromTableResult; error?: string;
};

const CONFIDENCE: Record<Confidence, { label: string; cls: string; hint: string }> = {
  high: { label: 'sure', cls: 'bg-emerald-50 text-emerald-700', hint: 'The table is certain.' },
  medium: { label: 'likely', cls: 'bg-sky-50 text-sky-700', hint: 'Strong evidence for this table.' },
  low: { label: 'guess', cls: 'bg-amber-50 text-amber-700', hint: 'A guess from the menu name — check the table before creating.' },
  unknown: { label: 'find table', cls: 'bg-slate-100 text-slate-500', hint: 'The table still has to be found: type part of its name.' },
};

/** Finished rows aren't run again (a created screen would only report "exists"). */
const done = (r: Row) => r.result !== undefined && r.result.status !== 'failed';
const problemOf = (r: Row) => rowProblem({ table: r.table, screenId: r.screenId, menus: parseMenus(r.menus) });

export function MastersFromTables({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => MASTER_CANDIDATES.map(c => ({
    key: c.screenId, on: (c.confidence === 'high' || c.confidence === 'medium') && !!c.table, title: c.title, table: c.table,
    screenId: c.screenId, menus: c.menus.join(', '), confidence: c.confidence, note: c.note,
  })));
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  const added = useRef(0);

  // Table suggestions for whichever table box is being typed in (one shared datalist).
  const [tableQuery, setTableQuery] = useState('');
  const [tableHits, setTableHits] = useState<string[]>([]);
  useEffect(() => {
    const q = tableQuery.trim();
    if (q.length < 2) { setTableHits([]); return; }
    const t = setTimeout(() => { findTables(q).then(r => setTableHits(r.map(x => x.NAME))).catch(() => setTableHits([])); }, 250);
    return () => clearTimeout(t);
  }, [tableQuery]);

  const patch = (key: string, p: Partial<Row>) => setRows(rs => rs.map(r => (r.key === key ? { ...r, ...p } : r)));
  const queue = rows.filter(r => r.on && !done(r) && !problemOf(r));

  const run = async () => {
    setBusy(true);
    stop.current = false;
    for (const r of queue) {
      if (stop.current) break;
      patch(r.key, { running: true, error: undefined, result: undefined });
      try {
        const result = await masterFromTable({
          table: r.table.trim().toUpperCase(), screenId: r.screenId.trim(), title: r.title.trim() || undefined,
          menus: parseMenus(r.menus), publish,
        });
        patch(r.key, { running: false, result, on: result.status === 'failed' });
      } catch (e) {
        patch(r.key, { running: false, error: (e as Error).message });
      }
    }
    setBusy(false);
    onDone();
  };

  const addRow = () => {
    added.current += 1;
    setRows(rs => [...rs, { key: `added${added.current}`, on: true, title: '', table: '', screenId: '', menus: '', confidence: 'unknown' }]);
  };

  const finished = rows.filter(done).length;
  const cell = `${input} py-1.5`;

  return (
    <Modal wide title="Masters from tables" icon={<Table2 size={17} />} onClose={() => { if (!busy) onClose(); }}
      subtitle="Every master menu without a screen yet, with the table it maintains. Tick, check the table, create."
      footer={<>
        <label className="mr-auto flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={publish} disabled={busy} onChange={e => setPublish(e.target.checked)} className="h-4 w-4 accent-[#2a54c0]" />
          Publish each screen (its menus open it at once)
        </label>
        {finished > 0 && <span className="text-xs text-slate-400">{finished} done</span>}
        {busy
          ? <button onClick={() => { stop.current = true; }} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white">Stop after this one</button>
          : <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white">Close</button>}
        <button onClick={run} disabled={busy || queue.length === 0}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm disabled:opacity-50" style={{ background: GRADIENT }}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />}
          {busy ? 'Working…' : `Create ${queue.length} screen${queue.length === 1 ? '' : 's'}`}
        </button>
      </>}>
      <p className="text-xs text-slate-500 mb-3">
        Each screen is built from the <b>Master</b> template: a list with search and a form with every column. Foreign keys become
        dropdowns, and the menus are linked unless they already open another screen. Labels and layout can be refined in the
        designer afterwards. Rows marked <i>guess</i> or <i>find table</i> start unticked: check the table first.
      </p>
      <datalist id="mft-tables">{tableHits.map(t => <option key={t} value={t} />)}</datalist>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] table-fixed text-[13px]">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-10 px-3 py-2" />
              <th className="text-left font-medium px-2 py-2">Screen · result</th>
              <th className="text-left font-medium px-2 py-2 w-[210px]">Table</th>
              <th className="text-left font-medium px-2 py-2 w-[150px]">Screen id</th>
              <th className="text-left font-medium px-2 py-2 w-[190px]">Menus</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(r => {
              const problem = problemOf(r);
              const locked = busy || done(r) || !!r.running;
              const conf = CONFIDENCE[r.confidence];
              return (
                <tr key={r.key} className={r.on ? '' : 'bg-slate-50/50'}>
                  <td className="px-3 py-2 align-top">
                    <input type="checkbox" checked={r.on} disabled={locked} onChange={e => patch(r.key, { on: e.target.checked })}
                      className="mt-2 h-4 w-4 accent-[#2a54c0]" />
                  </td>
                  <td className="px-2 py-2 align-top">
                    <input value={r.title} disabled={locked} placeholder="Title" onChange={e => patch(r.key, { title: e.target.value })} className={cell} />
                    <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                      <span title={conf.hint} className={`text-[10px] px-1.5 py-0.5 rounded ${conf.cls}`}>{conf.label}</span>
                      {r.note && <span className="text-[11px] text-slate-400">{r.note}</span>}
                    </div>
                    <div className="mt-1 text-xs"><Outcome row={r} problem={r.on ? problem : null} /></div>
                  </td>
                  <td className="px-2 py-2 align-top">
                    <input value={r.table} disabled={locked} list="mft-tables" placeholder="e.g. OM_MAKE"
                      onFocus={e => setTableQuery(e.target.value)}
                      onChange={e => { const v = e.target.value.toUpperCase(); patch(r.key, { table: v }); setTableQuery(v); }}
                      onBlur={() => { if (!r.screenId.trim() && r.table.trim()) patch(r.key, { screenId: suggestScreenId(r.table) }); }}
                      className={`${cell} font-mono uppercase`} />
                  </td>
                  <td className="px-2 py-2 align-top">
                    <input value={r.screenId} disabled={locked} placeholder="screen_id" onChange={e => patch(r.key, { screenId: e.target.value.toLowerCase() })}
                      className={`${cell} font-mono`} />
                  </td>
                  <td className="px-2 py-2 align-top">
                    <input value={r.menus} disabled={locked} placeholder="MENU_ID, …" onChange={e => patch(r.key, { menus: e.target.value })}
                      className={`${cell} font-mono`} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button onClick={addRow} disabled={busy} className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#2a54c0] hover:underline disabled:opacity-50">
        <Plus size={13} /> Add another table
      </button>
    </Modal>
  );
}

function Outcome({ row, problem }: { row: Row; problem: string | null }) {
  const r = row.result;
  const open = r?.screenId && (
    <Link to={`/admin/screens/${r.screenId}`} className="inline-flex items-center gap-1 text-[#2a54c0] hover:underline">
      Open <ExternalLink size={11} />
    </Link>
  );
  const extra = r && (
    <div className="mt-0.5 text-[11px] text-slate-400 space-y-0.5">
      {r.menusLinked?.length ? <div>Menus: {r.menusLinked.join(', ')}</div> : null}
      {r.menusSkipped?.map(s => <div key={s} className="text-amber-600">{s}</div>)}
      {r.lookupsCreated ? <div>{r.lookupsCreated} new dropdown list{r.lookupsCreated === 1 ? '' : 's'}</div> : null}
    </div>
  );
  if (row.running) return <span className="inline-flex items-center gap-1.5 text-slate-500"><Loader2 size={13} className="animate-spin" /> Working…</span>;
  if (row.error) return <span className="text-red-600">{row.error}</span>;
  if (!r) return problem ? <span className="text-slate-400">{problem}</span> : null;
  switch (r.status) {
    case 'published':
      return <div><span className="inline-flex items-center gap-1 text-emerald-700 font-medium"><Check size={13} /> Live v{r.version}</span> · {open}{extra}</div>;
    case 'created':
      return (
        <div>
          <span className="inline-flex items-center gap-1 text-amber-700 font-medium"><AlertTriangle size={13} /> Draft</span> · {open}
          <div className="mt-0.5 text-[11px] text-slate-500">{r.errors?.[0] ?? r.message}</div>
          {extra}
        </div>
      );
    case 'exists':
      return <div><span className="text-slate-500">Already there</span> · {open}{extra}</div>;
    default:
      return <span className="text-red-600">{r.message}</span>;
  }
}
