// Turns a published metadata screen into the MasterConfig that MasterPage / MasterForm
// already render, so a metadata screen looks and behaves exactly like a hand-registered
// master — same list, same form, same custom panels — while every label, field, section,
// rule and lookup comes from the database.
import { Database } from 'lucide-react';
import type { MasterColumnConfig, MasterConfig, MasterFieldConfig, FieldType } from '../masters/registry';
import { ICON_LIBRARY } from '../menuIcons';
import { getActiveCompCode } from '../companies';
import { getUserId } from '../auth';
import { lookup, screenApi } from './api';
import { PANELS } from './panels';
import { t, type UiField, type UiScreen } from './types';

const WIDGETS: Record<string, FieldType> = {
  text: 'text', number: 'number', money: 'number', qty: 'number', date: 'date', datetime: 'date',
  toggle: 'toggle', select: 'select', lookup: 'select', textarea: 'textarea', color: 'color', display: 'text',
};

const today = () => new Date().toISOString().slice(0, 10);

/** The form's starting value for a field's {"const"|"ctx"|"today"} default. */
function seed(f: UiField): string | number | boolean | undefined {
  const d = f.default;
  if (!d) return undefined;
  if (d.today) return today();
  if (d.ctx === 'compCode') return getActiveCompCode() ?? undefined;
  if (d.ctx === 'userId') return getUserId() ?? undefined;
  if (d.const === undefined) return undefined;
  // A toggle's const is its stored value ('Y'/'N') or a boolean.
  if (f.widget === 'toggle' && typeof d.const === 'string') return d.const === (f.flag?.on ?? 'Y');
  return d.const;
}

export function toMasterConfig(screen: UiScreen, menu?: string | null): MasterConfig {
  const q = menu ? `?menu=${encodeURIComponent(menu)}` : '';
  const base = `/ui/${screen.id}`;
  const sections = new Map(screen.sections.map(s => [s.id, s]));
  const main = screen.fields.filter(f => f.source === 'main');
  const sectionSeq = (f: UiField) => (f.section ? sections.get(f.section)?.seq ?? 0 : -1);

  // Sectionless fields first (they're pinned above the sections), then section by section.
  const ordered = [...main].sort((a, b) => sectionSeq(a) - sectionSeq(b) || (a.seq ?? 0) - (b.seq ?? 0));

  const fields: MasterFieldConfig[] = ordered.map(f => {
    const deps = f.lookup?.deps ?? [];
    return {
      name: f.id,
      label: t(f.label),
      type: WIDGETS[f.widget] ?? 'text',
      required: f.required,
      maxLength: f.maxLength,
      options: f.options?.map(o => ({ value: String(o.value), label: o.en ?? o.ar ?? String(o.value) })),
      placeholder: t(f.placeholder) || undefined,
      upper: f.upper,
      defaultValue: seed(f),
      mirrorFrom: f.mirrorFrom ?? f.default?.field,
      section: f.section ? t(sections.get(f.section)?.title) || undefined : undefined,
      description: t(f.help) || undefined,
      disabled: f.readOnly === true || f.widget === 'display',
      readonlyOnEdit: f.readOnly === 'newOnly',
      hidden: f.hidden,
      rules: f.rules,
      lookup: f.lookup && {
        deps: deps.map(d => d.field),
        load: async form => {
          const params: Record<string, string> = {};
          for (const d of deps) params[d.param] = form[d.field] == null ? '' : String(form[d.field]);
          // A dependent list with an unfilled parent has no valid options (same as filterBy).
          if (deps.some(d => !params[d.param])) return [];
          const rows = await lookup(screen.id, f.id, params, menu);
          return rows.map(r => ({ value: r.value, label: r.label && r.label !== r.value ? `${r.value} - ${r.label}` : r.value }));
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
    api: screenApi(menu),
    routes: {
      list: `${base}${q}`,
      create: `${base}/new${q}`,
      edit: id => `${base}/${encodeURIComponent(id)}/edit${q}`,
    },
    ruleContext: { compCode: getActiveCompCode(), userId: getUserId() },
  };
}
