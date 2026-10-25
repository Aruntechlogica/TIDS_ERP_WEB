// Screen Builder, Phase 5 — the Behaviours tab: what a transaction screen does on save and load,
// switched on and mapped here instead of written as a C# hook (server: Metadata/UiBehaviours.cs).
//   Document numbering   the number field's {"docNoOrMax"} start value, the menu's txn code, the accounting month
//   Line calculation     base-unit qty and line value from the ERP's FN_GET_QTY_BU / PROC_CALC_VALUE
//   Tax                  each line's tax as the ERP's tax triggers wrote it (OT_PO_TAX …), shown on load
//   Reference document   "against document X": find it, keep its id, link each line to the same item on it
// All of it lands in the designer's Save batch (UI_SCREEN.SCR_BEHAVIOURS, plus field defaults for numbering).
import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, Calculator, FileSearch, Hash, Percent, Plus, Sparkles, X } from 'lucide-react';
import { findTables, tableColumns, type Draft, type Row, type TableInfo } from '../../lib/ui/designer';
import { Toggle } from './controls';
import { GRADIENT, input, labelOf, str } from './util';

type Edit = (table: string, row: Row, col: string, value: unknown) => void;
type Add = (table: string, row: Row) => void;
type B = Record<string, unknown> & { type: string; source?: string };

const LINE_ROLES: [string, string, RegExp, boolean][] = [
  ['item', 'Item', /_ITEM_CODE$/, true], ['uom', 'Unit (UOM)', /_UOM_CODE$/, true], ['qty', 'Quantity', /^[A-Z0-9]+_QTY$/, true],
  ['qtyLs', 'Loose quantity', /_QTY_LS$/, false], ['rate', 'Rate', /^[A-Z0-9]+_RATE$/, true], ['discPerc', 'Discount %', /_DISC_PERC?$/, false],
  ['discVal', 'Discount amount', /_(FC_)?DISC_(VAL|AMT)$/, false], ['value', 'Line value (saved)', /_FC_VAL$|_NET_(VAL|AMT)$/, true],
  ['qtyBu', 'Quantity in base unit (saved)', /_QTY_BU$/, false],
];

export function BehavioursTab({ draft, id, edit, add }: { draft: Draft; id: string; edit: Edit; add: Add }) {
  const stored: B[] = (() => { try { return JSON.parse(str(draft.screen.SCR_BEHAVIOURS) || '[]'); } catch { return []; } })();
  const write = (list: B[]) => edit('UI_SCREEN', draft.screen, 'SCR_BEHAVIOURS', list.length ? JSON.stringify(list) : null);
  const put = (b: B | null, match: (x: B) => boolean) => {
    const rest = stored.filter(x => !match(x));
    write(b ? [...rest, b] : rest);
  };
  const lines = draft.sources.filter(s => s.SRC_ROLE !== 'MAIN');
  const fieldsOf = (src: string) => draft.fields.filter(f => f.FLD_SRC === src && f.FLD_FRZ_FLAG !== 'Y');
  const tableOf = (src: string) => str(draft.sources.find(s => s.SRC_ID === src)?.SRC_TABLE);
  const keyOf = (src: string) => str(draft.sources.find(s => s.SRC_ID === src)?.SRC_KEY_COLS).split(',')[0];
  const ctx = { draft, id, edit, add, fieldsOf, tableOf, keyOf };

  return (
    <div className="p-6 space-y-5 max-w-4xl">
      <div>
        <h3 className="text-sm font-semibold text-slate-700">What this screen does on save</h3>
        <p className="text-xs text-slate-400 mt-0.5">Switch on what a document needs — no developer, no code. Changes join <b>Save</b> and reach users when you publish.</p>
      </div>
      <Numbering {...ctx} />
      {lines.length === 0 && <p className="text-xs text-slate-400">Line calculation and tax need an items grid on this screen.</p>}
      {lines.map(l => {
        const src = str(l.SRC_ID);
        return (
          <div key={src} className="space-y-5">
            <LineValuesCard {...ctx} src={src} value={stored.find(b => b.type === 'lineValues' && b.source === src)}
              onChange={b => put(b, x => x.type === 'lineValues' && x.source === src)} />
            <TaxCard {...ctx} src={src} value={stored.find(b => b.type === 'tax' && b.source === src)}
              onChange={b => put(b, x => x.type === 'tax' && x.source === src)} />
          </div>
        );
      })}
      <ReferenceCard {...ctx} value={stored.find(b => b.type === 'reference')} lines={lines.map(l => str(l.SRC_ID))}
        onChange={b => put(b, x => x.type === 'reference')} />
    </div>
  );
}

