// Turns a published metadata screen into the MasterConfig that MasterPage / MasterForm
// already render, so a metadata screen looks and behaves exactly like a hand-registered
// master — same list, same form, same custom panels — while every label, field, section,
// rule and lookup comes from the database.
import { Database } from 'lucide-react';
import type { FormAction, GridConfig, MasterColumnConfig, MasterConfig, MasterFieldConfig, FieldType } from '../masters/registry';
import { ICON_LIBRARY } from '../menuIcons';
import { getActiveCompCode } from '../companies';
import { getUserId } from '../auth';
import { docTypes, fieldAction, lineDetail, lookup, openReport, previewLines, screenApi, serverValue, type MenuRef } from './api';
import { optionText } from './lookups';
import { evaluate, truthy } from './logic';
import { PANELS } from './panels';
import { t, uiLang, type UiField, type UiScreen } from './types';

const WIDGETS: Record<string, FieldType> = {
  text: 'text', number: 'number', money: 'number', qty: 'number', date: 'date', datetime: 'date',
  toggle: 'toggle', select: 'select', lookup: 'select', textarea: 'textarea', color: 'color', display: 'text',
};

const today = () => new Date().toISOString().slice(0, 10);

/** The form's starting value for a field's {"const"|"ctx"|"today"} default. */
function seed(f: UiField, menuParams?: Record<string, unknown>): string | number | boolean | undefined {
  const d = f.default;
  if (!d) return undefined;
  // {"menu":"txnCode"}: the opening menu's parameter (the txn code), shown as soon as the form opens.
  if (d.menu) { const v = menuParams?.[d.menu]; return typeof v === 'string' || typeof v === 'number' ? v : undefined; }
  if (d.today) return today();
  if (d.ctx === 'compCode') return getActiveCompCode() ?? undefined;
  if (d.ctx === 'userId') return getUserId() ?? undefined;
  if (d.const === undefined) return undefined;
  // A toggle's const is its stored value ('Y'/'N') or a boolean.
  if (f.widget === 'toggle' && typeof d.const === 'string') return d.const === (f.flag?.on ?? 'Y');
  return d.const;
}

