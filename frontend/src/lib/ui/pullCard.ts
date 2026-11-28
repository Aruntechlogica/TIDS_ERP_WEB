// The designer's Pull card (a header dropdown's FLD_PULL — the Sales Invoice's Item Pull from its Sales
// Order): reading and writing the setting, suggesting which list column fills which grid field, and the
// problems Publish would refuse. Pure, so it is tested on its own (pullCard.test.ts). The authority is
// UiCompiler (FLD_PULL checks); these let the designer show and fix problems while you work.

type Row = Record<string, unknown>;

/** A button or window text, as the seeds store it: {"en": …, "ar": …}. */
export type PullText = { en?: string; ar?: string };

export interface PullDef {
  /** The grid (line source id) the lines go into. */
  into: string;
  /** The list (UI_LOOKUP id) of the picked document's lines. */
  lookup: string;
  /** The list's param the picked value is passed as. */
  param: string;
  /** Grid field id → the list column that fills it. */
  map: Record<string, string>;
  /** Pick lines in a window (Item Pull) instead of filling the grid as soon as a document is picked. */
  window: boolean;
  qty?: string;
  qtyLs?: string;
  match?: string;
  button?: PullText;
  title?: PullText;
  /** Save the document before the window opens and after each pull (always on with `refs`). */
  save?: boolean;
  /** Pull from several documents, kept as rows of one of the screen's own lists (a Sales Invoice's OT_INVOICE_REF). */
  refs?: PullRefsDef;
}

/** FLD_PULL.refs: where the documents are kept, which list offers them, and what a picked one fills. */
export interface PullRefsDef {
  /** The CHILD source (list) that keeps the documents. */
  into: string;
  /** The list (UI_LOOKUP id) of documents that can be added. */
  lookup: string;
  /** The list's param → the header field that fills it (customer, currency …). */
  params: Record<string, string>;
  /** Reference field id → the list column that fills it. */
  map: Record<string, string>;
  /** The reference field whose value is passed to the list of lines (the document's id). */
  key: string;
  /** The grid field that keeps the reference row it came from (optional). */
  link?: string;
  add?: PullText;
  title?: PullText;
}

const WINDOW_KEYS = ['qty', 'qtyLs', 'match', 'button', 'title', 'save', 'refs'] as const;

const text = (v: unknown): PullText | undefined => {
  if (typeof v === 'string') return v ? { en: v } : undefined;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const t: PullText = {};
    if (typeof o.en === 'string' && o.en) t.en = o.en;
    if (typeof o.ar === 'string' && o.ar) t.ar = o.ar;
    return t.en || t.ar ? t : undefined;
  }
  return undefined;
};
const strOf = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/**
 * FLD_PULL as the card edits it, plus the stored object (so keys the card doesn't know survive a save).
 * Null when there is no pull; 'broken' when the stored value isn't a JSON object.
 */
export function parsePull(value: unknown): { def: PullDef; raw: Row } | null | 'broken' {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  let raw: unknown;
  try { raw = JSON.parse(String(value)); } catch { return 'broken'; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'broken';
  const o = raw as Row;
  const map: Record<string, string> = {};
  if (o.map && typeof o.map === 'object' && !Array.isArray(o.map))
    for (const [k, v] of Object.entries(o.map as Row)) if (typeof v === 'string') map[k] = v;
  return {
    raw: o,
    def: {
      into: strOf(o.into) ?? '', lookup: strOf(o.lookup) ?? '', param: strOf(o.param) ?? '', map,
      window: o.window === true,
      qty: strOf(o.qty), qtyLs: strOf(o.qtyLs), match: strOf(o.match), button: text(o.button), title: text(o.title),
      ...(o.save === true ? { save: true } : {}),
      ...(isObj(o.refs) ? { refs: parseRefs(o.refs) } : {}),
    },
  };
}

const isObj = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const strMap = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  if (isObj(v)) for (const [k, x] of Object.entries(v)) if (typeof x === 'string') out[k] = x;
  return out;
};

function parseRefs(r: Row): PullRefsDef {
  return {
    into: strOf(r.into) ?? '', lookup: strOf(r.lookup) ?? '', params: strMap(r.params), map: strMap(r.map), key: strOf(r.key) ?? '',
    link: strOf(r.link), add: text(r.add), title: text(r.title),
  };
}

