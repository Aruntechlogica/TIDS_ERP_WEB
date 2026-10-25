// The lookup wizard: a new dropdown list (UI_LOOKUP) from any table or view, by questions — which
// column is saved, which is shown, which rows, what else to fill in when one is picked. No SQL:
// filters are the structured LKP_FILTER entries the engine binds safely, and the speed setting
// (kept in memory / searched as you type) is chosen from the table's size.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Check, Database, Gauge, Link2, ListFilter, Loader2, Plus, Search, X } from 'lucide-react';
import { findTables, tableColumns, type Draft, type Row, type TableInfo } from '../../lib/ui/designer';
import { Segment } from './controls';
import { GRADIENT, camel, input, labelOf, str } from './util';

type Filter = { col: string; op: string; value: string };
type DepRow = { col: string; field: string };
type FillRow = { field: string; col: string };
export type NewLookup = { row: Row; deps: { param: string; field: string }[]; fill: Record<string, string> };

const OPS: [string, string][] = [['=', 'is'], ['<>', 'is not'], ['LIKE', 'starts with'], ['IS NULL', 'is empty'], ['IS NOT NULL', 'is filled in']];

export function LookupWizard({ draft, formFields, onClose, onCreate }: {
  draft: Draft; formFields: Row[]; onClose: () => void; onCreate: (l: NewLookup) => void;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ NAME: string; KIND: string }[]>([]);
  const [info, setInfo] = useState<TableInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [valueCol, setValueCol] = useState('');
  const [labelCol, setLabelCol] = useState('');
  const [extras, setExtras] = useState<string[]>([]);
  const [activeOnly, setActiveOnly] = useState(true);
  const [companyOnly, setCompanyOnly] = useState(true);
  const [deps, setDeps] = useState<DepRow[]>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [fills, setFills] = useState<FillRow[]>([]);
  const [speed, setSpeed] = useState<'auto' | 'keep' | 'search'>('auto');
  const [id, setId] = useState('');

  useEffect(() => {
    if (info || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => findTables(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, info]);

  const pick = async (table: string) => {
    setLoading(true); setErr('');
    try {
      const t = await tableColumns(table);
      const names = t.columns.map(c => c.name);
      setInfo(t);
      setValueCol(t.pk.length === 1 ? t.pk[0] : names.find(c => /_CODE$/.test(c)) ?? names[0]);
      setLabelCol(names.find(c => /^[A-Z0-9]+_NAME$/.test(c)) ?? names.find(c => /_(NAME|DESC)$/.test(c)) ?? names[1] ?? names[0]);
      const base = `lkp_${table.toLowerCase().replace(/^(erp_)?(om|fm|ot|ft|os|or|adm|hrm|hrt|mt|pm|ui_v)_/, '')}`.slice(0, 36);
      let n = base, i = 2;
      while (draft.lookups.some(l => l.LKP_ID === n)) n = `${base}${i++}`;
      setId(n);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  };

  const cols = info?.columns ?? [];
  const frzCol = cols.find(c => /_FRZ_FLAG$/.test(c.name))?.name;
  const compCol = cols.find(c => /_COMP_CODE$/.test(c.name))?.name;
  // A fill column must be one of the extra columns (that is what the engine sends back with a pick).
  const allExtras = useMemo(() => [...new Set([...extras, ...fills.map(f => f.col).filter(Boolean)])].filter(c => c !== valueCol && c !== labelCol), [extras, fills, valueCol, labelCol]);
  const rows = info?.rows ?? 0;
  const params = deps.filter(d => d.col && d.field);
  const usesCompany = !!compCol && companyOnly;
  // Small and not depending on another field: load once and keep. Otherwise search as the user types.
  const keep = speed === 'keep' || (speed === 'auto' && rows <= 2000 && params.length === 0);
  const cache = keep ? (usesCompany ? 'COMPANY' : 'STATIC') : 'NONE';
  const idOk = /^[a-z][a-zA-Z0-9_]*$/.test(id) && id.length <= 40 && !draft.lookups.some(l => l.LKP_ID === id);
  const ready = !!info && !!valueCol && !!labelCol && idOk && filters.every(f => f.col && (f.op.startsWith('IS') || f.value !== ''));

  const create = () => {
    if (!info || !ready) return;
    const filter = [
      ...(frzCol && activeOnly ? [{ col: frzCol, op: '=', value: 'N' }] : []),
      ...params.map(d => ({ col: d.col, op: '=', param: camel(d.col) })),
      ...filters.map(f => (f.op.startsWith('IS') ? { col: f.col, op: f.op } : { col: f.col, op: f.op, value: f.op === 'LIKE' ? `${f.value}%` : f.value })),
    ];
    onCreate({
      row: {
        LKP_ID: id, LKP_SOURCE: info.table, LKP_VALUE_COL: valueCol, LKP_LABEL_COL: labelCol,
        LKP_EXTRA_COLS: allExtras.length ? allExtras.join(',') : null, LKP_COMP_COL: usesCompany ? compCol : null,
        LKP_FILTER: filter.length ? JSON.stringify(filter) : null, LKP_ORDER_COL: labelCol, LKP_CACHE: cache,
        LKP_MIN_CHARS: cache === 'NONE' && rows > 5000 ? 2 : 0, LKP_MAX_ROWS: cache === 'NONE' ? 50 : 500,
      },
      deps: params.map(d => ({ param: camel(d.col), field: d.field })),
      fill: Object.fromEntries(fills.filter(f => f.field && f.col).map(f => [f.field, f.col])),
    });
  };

  const colSelect = (value: string, onChange: (v: string) => void, placeholder = 'Choose a column…') => (
    <select value={value} onChange={e => onChange(e.target.value)} className={`${input} py-1.5 font-mono`}>
      <option value="">{placeholder}</option>
      {cols.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
    </select>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100">
          <div className="h-9 w-9 rounded-xl flex items-center justify-center text-white" style={{ background: GRADIENT }}><Database size={17} /></div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">New dropdown list</h2>
            <p className="text-xs text-slate-400">Choices from a master table or view. Every screen can reuse it.</p>
          </div>
          <button onClick={onClose} className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-auto px-6 py-5 space-y-6">
          <Step n={1} title="Where do the choices come from?">
            {info ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-[#6a96f7]/50 bg-[#6a96f7]/[0.05] text-sm">
                <Database size={14} className="text-[#2a54c0]" /><span className="font-mono">{info.table}</span>
                <span className="text-xs text-slate-400">{info.rows != null ? `~${info.rows.toLocaleString()}${info.rows > 5000 ? '+' : ''} rows` : ''}</span>
                <button onClick={() => { setInfo(null); setQ(''); setExtras([]); setFills([]); setDeps([]); setFilters([]); }} className="ml-auto text-xs text-[#2a54c0] hover:underline">Change</button>
              </div>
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
                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">Also show, in smaller text</span>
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
                  <span className="block text-[11px] text-slate-500">Depends on another field — e.g. cities of the chosen country</span>
                  {deps.map((d, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      {colSelect(d.col, v => setDeps(deps.map((x, j) => (j === i ? { ...x, col: v } : x))))}
                      <span className="text-xs text-slate-500 shrink-0">matches</span>
                      <select value={d.field} onChange={e => setDeps(deps.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))} className={`${input} py-1.5`}>
                        <option value="">a field on this form…</option>
                        {formFields.map(f => <option key={str(f.FLD_ID)} value={str(f.FLD_ID)}>{labelOf(f)}</option>)}
                      </select>
                      <button onClick={() => setDeps(deps.filter((_, j) => j !== i))} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>
                    </div>
                  ))}
                  <button onClick={() => setDeps([...deps, { col: '', field: '' }])} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Link2 size={12} /> Depends on a field</button>
                </div>
                <div className="space-y-1.5">
                  <span className="block text-[11px] text-slate-500">Other conditions</span>
                  {filters.map((f, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      {colSelect(f.col, v => setFilters(filters.map((x, j) => (j === i ? { ...x, col: v } : x))))}
                      <select value={f.op} onChange={e => setFilters(filters.map((x, j) => (j === i ? { ...x, op: e.target.value } : x)))} className={`${input} py-1.5 w-32 shrink-0`}>
                        {OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                      {!f.op.startsWith('IS') && <input value={f.value} onChange={e => setFilters(filters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder="value" className={`${input} py-1.5`} />}
                      <button onClick={() => setFilters(filters.filter((_, j) => j !== i))} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>
                    </div>
                  ))}
                  <button onClick={() => setFilters([...filters, { col: '', op: '=', value: '' }])} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> Add a condition</button>
                </div>
              </Step>

              <Step n={4} title="When one is picked, also fill in…">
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
              </Step>

              <Step n={5} title="Speed" icon={<Gauge size={14} />}>
                <Segment value={speed} onChange={v => setSpeed(v as typeof speed)} options={[['auto', 'Automatic'], ['keep', 'Load once'], ['search', 'Search as you type']]} />
                <p className="text-[11px] text-slate-500">
                  {keep
                    ? `The whole list is loaded once and kept in memory${usesCompany ? ' per company' : ''} — instant for small lists.`
                    : `The server is asked as the user types${rows > 5000 ? ' (after 2 letters)' : ''}, 50 rows at a time — right for big lists${params.length ? ' and lists that depend on another field' : ''}.`}
                </p>
                {speed === 'keep' && rows > 2000 && <p className="text-[11px] text-amber-700 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />{rows.toLocaleString()} rows is a lot to load at once.</p>}
              </Step>

              <Step n={6} title="Name">
                <input value={id} onChange={e => setId(e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 40))} className={`${input} font-mono`} />
                {!idOk && <p className="text-[11px] text-amber-700">Start with a lower-case letter; letters, digits and _ only; not already used.</p>}
              </Step>
            </>
          )}
          {err && <p className="text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 border border-slate-200 bg-white hover:bg-slate-50">Cancel</button>
          <button onClick={create} disabled={!ready} className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50" style={{ background: GRADIENT }}>
            <Check size={15} /> Use this list
          </button>
        </div>
      </div>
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

/** For a field's chosen list: which form fields feed its "depends on" params, and which get filled on a pick. */
export function LookupLinks({ f, lookup, formFields, set }: { f: Row; lookup: Row; formFields: Row[]; set: (col: string) => (v: unknown) => void }) {
  const filter: { col: string; param?: string }[] = (() => { try { return JSON.parse(str(lookup.LKP_FILTER) || '[]'); } catch { return []; } })();
  const params = filter.filter(x => x.param).map(x => ({ param: x.param!, col: x.col }));
  const deps: { param: string; field: string }[] = (() => { try { return JSON.parse(str(f.FLD_LOOKUP_DEPS) || '[]'); } catch { return []; } })();
  const fill: Record<string, string> = (() => { try { return JSON.parse(str(f.FLD_LOOKUP_FILL) || '{}'); } catch { return {}; } })();
  const extraCols = str(lookup.LKP_EXTRA_COLS).split(',').map(x => x.trim()).filter(Boolean);
  const others = formFields.filter(x => x !== f);
  const setDep = (param: string, field: string) => {
    const next = [...deps.filter(d => d.param !== param), ...(field ? [{ param, field }] : [])];
    set('FLD_LOOKUP_DEPS')(next.length ? JSON.stringify(next) : null);
  };
  const setFill = (next: Record<string, string>) => set('FLD_LOOKUP_FILL')(Object.keys(next).length ? JSON.stringify(next) : null);
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-slate-500">
        {str(lookup.LKP_SOURCE)} · saves <span className="font-mono">{str(lookup.LKP_VALUE_COL)}</span>, shows <span className="font-mono">{str(lookup.LKP_LABEL_COL)}</span>
        {lookup.LKP_CACHE === 'NONE' ? ' · searched as you type' : ' · loaded once'}
      </p>
      {params.map(p => (
        <label key={p.param} className="block">
          <span className="block text-[11px] text-slate-500 mb-1">Only rows whose <span className="font-mono">{p.col}</span> matches</span>
          <select value={deps.find(d => d.param === p.param)?.field ?? ''} onChange={e => setDep(p.param, e.target.value)} className={`${input} py-1.5`}>
            <option value="">Choose the field…</option>
            {others.map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{labelOf(x)}</option>)}
          </select>
        </label>
      ))}
      {extraCols.length > 0 && (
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

