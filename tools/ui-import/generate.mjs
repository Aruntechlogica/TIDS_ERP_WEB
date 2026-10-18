// Turns the hand-written master configs into UI_* metadata (docs/METADATA_UI_PLAN.md, Phase 1).
//
// Inputs (JSON files):
//   registry  — frontend MasterConfig map        (extract-registry.mjs)
//   backend   — MasterRegistry + EF column names  (GET /api/ui/admin/export/masters)
//   menus     — ADM_MENU web form leaves          (SELECT MENU_ID, MENU_SCR_NAME, MENU_OPR_TXN_TYPE …)
// Output: a re-runnable SQL seed on stdout; anything that couldn't be mapped is reported on stderr.
//
// Field ids stay the camelCase names /api/master returns, so the existing custom panels
// (CompanyRevenue, CustomerCompanies, …) keep receiving the row shape they expect.
//
// Usage: node tools/ui-import/generate.mjs registry.json backend.json menus.json [skip,keys] > db/ui/seed/masters.sql
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const [regFile, beFile, menuFile, skipArg = 'company'] = process.argv.slice(2);
const registry = JSON.parse(readFileSync(regFile, 'utf8'));
const backend = Object.fromEntries(JSON.parse(readFileSync(beFile, 'utf8')).map(b => [b.key, b]));
const menus = JSON.parse(readFileSync(menuFile, 'utf8'));
const skip = new Set(skipArg.split(',').filter(Boolean));   // screens maintained by hand (company.sql)
const report = msg => process.stderr.write(`  - ${msg}\n`);

// Hooks the API registers (MetadataServiceCollectionExtensions) — keyed by screen.
const HOOKS = { item: 'item' };
const UID = 'IMPORT';

const q = v => (v === null || v === undefined || v === '' ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const yn = b => (b ? "'Y'" : "'N'");
const js = v => (v === null || v === undefined ? 'NULL' : q(JSON.stringify(v)));
const num = v => (v === null || v === undefined ? 'NULL' : String(v));
const camelId = (s, max = 30) => {
  const words = String(s).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/);
  const id = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
  return (/^[a-z]/.test(id) ? id : `s${id}`).slice(0, max);
};
const insert = (table, row) =>
  `INSERT INTO ${table} (${Object.keys(row).join(', ')})\nVALUES (${Object.values(row).join(', ')});`;

// ── Menu → master, exactly as frontend/src/lib/menuRoutes.ts resolves it today ──
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '');
const ALIASES = { categories: 'suppliercategory', category: 'suppliercategory' };
const variants = k => {
  if (!k) return [];
  const out = [k];
  if (k.endsWith('ies')) out.push(`${k.slice(0, -3)}y`);
  if (k.endsWith('es')) out.push(k.slice(0, -2));
  if (k.endsWith('s')) out.push(k.slice(0, -1)); else out.push(`${k}s`);
  return out;
};
const masterKeys = new Set(registry.map(m => m.key));
const menusFor = {};
for (const m of menus) {
  const txn = (m.MENU_OPR_TXN_TYPE ?? '').trim().toUpperCase();
  if (['INV', 'SO', 'SARTN'].includes(txn)) continue;          // routed to a transaction screen first
  const s = slug(m.MENU_SCR_NAME ?? '');
  const key = ALIASES[s] && masterKeys.has(ALIASES[s]) ? ALIASES[s] : variants(s).find(v => masterKeys.has(v));
  if (key) (menusFor[key] ??= []).push(m.MENU_ID);
}

// ── Lookups (optionsFrom) — shared across screens, one row per distinct source/filter ──
const lookups = new Map();
function lookupFor(screen, field) {
  const of = field.optionsFrom;
  const target = backend[of.master];
  const col = id => target?.fields.find(f => f.id === id)?.column;
  if (!target || !col(of.value) || !col(of.label)) { report(`${screen}.${field.name}: lookup master '${of.master}' (${of.value}/${of.label}) not found — left as text`); return null; }
  const conds = of.filterBy ? (Array.isArray(of.filterBy) ? of.filterBy : [of.filterBy]) : [];
  if (conds.some(c => !col(c.on))) { report(`${screen}.${field.name}: filter column missing on '${of.master}' — left as text`); return null; }
  let id = [of.master, of.value, ...conds.map(c => c.on)].join('_').toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (id.length > 40) id = `${id.slice(0, 31)}_${createHash('sha1').update(id).digest('hex').slice(0, 8)}`;
  if (!lookups.has(id)) {
    lookups.set(id, {
      LKP_ID: q(id), LKP_SOURCE: q(target.table), LKP_VALUE_COL: q(col(of.value)), LKP_LABEL_COL: q(col(of.label)),
      // A dependent list (City by Country) is filtered by the form's values, so it can't be one shared cached list.
      LKP_FILTER: conds.length ? js(conds.map(c => ({ col: col(c.on), op: '=', param: c.on }))) : 'NULL',
      LKP_ORDER_COL: q(col(of.label)), LKP_CACHE: q(conds.length ? 'NONE' : 'STATIC'), LKP_MAX_ROWS: '500', LKP_CR_UID: q(UID),
    });
  }
  return { id, deps: conds.map(c => ({ param: c.on, field: c.field })) };
}

