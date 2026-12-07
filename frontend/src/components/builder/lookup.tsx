// The lookup wizard: a dropdown list (UI_LOOKUP) from any table or view, by questions — which
// column is saved, which is shown, which rows, what else to fill in when one is picked. No SQL:
// filters are the structured LKP_FILTER entries the engine binds safely, and the speed setting
// (kept in memory / searched as you type) is chosen from the table's size. The same wizard edits a
// list that exists (every screen using it picks the change up when it is next published), and
// "Try it" runs the list as it stands — saved or not — with sample values for what it depends on.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Check, Database, FlaskConical, Gauge, Languages, Link2, ListFilter, Loader2, Pencil, Plus, Search, Sparkles, X } from 'lucide-react';
import { findTables, lookupUsage, tableColumns, tryLookup, type Draft, type LookupTry, type LookupUse, type Row, type TableInfo } from '../../lib/ui/designer';
import { Segment } from './controls';
import { GRADIENT, camel, input, labelOf, str } from './util';
import { chainOf, depsOf, paramColumns, suggestDeps } from './lookupDeps';

/** Where a condition's value comes from: typed here, the signed-in user / company / group, or the menu the screen was opened from. */
type Source = 'value' | 'ctx:userId' | 'ctx:compCode' | 'ctx:groupId' | 'menu:txnCode';
type Filter = { col: string; op: string; value: string; source: Source };
type DepRow = { col: string; field: string; param?: string };
type FillRow = { field: string; col: string };
export type NewLookup = { row: Row; deps: { param: string; field: string }[]; fill: Record<string, string> };

const OPS: [string, string][] = [['=', 'is'], ['<>', 'is not'], ['>', 'is more than'], ['>=', 'is at least'], ['<', 'is less than'], ['<=', 'is at most'],
  ['LIKE', 'starts with'], ['IS NULL', 'is empty'], ['IS NOT NULL', 'is filled in']];
const SOURCES: [Source, string][] = [['value', 'this value'], ['ctx:userId', 'the signed-in user'], ['ctx:compCode', 'the signed-in company'],
  ['ctx:groupId', "the user's group"], ['menu:txnCode', "the menu's transaction code"]];
const DISPLAYS: [string, string][] = [['CODE_NAME', 'DXB - Dubai'], ['NAME', 'Dubai'], ['NAME_CODE', 'Dubai (DXB)'], ['CODE', 'DXB']];

/** Columns an item picker shows besides code and name (UiItemList.cs), matched exactly or as a suffix. */
const ITEM_COLS = ['UOM_CODE', 'BAR_CODE', 'STOCK'];

type FilterEntry = { col: string; op?: string; value?: string | number; ctx?: string; menu?: string; param?: string };
const parseFilter = (row?: Row): FilterEntry[] => { try { return JSON.parse(str(row?.LKP_FILTER) || '[]'); } catch { return []; } };

