// Dependent lists in the designer: which field feeds each param of a list, what a screen's chains
// look like (Country → City → Area), and what's wrong with them. Pure — the Publish checks
// (UiLookupRules.cs) are the authority; these let the designer show and fix problems as you work.
import type { Row } from '../../lib/ui/designer';

const str = (v: unknown) => (v == null ? '' : String(v));

export type Dep = { param: string; field: string };

/** A list's params → the column each narrows (from LKP_FILTER). */
export function paramColumns(lookup: Row | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const e of JSON.parse(str(lookup?.LKP_FILTER) || '[]') as { col?: string; param?: string }[])
      if (e.param && e.col && !(e.param in out)) out[e.param] = e.col.toUpperCase();
  } catch { /* a broken filter feeds nothing — Publish says why */ }
  return out;
}

export function depsOf(field: Row | undefined): Dep[] {
  try {
    const d = JSON.parse(str(field?.FLD_LOOKUP_DEPS) || '[]');
    return Array.isArray(d) ? d.filter((x): x is Dep => typeof x?.param === 'string' && typeof x?.field === 'string') : [];
  } catch { return []; }
}

const sharedPrefix = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };

/** A table's foreign key, whole: child columns in order, and the columns they reference. */
export type Fk = { columns: string[]; refTable: string; refColumns: string[] };

/**
 * Which field feeds each param of a list bound to `column`. First the schema: a foreign key from
 * this table that holds `column` and lands on the list's table maps each filter column to the
 * sibling column beside it (CUST_ARE_CODE, CUST_CIT_CODE, CUST_COU_CODE → OM_AREA). Otherwise the
 * column name: the filter column without its prefix (ARE_CIT_CODE → CIT_CODE) matched to a sibling
 * ending in it, preferring the one that shares the most of `column`'s own name — so the delivery
 * Area (CUST_DEL_ARE_CODE) takes the delivery City (CUST_DEL_CIT_CODE).
 */
export function suggestDeps(column: string, params: Record<string, string>, siblings: { id: string; column: string }[],
  schema?: { fks: Fk[]; lookupTable: string }): Dep[] {
  const fk = schema?.fks.find(f => f.refTable === schema.lookupTable && f.columns.includes(column));
  const deps: Dep[] = [];
  for (const [param, filterCol] of Object.entries(params)) {
    const viaFk = fk ? fk.columns[fk.refColumns.indexOf(filterCol)] : undefined;
    const bySchema = viaFk ? siblings.find(s => s.column === viaFk) : undefined;
    const suffix = filterCol.includes('_') ? filterCol.slice(filterCol.indexOf('_') + 1) : filterCol;
    const byName = siblings
      .filter(s => s.column !== column && (s.column === suffix || s.column.endsWith(`_${suffix}`)))
      .sort((a, b) => sharedPrefix(b.column, column) - sharedPrefix(a.column, column) || a.column.length - b.column.length)[0];
    const pick = bySchema ?? byName;
    if (pick) deps.push({ param, field: pick.id });
  }
  return deps;
}

export interface ListProblem { field: string; message: string }

/**
 * A source's lookup fields and what's wrong with them: params nobody feeds (the list is always
 * empty), deps naming a param or field that isn't there, and fields that depend on themselves
 * through others.
 */
export function chainProblems(fields: Row[], lookups: Row[]): ListProblem[] {
  const problems: ListProblem[] = [];
  const ids = new Set(fields.map(f => str(f.FLD_ID)));
  const parents: Record<string, string[]> = {};
  for (const f of fields) {
    const lk = lookups.find(l => l.LKP_ID === f.FLD_LOOKUP);
    if (!lk) continue;
    const params = paramColumns(lk);
    const deps = depsOf(f);
    const id = str(f.FLD_ID);
    parents[id] = deps.map(d => d.field).filter(d => !d.startsWith('$'));
    for (const d of deps) {
      if (!(d.param in params)) problems.push({ field: id, message: `its list has no param '${d.param}'` });
      if (!d.field.startsWith('$') && !ids.has(d.field)) problems.push({ field: id, message: `depends on '${d.field}', which isn't on this screen` });
    }
    for (const [p, col] of Object.entries(params))
      if (!deps.some(d => d.param === p)) problems.push({ field: id, message: `nothing feeds '${p}' (${col}) — its list will always be empty` });
  }
  // Cycles: walk up from each field; meeting itself again means it can never be filled in.
  for (const start of Object.keys(parents)) {
    const seen = new Set<string>();
    const stack = [...parents[start]];
    while (stack.length) {
      const cur = stack.pop()!;
      if (cur === start) { problems.push({ field: start, message: 'its list depends on itself (through other fields)' }); break; }
      if (seen.has(cur)) continue;
      seen.add(cur);
      stack.push(...(parents[cur] ?? []));
    }
  }
  return problems;
}

/** The chain a field sits in, top to bottom: its parents (and theirs), itself, the fields that depend on it. */
export function chainOf(fieldId: string, fields: Row[]): { above: string[]; below: string[] } {
  const parentsOf = (id: string) => depsOf(fields.find(f => f.FLD_ID === id)).map(d => d.field).filter(d => !d.startsWith('$'));
  const above: string[] = [];
  const walkUp = (id: string, depth: number) => {
    for (const p of parentsOf(id)) if (!above.includes(p) && p !== fieldId && depth < 6) { walkUp(p, depth + 1); above.push(p); }
  };
  walkUp(fieldId, 0);
  const below: string[] = [];
  const queue = [fieldId];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const f of fields) {
      const id = str(f.FLD_ID);
      if (id !== fieldId && !below.includes(id) && parentsOf(id).includes(cur)) { below.push(id); queue.push(id); }
    }
  }
  return { above, below };
}
