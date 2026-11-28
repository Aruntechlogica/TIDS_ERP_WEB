// The Pull card: a header dropdown that brings the picked document's lines into a grid (FLD_PULL) —
// the Sales Invoice's Item Pull from its Sales Order, set up by questions instead of SQL. Four steps:
// which grid, which list of lines, which list column fills which grid field, and whether the lines
// arrive at once or are ticked in a window. With the window, a fifth step: one document or several (a
// Sales Invoice pulling from several Sales Orders, kept in OT_INVOICE_REF — FLD_PULL.refs). Every answer is
// written straight to FLD_PULL, so it saves and publishes with the rest of the draft; the rules live in
// lib/ui/pullCard.ts.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Download, Loader2, Plus, Sparkles, Trash2, Zap } from 'lucide-react';
import { tableColumns, type Draft, type Row } from '../../lib/ui/designer';
import { parsePull, pullProblems, suggestMap, writePull, type PullDef, type PullRefsDef, type PullText } from '../../lib/ui/pullCard';
import { Fold, Segment, TextIn, Toggle } from './controls';
import { input, labelOf, NUMERIC, str } from './util';
import { paramColumns } from './lookupDeps';
import { LookupWizard } from './lookup';

const extrasOf = (l: Row | undefined) => str(l?.LKP_EXTRA_COLS).split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
const bySeq = (a: Row, b: Row) => (Number(a.FLD_SEQ) || 0) - (Number(b.FLD_SEQ) || 0);
const shared = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };

/**
 * Which header field feeds each param of the documents list, guessed from names: the field whose column is
 * the list column (CUST_CODE ← INVH_CUST_CODE), preferring the one that shares most of the pull field's own
 * column — so TXN_CODE takes INVH_REF_TXN_CODE (the order type), not the invoice's INVH_TXN_CODE.
 */
function guessParams(params: [string, string][], own: string, header: Row[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [p, col] of params) {
    const pick = header
      .map(h => ({ id: str(h.FLD_ID), column: str(h.FLD_COLUMN).toUpperCase() }))
      .filter(h => h.column === col || h.column.endsWith(`_${col}`))
      .sort((a, b) => shared(b.column, own) - shared(a.column, own) || a.column.length - b.column.length)[0];
    if (pick) out[p] = pick.id;
  }
  return out;
}

