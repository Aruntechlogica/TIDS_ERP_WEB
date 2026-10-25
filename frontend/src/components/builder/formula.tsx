// The formula builder: a calculation is typed like on a calculator — [Quantity] × [Rate] − [Discount] —
// from chips (fields, numbers, + − × ÷, brackets, a grid column's total), with an optional
// "if … otherwise …" and rounding. It writes the JSON-Logic the engine runs (FLD_CALC) and reads
// the simple ones back, so formulas made here stay editable here.
import { useState } from 'react';
import { Delete, Plus } from 'lucide-react';
import type { Row } from '../../lib/ui/designer';
import { Segment } from './controls';
import { GRADIENT, input, labelOf, str } from './util';
import { RuleEditor } from './rules';
import { ruleFromLogic, ruleToLogic } from './ruleLogic';
import { SHOW, modelFrom, tokText, tokensToLogic, type BinOp, type Grid, type Model, type Tok } from './formulaLogic';

/** A row of chips plus the keys to add more — one side of a formula. */
function TokenInput({ toks, onChange, fields, grids }: { toks: Tok[]; onChange: (t: Tok[]) => void; fields: Row[]; grids: Grid[] }) {
  const [num, setNum] = useState('');
  const push = (t: Tok) => onChange([...toks, t]);
  return (
    <div className="space-y-2">
      <div className="min-h-[2.5rem] flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white p-1.5">
        {toks.length === 0 && <span className="text-[11px] text-slate-400 px-1">Click fields and operators below…</span>}
        {toks.map((t, i) => (
          <span key={i} className={`px-1.5 py-0.5 rounded text-[12px] ${t.t === 'field' ? 'bg-[#6a96f7]/15 text-[#2a54c0]' : t.t === 'sum' ? 'bg-violet-100 text-violet-700' : t.t === 'num' ? 'bg-amber-50 text-amber-800' : 'text-slate-600 font-semibold'}`}>
            {tokText(t, fields, grids)}
          </span>
        ))}
        {toks.length > 0 && <button onClick={() => onChange(toks.slice(0, -1))} title="Remove the last one" className="ml-auto p-1 text-slate-400 hover:text-red-600"><Delete size={14} /></button>}
      </div>
      <div className="flex flex-wrap gap-1">
        {(['+', '-', '*', '/'] as BinOp[]).map(o => (
          <button key={o} onClick={() => push({ t: 'op', v: o })} className="w-8 h-7 rounded-md border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50">{SHOW[o]}</button>
        ))}
        <button onClick={() => push({ t: '(' })} className="w-7 h-7 rounded-md border border-slate-200 text-sm text-slate-700 hover:bg-slate-50">(</button>
        <button onClick={() => push({ t: ')' })} className="w-7 h-7 rounded-md border border-slate-200 text-sm text-slate-700 hover:bg-slate-50">)</button>
        <span className="flex gap-1">
          <input value={num} onChange={e => setNum(e.target.value.replace(/[^0-9.-]/g, ''))} placeholder="100" className={`${input} w-16 py-1`} />
          <button onClick={() => { if (num !== '' && !isNaN(Number(num))) { push({ t: 'num', v: Number(num) }); setNum(''); } }} className="px-2 h-7 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"><Plus size={12} /></button>
        </span>
      </div>
      <select value="" onChange={e => e.target.value && push({ t: 'field', id: e.target.value })} className={`${input} py-1.5`}>
        <option value="">+ A field…</option>
        {fields.map(f => <option key={str(f.FLD_ID)} value={str(f.FLD_ID)}>{labelOf(f)}</option>)}
      </select>
      {grids.length > 0 && (
        <select value="" onChange={e => { const [src, id] = e.target.value.split('|'); if (id) push({ t: 'sum', src, id }); }} className={`${input} py-1.5`}>
          <option value="">Σ The total of a grid column…</option>
          {grids.map(g => (
            <optgroup key={g.src} label={g.label}>
              {g.fields.map(f => <option key={str(f.FLD_ID)} value={`${g.src}|${str(f.FLD_ID)}`}>{labelOf(f)}</option>)}
            </optgroup>
          ))}
        </select>
      )}
    </div>
  );
}

