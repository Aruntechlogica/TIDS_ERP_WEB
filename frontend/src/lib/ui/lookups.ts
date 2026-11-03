// Dependent lookups — the rules the form (MasterForm) and the line grid (MetaGrid) share, kept
// pure so they can be tested on their own (lookups.test.ts).
//
// A field's lookup may depend on other fields (City on Country, Area on City and Country). When a
// parent changes, everything below it is cleared — transitively, so Area clears when Country changes
// even if Area only names City — and its list reloads for the new parent values. A slow answer for
// an old parent value is dropped (and its request aborted), never shown.

/** field → the fields its list depends on. */
export type DepMap = Record<string, string[]>;

const asText = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** Every field that depends on `name`, directly or through others — Country → City → Area. Breadth-first, no repeats. */
export function descendants(deps: DepMap, name: string): string[] {
  const out: string[] = [];
  const seen = new Set([name]);
  const queue = [name];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const [child, parents] of Object.entries(deps))
      if (!seen.has(child) && parents.includes(cur)) { seen.add(child); out.push(child); queue.push(child); }
  }
  return out;
}

/**
 * The form after `name` became `value`: every field below it is cleared, then `fill` (what picking
 * the option copies, e.g. a customer's address) is applied. A filled field keeps its filled value;
 * a field below a filled one is cleared unless the fill sets it too.
 */
export function applyChange<T extends Record<string, unknown>>(prev: T, name: string, value: unknown, deps: DepMap,
  fill?: Record<string, unknown>): T {
  const next: Record<string, unknown> = { ...prev, [name]: value };
  if (asText(prev[name]) !== asText(value)) for (const d of descendants(deps, name)) next[d] = '';
  return fill ? applyFill(next as T, deps, fill) : next as T;
}

/** `fill` applied to a form: each filled field takes its value, and the fields below one that changed are cleared unless filled too. */
export function applyFill<T extends Record<string, unknown>>(form: T, deps: DepMap, fill: Record<string, unknown>): T {
  const next: Record<string, unknown> = { ...form };
  for (const [target, v] of Object.entries(fill)) {
    if (asText(next[target]) === asText(v)) continue;
    for (const d of descendants(deps, target)) if (!(d in fill)) next[d] = '';
  }
  return Object.assign(next, fill) as T;
}

/** The values a list depends on, as one key: equal keys mean the same list. */
export const depKey = (values: unknown[]): string => values.map(asText).join('\u001f');

export interface OptionRow { value: string; label: string; labelAr?: string | null }

/** How an option reads (UI_LOOKUP.LKP_DISPLAY). CODE_NAME, the default, shows just the code when the name is blank or the same. */
export function optionText(r: OptionRow, display?: string, lang: 'en' | 'ar' = 'en'): string {
  const name = (lang === 'ar' && r.labelAr) || r.label;
  const distinct = !!name && name !== r.value;
  switch (display) {
    case 'NAME': return name || r.value;
    case 'NAME_CODE': return distinct ? `${name} (${r.value})` : r.value;
    case 'CODE': return r.value;
    default: return distinct ? `${r.value} - ${name}` : r.value;
  }
}

/**
 * Whether a loaded list is the whole list, so a value missing from it is really not a choice.
 * A cached list is loaded whole; a searched one (NONE) is whole only when it came back unsearched
 * and short of its row limit.
 */
export function isComplete(count: number, opts: { cache: string; maxRows?: number; searched?: boolean }): boolean {
  if (opts.cache !== 'NONE') return true;
  return !opts.searched && count < (opts.maxRows ?? 50);
}

/** A searched list (NONE) that may hold more rows than it returned asks the server as the user types. */
export const needsServerSearch = (count: number, opts: { cache: string; maxRows?: number; minChars?: number }) =>
  opts.cache === 'NONE' && ((opts.minChars ?? 0) > 0 || count >= (opts.maxRows ?? 50));

/**
 * One slot of "the latest request": starting a new one aborts the previous and makes its answer
 * stale. `isCurrent()` is what a response checks before it is applied.
 */
export function latestRequest() {
  let ctrl: AbortController | null = null;
  let seq = 0;
  return {
    start() {
      ctrl?.abort();
      ctrl = new AbortController();
      const mine = ++seq;
      return { signal: ctrl.signal, isCurrent: () => mine === seq };
    },
    cancel() { ctrl?.abort(); ctrl = null; seq++; },
  };
}

/** An aborted fetch rejects with this — expected when a newer request replaced it, not an error to show. */
export const isAbort = (e: unknown) => (e as { name?: string })?.name === 'AbortError';
