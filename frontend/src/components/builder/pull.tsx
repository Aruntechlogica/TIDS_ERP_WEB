// The Pull card: a header dropdown that brings the picked document's lines into a grid (FLD_PULL) —
// the Sales Invoice's Item Pull from its Sales Order, set up by questions instead of SQL. Four steps:
// which grid, which list of lines, which list column fills which grid field, and whether the lines
// arrive at once or are ticked in a window. Every answer is written straight to FLD_PULL, so it saves
// and publishes with the rest of the draft; the rules live in lib/ui/pullCard.ts.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Download, Loader2, Plus, Sparkles, Trash2, Zap } from 'lucide-react';
import { tableColumns, type Draft, type Row } from '../../lib/ui/designer';
import { parsePull, pullProblems, suggestMap, writePull, type PullDef, type PullText } from '../../lib/ui/pullCard';
import { Fold, Segment, TextIn } from './controls';
import { input, labelOf, NUMERIC, str } from './util';
import { paramColumns } from './lookupDeps';
import { LookupWizard } from './lookup';

const extrasOf = (l: Row | undefined) => str(l?.LKP_EXTRA_COLS).split(',').map(x => x.trim().toUpperCase()).filter(Boolean);

export function PullCard({ f, draft, set, add, editLookup }: {
  f: Row;
  draft: Draft;
  set: (col: string) => (v: unknown) => void;
  add: (table: string, row: Row) => void;
  editLookup: (row: Row, col: string, value: unknown) => void;
}) {
  const [open, setOpen] = useState(false);
  const [wizard, setWizard] = useState(false);
  const [cols, setCols] = useState<Record<string, string[]>>({});
  const [loadingCols, setLoadingCols] = useState(false);

  const parsed = parsePull(f.FLD_PULL);
  const def = parsed && parsed !== 'broken' ? parsed.def : null;
  const raw = parsed && parsed !== 'broken' ? parsed.raw : {};
  const save = (next: PullDef) => set('FLD_PULL')(writePull(next, raw));
  const patch = (p: Partial<PullDef>) => def && save({ ...def, ...p });

  const grids = draft.sources.filter(s => s.SRC_ROLE !== 'MAIN').map(s => ({
    id: str(s.SRC_ID),
    label: str(draft.sections.find(x => x.SEC_SRC === s.SRC_ID)?.SEC_TITLE_EN) || str(s.SRC_ID),
  }));
  const lineFields = useMemo(() => draft.fields
    .filter(x => def && x.FLD_SRC === def.into && x.FLD_COLUMN)
    .sort((a, b) => (Number(a.FLD_SEQ) || 0) - (Number(b.FLD_SEQ) || 0)), [draft.fields, def?.into]);   // eslint-disable-line react-hooks/exhaustive-deps
  const fieldName = (id: string) => labelOf(draft.fields.find(x => x.FLD_SRC === def?.into && x.FLD_ID === id) ?? { FLD_ID: id });

  // Lists that can narrow their rows to one document: those with a param.
  const lists = draft.lookups.filter(l => Object.keys(paramColumns(l)).length > 0);
  const lookup = def ? draft.lookups.find(l => l.LKP_ID === def.lookup) : undefined;
  const params = Object.entries(paramColumns(lookup));
  const extras = extrasOf(lookup);
  const source = str(lookup?.LKP_SOURCE);

  // The list's view columns, read once per view: any of them can fill a grid field.
  useEffect(() => {
    if (!open || !source || cols[source]) return;
    let live = true;
    setLoadingCols(true);
    tableColumns(source)
      .then(t => { if (live) setCols(c => ({ ...c, [source]: t.columns.map(x => x.name.toUpperCase()) })); })
      .catch(() => { if (live) setCols(c => ({ ...c, [source]: [] })); })
      .finally(() => { if (live) setLoadingCols(false); });
    return () => { live = false; };
  }, [open, source]);   // eslint-disable-line react-hooks/exhaustive-deps
  const columns = [...new Set([...(cols[source] ?? []), ...extras])];

  // A column the list doesn't send yet is added to its extra columns, so Publish never refuses the pull.
  const sendColumns = (wanted: string[]) => {
    if (!lookup) return;
    const missing = [...new Set(wanted.map(c => c.toUpperCase()))].filter(c => !extras.includes(c) && c !== str(lookup.LKP_VALUE_COL).toUpperCase() && c !== str(lookup.LKP_LABEL_COL).toUpperCase());
    if (missing.length) editLookup(lookup, 'LKP_EXTRA_COLS', [...extras, ...missing].join(','));
  };
  const mapField = (field: string, col: string) => {
    if (!def) return;
    const map = { ...def.map };
    if (col) map[field] = col; else delete map[field];
    if (col) sendColumns([col]);
    // A window field that is no longer filled is let go.
    const drop = (k?: string) => (k && !(k in map) ? undefined : k);
    save({ ...def, map, qty: drop(def.qty), qtyLs: drop(def.qtyLs), match: drop(def.match) });
  };
  const suggest = () => {
    if (!def) return;
    const map = suggestMap(lineFields.map(x => ({ id: str(x.FLD_ID), column: str(x.FLD_COLUMN) })), columns, def.map);
    sendColumns(Object.values(map));
    const qty = def.qty ?? Object.keys(map).find(id => /QTY$/.test(str(lineFields.find(x => x.FLD_ID === id)?.FLD_COLUMN)));
    save({ ...def, map, qty: def.window ? qty : def.qty });
  };
  const chooseList = (id: string) => {
    if (!def) return;
    const l = draft.lookups.find(x => x.LKP_ID === id);
    const ps = Object.keys(paramColumns(l));
    save({ ...def, lookup: id, param: ps.length === 1 ? ps[0] : ps.includes(def.param) ? def.param : '' });
  };

  const mappedIds = def ? Object.keys(def.map) : [];
  const problems = def ? pullProblems(def, {
    grids: grids.map(g => g.id), lineFields: lineFields.map(x => str(x.FLD_ID)), lookup, params: params.map(([p]) => p), extras,
  }, fieldName) : [];

  const summary = parsed === 'broken' ? 'The stored setting can’t be read — remove it and set it up again'
    : !def ? 'Picking a document fills nothing else'
    : `${grids.find(g => g.id === def.into)?.label ?? (def.into || '?')} ← ${def.lookup || 'no list yet'} · ${def.window ? `picked in a window (${def.button?.en || 'Item Pull'})` : 'filled at once'} · ${mappedIds.length} column${mappedIds.length === 1 ? '' : 's'}${problems.length ? ' · needs attention' : ''}`;

  const start = () => save({
    into: grids[0]?.id ?? '', lookup: '', param: '', map: {}, window: true,
    button: { en: 'Item Pull' }, title: { en: 'Item Pull' },
  });

  const step = (n: number, title: string) => (
    <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-slate-600">
      <span className="h-4 w-4 rounded-full bg-[#2a54c0] text-white text-[10px] flex items-center justify-center shrink-0">{n}</span>{title}
    </div>
  );
  const fieldSelect = (value: string | undefined, onChange: (v: string | undefined) => void, choices: string[], empty: string) => (
    <select value={value ?? ''} onChange={e => onChange(e.target.value || undefined)} className={`${input} py-1.5`}>
      <option value="">{empty}</option>
      {choices.map(id => <option key={id} value={id}>{fieldName(id)}</option>)}
    </select>
  );
  const textPair = (t: PullText | undefined, onChange: (t: PullText) => void, placeholder: string) => (
    <div className="grid grid-cols-2 gap-1.5">
      <TextIn value={t?.en} onChange={v => onChange({ ...t, en: v ?? undefined })} placeholder={placeholder} className="py-1.5" />
      <TextIn value={t?.ar} onChange={v => onChange({ ...t, ar: v ?? undefined })} placeholder="العربية" rtl className="py-1.5" />
    </div>
  );

  return (
    <Fold title="Pull lines into a grid" summary={summary} open={open} active={!!parsed} onToggle={() => setOpen(!open)}>
      {parsed === 'broken' ? (
        <div className="space-y-2">
          <p className="text-[11px] text-red-600 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />The stored pull isn’t valid JSON, so this card can’t show it.</p>
          <button onClick={() => set('FLD_PULL')(null)} className="flex items-center gap-1 text-xs text-red-600 hover:underline"><Trash2 size={12} /> Remove it</button>
        </div>
      ) : !def ? (
        <div className="space-y-2">
          <p className="text-[11px] text-slate-500">When a user picks a document here (a Sales Order on an invoice), its lines can come into one of this screen’s grids — at once, or ticked in a window with quantities capped at what is left.</p>
          {grids.length === 0
            ? <p className="text-[11px] text-amber-700">This screen has no grid to fill.</p>
            : <button onClick={start} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> Set up a pull</button>}
        </div>
      ) : (
        <div className="space-y-2.5">
          {step(1, 'Grid to fill')}
          <select value={def.into} onChange={e => save({ ...def, into: e.target.value, map: {}, qty: undefined, qtyLs: undefined, match: undefined })} className={`${input} py-1.5`}>
            <option value="">Choose the grid…</option>
            {grids.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>

          {step(2, 'List of lines')}
          <select value={def.lookup} onChange={e => chooseList(e.target.value)} className={`${input} py-1.5`}>
            <option value="">Choose the list…</option>
            {lists.map(l => <option key={str(l.LKP_ID)} value={str(l.LKP_ID)}>{str(l.LKP_ID)} — {str(l.LKP_SOURCE)}</option>)}
            {lookup && !lists.includes(lookup) && <option value={def.lookup}>{def.lookup} — {source}</option>}
          </select>
          <button onClick={() => setWizard(true)} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> New list from a table or view…</button>
          {lookup && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-slate-500 truncate">
                {source} · {params.length ? `narrowed by ${params.map(([, c]) => c).join(', ')}` : 'takes no value'} · {lookup.LKP_CACHE === 'NONE' ? 'live' : 'kept in memory'}
              </p>
              {lookup.LKP_CACHE !== 'NONE' && (
                <button onClick={() => editLookup(lookup, 'LKP_CACHE', 'NONE')} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline">
                  <Zap size={12} /> Make it live (read fresh quantities every time)
                </button>
              )}
              {params.length > 1 && (
                <label className="block">
                  <span className="block text-[11px] text-slate-500 mb-1">The picked {labelOf(f)} fills</span>
                  <select value={def.param} onChange={e => patch({ param: e.target.value })} className={`${input} py-1.5`}>
                    <option value="">Choose…</option>
                    {params.map(([p, c]) => <option key={p} value={p}>{c}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}

          {def.into && lookup && (
            <>
              <div className="flex items-center">
                {step(3, 'Columns')}
                <button onClick={suggest} disabled={loadingCols} className="ml-auto flex items-center gap-1 text-[11px] text-[#2a54c0] hover:underline disabled:opacity-50">
                  {loadingCols ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} Suggest
                </button>
              </div>
              <div className="space-y-1">
                {lineFields.map(x => {
                  const id = str(x.FLD_ID);
                  return (
                    <div key={id} className="flex items-center gap-1.5 text-[12px]">
                      <span className={`flex-1 min-w-0 truncate ${def.map[id] ? 'text-slate-700' : 'text-slate-400'}`}>{labelOf(x)}</span>
                      <ArrowLeft size={11} className="text-slate-300 shrink-0" />
                      <select value={def.map[id] ?? ''} onChange={e => mapField(id, e.target.value)} className={`${input} py-1 w-36 font-mono text-[11px]`}>
                        <option value="">— not filled</option>
                        {columns.map(c => <option key={c} value={c}>{c}</option>)}
                        {def.map[id] && !columns.includes(def.map[id].toUpperCase()) && <option value={def.map[id]}>{def.map[id]}</option>}
                      </select>
                    </div>
                  );
                })}
              </div>

              {step(4, 'How the lines arrive')}
              <Segment value={def.window ? 'window' : 'once'} onChange={v => patch({ window: v === 'window' })}
                options={[['once', 'Fill the grid at once'], ['window', 'Pick lines in a window']]} />
              <p className="text-[11px] text-slate-400">
                {def.window
                  ? 'A button on the grid opens the open lines; the user ticks them and sets quantities, never above what is left.'
                  : 'Picking a document replaces the grid with its lines.'}
              </p>
              {def.window && (
                <div className="space-y-2">
                  <label className="block">
                    <span className="block text-[11px] text-slate-500 mb-1">Quantity (capped at what is left)</span>
                    {fieldSelect(def.qty, v => patch({ qty: v, qtyLs: v ? def.qtyLs : undefined }),
                      mappedIds.filter(id => NUMERIC.has(str(lineFields.find(x => x.FLD_ID === id)?.FLD_WIDGET))), 'No quantity')}
                  </label>
                  {def.qty && (
                    <label className="block">
                      <span className="block text-[11px] text-slate-500 mb-1">Loose quantity (optional)</span>
                      {fieldSelect(def.qtyLs, v => patch({ qtyLs: v }), mappedIds.filter(id => id !== def.qty && NUMERIC.has(str(lineFields.find(x => x.FLD_ID === id)?.FLD_WIDGET))), 'None')}
                    </label>
                  )}
                  <label className="block">
                    <span className="block text-[11px] text-slate-500 mb-1">Same line (pulling it again adds to its row)</span>
                    {fieldSelect(def.match, v => patch({ match: v }), mappedIds, 'Always add a new row')}
                  </label>
                  <div>
                    <span className="block text-[11px] text-slate-500 mb-1">Button</span>
                    {textPair(def.button, t => patch({ button: t }), 'Item Pull')}
                  </div>
                  <div>
                    <span className="block text-[11px] text-slate-500 mb-1">Window title</span>
                    {textPair(def.title, t => patch({ title: t }), `Pull from ${labelOf(f)}`)}
                  </div>
                </div>
              )}
            </>
          )}

          {problems.length > 0 ? (
            <ul className="space-y-1 rounded-md bg-red-50/60 border border-red-100 p-2">
              {problems.map(p => <li key={p} className="flex gap-1.5 text-[11px] text-red-700"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{p}</li>)}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-emerald-700">
              <Check size={12} /> Ready. {def.window ? <>Users get a <Download size={11} className="inline" /> {def.button?.en || 'Item Pull'} button on the grid.</> : 'Picking a document fills the grid.'}
            </p>
          )}
          <button onClick={() => set('FLD_PULL')(null)} className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-600"><Trash2 size={12} /> Remove the pull</button>
        </div>
      )}

      {wizard && def && (
        <LookupWizard draft={draft} formFields={[f]} deps={[]} onClose={() => setWizard(false)}
          onCreate={l => {
            add('UI_LOOKUP', l.row);
            const ps = Object.keys(paramColumns(l.row));
            save({ ...def, lookup: str(l.row.LKP_ID), param: ps.length === 1 ? ps[0] : '' });
            setWizard(false);
          }} />
      )}
    </Fold>
  );
}
