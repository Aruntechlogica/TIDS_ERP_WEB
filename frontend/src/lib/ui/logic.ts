// The JSON-Logic subset metadata rules use (visible / readOnly / required / calc).
// Mirrors src/ERP.API/Metadata/UiLogic.cs operator for operator, so a field hidden or
// required here is judged the same way when the server validates the save. No eval().

type Vars = (name: string) => unknown;

const isNum = (v: unknown): v is number => typeof v === 'number';
const num = (v: unknown): number =>
  v == null ? 0 : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0)
  : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : NaN;
const str = (v: unknown): string => (v == null ? '' : String(v));

export function truthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  return !!v;
}

function looseEq(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == null && b == null;
  if (isNum(a) || isNum(b)) return num(a) === num(b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return truthy(a) === truthy(b);
  return str(a) === str(b);
}

const strictEq = (a: unknown, b: unknown) =>
  a == null || b == null ? a == null && b == null : typeof a === typeof b && a === b;

export function evaluate(rule: unknown, vars: Vars): unknown {
  if (Array.isArray(rule)) return rule.map(r => evaluate(r, vars));
  if (rule === null || typeof rule !== 'object') return rule;
  const [op, raw] = Object.entries(rule as Record<string, unknown>)[0];
  const args = Array.isArray(raw) ? raw : [raw];
  const a = (i: number) => (i < args.length ? evaluate(args[i], vars) : null);

  switch (op) {
    case 'var': {
      const v = vars(str(a(0)));
      return v == null || v === '' ? (args.length > 1 ? a(1) : v) : v;
    }
    case 'missing': return args.map((_, i) => str(a(i))).filter(n => vars(n) == null || vars(n) === '');
    case '==': return looseEq(a(0), a(1));
    case '!=': return !looseEq(a(0), a(1));
    case '===': return strictEq(a(0), a(1));
    case '!==': return !strictEq(a(0), a(1));
    case '<': case '<=': case '>': case '>=': {
      const n = args.map((_, i) => num(a(i)));
      const cmp = (x: number, y: number) => (op === '<' ? x < y : op === '<=' ? x <= y : op === '>' ? x > y : x >= y);
      return n.length >= 2 && cmp(n[0], n[1]) && (n.length < 3 || cmp(n[1], n[2]));
    }
    case '!': return !truthy(a(0));
    case '!!': return truthy(a(0));
    case 'and': { let last: unknown = true; for (let i = 0; i < args.length; i++) { last = a(i); if (!truthy(last)) return last; } return last; }
    case 'or': { let last: unknown = false; for (let i = 0; i < args.length; i++) { last = a(i); if (truthy(last)) return last; } return last; }
    case 'if': case '?:':
      for (let i = 0; i + 1 < args.length; i += 2) if (truthy(a(i))) return a(i + 1);
      return args.length % 2 === 1 ? a(args.length - 1) : null;
    case 'in': {
      const hay = a(1);
      if (typeof hay === 'string') return hay.includes(str(a(0)));
      return Array.isArray(hay) && hay.some(x => strictEq(x, a(0)) || looseEq(x, a(0)));
    }
    case 'cat': return args.map((_, i) => str(a(i))).join('');
    case '+': return args.reduce<number>((s, _, i) => s + num(a(i)), 0);
    case '*': return args.reduce<number>((s, _, i) => s * num(a(i)), 1);
    case '-': return args.length === 1 ? -num(a(0)) : num(a(0)) - num(a(1));
    case '/': return num(a(0)) / num(a(1));
    case '%': return num(a(0)) % num(a(1));
    // ERP additions (same in UiLogic.cs)
    case 'monthStart': {
      const d = str(a(0));
      return /^\d{4}-\d{2}/.test(d) ? `${d.slice(0, 7)}-01` : null;
    }
    case 'round': {
      const p = 10 ** Math.min(15, Math.max(0, Math.trunc(num(a(1)))));
      const x = num(a(0));
      return (Math.sign(x) * Math.round(Math.abs(x) * p)) / p;   // half away from zero, like Oracle ROUND
    }
    case 'sumOf': return num(vars(`$sum:${str(a(0))}.${str(a(1))}`));
    case 'min': return args.length ? Math.min(...args.map((_, i) => num(a(i)))) : null;
    case 'max': return args.length ? Math.max(...args.map((_, i) => num(a(i)))) : null;
    default: throw new Error(`Unsupported JSON-Logic operator '${op}'`);
  }
}