/** draftLookups: the designer's Preview — lists come from the draft it just compiled, not the published screen. */
export function toMasterConfig(screen: UiScreen, menu?: string | null, opts: { draftLookups?: boolean; txn?: string | null } = {}): MasterConfig {
  const draft = !!opts.draftLookups;
  // A menu that offers a choice of document type (Sales Invoice [ALL], Van Sale Invoice) runs under the
  // picked one: it travels with every request (the server checks it) and stands in for the menu's txnCode.
  const menuParams = screen.menu?.params ?? {};
  const offersChoice = !!menu && menuParams.txnCode == null && (Array.isArray(menuParams.txnCodes) || typeof menuParams.txnType === 'string');
  const txn = offersChoice ? opts.txn ?? null : null;
  const ref: MenuRef = txn ? { menu: menu ?? null, txn } : menu;
  const effectiveParams = txn ? { ...menuParams, txnCode: txn } : menuParams;
  const qs = new URLSearchParams();
  if (menu) qs.set('menu', menu);
  if (txn) qs.set('txn', txn);
  const q = qs.toString() ? `?${qs.toString()}` : '';
  const base = `/ui/${screen.id}`;
  const sections = new Map(screen.sections.map(s => [s.id, s]));
  const main = screen.fields.filter(f => f.source === 'main');
  const sectionSeq = (f: UiField) => (f.section ? sections.get(f.section)?.seq ?? 0 : -1);

  // Tabs (TAB sections) hold the sections parented to them. On a tabbed screen, a plain section that
  // sits on no tab (and is no grid or panel) is the summary card pinned top right.
  const bySeq = (a: { seq?: number }, b: { seq?: number }) => (a.seq ?? 0) - (b.seq ?? 0);
  const tabs = screen.sections.filter(s => s.kind === 'TAB' && !s.hidden).sort(bySeq);
  const tabOf = (secId?: string) => {
    const parent = secId ? sections.get(secId)?.parent : undefined;
    return parent ? sections.get(parent) : undefined;
  };
  const summarySec = tabs.length
    ? screen.sections.filter(s => s.kind === 'SECTION' && !s.parent && !s.source && !s.component && !s.hidden).sort(bySeq)
        .find(s => main.some(f => f.section === s.id && !f.hidden))
    : undefined;

  // Sectionless fields first (they're pinned above the sections), then section by section.
  const ordered = [...main].sort((a, b) => sectionSeq(a) - sectionSeq(b) || (a.seq ?? 0) - (b.seq ?? 0));

  // A document number exists only once saved: blank until then, not 0.
  const isDocNo = (f: UiField) => f.default?.docNo !== undefined || f.default?.docNoOrMax !== undefined;
  const byId = new Map(main.map(f => [f.id, f]));
  const typed = (f: UiField | undefined, raw: string | undefined) =>
    f?.widget === 'toggle' ? raw === (f.flag?.on ?? 'Y')
      : f?.dataType === 'number' ? (raw ? Number(raw) : null) : (raw ?? '');

  // "+ Attach …" under a dropdown (FIELD actions), by the field they sit on; their small forms' fields stay off the form.
  const fieldActions = new Map(screen.actions.filter(a => a.place === 'FIELD' && !a.hidden && a.field && !draft).map(a => [a.field!.field, a]));
  const attachInputs = new Set([...fieldActions.values()].flatMap(a => a.field!.inputs));

  const fields: MasterFieldConfig[] = ordered.map(f => {
    const deps = f.lookup?.deps ?? [];
    const fill = Object.entries(f.lookup?.fill ?? {});
    // Fill values arrive as text; a numeric target gets a number (blank → empty).
    const fillValue = (target: string, raw: string | undefined) =>
      byId.get(target)?.dataType === 'number' ? (raw ? Number(raw) : '') : (raw ?? '');
    return {
      name: f.id,
      label: t(f.label),
      // A read-only timestamp (record info) shows as text — a date input can't hold the time.
      type: f.widget === 'datetime' && f.readOnly === true ? 'text' : WIDGETS[f.widget] ?? 'text',
      required: f.required,
      maxLength: f.maxLength,
      options: f.options?.map(o => ({ value: String(o.value), label: o.en ?? o.ar ?? String(o.value) })),
      placeholder: t(f.placeholder) || (isDocNo(f) ? 'Assigned on save' : undefined),
      upper: f.upper,
      defaultValue: isDocNo(f) ? '' : seed(f, effectiveParams),
      mirrorFrom: f.mirrorFrom ?? f.default?.field,
      section: f.section ? t(sections.get(f.section)?.title) || undefined : undefined,
      tab: t(tabOf(f.section)?.title) || undefined,
      description: t(f.help) || undefined,
      disabled: f.readOnly === true || f.widget === 'display',
      readonlyOnEdit: f.readOnly === 'newOnly',
      hidden: f.hidden || attachInputs.has(f.id),
      attachInput: attachInputs.has(f.id) || undefined,
      attach: (() => {
        const a = fieldActions.get(f.id);
        return a && {
          id: a.id,
          label: t(a.label) || 'Attach',
          inputs: a.field!.inputs,
          pick: a.field!.pick,
          enable: a.enableRule,
          run: async (form: Record<string, unknown>) => (await fieldAction(screen.id, a.id, form, ref)).value,
        };
      })(),
      rules: f.rules,
      calc: f.calc,
      server: f.server && {
        when: f.server.when,
        deps: f.server.deps,
        load: async form => (await serverValue(screen.id, f.id, Object.fromEntries(f.server!.deps.map(d => [d, form[d] ?? null])), ref)).value,
      },
      pull: f.pull && (() => {
        const { into, param, map } = f.pull;
        const lineFields = new Map(screen.fields.filter(x => x.source === into).map(x => [x.id, x]));
        return {
          into,
          window: f.pull.window
            ? { button: t(f.pull.button) || 'Item Pull', title: t(f.pull.title) || `Pull from ${t(f.label)}`, qty: f.pull.qty, match: f.pull.match }
            : undefined,
          load: async (value: string) => {
            const rows = await lookup(screen.id, f.id, { [param]: value }, ref, undefined, { pull: 'true' }, undefined, draft);
            return rows.map(r => Object.fromEntries(Object.entries(map).map(([target, i]) => [target, typed(lineFields.get(target), r.extras?.[i])])));
          },
        };
      })(),
      lookup: f.lookup && {
        deps: deps.map(d => d.field),
        parents: deps.map(d => t(byId.get(d.field)?.label) || d.field),
        cache: f.lookup.cache,
        maxRows: f.lookup.maxRows,
        minChars: f.lookup.minChars,
        load: async (form, o = {}) => {
          const params: Record<string, string> = {};
          for (const d of deps) params[d.param] = form[d.field] == null ? '' : String(form[d.field]);
          // A dependent list with an unfilled parent has no valid options (same as filterBy).
          if (deps.some(d => !params[d.param])) return [];
          const rows = await lookup(screen.id, f.id, params, ref, o.q, o.value ? { value: o.value } : undefined, o.signal, draft);
          return rows.map(r => ({
            value: r.value,
            label: optionText(r, f.lookup!.display, uiLang()),
            fill: fill.length ? Object.fromEntries(fill.map(([target, i]) => [target, fillValue(target, r.extras?.[i])])) : undefined,
          }));
        },
      },
    };
  });

  const columns: MasterColumnConfig[] = main
    .filter(f => f.list)
    .sort((a, b) => a.list!.seq - b.list!.seq)
    .map(f => ({
      field: f.id,
      label: t(f.list!.label) || t(f.label),
      kind: f.list!.kind === 'flag' || f.list!.kind === 'color' || f.list!.kind === 'money' || f.list!.kind === 'date' ? f.list!.kind : 'text',
      // A field with options (a status) shows its words in the list, coloured by each option's tone.
      options: f.options?.map(o => ({ value: String(o.value), label: o.en ?? o.ar ?? String(o.value), tone: o.tone })),
      secondary: f.list!.secondary,
    }));

  const panel = screen.sections.find(s => s.component && !s.hidden);

  // Document line sources become grids, in the order of the sections that place them.
  const gridSections = screen.sections.filter(s => s.source && !s.hidden).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const grids: GridConfig[] = gridSections.flatMap(sec => {
    const src = screen.sources.find(x => x.id === sec.source);
    if (!src) return [];
    const lineFields = screen.fields.filter(f => f.source === src.id).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    return [{
      source: src.id,
      keys: src.keys,
      title: t(sec.title) || src.id,
      minRows: src.minRows ?? 0,
      // A CHILD source is the record's own list (a customer's payment terms): a side-rail button, saved row by row.
      child: src.role === 'CHILD' || undefined,
      icon: src.role === 'CHILD' ? (sec.icon && ICON_LIBRARY[sec.icon]) || ICON_LIBRARY.Table : undefined,
      // Document lines the screen's hook may work out as they're typed (an invoice's value and tax); the server says
      // "off" for a screen without one, and the form stops asking.
      preview: src.role === 'LINE' && !draft
        ? (body: Record<string, unknown>, id: string | null) => previewLines(screen.id, src.id, id, body, ref)
        : undefined,
      columns: lineFields.filter(f => !f.hidden).map(f => ({
        name: f.id,
        label: t(f.label),
        widget: f.widget,
        required: f.required,
        readOnly: f.readOnly === true,
        newOnly: f.readOnly === 'newOnly' || undefined,
        min: f.min,
        max: f.max,
        maxLength: f.maxLength,
        upper: f.upper,
        width: f.list?.width,
        options: f.options?.map(o => ({ value: String(o.value), label: o.en ?? o.ar ?? String(o.value) })),
        // A line lookup: one list for every row (the return reason), or one per value of the cells /
        // header fields it depends on ("$parent.<field>").
        lookup: f.lookup && {
          deps: f.lookup.deps ?? [],
          load: (params: Record<string, string>, signal?: AbortSignal) =>
            lookup(screen.id, f.id, params, ref, undefined, { src: src.id }, signal, draft)
              .then(rows => rows.map(r => ({ value: r.value, label: optionText(r, f.lookup!.display, uiLang()) }))),
        },
        deps: f.deps,
        calc: f.calc,
        total: f.total,
        flag: f.flag,
        help: t(f.help) || undefined,
        detail: f.detail && {
          title: t(f.detail.title) || undefined,
          empty: t(f.detail.empty) || undefined,
          cols: f.detail.cols?.map(c => ({ label: t(c.label), kind: c.kind, total: c.total })),
          derive: f.detail.derive,
          load: f.detail.cols && !draft
            ? (docId: string, rowKey: string) => lineDetail(screen.id, src.id, f.id, docId, rowKey, ref).then(r => r.rows)
            : undefined,
        },
      })),
      hiddenCalcs: lineFields.filter(f => f.hidden && f.calc !== undefined).map(f => ({ name: f.id, label: t(f.label), widget: f.widget, calc: f.calc })),
      // Hidden line fields are filled by the server (header copies, the hook); only seed what the user sees.
      newRow: () => Object.fromEntries(lineFields.filter(f => !f.hidden).flatMap(f => {
        const v = seed(f);
        return v === undefined ? (f.widget === 'toggle' ? [[f.id, false]] : []) : [[f.id, v]];
      })),
    }];
  });
  const mainSrc = screen.sources.find(x => x.role === 'MAIN');
  const dataApi = screenApi(ref);
  const rowKey = (row: Record<string, unknown>) => screen.keys.map(k => String(row[k] ?? '')).join('~');

  // Buttons on a saved record: PROC actions run on the server, REPORT actions open what their
  // API path returns ({field} placeholders take the record's values).
  const formActions: FormAction[] = screen.actions
    .filter(a => a.place === 'FORM' && !a.hidden && (a.type === 'PROC' || (a.type === 'REPORT' && a.target)))
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
    .map(a => ({
      id: a.id,
      label: t(a.label) || a.id,
      icon: a.icon ? ICON_LIBRARY[a.icon] : undefined,
      confirm: t(a.confirm) || undefined,
      enable: a.enableRule,
      labelRule: a.labelRule,
      report: a.type === 'REPORT',
      run: a.type === 'PROC'
        ? row => dataApi.runAction!(screen.id, rowKey(row), a.id)
        : row => openReport(a.target!.replace(/\{(\w+)\}/g, (_, fld: string) => encodeURIComponent(String(row[fld] ?? '')))),
    }));

  return {
    key: screen.id,
    title: t(screen.title),
    subtitle: t(screen.subtitle),
    icon: (screen.icon && ICON_LIBRARY[screen.icon]) || Database,
    keyFields: screen.keys,
    displayField: screen.displayField,
    columns,
    fields,
    searchKeys: main.filter(f => f.searchable).map(f => f.id),
    renderExtra: panel?.component ? PANELS[panel.component] : undefined,
    extraOnCreate: panel?.onCreate,
    api: dataApi,
    formActions: formActions.length ? formActions : undefined,
    // A BUILTIN "delete" action decides which listed records can be deleted (none, for an invoice or an order).
    canDelete: (() => {
      const del = screen.actions.find(a => a.type === 'BUILTIN' && a.target === 'delete');
      if (!del) return undefined;
      return (row: Record<string, unknown>) => !del.hidden
        && (del.enableRule === undefined || (() => { try { return truthy(evaluate(del.enableRule, n => row[n])); } catch { return false; } })());
    })(),
    // The first list column whose kind is 'date' drives the list's date filter (a document's date).
    dateFilter: (() => {
      const d = main.filter(f => f.list?.kind === 'date').sort((a, b) => a.list!.seq - b.list!.seq)[0];
      return d ? { field: d.id, label: t(d.list!.label) || t(d.label) } : undefined;
    })(),
    docType: offersChoice ? {
      value: txn,
      load: () => docTypes(screen.id, menu!),
      route: (code: string) => `${base}?menu=${encodeURIComponent(menu!)}&txn=${encodeURIComponent(code)}`,
    } : undefined,
    routes: {
      list: `${base}${q}`,
      create: `${base}/new${q}`,
      edit: id => `${base}/${encodeURIComponent(id)}/edit${q}`,
    },
    ruleContext: { compCode: getActiveCompCode(), userId: getUserId() },
    grids: grids.length ? grids : undefined,
    tabs: tabs.length ? tabs.map(s => t(s.title) || s.id) : undefined,
    summary: summarySec && {
      title: t(summarySec.title) || summarySec.id,
      fields: main.filter(f => f.section === summarySec.id && !f.hidden).sort(bySeq).map(f => f.id),
      collapsed: !!summarySec.collapsed,
    },
    lock: mainSrc?.lockRule !== undefined
      ? { rule: mainSrc.lockRule, message: t(mainSrc.lockMessage) || 'This record is locked and can no longer be changed.' }
      : undefined,
  };
}
