// The metadata screen payload served by GET /api/ui/screens/:id (UiResolver's client
// projection). false / 0 / null values are omitted by the server, hence the optionals.
// See docs/METADATA_UI_PLAN.md.

export interface LocalText { en?: string | null; ar?: string | null }

export interface UiLookupRef {
  id: string;
  cache: 'STATIC' | 'COMPANY' | 'NONE';
  minChars?: number;
  /** Lookup params filled from other fields of the form: City needs the chosen Country. */
  deps?: { param: string; field: string }[];
  /** Picking an option copies its extras into other fields: target field id → index into the option's extras. */
  fill?: Record<string, number>;
  /** Row limit of one answer; a searched (NONE) list that comes back this full may have more. */
  maxRows?: number;
  /** How an option reads, when not "CODE - NAME" (lookups.ts optionText). */
  display?: 'NAME' | 'NAME_CODE' | 'CODE';
  /** An item picker's list (widget item): picker column → index into the option's extras (itemList.ts). */
  item?: { uom?: number; barCode?: number; stock?: number };
}

export interface UiField {
  id: string;
  source: string;
  label: LocalText;
  widget: string;
  dataType: 'string' | 'number' | 'date' | 'flag' | 'lob' | 'other';
  section?: string;
  seq?: number;
  span?: number;
  required?: boolean;
  readOnly?: true | 'newOnly';
  hidden?: boolean;
  upper?: boolean;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  format?: string;
  placeholder?: LocalText;
  help?: LocalText;
  default?: { const?: string | number | boolean; ctx?: string; field?: string; today?: boolean; menu?: string; parent?: string; docNo?: string; docNoOrMax?: string; now?: boolean };
  mirrorFrom?: string;
  lookup?: UiLookupRef;
  options?: { value: string | number; en?: string; ar?: string }[];
  rules?: { visible?: unknown; readOnly?: unknown; required?: unknown };
  calc?: unknown;
  flag?: { on: string; off: string };
  list?: { seq: number; width?: number; kind?: 'text' | 'flag' | 'color' | 'money' | 'date'; secondary?: boolean; label?: LocalText };
  searchable?: boolean;
  total?: string;
  /** Picker dependencies without a lookup: item → its UOMs / name, item ← the document's location. */
  deps?: { param: string; field: string }[];
  /** Picking a value loads line source `into` from the field's pull lookup (value passed as `param`);
   *  map: line field id → index into each row's extras. */
  pull?: {
    into: string; param: string; map: Record<string, number>;
    /** The lines are ticked in a pull window (opened by `button`) instead of loading as soon as the value is picked. */
    window?: boolean;
    /** The editable quantity column, capped at the reference's mapped quantity. */
    qty?: string;
    /** The loose quantity that travels with `qty` (a line can have only loose units left). */
    qtyLs?: string;
    /** A pulled line whose value of this field is already on the grid adds to that row. */
    match?: string;
    button?: LocalText;
    title?: LocalText;
    /** Save the document before the window opens and after each pull. */
    save?: boolean;
    /** Pull from several references: rows of CHILD source `into`, added from the list GET …?pull=refs reads
     *  (each param from a header field); map: reference field → index into each option's extras. */
    refs?: {
      into: string; params: Record<string, string>; map: Record<string, number>;
      key: string; link?: string; add?: LocalText; title?: LocalText;
    };
  };
}

export interface UiSection {
  id: string;
  kind: 'TAB' | 'SECTION';
  parent?: string;
  title?: LocalText;
  seq?: number;
  cols: number;
  source?: string;
  component?: string;
  /** lucide icon name for the side-rail button of a CHILD grid. */
  icon?: string;
  onCreate?: boolean;
  collapsed?: boolean;
  visibleRule?: unknown;
  hidden?: boolean;
}

export interface UiScreen {
  id: string;
  version: number;
  kind: 'MASTER' | 'DOCUMENT' | 'VIEW' | 'CUSTOM';
  title: LocalText;
  subtitle?: LocalText;
  icon?: string;
  component?: string;
  displayField: string;
  pageSize: number;
  keys: string[];
  sources: {
    id: string; role: string; parent?: string; keys: string[]; readOnly?: boolean;
    /** JSON-Logic on the stored row: true = locked (e.g. a confirmed document). */
    lockRule?: unknown; lockMessage?: LocalText; minRows?: number;
  }[];
  sections: UiSection[];
  fields: UiField[];
  actions: {
    id: string; label?: LocalText; icon?: string; place: string; type: string; target?: string; perm: string; seq?: number; hidden?: boolean;
    /** Asked before the action runs. */
    confirm?: LocalText;
    /** JSON-Logic on the record: false = the button is disabled (the server checks it again). */
    enableRule?: unknown;
  }[];
  menu?: { id: string; params?: Record<string, unknown> };
}

/** The UI language is English for now; Arabic labels are stored and fall back here. */
export const t = (text?: LocalText | null): string => text?.en ?? text?.ar ?? '';

/** The page's language: Arabic once <html lang="ar"> is set, English otherwise. */
export const uiLang = (): 'en' | 'ar' => (typeof document !== 'undefined' && document.documentElement.lang?.startsWith('ar') ? 'ar' : 'en');