/** FLD_PULL.refs to save: stored key order and unknown keys kept, optional ones left out when empty. */
function writeRefs(r: PullRefsDef, before: unknown): Row {
  const was = isObj(before) ? before : {};
  const out: Row = { ...was, into: r.into, lookup: r.lookup, params: { ...r.params }, map: { ...r.map }, key: r.key };
  const set = (k: string, v: unknown) => { if (v === undefined) delete out[k]; else out[k] = v; };
  set('link', r.link || undefined);
  set('add', writeText(r.add, was.add));
  set('title', writeText(r.title, was.title));
  return out;
}

/** A text the way it was stored when unchanged (a plain string stays a string), else {en, ar}. */
function writeText(t: PullText | undefined, before: unknown): unknown {
  if (!t?.en && !t?.ar) return undefined;
  if (typeof before === 'string' && !t.ar && t.en === before) return before;
  return { ...(t.en ? { en: t.en } : {}), ...(t.ar ? { ar: t.ar } : {}) };
}

/**
 * The FLD_PULL value to save. Keys keep their stored order, unknown keys are kept, and the window's
 * settings are written only while the window is on (Publish warns about them otherwise).
 */
export function writePull(def: PullDef, raw: Row = {}): string {
  const out: Row = { ...raw, into: def.into, lookup: def.lookup, param: def.param, map: { ...def.map } };
  if (def.window) {
    out.window = true;
    const set = (k: (typeof WINDOW_KEYS)[number], v: unknown) => { if (v === undefined) delete out[k]; else out[k] = v; };
    set('qty', def.qty || undefined);
    set('qtyLs', def.qty && def.qtyLs ? def.qtyLs : undefined);
    set('match', def.match || undefined);
    set('button', writeText(def.button, raw.button));
    set('title', writeText(def.title, raw.title));
    set('save', def.save ? true : undefined);
    set('refs', def.refs ? writeRefs(def.refs, raw.refs) : undefined);
  } else {
    delete out.window;
    for (const k of WINDOW_KEYS) delete out[k];
  }
  return JSON.stringify(out);
}

/**
 * Which list column fills each grid field, guessed from names: the field's column itself, then the same
 * name without its leading parts (INVI_ITEM_CODE → ITEM_CODE, INVI_SOI_SYS_ID → SOI_SYS_ID). Fields that
 * already have a column keep it; a list column fills one field at most.
 */
export function suggestMap(fields: { id: string; column: string }[], columns: string[], current: Record<string, string> = {}): Record<string, string> {
  const have = new Set(columns.map(c => c.toUpperCase()));
  const used = new Set(Object.values(current).map(c => c.toUpperCase()));
  const out = { ...current };
  for (const f of fields) {
    if (out[f.id] || !f.column) continue;
    const parts = f.column.toUpperCase().split('_');
    for (let k = 0; k < parts.length; k++) {
      const name = parts.slice(k).join('_');
      // A single short leftover ("ID", "NO") says nothing about which column it is.
      if (k > 0 && parts.length - k === 1 && name.length < 3) break;
      if (have.has(name) && !used.has(name)) { out[f.id] = name; used.add(name); break; }
    }
  }
  return out;
}

export interface PullContext {
  /** The screen's grids (line source ids). */
  grids: string[];
  /** The grid's fields (ids) the pull may fill. */
  lineFields: string[];
  /** The chosen list, when it exists. */
  lookup?: Row;
  /** The list's params. */
  params: string[];
  /** The list's extra columns (what it sends back with each line). */
  extras: string[];
  /** Several documents: the screen's own lists (CHILD sources) that can keep them. */
  children?: string[];
  /** The header's fields (they feed the documents list). */
  headerFields?: string[];
  /** The fields of the list that keeps the documents. */
  refFields?: string[];
  /** The documents list, when it exists, with its params and extra columns. */
  refLookup?: Row;
  refParams?: string[];
  refExtras?: string[];
}

const label = (id: string) => id;

