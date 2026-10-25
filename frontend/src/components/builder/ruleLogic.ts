// Sentence-style rules ⇄ the JSON-Logic the engine runs (lib/ui/logic.ts on the form, UiLogic.cs on the server).
import type { Row } from '../../lib/ui/designer';
import { NUMERIC, labelOf, str } from './util';

export type Op = 'is' | 'not' | 'empty' | 'filled' | 'gt' | 'ge' | 'lt' | 'le' | 'in' | 'on' | 'off';
export type Cond = { field: string; op: Op; value: string };
export type RuleModel = { join: 'and' | 'or'; conds: Cond[] };

export const OPS: Record<Op, { text: string; logic?: string; needsValue: boolean }> = {
  is: { text: 'is', logic: '==', needsValue: true },
  not: { text: 'is not', logic: '!=', needsValue: true },
  empty: { text: 'is empty', needsValue: false },
  filled: { text: 'is filled in', needsValue: false },
  gt: { text: 'is more than', logic: '>', needsValue: true },
  ge: { text: 'is at least', logic: '>=', needsValue: true },
  lt: { text: 'is less than', logic: '<', needsValue: true },
  le: { text: 'is at most', logic: '<=', needsValue: true },
  in: { text: 'is one of', needsValue: true },
  on: { text: 'is on', needsValue: false },
  off: { text: 'is off', needsValue: false },
};
const BY_LOGIC: Record<string, Op> = { '==': 'is', '!=': 'not', '>': 'gt', '>=': 'ge', '<': 'lt', '<=': 'le' };

const isToggle = (f?: Row) => str(f?.FLD_WIDGET) === 'toggle';
export const isNumeric = (f?: Row) => NUMERIC.has(str(f?.FLD_WIDGET));
const onValue = (f?: Row) => str(f?.FLD_FLAG_VALUES).split(',')[0] || 'Y';
export const opsFor = (f?: Row): Op[] => isToggle(f) ? ['on', 'off']
  : isNumeric(f) ? ['is', 'not', 'gt', 'ge', 'lt', 'le', 'empty', 'filled']
  : ['is', 'not', 'in', 'empty', 'filled'];

/** A typed value: numbers for numeric fields, text otherwise. */
const typed = (f: Row | undefined, v: string): string | number => (isNumeric(f) && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : v);

/** One condition as JSON-Logic. A toggle compares with its "on" value, which matches both the form (true) and the database ('Y'). */
function condLogic(c: Cond, fields: Row[]): unknown {
  const f = fields.find(x => x.FLD_ID === c.field);
  const v = { var: c.field };
  switch (c.op) {
    case 'empty': return { '!': v };
    case 'filled': return { '!!': v };
    case 'on': return { '==': [v, onValue(f)] };
    case 'off': return { '!=': [v, onValue(f)] };
    case 'in': return { in: [v, c.value.split(',').map(x => x.trim()).filter(Boolean).map(x => typed(f, x))] };
    default: return { [OPS[c.op].logic!]: [v, typed(f, c.value)] };
  }
}

export function ruleToLogic(m: RuleModel, fields: Row[]): unknown | null {
  const parts = m.conds.filter(c => c.field).map(c => condLogic(c, fields));
  if (parts.length === 0) return null;
  return parts.length === 1 ? parts[0] : { [m.join]: parts };
}

const varOf = (x: unknown): string | null =>
  x && typeof x === 'object' && !Array.isArray(x) && 'var' in x ? str((x as { var: unknown }).var) : null;

function condFrom(j: unknown, fields: Row[]): Cond | null {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const [op, raw] = Object.entries(j as Record<string, unknown>)[0] ?? [];
  const args = Array.isArray(raw) ? raw : [raw];
  if (op === '!' || op === '!!') { const f = varOf(args[0]); return f ? { field: f, op: op === '!' ? 'empty' : 'filled', value: '' } : null; }
  if (op === 'in') {
    const f = varOf(args[0]);
    return f && Array.isArray(args[1]) ? { field: f, op: 'in', value: (args[1] as unknown[]).map(str).join(', ') } : null;
  }
  if (op && op in BY_LOGIC && args.length === 2) {
    const f = varOf(args[0]);
    if (!f) return null;
    const fld = fields.find(x => x.FLD_ID === f);
    if (args[1] === null) return { field: f, op: op === '==' ? 'empty' : op === '!=' ? 'filled' : 'is', value: '' };
    if (isToggle(fld) && (op === '==' || op === '!=') && str(args[1]) === onValue(fld)) return { field: f, op: op === '==' ? 'on' : 'off', value: '' };
    if (typeof args[1] === 'object') return null;
    return { field: f, op: BY_LOGIC[op], value: str(args[1]) };
  }
  return null;
}

/** The sentences for a stored rule, or null when it is more than and/or of simple conditions. */
export function ruleFromLogic(j: unknown, fields: Row[]): RuleModel | null {
  if (j == null) return { join: 'and', conds: [] };
  if (typeof j === 'object' && !Array.isArray(j)) {
    const [op, raw] = Object.entries(j as Record<string, unknown>)[0] ?? [];
    if ((op === 'and' || op === 'or') && Array.isArray(raw)) {
      const conds = raw.map(x => condFrom(x, fields));
      return conds.every(Boolean) ? { join: op, conds: conds as Cond[] } : null;
    }
  }
  const c = condFrom(j, fields);
  return c ? { join: 'and', conds: [c] } : null;
}

export function describeRule(m: RuleModel | null, fields: Row[]): string {
  if (!m) return 'A hand-written rule';
  if (m.conds.length === 0) return 'Always';
  return m.conds.map(c => {
    const f = fields.find(x => x.FLD_ID === c.field);
    return `${labelOf(f)} ${OPS[c.op].text}${OPS[c.op].needsValue ? ` ${c.value || '…'}` : ''}`;
  }).join(m.join === 'and' ? ' and ' : ' or ');
}

export const parseJson = (v: unknown): unknown => { try { return v == null || str(v).trim() === '' ? null : JSON.parse(str(v)); } catch { return undefined; } };