type Ctx = { draft: Draft; id: string; edit: Edit; add: Add; fieldsOf: (s: string) => Row[]; tableOf: (s: string) => string; keyOf: (s: string) => string };

function Card({ icon, title, hint, on, onToggle, children, onSuggest }: {
  icon: ReactNode; title: string; hint: string; on: boolean; onToggle: (v: boolean) => void; children?: ReactNode; onSuggest?: () => void;
}) {
  return (
    <section className={`rounded-2xl border ${on ? 'border-[#6a96f7]/50' : 'border-slate-200'}`}>
      <header className="flex items-start gap-3 px-5 py-4">
        <span className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center ${on ? 'text-white' : 'text-slate-400 bg-slate-100'}`} style={on ? { background: GRADIENT } : undefined}>{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-800">{title}</div>
          <p className="text-xs text-slate-500 mt-0.5">{hint}</p>
        </div>
        {on && onSuggest && (
          <button onClick={onSuggest} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-[#2a54c0] border border-[#6a96f7]/40 hover:bg-[#6a96f7]/5"><Sparkles size={12} /> Suggest</button>
        )}
        <Toggle label="" on={on} onChange={onToggle} />
      </header>
      {on && children && <div className="px-5 pb-5 pt-1 border-t border-slate-100 space-y-3">{children}</div>}
    </section>
  );
}

function Pick({ label, value, onChange, options, required, placeholder = 'Choose…', mono }: {
  label: string; value: string; onChange: (v: string) => void; options: [string, string][]; required?: boolean; placeholder?: string; mono?: boolean;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] text-slate-500 mb-1">{label}{required && <span className="text-red-500"> *</span>}</span>
      <select value={value} onChange={e => onChange(e.target.value)} className={`${input} py-1.5 ${mono ? 'font-mono' : ''} ${required && !value ? 'border-amber-300' : ''}`}>
        <option value="">{placeholder}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

const fieldOpts = (fields: Row[]): [string, string][] => fields.map(f => [str(f.FLD_ID), `${labelOf(f)}${f.FLD_COLUMN ? ` (${str(f.FLD_COLUMN)})` : ''}`]);
const colOpts = (t: TableInfo | null): [string, string][] => (t?.columns ?? []).map(c => [c.name, c.name]);
const byColumn = (fields: Row[], rx: RegExp) => str(fields.find(f => rx.test(str(f.FLD_COLUMN)))?.FLD_ID);

/** Loads a table's columns (for the tax and reference tables). */
function useTable(name: string) {
  const [t, setT] = useState<TableInfo | null>(null);
  useEffect(() => {
    if (!name) { setT(null); return; }
    let live = true;
    tableColumns(name).then(x => live && setT(x)).catch(() => live && setT(null));
    return () => { live = false; };
  }, [name]);
  return t;
}

function TableInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ NAME: string }[]>([]);
  useEffect(() => {
    if (value || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => findTables(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, value]);
  return (
    <label className="block relative">
      <span className="block text-[11px] text-slate-500 mb-1">Table<span className="text-red-500"> *</span></span>
      {value ? (
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-[#6a96f7]/50 bg-[#6a96f7]/[0.05] text-[13px]">
          <span className="font-mono">{value}</span>
          <button onClick={() => { onChange(''); setQ(''); }} className="ml-auto text-xs text-[#2a54c0] hover:underline">Change</button>
        </div>
      ) : (
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} className={`${input} py-1.5 font-mono`} />
      )}
      {hits.length > 0 && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-auto">
          {hits.map(h => <button key={h.NAME} onClick={() => onChange(h.NAME)} className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-sm font-mono">{h.NAME}</button>)}
        </div>
      )}
    </label>
  );
}

// ── Document numbering ──────────────────────────────────────────────────────
function Numbering({ draft, edit }: Ctx) {
  const main = draft.fields.filter(f => f.FLD_SRC === 'main');
  const parse = (f: Row) => { try { return JSON.parse(str(f.FLD_DEFAULT) || 'null') as Record<string, unknown> | null; } catch { return null; } };
  const noField = main.find(f => { const d = parse(f); return !!d && ('docNoOrMax' in d || 'docNo' in d); });
  const d = noField ? parse(noField)! : null;
  const txnId = d ? str(d.docNoOrMax ?? d.docNo) : '';
  const txnField = main.find(f => f.FLD_ID === txnId);
  const mainSrc = draft.sources.find(s => s.SRC_ROLE === 'MAIN')!;
  const filter: { col: string; menu?: string }[] = (() => { try { return JSON.parse(str(mainSrc?.SRC_FILTER) || '[]'); } catch { return []; } })();
  const fromMenu = !!txnField && parse(txnField)?.menu === 'txnCode';
  const menuFilter = !!txnField && filter.some(x => x.col === txnField.FLD_COLUMN && x.menu === 'txnCode');
  const monthField = main.find(f => /monthStart/.test(str(f.FLD_CALC)));

  const numeric = main.filter(f => ['number', 'money', 'qty'].includes(str(f.FLD_WIDGET)) && f.FLD_COLUMN);
  const texts = main.filter(f => f.FLD_COLUMN && !['number', 'money', 'qty', 'date', 'datetime', 'toggle'].includes(str(f.FLD_WIDGET)));
  const dates = main.filter(f => ['date'].includes(str(f.FLD_WIDGET)));

  const setNumbering = (noId: string, txn: string, mode: 'docNoOrMax' | 'docNo') => {
    if (noField && noField.FLD_ID !== noId) edit('UI_FIELD', noField, 'FLD_DEFAULT', null);
    const nf = main.find(f => f.FLD_ID === noId);
    if (!nf) return;
    edit('UI_FIELD', nf, 'FLD_DEFAULT', txn ? JSON.stringify({ [mode]: txn }) : null);
    edit('UI_FIELD', nf, 'FLD_READONLY', 'Y');
  };
  const setMenu = (on: boolean) => {
    if (!txnField) return;
    edit('UI_FIELD', txnField, 'FLD_DEFAULT', on ? '{"menu":"txnCode"}' : null);
    edit('UI_FIELD', txnField, 'FLD_READONLY', on ? 'Y' : 'N');
  };
  const setFilter = (on: boolean) => {
    if (!txnField || !mainSrc) return;
    const rest = filter.filter(x => !(x.col === txnField.FLD_COLUMN && x.menu));
    const next = on ? [...rest, { col: str(txnField.FLD_COLUMN), op: '=', menu: 'txnCode' }] : rest;
    edit('UI_SOURCE', mainSrc, 'SRC_FILTER', next.length ? JSON.stringify(next) : null);
  };
  const setMonth = (fid: string, dateId: string) => {
    if (monthField && monthField.FLD_ID !== fid) { edit('UI_FIELD', monthField, 'FLD_CALC', null); edit('UI_FIELD', monthField, 'FLD_READONLY', 'N'); }
    const mf = main.find(f => f.FLD_ID === fid);
    if (!mf || !dateId) return;
    edit('UI_FIELD', mf, 'FLD_CALC', JSON.stringify({ monthStart: [{ var: dateId }] }));
    edit('UI_FIELD', mf, 'FLD_READONLY', 'Y');
  };
  const monthFrom = monthField ? str((() => { try { return JSON.parse(str(monthField.FLD_CALC)).monthStart[0].var; } catch { return ''; } })()) : '';

  return (
    <Card icon={<Hash size={17} />} title="Document numbering"
      hint="The next number for the transaction code: from the company's number range (OM_TXN_DOC_RANGE), or the next free number."
      on={!!noField} onToggle={v => {
        if (!v) { if (noField) edit('UI_FIELD', noField, 'FLD_DEFAULT', null); return; }
        const nf = numeric.find(f => /^[A-Z0-9]+_(DOC_)?NO$/.test(str(f.FLD_COLUMN))) ?? numeric[0];
        const tf = texts.find(f => /_TXN_CODE$/.test(str(f.FLD_COLUMN)));
        if (nf && tf) setNumbering(str(nf.FLD_ID), str(tf.FLD_ID), 'docNoOrMax');
      }}>
      {noField && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Pick label="Number field" required value={str(noField.FLD_ID)} options={fieldOpts(numeric)} onChange={v => setNumbering(v, txnId, 'docNo' in (d ?? {}) ? 'docNo' : 'docNoOrMax')} />
            <Pick label="Transaction code field" required value={txnId} options={fieldOpts(texts)} onChange={v => setNumbering(str(noField.FLD_ID), v, 'docNo' in (d ?? {}) ? 'docNo' : 'docNoOrMax')} />
            <Pick label="When the code has no number range" value={'docNo' in (d ?? {}) ? 'docNo' : 'docNoOrMax'}
              options={[['docNoOrMax', 'Use the next free number'], ['docNo', 'Refuse the save']]}
              onChange={v => setNumbering(str(noField.FLD_ID), txnId, v as 'docNo' | 'docNoOrMax')} placeholder="—" />
          </div>
          <Toggle label="The code comes from the menu (each menu its own code, e.g. LPO / CPO)" on={fromMenu} onChange={setMenu} />
          <Toggle label="Each menu shows only its own code's documents" on={menuFilter} onChange={setFilter} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Pick label="Accounting month field (optional)" value={str(monthField?.FLD_ID)} options={fieldOpts(main.filter(f => f.FLD_COLUMN && str(f.FLD_WIDGET) === 'date'))}
              onChange={v => setMonth(v, monthFrom || str(dates[0]?.FLD_ID))} placeholder="None" />
            {monthField && <Pick label="…the first day of the month of" value={monthFrom} options={fieldOpts(dates.filter(f => f !== monthField))} onChange={v => setMonth(str(monthField.FLD_ID), v)} />}
          </div>
        </>
      )}
    </Card>
  );
}

// ── Line calculation ────────────────────────────────────────────────────────
function LineValuesCard({ src, value, onChange, fieldsOf, tableOf }: Ctx & { src: string; value?: B; onChange: (b: B | null) => void }) {
  const fields = fieldsOf(src);
  const suggest = (): B => {
    const b: B = { type: 'lineValues', source: src };
    for (const [k, , rx] of LINE_ROLES) { const f = byColumn(fields, rx); if (f) b[k] = f; }
    return b;
  };
  const missing = value ? LINE_ROLES.filter(([k, , , req]) => req && !value[k]).map(([, l]) => l) : [];
  return (
    <Card icon={<Calculator size={17} />} title={`Line calculation — ${src} (${tableOf(src)})`}
      hint="On save, each line's quantity in the base unit and its value come from the ERP's own routines (FN_GET_QTY_BU, PROC_CALC_VALUE) — the same numbers the desktop ERP stores."
      on={!!value} onToggle={v => onChange(v ? suggest() : null)} onSuggest={() => onChange({ ...suggest(), ...Object.fromEntries(Object.entries(value ?? {}).filter(([, x]) => x)) })}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {LINE_ROLES.map(([k, label, , req]) => (
          <Pick key={k} label={label} required={req} value={str(value?.[k])} options={fieldOpts(fields)}
            onChange={v => { const b = { ...value!, [k]: v || undefined }; if (!v) delete b[k]; onChange(b); }} />
        ))}
      </div>
      {missing.length > 0 && <p className="text-[11px] text-amber-700 flex gap-1"><AlertTriangle size={12} className="shrink-0 mt-0.5" />Still needed: {missing.join(', ')}.</p>}
    </Card>
  );
}

// ── Tax ─────────────────────────────────────────────────────────────────────
function TaxCard({ draft, id, add, src, value, onChange, fieldsOf, tableOf, keyOf }: Ctx & { src: string; value?: B; onChange: (b: B | null) => void }) {
  const fields = fieldsOf(src);
  const table = useTable(str(value?.table));
  const mainKey = keyOf('main');
  const lineKey = keyOf(src);
  const suggestTable = tableOf(src).replace(/_ITEM$/, '_TAX');
  const suggest = async (base: B): Promise<B> => {
    const name = str(base.table) || suggestTable;
    const t = await tableColumns(name).catch(() => null);
    if (!t) return base;
    const c = (rx: RegExp) => t.columns.find(x => rx.test(x.name))?.name;
    return {
      ...base, table: t.table,
      headCol: base.headCol || c(new RegExp(`_${mainKey}$`)), lineCol: base.lineCol || c(new RegExp(`_${lineKey}$`)),
      valueCol: base.valueCol || c(/^[A-Z0-9]+_TAX_VAL$/), codeCol: base.codeCol || c(/^[A-Z0-9]+_TAX_CODE$/),
    };
  };
  /** Tax value / code columns for the grid: shown, never typed, filled when a document is opened. */
  const addColumns = () => {
    const seq = Math.max(0, ...fields.map(f => Number(f.FLD_SEQ) || 0)) + 10;
    const ids = { value: `${src}TaxVal`, code: `${src}TaxCode` };
    if (!draft.fields.some(f => f.FLD_ID === ids.value))
      add('UI_FIELD', { FLD_SCR_ID: id, FLD_SRC: src, FLD_ID: ids.value, FLD_LABEL_EN: 'Tax Value', FLD_WIDGET: 'money', FLD_READONLY: 'Y', FLD_TOTAL: 'SUM', FLD_SEQ: seq });
    if (!draft.fields.some(f => f.FLD_ID === ids.code))
      add('UI_FIELD', { FLD_SCR_ID: id, FLD_SRC: src, FLD_ID: ids.code, FLD_LABEL_EN: 'Tax', FLD_WIDGET: 'text', FLD_READONLY: 'Y', FLD_SEQ: seq + 10 });
    onChange({ ...(value ?? { type: 'tax', source: src }), value: ids.value, code: ids.code });
  };
  const set = (k: string, v: string) => { const b: B = { ...value!, [k]: v }; if (!v) delete b[k]; onChange(b); };
  const virtual = fields.filter(f => !f.FLD_COLUMN && !f.FLD_CALC);
  return (
    <Card icon={<Percent size={17} />} title={`Tax — ${src}`}
      hint="The ERP's tax engine writes each line's tax when lines are saved (database triggers). This shows it on every line when a document is opened, and the totals add it up."
      on={!!value} onToggle={async v => onChange(v ? await suggest({ type: 'tax', source: src, value: str(virtual.find(f => /tax/i.test(str(f.FLD_ID)) && !/code/i.test(str(f.FLD_ID)))?.FLD_ID) || undefined }) : null)}
      onSuggest={async () => onChange(await suggest(value!))}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Pick label="Show the tax in" required value={str(value?.value)} options={fieldOpts(fields)} onChange={v => set('value', v)} />
        <Pick label="…and the tax code in (optional)" value={str(value?.code)} options={fieldOpts(fields)} onChange={v => set('code', v)} placeholder="None" />
      </div>
      {!value?.value && (
        <button onClick={addColumns} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline"><Plus size={12} /> Add Tax Value and Tax columns to the grid</button>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <TableInput value={str(value?.table)} onChange={v => set('table', v)} placeholder={`e.g. ${suggestTable}`} />
        <Pick mono label="Its header id column" required value={str(value?.headCol)} options={colOpts(table)} onChange={v => set('headCol', v)} />
        <Pick mono label="Its line id column" required value={str(value?.lineCol)} options={colOpts(table)} onChange={v => set('lineCol', v)} />
        <Pick mono label="Tax amount column" required value={str(value?.valueCol)} options={colOpts(table)} onChange={v => set('valueCol', v)} />
        <Pick mono label="Tax code column" value={str(value?.codeCol)} options={colOpts(table)} onChange={v => set('codeCol', v)} placeholder="None" />
      </div>
    </Card>
  );
}

// ── Reference document ─────────────────────────────────────────────────────
function ReferenceCard({ value, onChange, lines, fieldsOf }: Ctx & { value?: B; onChange: (b: B | null) => void; lines: string[] }) {
  const main = fieldsOf('main');
  const table = useTable(str(value?.table));
  const lc = (value?.lines ?? null) as Record<string, string> | null;
  const lineTable = useTable(str(lc?.table));
  const when = (value?.when ?? null) as { field: string; equals: string } | null;
  const show = (value?.show ?? {}) as Record<string, string>;
  const set = (k: string, v: unknown) => { const b: B = { ...value!, [k]: v }; if (v === '' || v == null) delete b[k]; onChange(b); };
  const suggest = (): B => ({
    type: 'reference', txn: byColumn(main, /_REF_TXN_CODE$/) || undefined, no: byColumn(main, /_REF_NO$/) || undefined,
    id: byColumn(main, /_REF_SYS_ID$/) || undefined,
    ...(byColumn(main, /_REF_FROM$/) ? { when: { field: byColumn(main, /_REF_FROM$/), equals: '' } } : {}),
  });
  const setLines = (k: string, v: string) => set('lines', { ...(lc ?? { source: lines[0] ?? '' }), [k]: v });
  const virtualShow = main.filter(f => !f.FLD_COLUMN && !f.FLD_CALC);
  return (
    <Card icon={<FileSearch size={17} />} title="Reference document"
      hint="For documents raised against another one (an MRV against a PO, a return against an MRV): on save it finds that document by code and number in this company, keeps its id, and links each line to the same item on it."
      on={!!value} onToggle={v => onChange(v ? suggest() : null)} onSuggest={() => onChange({ ...suggest(), ...Object.fromEntries(Object.entries(value ?? {}).filter(([, x]) => x)) } as B)}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Pick label="Its code is in" required value={str(value?.txn)} options={fieldOpts(main)} onChange={v => set('txn', v)} />
        <Pick label="Its number is in" required value={str(value?.no)} options={fieldOpts(main)} onChange={v => set('no', v)} />
        <Pick label="Keep its id in" required value={str(value?.id)} options={fieldOpts(main)} onChange={v => set('id', v)} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <Pick label="Only when (optional)" value={str(when?.field)} options={fieldOpts(main)} onChange={v => set('when', v ? { field: v, equals: when?.equals ?? '' } : null)} placeholder="Always" />
        {when && (
          <label className="block"><span className="block text-[11px] text-slate-500 mb-1">…is</span>
            <input key={when.equals} defaultValue={when.equals} placeholder="e.g. GRN" onBlur={e => set('when', { ...when, equals: e.target.value })} className={`${input} py-1.5 font-mono`} /></label>
        )}
      </div>
      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-3">
        <div className="text-[11px] font-semibold text-slate-600">The referenced document's table</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <TableInput value={str(value?.table)} onChange={v => set('table', v)} placeholder="e.g. OT_GR_HEAD" />
          <Pick mono label="Id column" required value={str(value?.idCol)} options={colOpts(table)} onChange={v => set('idCol', v)} />
          <Pick mono label="Code column" required value={str(value?.txnCol)} options={colOpts(table)} onChange={v => set('txnCol', v)} />
          <Pick mono label="Number column" required value={str(value?.noCol)} options={colOpts(table)} onChange={v => set('noCol', v)} />
          <Pick mono label="Company column" value={str(value?.compCol)} options={colOpts(table)} onChange={v => set('compCol', v)} placeholder="None" />
        </div>
        <div className="space-y-1.5">
          <span className="block text-[11px] text-slate-500">When a document is opened, also show (e.g. the reference's date)</span>
          {Object.entries(show).map(([f, c]) => (
            <div key={f} className="flex items-center gap-2 text-[12px]">
              <span className="flex-1">{labelOf(main.find(x => x.FLD_ID === f))}</span><span className="text-slate-400">←</span><span className="font-mono text-[11px]">{c}</span>
              <button onClick={() => { const n = { ...show }; delete n[f]; set('show', Object.keys(n).length ? n : null); }} className="p-1 text-slate-400 hover:text-red-600"><X size={12} /></button>
            </div>
          ))}
          <ShowAdder fields={virtualShow.length ? virtualShow : main} cols={colOpts(table)} onAdd={(f, c) => set('show', { ...show, [f]: c })} />
        </div>
      </div>
      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 space-y-3">
        <Toggle label="Link each line to the same item on the referenced document" on={!!lc} onChange={v => set('lines', v ? { source: lines[0] ?? '' } : null)} />
        {lc && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Pick label="Grid" required value={str(lc.source)} options={lines.map(l => [l, l])} onChange={v => setLines('source', v)} />
            <Pick label="Item field" required value={str(lc.item)} options={fieldOpts(fieldsOf(str(lc.source)))} onChange={v => setLines('item', v)} />
            <Pick label="Keep the linked line's id in" required value={str(lc.ref)} options={fieldOpts(fieldsOf(str(lc.source)))} onChange={v => setLines('ref', v)} />
            <TableInput value={str(lc.table)} onChange={v => setLines('table', v)} placeholder="e.g. OT_GR_ITEM" />
            <Pick mono label="Its header id column" required value={str(lc.headCol)} options={colOpts(lineTable)} onChange={v => setLines('headCol', v)} />
            <Pick mono label="Its line id column" required value={str(lc.idCol)} options={colOpts(lineTable)} onChange={v => setLines('idCol', v)} />
            <Pick mono label="Its item column" required value={str(lc.itemCol)} options={colOpts(lineTable)} onChange={v => setLines('itemCol', v)} />
          </div>
        )}
      </div>
    </Card>
  );
}

function ShowAdder({ fields, cols, onAdd }: { fields: Row[]; cols: [string, string][]; onAdd: (field: string, col: string) => void }) {
  const [f, setF] = useState('');
  const [c, setC] = useState('');
  return (
    <div className="flex items-center gap-1.5">
      <select value={f} onChange={e => setF(e.target.value)} className={`${input} py-1`}><option value="">field…</option>{fieldOpts(fields).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select value={c} onChange={e => setC(e.target.value)} className={`${input} py-1 font-mono`}><option value="">column…</option>{cols.map(([v]) => <option key={v} value={v}>{v}</option>)}</select>
      <button onClick={() => { if (f && c) { onAdd(f, c); setF(''); setC(''); } }} className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-[#2a54c0]"><Plus size={12} /></button>
    </div>
  );
}
