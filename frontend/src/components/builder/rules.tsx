// Sentence-style rules: "Show only when Type is Credit and Amount is more than 0". Written to the
// JSON-Logic the engine runs (lib/ui/logic.ts on the form, UiLogic.cs on the server), and read
// back from it, so a rule made here — or a simple hand-written one — always shows as sentences.
import { Plus, X } from 'lucide-react';
import type { Row } from '../../lib/ui/designer';
import { Segment } from './controls';
import { input, labelOf, str } from './util';
import { OPS, isNumeric, opsFor, parseJson, ruleFromLogic, ruleToLogic, type Cond, type Op, type RuleModel } from './ruleLogic';

/** Edit one rule column (FLD_VISIBLE_RULE …) as sentences. `fields` are the fields a condition may test. */
export function RuleEditor({ value, onChange, fields }: { value: unknown; onChange: (json: string | null) => void; fields: Row[] }) {
  const stored = parseJson(value);
  const model = stored === undefined ? null : ruleFromLogic(stored, fields);
  const write = (m: RuleModel) => { const l = ruleToLogic(m, fields); onChange(l == null ? null : JSON.stringify(l)); };

  if (!model)
    return (
      <div className="space-y-2">
        <p className="text-[11px] text-slate-500">This rule was written by hand and is too complex to show as sentences:</p>
        <code className="block text-[10px] bg-slate-50 border border-slate-100 rounded p-2 break-all">{str(value)}</code>
        <button onClick={() => onChange(null)} className="text-xs text-[#2a54c0] hover:underline">Replace it with a new rule</button>
      </div>
    );

  const conds = model.conds.length ? model.conds : [];
  const setCond = (i: number, c: Partial<Cond>) => write({ ...model, conds: conds.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const addCond = () => {
    const f = fields[0];
    write({ ...model, conds: [...conds, { field: str(f?.FLD_ID), op: opsFor(f)[0], value: '' }] });
  };

  return (
    <div className="space-y-2">
      {conds.length > 1 && (
        <Segment value={model.join} onChange={v => write({ ...model, join: v as 'and' | 'or' })} options={[['and', 'All of these'], ['or', 'Any of these']]} />
      )}
      {conds.map((c, i) => {
        const f = fields.find(x => x.FLD_ID === c.field);
        const ops = opsFor(f);
        const options: { value: string; en: string }[] = (() => { try { return JSON.parse(str(f?.FLD_OPTIONS) || '[]'); } catch { return []; } })();
        return (
          <div key={i} className="rounded-md bg-slate-50 border border-slate-100 p-2 space-y-1.5">
            <div className="flex items-center gap-1.5">
              {i > 0 && <span className="text-[10px] uppercase text-slate-400 w-6">{model.join}</span>}
              <select value={c.field} onChange={e => { const nf = fields.find(x => x.FLD_ID === e.target.value); setCond(i, { field: e.target.value, op: opsFor(nf)[0], value: '' }); }} className={`${input} py-1.5`}>
                {fields.map(x => <option key={str(x.FLD_ID)} value={str(x.FLD_ID)}>{labelOf(x)}</option>)}
              </select>
              <button onClick={() => write({ ...model, conds: conds.filter((_, j) => j !== i) })} className="p-1 text-slate-400 hover:text-red-600"><X size={13} /></button>
            </div>
            <div className="flex gap-1.5">
              <select value={ops.includes(c.op) ? c.op : ops[0]} onChange={e => setCond(i, { op: e.target.value as Op })} className={`${input} py-1.5 w-32 shrink-0`}>
                {ops.map(o => <option key={o} value={o}>{OPS[o].text}</option>)}
              </select>
              {OPS[c.op].needsValue && (options.length > 0 && c.op !== 'in' ? (
                <select value={c.value} onChange={e => setCond(i, { value: e.target.value })} className={`${input} py-1.5`}>
                  <option value="">Choose…</option>
                  {options.map(o => <option key={str(o.value)} value={str(o.value)}>{o.en || str(o.value)}</option>)}
                </select>
              ) : (
                <input key={c.value} defaultValue={c.value} placeholder={c.op === 'in' ? 'A, B, C' : isNumeric(f) ? '0' : 'value'}
                  type={str(f?.FLD_WIDGET) === 'date' && c.op !== 'in' ? 'date' : 'text'}
                  onBlur={e => e.target.value !== c.value && setCond(i, { value: e.target.value })} className={`${input} py-1.5`} />
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex gap-3">
        <button onClick={addCond} disabled={fields.length === 0} className="flex items-center gap-1 text-xs text-[#2a54c0] hover:underline disabled:opacity-40"><Plus size={12} /> Add a condition</button>
        {conds.length > 0 && <button onClick={() => onChange(null)} className="text-xs text-slate-500 hover:text-red-600">Clear</button>}
      </div>
    </div>
  );
}