/** Edit FLD_CALC. `fields`: values the formula may use (same source); `grids`: line grids a header field can total. */
export function FormulaEditor({ value, onChange, fields, grids, money }: {
  value: unknown; onChange: (json: string | null) => void; fields: Row[]; grids: Grid[]; money: boolean;
}) {
  // A new calculated field is stored as "0" (it must have some formula to compile): start it empty.
  const stored = str(value).trim() === '0' ? null : modelFrom(value, fields);
  const [m, setM] = useState<Model>(stored ?? { mode: 'calc', main: [], cond: { join: 'and', conds: [] }, otherwise: [], round: money ? 3 : null });
  const [handWritten, setHandWritten] = useState(stored === null && value != null && str(value).trim() !== '0');
  const main = tokensToLogic(m.main);
  const other = m.mode === 'if' ? tokensToLogic(m.otherwise) : null;
  const cond = m.mode === 'if' ? ruleToLogic(m.cond, fields) : null;
  const error = !main.ok ? main.error : other && !other.ok ? `Otherwise: ${other.error}` : m.mode === 'if' && cond == null ? 'Add a condition for "if".' : '';

  const apply = () => {
    if (error || !main.ok) return;
    let logic: unknown = m.mode === 'if' && other?.ok ? { if: [cond, main.logic, other.logic] } : main.logic;
    if (m.round != null) logic = { round: [logic, m.round] };
    onChange(JSON.stringify(logic));
  };

  if (handWritten)
    return (
      <div className="space-y-2">
        <p className="text-[11px] text-slate-500">This formula was written by hand and is too complex to show here:</p>
        <code className="block text-[10px] bg-slate-50 border border-slate-100 rounded p-2 break-all">{str(value)}</code>
        <button onClick={() => setHandWritten(false)} className="text-xs text-[#2a54c0] hover:underline">Build a new one instead</button>
      </div>
    );

  return (
    <div className="space-y-3">
      <Segment value={m.mode} onChange={v => setM({ ...m, mode: v as Model['mode'] })} options={[['calc', 'Calculate'], ['if', 'If … otherwise …']]} />
      {m.mode === 'if' && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-600">If</div>
          <RuleEditor value={cond == null ? null : JSON.stringify(cond)} fields={fields}
            onChange={j => setM({ ...m, cond: ruleFromLogic(j == null ? null : JSON.parse(j), fields) ?? { join: 'and', conds: [] } })} />
          <div className="text-[11px] font-medium text-slate-600 pt-1">then the value is</div>
        </div>
      )}
      <TokenInput toks={m.main} onChange={t => setM({ ...m, main: t })} fields={fields} grids={grids} />
      {m.mode === 'if' && (
        <>
          <div className="text-[11px] font-medium text-slate-600">otherwise</div>
          <TokenInput toks={m.otherwise} onChange={t => setM({ ...m, otherwise: t })} fields={fields} grids={grids} />
        </>
      )}
      <label className="flex items-center gap-2 text-[12px] text-slate-600">
        <input type="checkbox" checked={m.round != null} onChange={e => setM({ ...m, round: e.target.checked ? 3 : null })} />
        Round to
        <input type="number" min={0} max={6} value={m.round ?? 3} disabled={m.round == null} onChange={e => setM({ ...m, round: Math.max(0, Math.min(6, Number(e.target.value) || 0)) })} className={`${input} w-14 py-1`} />
        decimals
      </label>
      {error && m.main.length > 0 && <p className="text-[11px] text-amber-700">{error}</p>}
      <div className="flex items-center gap-2">
        <button onClick={apply} disabled={!!error} className="px-3 py-1.5 rounded-md text-xs font-medium text-white disabled:opacity-40" style={{ background: GRADIENT }}>Use this formula</button>
        {value != null && <button onClick={() => onChange(null)} className="text-xs text-slate-500 hover:text-red-600">Stop calculating</button>}
      </div>
    </div>
  );
}