export function PullCard({ f, draft, set, add, editLookup }: {
  f: Row;
  draft: Draft;
  set: (col: string) => (v: unknown) => void;
  add: (table: string, row: Row) => void;
  editLookup: (row: Row, col: string, value: unknown) => void;
}) {
  const [open, setOpen] = useState(false);
  const [wizard, setWizard] = useState(false);
  const [refWizard, setRefWizard] = useState(false);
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

  // Several documents (FLD_PULL.refs): kept in one of the screen's own lists (a CHILD source under this
  // field's source), offered by a list narrowed by header fields.
  const refs = def?.refs;
  const ownSrc = str(f.FLD_SRC) || 'main';
  const children = draft.sources.filter(s => s.SRC_ROLE === 'CHILD' && (str(s.SRC_PARENT_SRC) || 'main') === ownSrc).map(s => ({
    id: str(s.SRC_ID),
    label: str(draft.sections.find(x => x.SEC_SRC === s.SRC_ID)?.SEC_TITLE_EN) || str(s.SRC_ID),
  }));
  const headerFields = draft.fields.filter(x => (str(x.FLD_SRC) || 'main') === ownSrc && x.FLD_COLUMN).sort(bySeq);
  const refFields = refs ? draft.fields.filter(x => x.FLD_SRC === refs.into && x.FLD_COLUMN).sort(bySeq) : [];
  const refFieldName = (id: string) => labelOf(refFields.find(x => x.FLD_ID === id) ?? { FLD_ID: id });
  const refLookup = refs ? draft.lookups.find(l => l.LKP_ID === refs.lookup) : undefined;
  const refParams = Object.entries(paramColumns(refLookup));
  const refExtras = extrasOf(refLookup);
  const refSource = str(refLookup?.LKP_SOURCE);

  // A list's view columns, read once per view: any of them can fill a grid (or reference) field.
  const readColumns = (src: string) => {
    if (!open || !src || cols[src]) return undefined;
    let live = true;
    setLoadingCols(true);
    tableColumns(src)
      .then(t => { if (live) setCols(c => ({ ...c, [src]: t.columns.map(x => x.name.toUpperCase()) })); })
      .catch(() => { if (live) setCols(c => ({ ...c, [src]: [] })); })
      .finally(() => { if (live) setLoadingCols(false); });
    return () => { live = false; };
  };
  useEffect(() => readColumns(source), [open, source]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => readColumns(refSource), [open, refSource]);   // eslint-disable-line react-hooks/exhaustive-deps
  const columns = [...new Set([...(cols[source] ?? []), ...extras])];
  const refColumns = [...new Set([...(cols[refSource] ?? []), ...refExtras])];

  // A column the list doesn't send yet is added to its extra columns, so Publish never refuses the pull —
  // its value column too: a pull reads only the extra columns (UiPullRules).
  const sendColumns = (wanted: string[]) => {
    if (!lookup) return;
    const missing = [...new Set(wanted.map(c => c.toUpperCase()))].filter(c => !extras.includes(c));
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

  // ── Several documents ──
  const patchRefs = (p: Partial<PullRefsDef>) => def && refs && save({ ...def, save: true, refs: { ...refs, ...p } });
  const ownColumn = str(f.FLD_COLUMN).toUpperCase();
  const startRefs = () => def && save({
    ...def, window: true, save: true,
    refs: {
      into: children[0]?.id ?? '', lookup: '', params: {}, map: {}, key: '',
      add: { en: `Add ${labelOf(f).toLowerCase()}` }, title: { en: `${labelOf(f)}s` },
    },
  });
  const chooseRefList = (l: Row | undefined, id: string) =>
    patchRefs({ lookup: id, params: guessParams(Object.entries(paramColumns(l)), ownColumn, headerFields) });
  // A column the documents list doesn't send yet is added to its extra columns.
  const sendRefColumns = (wanted: string[]) => {
    if (!refLookup) return;
    const missing = [...new Set(wanted.map(c => c.toUpperCase()))].filter(c => !refExtras.includes(c));
    if (missing.length) editLookup(refLookup, 'LKP_EXTRA_COLS', [...refExtras, ...missing].join(','));
  };
  const mapRef = (field: string, col: string) => {
    if (!refs) return;
    const map = { ...refs.map };
    if (col) map[field] = col; else delete map[field];
    if (col) sendRefColumns([col]);
    patchRefs({ map, key: refs.key && refs.key in map ? refs.key : '' });
  };
  const suggestRefs = () => {
    if (!refs) return;
    const map = suggestMap(refFields.map(x => ({ id: str(x.FLD_ID), column: str(x.FLD_COLUMN) })), refColumns, refs.map);
    const used = new Set(Object.values(map).map(c => c.toUpperCase()));
    // The reference's document id (INVR_REF_SYS_ID) is the list's own value (SOH_SYS_ID) …
    const value = str(refLookup?.LKP_VALUE_COL).toUpperCase();
    const idField = refFields.find(x => /REF_SYS_ID$/.test(str(x.FLD_COLUMN).toUpperCase()));
    if (idField && value && !map[str(idField.FLD_ID)] && !used.has(value)) { map[str(idField.FLD_ID)] = value; used.add(value); }
    // … and its number (INVR_REF_NO) the list's number column (SOH_NO).
    for (const x of refFields.filter(x => /_NO$/.test(str(x.FLD_COLUMN).toUpperCase()) && !map[str(x.FLD_ID)])) {
      const no = refColumns.find(c => /_NO$/.test(c) && !used.has(c));
      if (no) { map[str(x.FLD_ID)] = no; used.add(no); }
    }
    sendRefColumns(Object.values(map));
    const key = refs.key || (idField && map[str(idField.FLD_ID)] ? str(idField.FLD_ID) : '');
    patchRefs({ map, key, params: { ...guessParams(refParams, ownColumn, headerFields), ...refs.params } });
  };

  const mappedIds = def ? Object.keys(def.map) : [];
  const refMapped = refs ? Object.keys(refs.map) : [];
  const problems = def ? pullProblems(def, {
    grids: grids.map(g => g.id), lineFields: lineFields.map(x => str(x.FLD_ID)), lookup, params: params.map(([p]) => p), extras,
    children: children.map(c => c.id), headerFields: headerFields.map(x => str(x.FLD_ID)), refFields: refFields.map(x => str(x.FLD_ID)),
    refLookup, refParams: refParams.map(([p]) => p), refExtras,
  }, fieldName) : [];

  const summary = parsed === 'broken' ? 'The stored setting can’t be read — remove it and set it up again'
    : !def ? 'Picking a document fills nothing else'
    : `${grids.find(g => g.id === def.into)?.label ?? (def.into || '?')} ← ${def.lookup || 'no list yet'} · ${def.window ? `picked in a window (${def.button?.en || 'Item Pull'})` : 'filled at once'}${refs ? ' · from several documents' : def.save ? ' · saves first' : ''} · ${mappedIds.length} column${mappedIds.length === 1 ? '' : 's'}${problems.length ? ' · needs attention' : ''}`;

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
                  <Toggle label="Save the document when the window opens and after each pull" on={!!def.save || !!refs}
                    onChange={v => { if (!refs) patch({ save: v || undefined }); }} />
                  <p className="text-[11px] text-slate-400">
                    {refs
                      ? 'Always on with several documents: they are kept with the saved document.'
                      : 'Then what is left is always read after what this document already took, and every pull is saved at once.'}
                  </p>
                </div>
              )}

              {def.window && (
                <>
                  {step(5, 'One document or several')}
                  <Segment value={refs ? 'many' : 'one'} onChange={v => (v === 'many' ? startRefs() : patch({ refs: undefined }))}
                    options={[['one', `The picked ${labelOf(f)} only`], ['many', 'Several, added in the window']]} />
                  <p className="text-[11px] text-slate-400">
                    {refs
                      ? `The window lists the document's ${labelOf(f)}s on the left (the picked one first) with a button to add more; clicking one shows its open lines.`
                      : `The window shows the open lines of the ${labelOf(f)} picked on the form.`}
                  </p>
                  {refs && (
                    <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50/50 p-2.5">
                      <label className="block">
                        <span className="block text-[11px] text-slate-500 mb-1">Kept in (one of this screen’s own lists)</span>
                        <select value={refs.into} onChange={e => patchRefs({ into: e.target.value, map: {}, key: '' })} className={`${input} py-1.5`}>
                          <option value="">Choose the list…</option>
                          {children.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                          {refs.into && !children.some(c => c.id === refs.into) && <option value={refs.into}>{refs.into}</option>}
                        </select>
                        {children.length === 0 && (
                          <span className="mt-1 block text-[11px] text-amber-700">This screen has no list of its own to keep them in. Add one over the references table (for an invoice, OT_INVOICE_REF) first.</span>
                        )}
                      </label>

                      <label className="block">
                        <span className="block text-[11px] text-slate-500 mb-1">Documents that can be added</span>
                        <select value={refs.lookup} onChange={e => chooseRefList(draft.lookups.find(x => x.LKP_ID === e.target.value), e.target.value)} className={`${input} py-1.5`}>
                          <option value="">Choose the list…</option>
                          {lists.map(l => <option key={str(l.LKP_ID)} value={str(l.LKP_ID)}>{str(l.LKP_ID)} — {str(l.LKP_SOURCE)}</option>)}
                          {refLookup && !lists.includes(refLookup) && <option value={refs.lookup}>{refs.lookup} — {refSource}</option>}
                        </select>
                      </label>
                      <button onClick={() => setRefWizard(true)} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> New list from a table or view…</button>
                      {refLookup && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-slate-500 truncate">{refSource} · {refLookup.LKP_CACHE === 'NONE' ? 'live' : 'kept in memory'}</p>
                          {refLookup.LKP_CACHE !== 'NONE' && (
                            <button onClick={() => editLookup(refLookup, 'LKP_CACHE', 'NONE')} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline">
                              <Zap size={12} /> Make it live (what is still open changes with every save)
                            </button>
                          )}
                          {refParams.length > 0 && (
                            <div className="space-y-1">
                              <span className="block text-[11px] text-slate-500">Only documents with the same …</span>
                              {refParams.map(([p, col]) => (
                                <div key={p} className="flex items-center gap-1.5 text-[12px]">
                                  <span className="flex-1 min-w-0 truncate font-mono text-[11px] text-slate-600">{col}</span>
                                  <span className="text-[11px] text-slate-300">as</span>
                                  <select value={refs.params[p] ?? ''} className={`${input} py-1 w-40 text-[12px]`}
                                    onChange={e => {
                                      const next = { ...refs.params };
                                      if (e.target.value) next[p] = e.target.value; else delete next[p];
                                      patchRefs({ params: next });
                                    }}>
                                    <option value="">— choose a field</option>
                                    {headerFields.map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{labelOf(x)}</option>)}
                                  </select>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {refs.into && refLookup && (
                        <>
                          <div className="flex items-center">
                            <span className="text-[11px] font-medium text-slate-600">A picked document fills</span>
                            <button onClick={suggestRefs} disabled={loadingCols} className="ml-auto flex items-center gap-1 text-[11px] text-[#2a54c0] hover:underline disabled:opacity-50">
                              {loadingCols ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} Suggest
                            </button>
                          </div>
                          <div className="space-y-1">
                            {refFields.map(x => {
                              const id = str(x.FLD_ID);
                              return (
                                <div key={id} className="flex items-center gap-1.5 text-[12px]">
                                  <span className={`flex-1 min-w-0 truncate ${refs.map[id] ? 'text-slate-700' : 'text-slate-400'}`}>{labelOf(x)}</span>
                                  <ArrowLeft size={11} className="text-slate-300 shrink-0" />
                                  <select value={refs.map[id] ?? ''} onChange={e => mapRef(id, e.target.value)} className={`${input} py-1 w-36 font-mono text-[11px]`}>
                                    <option value="">— not filled</option>
                                    {refColumns.map(c => <option key={c} value={c}>{c}</option>)}
                                    {refs.map[id] && !refColumns.includes(refs.map[id].toUpperCase()) && <option value={refs.map[id]}>{refs.map[id]}</option>}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                          <label className="block">
                            <span className="block text-[11px] text-slate-500 mb-1">The document’s id (the list of lines reads it)</span>
                            <select value={refs.key} onChange={e => patchRefs({ key: e.target.value })} className={`${input} py-1.5`}>
                              <option value="">Choose…</option>
                              {refMapped.map(id => <option key={id} value={id}>{refFieldName(id)}</option>)}
                            </select>
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-slate-500 mb-1">Grid field that keeps the document a line came from (optional)</span>
                            {fieldSelect(refs.link, v => patchRefs({ link: v }), lineFields.map(x => str(x.FLD_ID)), 'None')}
                          </label>
                          <div>
                            <span className="block text-[11px] text-slate-500 mb-1">Add button</span>
                            {textPair(refs.add, t => patchRefs({ add: t }), `Add ${labelOf(f).toLowerCase()}`)}
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-500 mb-1">Heading of the list</span>
                            {textPair(refs.title, t => patchRefs({ title: t }), `${labelOf(f)}s`)}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </>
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
      {refWizard && def && refs && (
        <LookupWizard draft={draft} formFields={[f]} deps={[]} onClose={() => setRefWizard(false)}
          onCreate={l => {
            add('UI_LOOKUP', l.row);
            chooseRefList(l.row, str(l.row.LKP_ID));
            setRefWizard(false);
          }} />
      )}
    </Fold>
  );
}