/** What Publish would refuse (or the pull couldn't do), in plain words. Empty = ready. */
export function pullProblems(def: PullDef, ctx: PullContext, name: (fieldId: string) => string = label): string[] {
  const out: string[] = [];
  if (!def.into) out.push('Choose the grid the lines go into.');
  else if (!ctx.grids.includes(def.into)) out.push(`The grid "${def.into}" is no longer on this screen.`);
  if (!def.lookup) out.push('Choose the list of lines.');
  else if (!ctx.lookup) out.push(`The list "${def.lookup}" doesn't exist.`);
  else {
    if (String(ctx.lookup.LKP_CACHE ?? '') !== 'NONE') out.push('The list is kept in memory, but a pull needs the quantities as they are now. Click "Make it live".');
    if (ctx.params.length === 0) out.push("The list takes no value, so it can't narrow its lines to the picked document.");
    else if (!def.param || !ctx.params.includes(def.param)) out.push('Choose which value of the list the picked document fills.');
  }
  const mapped = Object.keys(def.map);
  if (mapped.length === 0) out.push('Fill at least one grid column.');
  const extras = new Set(ctx.extras.map(c => c.toUpperCase()));
  for (const [field, col] of Object.entries(def.map)) {
    if (!ctx.lineFields.includes(field)) out.push(`${name(field)} is no longer in the grid.`);
    else if (ctx.lookup && !extras.has(col.toUpperCase())) out.push(`The list doesn't send ${col} yet, so ${name(field)} would stay empty.`);
  }
  if (def.window) {
    if (def.qty && !(def.qty in def.map)) out.push(`Quantity (${name(def.qty)}) must be one of the filled columns.`);
    if (def.qtyLs && !def.qty) out.push('Loose quantity needs a Quantity.');
    else if (def.qtyLs && !(def.qtyLs in def.map)) out.push(`Loose quantity (${name(def.qtyLs)}) must be one of the filled columns.`);
    if (def.match && !(def.match in def.map)) out.push(`Same line (${name(def.match)}) must be one of the filled columns.`);
  }
  if (def.refs) out.push(...refsProblems(def, ctx, name));
  return out;
}

/** The checks of "several documents" — UiPullRules' FLD_PULL.refs rules, in plain words. */
function refsProblems(def: PullDef, ctx: PullContext, name: (fieldId: string) => string): string[] {
  const r = def.refs!;
  const out: string[] = [];
  if (!def.window) out.push('Several documents are picked in the window: choose "Pick lines in a window".');
  if (!r.into) out.push('Choose the list that keeps the documents.');
  else if (!(ctx.children ?? []).includes(r.into)) out.push(`"${r.into}" is not one of this screen's own lists, so it can't keep the documents.`);
  if (!r.lookup) out.push('Choose the list of documents that can be added.');
  else if (!ctx.refLookup) out.push(`The documents list "${r.lookup}" doesn't exist.`);
  else {
    if (String(ctx.refLookup.LKP_CACHE ?? '') !== 'NONE') out.push('The documents list is kept in memory, but what is still open changes with every save. Click "Make it live".');
    const params = ctx.refParams ?? [];
    for (const p of params.filter(p => !r.params[p])) out.push(`Choose the field that narrows the documents list by "${p}".`);
    for (const p of Object.keys(r.params).filter(p => !params.includes(p))) out.push(`The documents list has no value "${p}" any more.`);
  }
  for (const [p, field] of Object.entries(r.params))
    if (field && !(ctx.headerFields ?? []).includes(field)) out.push(`"${field}" (for "${p}") is not a field of this screen.`);
  if (Object.keys(r.map).length === 0) out.push('Fill at least one field of the documents list.');
  const extras = new Set((ctx.refExtras ?? []).map(c => c.toUpperCase()));
  for (const [field, col] of Object.entries(r.map)) {
    if (!(ctx.refFields ?? []).includes(field)) out.push(`${field} is no longer in the list that keeps the documents.`);
    else if (ctx.refLookup && !extras.has(col.toUpperCase())) out.push(`The documents list doesn't send ${col} yet, so ${field} would stay empty.`);
  }
  if (!r.key) out.push('Choose the field that identifies the document (it is passed to the list of lines).');
  else if (!(r.key in r.map)) out.push(`The document's id (${r.key}) must be one of the filled fields.`);
  if (r.link && !ctx.lineFields.includes(r.link)) out.push(`${name(r.link)} is no longer in the grid.`);
  return out;
}