// ── Screens ──
const out = [];
const screens = registry.filter(m => !skip.has(m.key));
for (const m of screens) {
  const b = backend[m.key];
  if (!b) { report(`${m.key}: no MasterRegistry entry — screen skipped`); continue; }
  out.push(`-- ── ${m.title} (${b.table}) ${'─'.repeat(Math.max(0, 60 - m.title.length - b.table.length))}`);
  out.push(insert('UI_SCREEN', {
    SCR_ID: q(m.key), SCR_KIND: q('MASTER'), SCR_TITLE_EN: q(m.title), SCR_SUBTITLE_EN: q(m.subtitle), SCR_ICON: q(m.icon),
    SCR_HOOK: q(HOOKS[m.key]), SCR_DISPLAY_FLD: q(m.displayField), SCR_PAGE_SIZE: '30', SCR_CR_UID: q(UID),
  }));
  out.push(insert('UI_SOURCE', {
    SRC_SCR_ID: q(m.key), SRC_ID: q('main'), SRC_ROLE: q('MAIN'), SRC_TABLE: q(b.table), SRC_KEY_COLS: q(b.keyColumns.join(',')),
    SRC_KEY_GEN: q(b.generatedKeyColumn ? 'MAX+1' : 'NONE'), SRC_CR_UID: q(UID),
  }));

  // Sections, in first-seen order; the custom panel last.
  const secIds = new Map();
  for (const f of m.fields) if (f.section && !secIds.has(f.section)) {
    let id = camelId(f.section);
    while ([...secIds.values()].includes(id)) id = `${id}2`;
    secIds.set(f.section, id);
  }
  [...secIds].forEach(([title, id], i) => out.push(insert('UI_SECTION', {
    SEC_SCR_ID: q(m.key), SEC_ID: q(id), SEC_TITLE_EN: q(title), SEC_SEQ: String((i + 1) * 10), SEC_COLS: '3', SEC_CR_UID: q(UID),
  })));
  if (m.renderExtra) out.push(insert('UI_SECTION', {
    SEC_SCR_ID: q(m.key), SEC_ID: q('panel'), SEC_SEQ: '900', SEC_COLS: '1', SEC_COMPONENT: q(m.renderExtra),
    SEC_ON_CREATE: yn(!!m.extraOnCreate), SEC_CR_UID: q(UID),
  }));

  const columns = new Map(m.columns.map((c, i) => [c.field, { ...c, seq: i + 1 }]));
  const search = new Set(m.searchKeys ?? []);
  const seen = new Set();
  const fieldRows = [];
  const addField = (f, bf, seq, hidden) => {
    const col = columns.get(f.name);
    const isKey = b.keyFields.includes(f.name);
    let widget = { number: 'number', select: 'select', toggle: 'toggle', textarea: 'textarea', color: 'color', date: 'date' }[f.type] ?? 'text';
    let lookup = null;
    if (widget === 'date' && !bf.isDate) { report(`${m.key}.${f.name}: date widget on a non-date column — text`); widget = 'text'; }
    if (widget === 'select') {
      if (f.optionsFrom) lookup = lookupFor(m.key, f);
      if (!lookup && !f.options?.length) widget = 'text';
    }
    if (bf.isYnFlag && widget !== 'toggle') widget = 'toggle';
    const def = f.defaultValue !== undefined ? { const: f.defaultValue }
      : bf.defaultValue != null ? { const: bf.defaultValue }
      : f.name === 'compCode' ? { ctx: 'compCode' }          // the form seeds compCode from the active company
      : null;
    fieldRows.push(insert('UI_FIELD', {
      FLD_SCR_ID: q(m.key), FLD_ID: q(f.name), FLD_COLUMN: q(bf.column),
      // Address continuation lines have no label in the old form; their placeholder reads well as one.
      FLD_LABEL_EN: q(f.label || f.placeholder || bf.label), FLD_WIDGET: q(widget), FLD_SEC: q(f.section ? secIds.get(f.section) : null),
      FLD_SEQ: String(seq * 10), FLD_REQUIRED: yn(f.required || b.requiredFields.includes(f.name)),
      FLD_READONLY: q(f.disabled ? 'Y' : isKey ? 'NEW_ONLY' : 'N'), FLD_HIDDEN: yn(hidden), FLD_UPPER: yn(f.upper),
      FLD_MAX_LEN: num(f.maxLength), FLD_PLACEHOLDER_EN: q(f.placeholder), FLD_HELP_EN: q(f.description),
      FLD_DEFAULT: js(def), FLD_MIRROR_FROM: q(f.mirrorFrom ?? bf.mirrorFrom), FLD_LOOKUP: q(lookup?.id),
      FLD_LOOKUP_DEPS: lookup?.deps.length ? js(lookup.deps) : 'NULL',
      FLD_OPTIONS: widget === 'select' && !lookup ? js(f.options.map(o => ({ value: o.value, en: o.label }))) : 'NULL',
      FLD_FLAG_VALUES: widget === 'toggle' ? q('Y,N') : 'NULL',
      FLD_IN_LIST: yn(!!col), FLD_LIST_SEQ: num(col?.seq), FLD_LIST_KIND: q(col?.kind && col.kind !== 'text' ? col.kind : null),
      FLD_LIST_LABEL_EN: q(col && col.label !== f.label ? col.label : null), FLD_SECONDARY: yn(col?.secondary),
      FLD_SEARCHABLE: yn(search.has(f.name) && !bf.isNumeric && !bf.isDate && !bf.isYnFlag), FLD_CR_UID: q(UID),
    }));
    seen.add(f.name);
  };
  m.fields.forEach((f, i) => {
    const bf = b.fields.find(x => x.id === f.name);
    if (!bf) { report(`${m.key}.${f.name}: not in MasterRegistry — left out`); return; }
    addField(f, bf, i + 1, false);
  });
  // Backend-only fields (e.g. FM_COMPANY.COMP_HEADER) still round-trip, as today — just not shown.
  b.fields.filter(bf => !seen.has(bf.id)).forEach((bf, i) =>
    addField({ name: bf.id, label: bf.label, type: bf.isYnFlag ? 'toggle' : bf.isDate ? 'date' : bf.isNumeric ? 'number' : 'text' },
      bf, 500 + i, true));
  out.push(...fieldRows);

  for (const menuId of menusFor[m.key] ?? [])
    out.push(insert('UI_MENU_SCREEN', { MS_MENU_ID: q(menuId), MS_SCR_ID: q(m.key), MS_CR_UID: q(UID) }));
  if (!menusFor[m.key]) report(`${m.key}: no ADM_MENU leaf matches it — reachable at /ui/${m.key} only`);
  out.push('');
}

const ids = screens.map(m => q(m.key)).join(', ');
process.stdout.write([
  '-- GENERATED by tools/ui-import/generate.mjs — the hand-written masters as UI_* metadata.',
  '-- Re-runnable: removes these screens (cascades to their rows) and their lookups, then re-inserts.',
  '-- Publish history (UI_PUBLISHED) is kept. Publish each screen afterwards:',
  '--   POST /api/ui/admin/screens/{id}/publish',
  '-- In SQL*Plus / SQL Developer the SET line stops "&" in labels being read as a variable.',
  'SET DEFINE OFF;',
  '',
  `DELETE FROM UI_SCREEN WHERE SCR_ID IN (${ids});`,
  lookups.size ? `DELETE FROM UI_LOOKUP WHERE LKP_ID IN (${[...lookups.keys()].map(q).join(', ')});` : '',
  '',
  ...[...lookups.values()].map(l => insert('UI_LOOKUP', l)),
  '',
  ...out,
  'COMMIT;',
  '',
].join('\n'));
process.stderr.write(`${screens.length} screens, ${lookups.size} lookups, ${Object.values(menusFor).flat().length} menu links\n`);
