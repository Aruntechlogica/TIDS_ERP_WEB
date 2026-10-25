// Formulas: calculator tokens ⇄ the JSON-Logic the engine runs (FLD_CALC).
import type { Row } from '../../lib/ui/designer';
import { NUMERIC, labelOf, str } from './util';
import { describeRule, parseJson, ruleFromLogic, type RuleModel } from './ruleLogic';

export type BinOp = '+' | '-' | '*' | '/';
export type Tok = { t: 'field'; id: string } | { t: 'num'; v: number } | { t: 'op'; v: BinOp } | { t: '(' } | { t: ')' } | { t: 'sum'; src: string; id: string };
export type Model = { mode: 'calc' | 'if'; main: Tok[]; cond: RuleModel; otherwise: Tok[]; round: number | null };

export const PREC: Record<BinOp, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
export const SHOW: Record<BinOp, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

// ── Tokens → JSON-Logic (shunting-yard) ──
type Node = unknown;
export function tokensToLogic(toks: Tok[]): { ok: true; logic: Node } | { ok: false; error: string } {
  if (toks.length === 0) return { ok: false, error: 'Add at least one field or number.' };
  const out: Node[] = [];
  const ops: (BinOp | '(')[] = [];
  let expectOperand = true;
  const apply = () => {
    const op = ops.pop() as BinOp, b = out.pop(), a = out.pop();
    if (a === undefined || b === undefined) throw new Error('Something is missing next to an operator.');
    // a + b + c stays one flat list, as the hand-written formulas do.
    const flat = (x: Node) => (op === '+' || op === '*') && x && typeof x === 'object' && !Array.isArray(x) && op in x ? (x as Record<string, Node[]>)[op] : [x];
    out.push({ [op]: op === '+' || op === '*' ? [...flat(a), ...flat(b)] : [a, b] });
  };
  try {
    for (const t of toks) {
      if (t.t === 'field' || t.t === 'num' || t.t === 'sum') {
        if (!expectOperand) return { ok: false, error: 'Put an operator (+ − × ÷) between two values.' };
        out.push(t.t === 'field' ? { var: t.id } : t.t === 'num' ? t.v : { sumOf: [t.src, t.id] });
        expectOperand = false;
      } else if (t.t === 'op') {
        if (expectOperand) return { ok: false, error: `${SHOW[t.v]} needs a value before it.` };
        while (ops.length && ops[ops.length - 1] !== '(' && PREC[ops[ops.length - 1] as BinOp] >= PREC[t.v]) apply();
        ops.push(t.v);
        expectOperand = true;
      } else if (t.t === '(') {
        if (!expectOperand) return { ok: false, error: 'Put an operator before "(".' };
        ops.push('(');
      } else {
        if (expectOperand) return { ok: false, error: 'A bracket closes with nothing inside.' };
        while (ops.length && ops[ops.length - 1] !== '(') apply();
        if (!ops.length) return { ok: false, error: 'There is a ")" without its "(".' };
        ops.pop();
      }
    }
    if (expectOperand) return { ok: false, error: 'The formula ends with an operator.' };
    while (ops.length) { if (ops[ops.length - 1] === '(') return { ok: false, error: 'A "(" is never closed.' }; apply(); }
  } catch (e) { return { ok: false, error: (e as Error).message }; }
  return { ok: true, logic: out[0] };
}

// ── JSON-Logic → tokens (only + − × ÷, fields, numbers, column totals) ──
function logicToTokens(n: Node, parentPrec = 0, rightOfSame = false): Tok[] | null {
  if (typeof n === 'number') return [{ t: 'num', v: n }];
  if (!n || typeof n !== 'object' || Array.isArray(n)) return null;
  const [op, raw] = Object.entries(n as Record<string, unknown>)[0] ?? [];
  const args = Array.isArray(raw) ? raw : [raw];
  if (op === 'var' && typeof args[0] === 'string') return [{ t: 'field', id: args[0] }];
  if (op === 'sumOf' && args.length === 2) return [{ t: 'sum', src: str(args[0]), id: str(args[1]) }];
  if (op === '-' && args.length === 1) { const x = logicToTokens(args[0], 3); return x ? [{ t: 'num', v: 0 }, { t: 'op', v: '-' }, ...x] : null; }
  if (!(op in PREC) || args.length < 2 || ((op === '-' || op === '/') && args.length !== 2)) return null;
  const p = PREC[op as BinOp];
  const parts: Tok[] = [];
  for (let i = 0; i < args.length; i++) {
    const x = logicToTokens(args[i], p, i > 0 && (op === '-' || op === '/'));
    if (!x) return null;
    if (i > 0) parts.push({ t: 'op', v: op as BinOp });
    parts.push(...x);
  }
  return p < parentPrec || (rightOfSame && p === parentPrec) ? [{ t: '(' }, ...parts, { t: ')' }] : parts;
}

export function modelFrom(value: unknown, fields: Row[]): Model | null {
  const j = parseJson(value);
  const empty: Model = { mode: 'calc', main: [], cond: { join: 'and', conds: [] }, otherwise: [], round: null };
  if (j === undefined) return null;
  if (j == null) return empty;
  let body: unknown = j, round: number | null = null;
  if (body && typeof body === 'object' && !Array.isArray(body) && 'round' in body) {
    const r = (body as { round: unknown[] }).round;
    if (!Array.isArray(r) || typeof r[1] !== 'number') return null;
    body = r[0]; round = r[1];
  }
  if (body && typeof body === 'object' && !Array.isArray(body) && 'if' in body) {
    const a = (body as { if: unknown[] }).if;
    if (!Array.isArray(a) || a.length !== 3) return null;
    const cond = ruleFromLogic(a[0], fields), main = logicToTokens(a[1]), otherwise = logicToTokens(a[2]);
    return cond && main && otherwise ? { mode: 'if', cond, main, otherwise, round } : null;
  }
  const main = logicToTokens(body);
  return main ? { ...empty, main, round } : null;
}

export function describeFormula(value: unknown, fields: Row[], grids: Grid[]): string {
  const m = modelFrom(value, fields);
  if (!m) return 'A hand-written formula';
  if (!m.main.length) return 'Not calculated';
  const text = (ts: Tok[]) => ts.map(t => tokText(t, fields, grids)).join(' ');
  const core = m.mode === 'if' ? `if ${describeRule(m.cond, fields)}: ${text(m.main)}, otherwise ${text(m.otherwise)}` : text(m.main);
  return m.round != null ? `${core} (rounded to ${m.round})` : core;
}

export type Grid = { src: string; label: string; fields: Row[] };
export const tokText = (t: Tok, fields: Row[], grids: Grid[]) =>
  t.t === 'field' ? labelOf(fields.find(f => f.FLD_ID === t.id)) : t.t === 'num' ? String(t.v) : t.t === 'op' ? SHOW[t.v]
  : t.t === 'sum' ? `Σ ${grids.find(g => g.src === t.src)?.label ?? t.src} › ${labelOf(grids.find(g => g.src === t.src)?.fields.find(f => f.FLD_ID === t.id))}` : t.t;

/** Fields a formula may read: same source, numeric or not, but never itself or another calculated one. */
export const formulaInputs = (all: Row[], self: Row) =>
  all.filter(f => f.FLD_SRC === self.FLD_SRC && f !== self && !f.FLD_CALC && (NUMERIC.has(str(f.FLD_WIDGET)) || f.FLD_COLUMN));