export function LookupWizard({ draft, formFields, headerFields = [], initial, deps: initialDeps = [], itemList = false, onClose, onCreate }: {
  draft: Draft;
  /** Fields of the same form (or grid row) a list may depend on. */
  formFields: Row[];
  /** For a grid column: the header's fields, offered as "$parent.<id>". */
  headerFields?: Row[];
  /** Edit this list instead of making a new one. */
  initial?: Row;
  /** The field's current dependencies, when editing from a field. */
  deps?: { param: string; field: string }[];
  /** The list of a grid's item picker (UiItemList): always searched as the user types, ordered by code, no fill step;
   *  UOM_CODE / BAR_CODE / STOCK columns are the picker's own. */
  itemList?: boolean;
  onClose: () => void;
  onCreate: (l: NewLookup) => void;
}) {
  const editing = !!initial;
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ NAME: string; KIND: string }[]>([]);
  const [info, setInfo] = useState<TableInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [valueCol, setValueCol] = useState('');
  const [labelCol, setLabelCol] = useState('');
  const [labelArCol, setLabelArCol] = useState('');
  const [display, setDisplay] = useState('CODE_NAME');
  const [extras, setExtras] = useState<string[]>([]);
  const [activeOnly, setActiveOnly] = useState(true);
  const [companyOnly, setCompanyOnly] = useState(true);
  const [deps, setDeps] = useState<DepRow[]>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [fills, setFills] = useState<FillRow[]>([]);
  const [speed, setSpeed] = useState<'auto' | 'keep' | 'search'>('auto');
  const [id, setId] = useState('');
  const [usage, setUsage] = useState<LookupUse[] | null>(null);

  useEffect(() => {
    if (info || editing || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => findTables(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, info, editing]);

  const pick = async (table: string, from?: Row) => {
    setLoading(true); setErr('');
    try {
      const t = await tableColumns(table);
      const names = t.columns.map(c => c.name);
      setInfo(t);
      if (from) {
        // Editing: every answer comes from the list as it is.
        const filter = parseFilter(from);
        const frz = names.find(c => /_FRZ_FLAG$/.test(c));
        setValueCol(str(from.LKP_VALUE_COL)); setLabelCol(str(from.LKP_LABEL_COL)); setLabelArCol(str(from.LKP_LABEL_AR_COL));
        setDisplay(str(from.LKP_DISPLAY) || 'CODE_NAME');
        setExtras(str(from.LKP_EXTRA_COLS).split(',').map(x => x.trim()).filter(Boolean));
        setActiveOnly(!!frz && filter.some(e => e.col === frz && e.op === '=' && e.value === 'N'));
        setCompanyOnly(!!from.LKP_COMP_COL);
        setDeps(filter.filter(e => e.param).map(e => ({ col: e.col, param: e.param, field: initialDeps.find(d => d.param === e.param)?.field ?? '' })));
        setFilters(filter.filter(e => !e.param && !(frz && e.col === frz && e.op === '=' && e.value === 'N')).map(e => ({
          col: e.col, op: e.op ?? '=', value: e.value === undefined ? '' : String(e.op === 'LIKE' ? String(e.value).replace(/%$/, '') : e.value),
          source: (e.ctx ? `ctx:${e.ctx}` : e.menu ? `menu:${e.menu}` : 'value') as Source,
        })));
        setSpeed(from.LKP_CACHE === 'NONE' ? 'search' : 'keep');
        setId(str(from.LKP_ID));
        lookupUsage(str(from.LKP_ID)).then(setUsage).catch(() => setUsage([]));
      } else {
        setValueCol(t.pk.length === 1 ? t.pk[0] : names.find(c => /_CODE$/.test(c)) ?? names[0]);
        setLabelCol(names.find(c => /^[A-Z0-9]+_NAME$/.test(c)) ?? names.find(c => /_(NAME|DESC)$/.test(c)) ?? names[1] ?? names[0]);
        setLabelArCol(names.find(c => /_(AR|ARABIC|BL)_?NAME$|_NAME_(AR|BL)$/.test(c)) ?? '');
        // An item list: the picker's UOM / Barcode / Stock columns, when the table has them.
        if (itemList) setExtras(names.filter(c => ITEM_COLS.some(k => c === k || c.endsWith('_' + k))));
        const base = `lkp_${table.toLowerCase().replace(/^(erp_)?(om|fm|ot|ft|os|or|adm|hrm|hrt|mt|pm|ui_v)_/, '')}`.slice(0, 36);
        let n = base, i = 2;
        while (draft.lookups.some(l => l.LKP_ID === n)) n = `${base}${i++}`;
        setId(n);
      }
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (initial) void pick(str(initial.LKP_SOURCE), initial); }, []);

  const cols = info?.columns ?? [];
  const frzCol = cols.find(c => /(^|_)FRZ_FLAG$/.test(c.name))?.name;
  const compCol = cols.find(c => /(^|_)COMP_CODE$/.test(c.name))?.name;
  // A fill column must be one of the extra columns (that is what the engine sends back with a pick).
  const allExtras = useMemo(() => [...new Set([...extras, ...fills.map(f => f.col).filter(Boolean)])].filter(c => c !== valueCol && c !== labelCol), [extras, fills, valueCol, labelCol]);
  const rows = info?.rows ?? 0;
  const params = deps.filter(d => d.col);
  const usesCompany = !!compCol && companyOnly;
  const perUser = filters.some(f => f.source !== 'value' && f.source !== 'ctx:compCode' && f.source !== 'menu:txnCode');
  // Small and not depending on another field: load once and keep. Otherwise search as the user types.
  const keep = !itemList && !perUser && (speed === 'keep' || (speed === 'auto' && rows <= 2000 && params.length === 0));
  const perCompany = usesCompany || filters.some(f => f.source === 'ctx:compCode');
  const cache = keep ? (perCompany ? 'COMPANY' : 'STATIC') : 'NONE';
  const idOk = /^[a-z][a-zA-Z0-9_]*$/.test(id) && id.length <= 40 && (editing || !draft.lookups.some(l => l.LKP_ID === id));
  const ready = !!info && !!valueCol && !!labelCol && idOk && filters.every(f => f.col && (f.op.startsWith('IS') || f.source !== 'value' || f.value !== ''));

  // Param names: an existing list keeps its own (other screens feed them by name); a new dependency gets its column's camelCase name.
  const paramOf = (d: DepRow) => {
    if (d.param) return d.param;
    let p = camel(d.col);
    while (deps.some(x => x !== d && x.param === p)) p += '2';
    return p;
  };

  const buildRow = (): Row => {
    const filter = [
      ...(frzCol && activeOnly ? [{ col: frzCol, op: '=', value: 'N' }] : []),
      ...params.map(d => ({ col: d.col, op: '=', param: paramOf(d) })),
      ...filters.map(f => f.op.startsWith('IS') ? { col: f.col, op: f.op }
        : f.source === 'value' ? { col: f.col, op: f.op, value: f.op === 'LIKE' ? `${f.value}%` : f.value }
        : f.source.startsWith('ctx:') ? { col: f.col, op: f.op === 'LIKE' ? '=' : f.op, ctx: f.source.slice(4) }
        : { col: f.col, op: f.op === 'LIKE' ? '=' : f.op, menu: f.source.slice(5) }),
    ];
    return {
      ...(initial ?? {}),
      LKP_ID: id, LKP_SOURCE: info?.table ?? '', LKP_VALUE_COL: valueCol, LKP_LABEL_COL: labelCol,
      LKP_EXTRA_COLS: allExtras.length ? allExtras.join(',') : null, LKP_COMP_COL: usesCompany ? compCol : null,
      LKP_FILTER: filter.length ? JSON.stringify(filter) : null, LKP_ORDER_COL: str(initial?.LKP_ORDER_COL) || (itemList ? valueCol : labelCol), LKP_CACHE: cache,
      LKP_MIN_CHARS: itemList ? 0 : cache === 'NONE' && rows > 5000 ? 2 : 0, LKP_MAX_ROWS: cache === 'NONE' ? 50 : 500,
      LKP_LABEL_AR_COL: labelArCol || null, LKP_DISPLAY: display,
    };
  };

  const create = () => {
    if (!info || !ready) return;
    onCreate({
      row: buildRow(),
      deps: params.filter(d => d.field).map(d => ({ param: paramOf(d), field: d.field })),
      fill: Object.fromEntries(fills.filter(f => f.field && f.col).map(f => [f.field, f.col])),
    });
  };

  const colSelect = (value: string, onChange: (v: string) => void, placeholder = 'Choose a column…') => (
    <select value={value} onChange={e => onChange(e.target.value)} className={`${input} py-1.5 font-mono`}>
      <option value="">{placeholder}</option>
      {cols.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
    </select>
  );
  const fieldOptions = (
    <>
      {formFields.map(f => <option key={str(f.FLD_ID)} value={str(f.FLD_ID)}>{labelOf(f)}</option>)}
      {headerFields.map(f => <option key={`$parent.${str(f.FLD_ID)}`} value={`$parent.${str(f.FLD_ID)}`}>Header: {labelOf(f)}</option>)}
    </>
  );
  const otherScreens = (usage ?? []).filter((u, i, a) => a.findIndex(x => x.SCR_ID === u.SCR_ID) === i);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100">
          <div className="h-9 w-9 rounded-xl flex items-center justify-center text-white" style={{ background: GRADIENT }}>{editing ? <Pencil size={16} /> : <Database size={17} />}</div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">{editing ? `Edit list ${id}` : itemList ? 'New items list' : 'New dropdown list'}</h2>
            <p className="text-xs text-slate-400">{editing ? 'Screens pick the change up when they are next published.' : 'Choices from a master table or view. Every screen can reuse it.'}</p>
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-auto px-6 py-5 space-y-6">
          {editing && otherScreens.length > 0 && (
            <div className="flex gap-2 text-[12px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>Used by {otherScreens.length} screen{otherScreens.length > 1 ? 's' : ''}: {otherScreens.map(u => u.SCR_TITLE || u.SCR_ID).join(', ')}.
                Each keeps the list it was published with until it is published again.</span>
            </div>
          )}
          <Step n={1} title="Where do the choices come from?">
            {info ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-[#6a96f7]/50 bg-[#6a96f7]/[0.05] text-sm">
                <Database size={14} className="text-[#2a54c0]" /><span className="font-mono">{info.table}</span>
                <span className="text-xs text-slate-400">{info.rows != null ? `~${info.rows.toLocaleString()}${info.rows > 5000 ? '+' : ''} rows` : ''}</span>
                {!editing && <button onClick={() => { setInfo(null); setQ(''); setExtras([]); setFills([]); setDeps([]); setFilters([]); }} className="ml-auto text-xs text-[#2a54c0] hover:underline">Change</button>}
              </div>
            ) : editing ? (
              <div className="flex items-center gap-2 text-sm text-slate-400"><Loader2 size={14} className="animate-spin" /> Reading {str(initial?.LKP_SOURCE)}…</div>
            ) : (
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-[1.1rem] -translate-y-1/2 text-slate-400" />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search tables and views, e.g. OM_REASON" className={`${input} pl-7 font-mono`} />
                {loading && <Loader2 size={14} className="absolute right-2.5 top-[1.1rem] -translate-y-1/2 animate-spin text-slate-400" />}
                {hits.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                    {hits.map(t => (
                      <button key={t.NAME} onClick={() => pick(t.NAME)} className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm font-mono text-slate-700">
                        {t.NAME} <span className="text-[11px] text-slate-400 font-sans">{t.KIND.toLowerCase()}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Step>

          {info && (
            <>
              <Step n={2} title="What is saved, and what does the user see?">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block"><span className="block text-[11px] text-slate-500 mb-1">Saved in the field (the code)</span>{colSelect(valueCol, setValueCol)}</label>
                  <label className="block"><span className="block text-[11px] text-slate-500 mb-1">Shown in the list (the name)</span>{colSelect(labelCol, setLabelCol)}</label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 mb-1"><Languages size={11} /> Arabic name (optional)</span>
                    {colSelect(labelArCol, setLabelArCol, 'No Arabic column')}
                  </label>
                  <div>
                    <span className="block text-[11px] text-slate-500 mb-1">Each choice reads</span>
                    <select value={display} onChange={e => setDisplay(e.target.value)} className={`${input} py-1.5`}>
                      {DISPLAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">{itemList ? 'Also bring (UOM_CODE fills the unit; BAR_CODE and STOCK are columns of the picker)' : 'Also show, in smaller text'}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {cols.filter(c => c.name !== valueCol && c.name !== labelCol && !/_(CR|UPD)_(UID|DT)$/.test(c.name)).slice(0, 40).map(c => {
                      const on = extras.includes(c.name);
                      return (
                        <button key={c.name} onClick={() => setExtras(on ? extras.filter(x => x !== c.name) : [...extras, c.name])}
                          className={`px-2 py-1 rounded-md border text-[11px] font-mono ${on ? 'border-[#6a96f7] bg-[#6a96f7]/10 text-[#2a54c0]' : 'border-slate-200 text-slate-500 hover:border-[#6a96f7]/60'}`}>
                          {on && <Check size={10} className="inline mr-0.5" />}{c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Step>

              <Step n={3} title="Which rows?" icon={<ListFilter size={14} />}>
                {frzCol && <Check2 on={activeOnly} onChange={setActiveOnly} label={`Only active rows (${frzCol} = N)`} />}
                {compCol && <Check2 on={companyOnly} onChange={setCompanyOnly} label={`Only the logged-in company's rows (${compCol})`} />}
                <div className="space-y-1.5">
                  <span className="block text-[11px] text-slate-500">Depends on another field — e.g. cities of the chosen country. When that field changes, this one is cleared and its list reloads.</span>
                  {deps.map((d, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      {colSelect(d.col, v => setDeps(deps.map((x, j) => (j === i ? { ...x, col: v } : x))))}
                      <span className="text-xs text-slate-500 shrink-0">matches</span>
                      <select value={d.field} onChange={e => setDeps(deps.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))} className={`${input} py-1.5`}>
                        <option value="">{editing ? 'set on each field…' : 'a field on this form…'}</option>
                        {fieldOptions}
                      </select>
                      {/* An existing list's param may be fed by other screens: it can't be dropped here. */}
                      {!d.param && <button onClick={() => setDeps(deps.filter((_, j) => j !== i))} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>}
                    </div>
                  ))}
                  <button onClick={() => setDeps([...deps, { col: '', field: '' }])} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Link2 size={12} /> Depends on a field</button>
                </div>
                <div className="space-y-1.5">
                  <span className="block text-[11px] text-slate-500">Other conditions</span>
                  {filters.map((f, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      {colSelect(f.col, v => setFilters(filters.map((x, j) => (j === i ? { ...x, col: v } : x))))}
                      <select value={f.op} onChange={e => setFilters(filters.map((x, j) => (j === i ? { ...x, op: e.target.value } : x)))} className={`${input} py-1.5 w-28 shrink-0`}>
                        {OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                      {!f.op.startsWith('IS') && (
                        <>
                          <select value={f.source} onChange={e => setFilters(filters.map((x, j) => (j === i ? { ...x, source: e.target.value as Source } : x)))} className={`${input} py-1.5 w-40 shrink-0`}>
                            {SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                          {f.source === 'value' && <input value={f.value} onChange={e => setFilters(filters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder="value" className={`${input} py-1.5`} />}
                        </>
                      )}
                      <button onClick={() => setFilters(filters.filter((_, j) => j !== i))} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>
                    </div>
                  ))}
                  <button onClick={() => setFilters([...filters, { col: '', op: '=', value: '', source: 'value' }])} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> Add a condition</button>
                  {perUser && <p className="text-[11px] text-slate-500">Narrowed per user: this list is never shared between users, so it is read from the database each time.</p>}
                </div>
              </Step>

              {!itemList && <Step n={4} title="When one is picked, also fill in…">
                {fills.map((f, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <select value={f.field} onChange={e => setFills(fills.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))} className={`${input} py-1.5`}>
                      <option value="">a field on this form…</option>
                      {formFields.map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{labelOf(x)}</option>)}
                    </select>
                    <span className="text-xs text-slate-500 shrink-0">with</span>
                    {colSelect(f.col, v => setFills(fills.map((x, j) => (j === i ? { ...x, col: v } : x))))}
                    <button onClick={() => setFills(fills.filter((_, j) => j !== i))} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>
                  </div>
                ))}
                <button onClick={() => setFills([...fills, { field: '', col: '' }])} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> Fill a field</button>
                <p className="text-[11px] text-slate-400">E.g. picking a supplier fills its VAT number; picking a currency fills the exchange rate.</p>
              </Step>}

              {itemList ? (
                <Step n={5} title="Speed" icon={<Gauge size={14} />}>
                  <p className="text-[11px] text-slate-500">Searched as the user types, 50 items at a time, by code or name — stock changes with every document, so an item list is never kept in memory.</p>
                </Step>
              ) : <Step n={5} title="Speed" icon={<Gauge size={14} />}>
                <Segment value={speed} onChange={v => setSpeed(v as typeof speed)} options={[['auto', 'Automatic'], ['keep', 'Load once'], ['search', 'Search as you type']]} />
                <p className="text-[11px] text-slate-500">
                  {keep
                    ? `The whole list is loaded once and kept in memory${perCompany ? ' per company' : ''}${params.length ? ' (one list per value of what it depends on)' : ''} — instant for small lists.`
                    : `The server is asked as the user types${rows > 5000 ? ' (after 2 letters)' : ''}, 50 rows at a time — right for big lists${params.length ? ' and lists that depend on another field' : ''}.`}
                </p>
                {speed === 'keep' && rows > 2000 && <p className="text-[11px] text-amber-700 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{rows.toLocaleString()} rows is a lot to load at once.</p>}
              </Step>}

              <Step n={6} title="Name">
                <input value={id} disabled={editing} onChange={e => setId(e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 40))} className={`${input} font-mono`} />
                {!idOk && <p className="text-[11px] text-amber-700">Start with a lower-case letter; letters, digits and _ only; not already used.</p>}
              </Step>

              <Step n={7} title="Try it" icon={<FlaskConical size={14} />}>
                <TryIt build={buildRow} params={params.map(d => ({ param: paramOf(d), col: d.col }))} disabled={!ready} />
              </Step>
            </>
          )}
          {err && <p className="text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
          <button onClick={create} disabled={!ready} className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50" style={{ background: GRADIENT }}>
            <Check size={15} /> {editing ? 'Keep these changes' : 'Use this list'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Runs the list as it stands (saved or not) with sample values for what it depends on — what a user would see. */
function TryIt({ build, params, disabled }: { build: () => Row; params: { param: string; col: string }[]; disabled?: boolean }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<LookupTry | null>(null);
  const run = async () => {
    setBusy(true);
    try { setRes(await tryLookup({ row: build(), params: values, q: q || undefined })); }
    finally { setBusy(false); }
  };
  const missing = params.filter(p => !values[p.param]);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        {params.map(p => (
          <label key={p.param} className="block">
            <span className="block text-[11px] text-slate-500 mb-1 font-mono">{p.col}</span>
            <input value={values[p.param] ?? ''} onChange={e => setValues({ ...values, [p.param]: e.target.value })} placeholder="a value, e.g. UAE" className={`${input} py-1.5 w-36`} />
          </label>
        ))}
        <label className="block">
          <span className="block text-[11px] text-slate-500 mb-1">Typed by the user</span>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="optional" className={`${input} py-1.5 w-32`} />
        </label>
        <button onClick={run} disabled={disabled || busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#6a96f7]/50 text-[#2a54c0] text-xs font-medium hover:bg-[#6a96f7]/10 disabled:opacity-50">
          {busy ? <Loader2 size={12} className="animate-spin" /> : <ArrowRight size={12} />} Run
        </button>
      </div>
      {missing.length > 0 && <p className="text-[11px] text-slate-400">With {missing.map(p => p.col).join(', ')} empty the list is empty — exactly as on the form until those fields are chosen.</p>}
      {res?.errors?.map(e => <p key={e} className="flex gap-1 text-[11px] text-red-600"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{e}</p>)}
      {res?.message && <p className="flex gap-1 text-[11px] text-red-600"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{res.message}</p>}
      {res?.warnings?.map(w => <p key={w} className="flex gap-1 text-[11px] text-amber-700"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{w}</p>)}
      {res?.rows && (
        <div className="rounded-md border border-slate-200 max-h-40 overflow-auto text-[12px]">
          {res.rows.length === 0 ? <p className="px-3 py-2 text-slate-400">No rows.</p> : res.rows.map(r => (
            <div key={r.value} className="flex gap-2 px-3 py-1 border-b border-slate-50 last:border-0">
              <span className="font-mono text-slate-500 w-24 shrink-0 truncate">{r.value}</span>
              <span className="text-slate-700 truncate">{r.label}</span>
              {r.labelAr && <span className="ml-auto text-slate-500" dir="rtl">{r.labelAr}</span>}
            </div>
          ))}
          {res.rows.length >= 25 && <p className="px-3 py-1 text-[11px] text-slate-400">First 25 rows.</p>}
        </div>
      )}
    </div>
  );
}

function Step({ n, title, icon, children }: { n: number; title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <span className="h-5 w-5 rounded-full text-[11px] text-white flex items-center justify-center" style={{ background: GRADIENT }}>{n}</span>{title}{icon}
      </h3>
      {children}
    </section>
  );
}

function Check2({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="flex items-center gap-2 text-[13px] text-slate-700"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} />{label}</label>;
}

/**
 * For a field's chosen list: which form fields feed its "depends on" params (with a Suggest that
 * reads them off the schema), which get filled on a pick, the chain the field sits in
 * (Country → City → Area), and Edit / Try it for the list itself.
 */
export function LookupLinks({ f, lookup, formFields, headerFields = [], table, set, onEdit, noFill }: {
  f: Row; lookup: Row; formFields: Row[]; headerFields?: Row[];
  /** No "also fill in" (an item picker fills its UOM / name itself). */
  noFill?: boolean;
  /** The field's table, for foreign-key suggestions. */
  table?: string;
  set: (col: string) => (v: unknown) => void;
  onEdit?: () => void;
}) {
  const params = Object.entries(paramColumns(lookup)).map(([param, col]) => ({ param, col }));
  const deps = depsOf(f);
  const fill: Record<string, string> = (() => { try { return JSON.parse(str(f.FLD_LOOKUP_FILL) || '{}'); } catch { return {}; } })();
  const extraCols = str(lookup.LKP_EXTRA_COLS).split(',').map(x => x.trim()).filter(Boolean);
  const others = formFields.filter(x => x !== f);
  const [suggesting, setSuggesting] = useState(false);
  const setDeps = (next: { param: string; field: string }[]) => set('FLD_LOOKUP_DEPS')(next.length ? JSON.stringify(next) : null);
  const setDep = (param: string, field: string) => setDeps([...deps.filter(d => d.param !== param), ...(field ? [{ param, field }] : [])]);
  const setFill = (next: Record<string, string>) => set('FLD_LOOKUP_FILL')(Object.keys(next).length ? JSON.stringify(next) : null);
  const unfed = params.filter(p => !deps.some(d => d.param === p.param));
  const label = (id: string) => (id.startsWith('$parent.') ? `Header: ${labelOf(headerFields.find(x => x.FLD_ID === id.slice(8)))}` : labelOf(formFields.find(x => x.FLD_ID === id) ?? (f.FLD_ID === id ? f : undefined)));
  const chain = chainOf(str(f.FLD_ID), [...others, f]);

  const suggest = async () => {
    setSuggesting(true);
    try {
      const fks = table ? (await tableColumns(table).catch(() => null))?.fks ?? [] : [];
      const siblings = others.filter(x => x.FLD_COLUMN).map(x => ({ id: str(x.FLD_ID), column: str(x.FLD_COLUMN) }));
      const found = suggestDeps(str(f.FLD_COLUMN), Object.fromEntries(unfed.map(p => [p.param, p.col])), siblings, { fks, lookupTable: str(lookup.LKP_SOURCE) });
      if (found.length) setDeps([...deps, ...found]);
    } finally { setSuggesting(false); }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <span className="min-w-0 truncate">
          {str(lookup.LKP_SOURCE)} · saves <span className="font-mono">{str(lookup.LKP_VALUE_COL)}</span>, shows <span className="font-mono">{str(lookup.LKP_LABEL_COL)}</span>
          {lookup.LKP_CACHE === 'NONE' ? ' · searched as you type' : ' · loaded once'}
        </span>
        {onEdit && <button onClick={onEdit} className="ml-auto shrink-0 flex items-center gap-1 text-[#2a54c0] hover:underline"><Pencil size={11} /> Edit / try the list</button>}
      </div>
      {(chain.above.length > 0 || chain.below.length > 0) && (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          {[...chain.above, str(f.FLD_ID), ...chain.below].map((id, i) => (
            <span key={id} className="flex items-center gap-1">
              {i > 0 && <ArrowRight size={10} className="text-slate-300" />}
              <span className={`px-1.5 py-0.5 rounded ${id === f.FLD_ID ? 'bg-[#6a96f7]/15 text-[#2a54c0] font-medium' : 'bg-slate-100 text-slate-600'}`}>{label(id)}</span>
            </span>
          ))}
        </div>
      )}
      {params.map(p => {
        const fed = deps.find(d => d.param === p.param)?.field ?? '';
        return (
          <label key={p.param} className="block">
            <span className="block text-[11px] text-slate-500 mb-1">Only rows whose <span className="font-mono">{p.col}</span> matches</span>
            <select value={fed} onChange={e => setDep(p.param, e.target.value)} className={`${input} py-1.5 ${fed ? '' : 'border-red-300 bg-red-50/40'}`}>
              <option value="">Choose the field…</option>
              {others.map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{labelOf(x)}</option>)}
              {headerFields.map(x => <option key={`$parent.${str(x.FLD_ID)}`} value={`$parent.${str(x.FLD_ID)}`}>Header: {labelOf(x)}</option>)}
            </select>
          </label>
        );
      })}
      {unfed.length > 0 && (
        <div className="flex items-start gap-1.5 text-[11px] text-red-600">
          <AlertTriangle size={12} className="shrink-0 mt-0.5" />
          <span className="flex-1">Nothing feeds {unfed.map(p => p.col).join(', ')} — the list stays empty, and Publish refuses it.</span>
          <button onClick={suggest} disabled={suggesting} className="shrink-0 flex items-center gap-1 text-[#2a54c0] hover:underline disabled:opacity-50">
            {suggesting ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} Suggest
          </button>
        </div>
      )}
      {!noFill && extraCols.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-[11px] text-slate-500">When picked, also fill in</span>
          {Object.entries(fill).map(([field, col]) => (
            <div key={field} className="flex items-center gap-1.5 text-[12px]">
              <span className="flex-1 truncate">{labelOf(others.find(x => x.FLD_ID === field))}</span>
              <span className="text-slate-400">←</span><span className="font-mono text-[11px]">{col}</span>
              <button onClick={() => { const n = { ...fill }; delete n[field]; setFill(n); }} className="p-1 text-slate-400 hover:text-red-600"><X size={12} /></button>
            </div>
          ))}
          <FillAdder others={others.filter(x => !(str(x.FLD_ID) in fill))} cols={extraCols} onAdd={(field, col) => setFill({ ...fill, [field]: col })} />
        </div>
      )}
    </div>
  );
}

function FillAdder({ others, cols, onAdd }: { others: Row[]; cols: string[]; onAdd: (field: string, col: string) => void }) {
  const [field, setField] = useState('');
  const [col, setCol] = useState(cols[0] ?? '');
  return (
    <div className="flex items-center gap-1.5">
      <select value={field} onChange={e => setField(e.target.value)} className={`${input} py-1`}>
        <option value="">field…</option>
        {others.map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{labelOf(x)}</option>)}
      </select>
      <select value={col} onChange={e => setCol(e.target.value)} className={`${input} py-1 font-mono w-28`}>
        {cols.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
      <button onClick={() => { if (field && col) { onAdd(field, col); setField(''); } }} className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><Plus size={12} /></button>
    </div>
  );
}
