// Turns a published metadata screen into the MasterConfig that MasterPage / MasterForm
// already render, so a metadata screen looks and behaves exactly like a hand-registered
// master — same list, same form, same custom panels — while every label, field, section,
// rule and lookup comes from the database.
import { Database } from 'lucide-react';
import type { FormAction, GridConfig, MasterColumnConfig, MasterConfig, MasterFieldConfig, FieldType } from '../masters/registry';
import { ICON_LIBRARY } from '../menuIcons';
import { getActiveCompCode } from '../companies';
import { getUserId } from '../auth';
import { lookup, openReport, screenApi } from './api';
import { optionText } from './lookups';
import { itemHits } from './itemList';
import { PANELS } from './panels';
import { t, uiLang, type UiField, type UiScreen } from './types';

const WIDGETS: Record<string, FieldType> = {
  text: 'text', number: 'number', money: 'number', qty: 'number', date: 'date', datetime: 'date',
  toggle: 'toggle', select: 'select', lookup: 'select', textarea: 'textarea', color: 'color', display: 'text',
};

const today = () => new Date().toISOString().slice(0, 10);

/** The form's starting value for a field's {"const"|"ctx"|"today"} default — and, for a line, {"parent":…} from the header. */
function seed(f: UiField, menuParams?: Record<string, unknown>, parent?: Record<string, unknown>): string | number | boolean | undefined {
  const d = f.default;
  if (!d) return undefined;
  if (d.parent) { const v = parent?.[d.parent]; return (typeof v === 'string' && v !== '') || typeof v === 'number' ? v : undefined; }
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
export function toMasterConfig(screen: UiScreen, menu?: string | null, opts: { draftLookups?: boolean } = {}): MasterConfig {
  const draft = !!opts.draftLookups;
  const q = menu ? `?menu=${encodeURIComponent(menu)}` : '';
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
  const fieldsOf = (src: string) => new Map(screen.fields.filter(x => x.source === src).map(x => [x.id, x]));
  const typed = (f: UiField | undefined, raw: string | undefined) =>
    f?.widget === 'toggle' ? raw === (f.flag?.on ?? 'Y')
      : f?.dataType === 'number' ? (raw ? Number(raw) : null) : (raw ?? '');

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
      defaultValue: isDocNo(f) ? '' : seed(f, screen.menu?.params),
      mirrorFrom: f.mirrorFrom ?? f.default?.field,
      section: f.section ? t(sections.get(f.section)?.title) || undefined : undefined,
      tab: t(tabOf(f.section)?.title) || undefined,
      description: t(f.help) || undefined,
      disabled: f.readOnly === true || f.widget === 'display',
      readonlyOnEdit: f.readOnly === 'newOnly',
      hidden: f.hidden,
      rules: f.rules,
      calc: f.calc,
      pull: f.pull && (() => {
        const { into, param, map, refs } = f.pull;
        const lineFields = fieldsOf(into);
        const refFields = refs ? fieldsOf(refs.into) : new Map<string, UiField>();
        return {
          into,
          fills: Object.keys(map),
          window: f.pull.window
            ? { button: t(f.pull.button) || 'Item Pull', title: t(f.pull.title) || `Pull from ${t(f.label)}`, qty: f.pull.qty, qtyLs: f.pull.qtyLs, match: f.pull.match }
            : undefined,
          save: f.pull.save || !!refs || undefined,
          refs: refs && f.pull.window ? {
            into: refs.into,
            key: refs.key,
            link: refs.link,
            rowKey: screen.sources.find(s => s.id === refs.into)?.keys[0],
            title: t(refs.title) || `${t(f.label)}s`,
            add: t(refs.add) || `Add ${t(f.label)}`,
            options: async (form: Record<string, unknown>, o: { value?: string } = {}) => {
              const params = Object.fromEntries(Object.entries(refs.params).map(([p, fld]) => [p, form[fld] == null ? '' : String(form[fld])]));
              // Every param narrows the list to this document's header (customer, currency …): one still empty means no choices yet.
              if (Object.values(params).some(v => !v)) return [];
              const rows = await lookup(screen.id, f.id, params, menu, undefined, { pull: 'refs', ...(o.value ? { value: o.value } : {}) }, undefined, draft);
              return rows.map(r => ({
                value: r.value,
                label: optionText(r, 'NAME', uiLang()),
                row: Object.fromEntries(Object.entries(refs.map).map(([target, i]) => [target, typed(refFields.get(target), r.extras?.[i])])),
              }));
            },
          } : undefined,
          load: async (value: string) => {
            const rows = await lookup(screen.id, f.id, { [param]: value }, menu, undefined, { pull: 'true' }, undefined, draft);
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
          const rows = await lookup(screen.id, f.id, params, menu, o.q, o.value ? { value: o.value } : undefined, o.signal, draft);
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
      kind: f.list!.kind === 'flag' || f.list!.kind === 'color' ? f.list!.kind : 'text',
      secondary: f.list!.secondary,
    }));

  const panel = screen.sections.find(s => s.component && !s.hidden);

  // Document line sources become grids, in the order of the sections that place them.
  const gridSections = screen.sections.filter(s => s.source && !s.hidden).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const grids: GridConfig[] = gridSections.flatMap(sec => {
    const src = screen.sources.find(x => x.id === sec.source);
    return src ? [gridOf(src, t(sec.title) || src.id, sec.icon)] : [];
  });
  // A pull window's references (FLD_PULL.refs) are a CHILD source the window edits: saved row by row with the
  // record like any CHILD grid, but not shown on the form.
  const hiddenGrids: GridConfig[] = main.flatMap(f => f.pull?.refs && f.pull.window ? [f.pull.refs.into] : [])
    .filter((id, i, all) => all.indexOf(id) === i && !grids.some(g => g.source === id))
    .flatMap(id => {
      const src = screen.sources.find(x => x.id === id);
      return src ? [gridOf(src, id)] : [];
    });

  function gridOf(src: UiScreen['sources'][number], title: string, icon?: string): GridConfig {
    const lineFields = screen.fields.filter(f => f.source === src.id).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    return {
      source: src.id,
      title,
      minRows: src.minRows ?? 0,
      // A CHILD source is the record's own list (a customer's payment terms): a side-rail button, saved row by row.
      child: src.role === 'CHILD' || undefined,
      icon: src.role === 'CHILD' ? (icon && ICON_LIBRARY[icon]) || ICON_LIBRARY.Table : undefined,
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
        // An item column with a list is searched as the user types (itemSearch), never loaded whole like a select.
        lookup: f.lookup && f.widget !== 'item' ? {
          deps: f.lookup.deps ?? [],
          load: (params: Record<string, string>, signal?: AbortSignal) =>
            lookup(screen.id, f.id, params, menu, undefined, { src: src.id }, signal, draft)
              .then(rows => rows.map(r => ({ value: r.value, label: optionText(r, f.lookup!.display, uiLang()) }))),
        } : undefined,
        deps: f.lookup && f.widget === 'item' ? f.lookup.deps ?? [] : f.deps,
        itemSearch: f.lookup && f.widget === 'item'
          ? (term: string, params: Record<string, string>) =>
            lookup(screen.id, f.id, params, menu, term || undefined, { src: src.id }, undefined, draft)
              .then(rows => itemHits(rows, f.lookup!.item ?? {}))
          : undefined,
        fromHeader: f.default?.parent,
        calc: f.calc,
        total: f.total,
        flag: f.flag,
        help: t(f.help) || undefined,
      })),
      // Hidden line fields are filled by the server (header copies, the hook); only seed what the user sees.
      newRow: (parent?: Record<string, unknown>) => Object.fromEntries(lineFields.filter(f => !f.hidden).flatMap(f => {
        const v = seed(f, undefined, parent);
        return v === undefined ? (f.widget === 'toggle' ? [[f.id, false]] : []) : [[f.id, v]];
      })),
    };
  }
  const mainSrc = screen.sources.find(x => x.role === 'MAIN');
  const dataApi = screenApi(menu);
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
    routes: {
      list: `${base}${q}`,
      create: `${base}/new${q}`,
      edit: id => `${base}/${encodeURIComponent(id)}/edit${q}`,
    },
    ruleContext: { compCode: getActiveCompCode(), userId: getUserId() },
    grids: grids.length ? grids : undefined,
    hiddenGrids: hiddenGrids.length ? hiddenGrids : undefined,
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
