// Central config for every config-driven master screen.
//
// To add a master: register one MasterConfig here, add a matching MasterDef on the backend
// (ERP.API/Masters/MasterRegistry.cs), and map its ADM_MENU id → `/m/<key>` in ../menuRoutes.ts.
// No new component or controller is needed — MasterPage.tsx renders the whole screen from this.
import { lazy, type ComponentType } from 'react';
import { Building2, Coins, Globe, Network, Banknote, MessageSquare, FileText, Contact, Landmark, Wallet, Tag, Truck, Boxes, Layers, Package, Ruler, type LucideIcon } from 'lucide-react';
import type { LinePreview } from '../ui/api';

export type FieldType = 'text' | 'number' | 'select' | 'toggle' | 'textarea' | 'color' | 'date';

/** A lookup option; `fill` holds the values picking it copies into other fields (e.g. a customer's address). */
export interface LookupOption { value: string; label: string; fill?: Record<string, unknown> }

/** q: search text (a searched list); value: fetch just this one option (the label of a stored value); signal: abort when superseded. */
export interface LookupLoadOpts { q?: string; value?: string; signal?: AbortSignal }

export interface MasterFieldConfig {
  /** Must match the camelCase field name the API returns (e.g. "compCode"). */
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  maxLength?: number;
  /** For type 'select'. */
  options?: { value: string; label: string }[];
  /** Hint text under/inside the input. */
  placeholder?: string;
  /** Uppercase the value as the user types (codes). */
  upper?: boolean;
  /**
   * Seed value on a new record. For NOT NULL columns that carry a database default
   * (e.g. MAIN_CTL_ACNT_FLAG 'M'), this pre-fills the sensible value instead of
   * making the user know the code.
   */
  defaultValue?: string | number | boolean;
  /**
   * Mirror another field's value into this one while the user hasn't typed their own.
   * Used where the two columns are the same by convention — e.g. a customer's Sub
   * Account IS the customer code (OM_CUSTOMER_TRG01 keys FM_MAIN_SUB on the code).
   * Tracks the source until the user edits this field, then leaves it alone.
   */
  mirrorFrom?: string;
  /**
   * Populate a 'select' from another registered master instead of static options,
   * e.g. the Company dropdown on Division. Loaded once when the form opens.
   */
  optionsFrom?: {
    master: string;
    value: string;
    label: string;
    /**
     * Narrow the list to rows whose `on` column equals the current value of another
     * field. Used where the database only accepts valid COMBINATIONS — e.g. Sub
     * Account must be a row in FM_MAIN_SUB for the chosen Main Account, not just any
     * sub account. Pass an array to require SEVERAL fields at once — e.g. Area is
     * valid only for a given Country AND City pair.
     */
    filterBy?: { field: string; on: string } | { field: string; on: string }[];
  };
  /** Groups the field under a titled section on the form. Fields with no section share the first group. */
  section?: string;
  /** The form tab the field sits on (metadata TAB sections); set only on a screen that defines tabs. */
  tab?: string;
  /** Small helper line under the label (or beside a toggle). */
  description?: string;
  /** Render the field read-only. Used for fields whose value comes from app-wide
   *  context (e.g. the active company code) and must not be changed inline. */
  disabled?: boolean;

  // ── Set by metadata screens (lib/ui/adapter.ts) ──
  /** Kept in the form state and saved, but never rendered (e.g. a column mirrored from another). */
  hidden?: boolean;
  /** Editable on create, read-only once the record exists (UI_FIELD.FLD_READONLY = NEW_ONLY). */
  readonlyOnEdit?: boolean;
  /**
   * Options loaded from a metadata lookup. Re-loaded whenever a `deps` field changes, and the field
   * (and everything below it) is cleared then, like optionsFrom's filterBy. `cache` NONE lists are
   * searched on the server as the user types once they may hold more than `maxRows` rows.
   */
  lookup?: {
    load: (form: Record<string, unknown>, opts?: LookupLoadOpts) => Promise<LookupOption[]>;
    deps: string[];
    /** The parents' labels, for "Select Country first". */
    parents?: string[];
    cache?: string;
    maxRows?: number;
    minChars?: number;
  };
  /** JSON-Logic rules evaluated against the form (lib/ui/logic.ts); the server applies the same ones. */
  rules?: { visible?: unknown; readOnly?: unknown; required?: unknown };
  /** A formula (JSON-Logic): the field shows its result live; the server computes it again on save. */
  calc?: unknown;
  /** Picking a value replaces the rows of grid `into` with what `load` returns for it (a return's invoice lines). */
  pull?: {
    into: string;
    load: (value: string) => Promise<Record<string, unknown>[]>;
    /**
     * Pick the lines in a window instead of loading them all on pick (a Sales Invoice's "Item Pull"):
     * `qty` is editable and capped at what the reference has left, `match` merges repeat pulls of a line.
     */
    window?: { button: string; title: string; qty?: string; match?: string };
  };
  /** A value the database works out from `deps` (credit limit, base-currency factor); "new" = a new record's starting value only. */
  server?: { when: 'always' | 'new'; deps: string[]; load: (form: Record<string, unknown>) => Promise<unknown> };
  /**
   * "+ <label>" at the foot of the dropdown (attach a customer to the division, a term to the customer): a small form
   * asking for `inputs` (hidden fields of this screen), run on the server, after which the dropdown reloads and takes
   * the `pick` input's value. `enable`: JSON-Logic on the form.
   */
  attach?: { id: string; label: string; inputs: string[]; pick?: string; enable?: unknown; run: (form: Record<string, unknown>) => Promise<unknown> };
  /** Asked only by an attach form: never shown on the form, its list loaded only while that form is open. */
  attachInput?: boolean;
}

/** One column of a document's line grid (lib/ui/adapter.ts → components/MetaGrid.tsx). */
export interface GridColumn {
  name: string;
  label: string;
  widget: string;
  required?: boolean;
  readOnly?: boolean;
  /** Typed on a new row only: locked on a stored one (a CHILD row's key, e.g. the UOM of an item UOM). */
  newOnly?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  upper?: boolean;
  width?: number;
  options?: { value: string; label: string }[];
  /**
   * Options loaded from the server (a line field's lookup, e.g. the return reason). With `deps` the list
   * depends on other cells of the row (or "$parent.<field>" of the header) and is loaded per their values.
   */
  lookup?: {
    deps: { param: string; field: string }[];
    load: (params: Record<string, string>, signal?: AbortSignal) => Promise<{ value: string; label: string }[]>;
  };
  /** item ← $parent.<location field>; uom ← itemCode; description ← itemName. */
  deps?: { param: string; field: string }[];
  calc?: unknown;
  total?: string;
  flag?: { on: string; off: string };
  help?: string;
  /** The cell opens a breakdown under its line (an invoice line's tax components): see `LineDetail`. */
  detail?: LineDetailConfig;
}

/** A document's line source, edited as a grid on the form. Rows live in form._lines[source]. */
/** A line cell's breakdown: rows loaded for a stored line (`load`), or worked out from the line (`derive`). */
export interface LineDetailConfig {
  title?: string;
  empty?: string;
  cols?: { label: string; kind: string; total?: boolean }[];
  derive?: { base: string; part: string };
  /** The rows for one stored line of one stored document, in `cols` order. */
  load?: (docId: string, rowKey: string) => Promise<unknown[][]>;
}

export interface GridConfig {
  source: string;
  /** The line's key fields — what addresses a stored line (its detail rows). */
  keys?: string[];
  title: string;
  columns: GridColumn[];
  minRows: number;
  /** A fresh row with its defaults. */
  newRow: () => Record<string, unknown>;
  /** Hidden formula columns: not shown, but totalled ({"sumOf":[source, field]}) — a line's gross or discount. */
  hiddenCalcs?: GridColumn[];
  /**
   * A master's own records (a CHILD source — a customer's payment terms), not document lines: shown
   * on the side rail, and saved row by row — only the rows the user added, edited or removed.
   */
  child?: boolean;
  /** The side-rail button's icon (child grids). */
  icon?: LucideIcon;
  /**
   * Line values the server works out as the user types (an invoice line's value and tax, by the screen's hook).
   * Body: the form with "_lines": { source: rows }; `id`: the stored record, if any.
   */
  preview?: (body: Record<string, unknown>, id: string | null) => Promise<LinePreview>;
}

export interface MasterColumnConfig {
  field: string;
  label: string;
  /** 'flag' renders an Active/Frozen pill from a bool; 'color' a swatch; 'money' an amount; 'date' dd-Mon-yyyy. */
  kind?: 'text' | 'flag' | 'color' | 'money' | 'date';
  /** A stored value's words (a document's status: 1 → Confirmed), coloured by `tone` (emerald, amber, sky, rose, slate). */
  options?: { value: string; label: string; tone?: string }[];
  /** Hide below md screens. */
  secondary?: boolean;
}

/**
 * Props handed to a master's own panel (`renderExtra`). `row` is the live form
 * state, so the panel re-renders as the user types.
 */
export interface MasterExtraProps {
  row: Record<string, unknown>;
  config: MasterConfig;
  /**
   * True while the parent record has not been saved yet. Key fields can hold typed
   * values before the row exists, so a panel must gate its child actions on this —
   * not on the keys being non-empty — or it would write children against a parent
   * the database doesn't have.
   */
  isNew: boolean;
}

/** A button on a saved record (UI_ACTION, place FORM): e.g. Confirm (a server procedure) or Print (a PDF). */
export interface FormAction {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Asked before running. */
  confirm?: string;
  /** JSON-Logic on the form: the button is enabled while it holds. */
  enable?: unknown;
  /** Runs the action; a returned row is the record as it now is (the form reloads with it). */
  run: (row: Record<string, unknown>) => Promise<Record<string, unknown> | void>;
  /** JSON-Logic on the form giving the button's text ("Printed" once printed). */
  labelRule?: unknown;
  /** Opens a document (print): unsaved changes are saved first, and the record is reloaded after. */
  report?: boolean;
}

export interface MasterConfig {
  key: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  /**
   * The primary-key field(s), in the order the backend's KeyProps declares them.
   * A composite key (Division = company + code) lists every part; the API addresses
   * such a row by joining the values with '~'.
   */
  keyFields: string[];
  /** Field used as the row's headline label. */
  displayField: string;
  columns: MasterColumnConfig[];
  fields: MasterFieldConfig[];
  /** Fields the search box matches against. */
  searchKeys: string[];

  /**
   * This master's own side panel on the edit form — the escape hatch for anything
   * the config can't express. Lives in its own file under components/masters/, so
   * a change here can never affect another master. Omit for none.
   *
   * Lazy so a master's custom code (and its chart libraries) is only downloaded
   * when that screen is opened.
   */
  renderExtra?: ComponentType<MasterExtraProps>;
  /** Shown on create too? Default false — most panels need a saved key. */
  extraOnCreate?: boolean;

  // ── Set by metadata screens (lib/ui/adapter.ts) ──
  /** Where rows are read/written. Default: the /api/master endpoints. */
  api?: import('../master').MasterApi;
  /** Screen URLs. Default: /m/<key>, /m/<key>/new, /m/<key>/<id>/edit. */
  routes?: { list: string; create: string; edit: (id: string) => string };
  /** Resolves "$ctx.x" in rules (e.g. $ctx.compCode). */
  ruleContext?: Record<string, unknown>;
  /** Document line grids (metadata LINE sources). */
  grids?: GridConfig[];
  /**
   * A menu that offers a choice of document type (Sales Invoice [ALL], Van Sale Invoice [VSI, V01 …]): the list
   * shows a picker, and nothing loads or is created until a type is picked. `route` opens the list for a type.
   */
  /** The list's date filter (Today … Custom Range) works on this field — set when a list column's kind is 'date'. */
  dateFilter?: { field: string; label: string };
  docType?: { value: string | null; load: () => Promise<{ value: string; label: string }[]>; route: (code: string) => string };
  /** A stored record matching this rule is read-only (e.g. a confirmed document). */
  lock?: { rule: unknown; message: string };
  /** Buttons on a saved record (Confirm, Print …). */
  formActions?: FormAction[];
  /** Whether a listed record may be deleted (a metadata screen's BUILTIN "delete" rule; the server checks it again).
   *  Absent: every record may be. */
  canDelete?: (row: Record<string, unknown>) => boolean;
  /** Form tabs, in order (metadata TAB sections). When set, the form is a tabbed document form. */
  tabs?: string[];
  /** A card pinned top right of a tabbed form (a metadata section outside every tab): headline field first; collapsed = the rest open on a click. */
  summary?: { title: string; fields: string[]; collapsed: boolean };
}

export const MASTERS: Record<string, MasterConfig> = {
  // ── Company (FM_COMPANY) ──
  company: {
    key: 'company',
    title: 'Company',
    subtitle: 'Maintain the companies (FM_COMPANY) available across the ERP.',
    icon: Building2,
    keyFields: ['compCode'],
    displayField: 'compName',
    columns: [
      { field: 'compCode', label: 'Code' },
      { field: 'compName', label: 'Company Name' },
      { field: 'compShortName', label: 'Short Name', secondary: true },
      { field: 'compVatNo', label: 'VAT No.', secondary: true },
      { field: 'compBackgndColor', label: 'Accent', kind: 'color', secondary: true },
      { field: 'compFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'compCode', label: 'Company Code', type: 'text', required: true, maxLength: 3, upper: true, placeholder: 'e.g. 001', section: 'Identity' },
      { name: 'compName', label: 'Company Name', type: 'text', required: true, maxLength: 60, placeholder: 'Full registered name', section: 'Identity' },
      { name: 'compShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Shown in the company switcher', section: 'Identity' },
      { name: 'compNameInAr', label: 'Name (Arabic)', type: 'text', maxLength: 60, placeholder: 'اسم الشركة', section: 'Identity' },
      // Three address lines side by side: only the first carries the label, the
      // continuation lines keep an empty one so they stay aligned with it.
      { name: 'compAdd1', label: 'Address', type: 'text', maxLength: 100, placeholder: 'Registered address', section: 'Contact & Tax' },
      { name: 'compAdd2', label: '', type: 'text', maxLength: 100, placeholder: 'Address line 2', section: 'Contact & Tax' },
      { name: 'compAdd3', label: '', type: 'text', maxLength: 100, placeholder: 'Address line 3', section: 'Contact & Tax' },
      { name: 'compVatNo', label: 'VAT Number', type: 'text', maxLength: 100, placeholder: 'Tax registration no.', section: 'Contact & Tax' },
      { name: 'compBackgndColor', label: 'Accent Colour', type: 'color', placeholder: '#2a54c0', section: 'Branding' },
      { name: 'compFrzFlag', label: 'Freeze company', type: 'toggle', section: 'Branding' },
    ],
    searchKeys: ['compCode', 'compName', 'compShortName', 'compVatNo'],
    renderExtra: lazy(() => import('../../components/masters/CompanyRevenue')),
  },

  // ── Currency (FM_CURRENCY) ──
  currency: {
    key: 'currency',
    title: 'Currency',
    subtitle: 'Maintain currencies (FM_CURRENCY), their decimals and display format.',
    icon: Coins,
    keyFields: ['currCode'],
    displayField: 'currName',
    columns: [
      { field: 'currCode', label: 'Code' },
      { field: 'currName', label: 'Currency' },
      { field: 'currUnitName', label: 'Minor Unit', secondary: true },
      { field: 'currDecimal', label: 'Decimals', secondary: true },
      { field: 'currFmtMask', label: 'Format', secondary: true },
      { field: 'currFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'currCode', label: 'Currency Code', type: 'text', required: true, maxLength: 3, upper: true, placeholder: 'e.g. AED', section: 'Identity' },
      { name: 'currName', label: 'Currency Name', type: 'text', required: true, maxLength: 15, placeholder: 'e.g. UAE Dirham', section: 'Identity' },
      { name: 'currUnitName', label: 'Minor Unit Name', type: 'text', maxLength: 15, placeholder: 'e.g. Fils', section: 'Identity' },
      // NUMBER(1) in Oracle — a single digit, so 0-9 is the whole valid range.
      { name: 'currDecimal', label: 'Decimals', type: 'number', section: 'Precision' },
      { name: 'currTaxDecimal', label: 'Tax Decimals', type: 'number', section: 'Precision' },
      { name: 'currPosDecimal', label: 'POS Decimals', type: 'number', section: 'Precision' },
      { name: 'currFmtMask', label: 'Format Mask', type: 'text', maxLength: 20, placeholder: 'e.g. 999,999,990.00', section: 'Display' },
      { name: 'currFrzFlag', label: 'Freeze currency', type: 'toggle', section: 'Display' },
    ],
    searchKeys: ['currCode', 'currName', 'currUnitName'],
  },

  // ── Country (OM_COUNTRY) ──
  country: {
    key: 'country',
    title: 'Country',
    subtitle: 'Maintain the countries (OM_COUNTRY) used across addresses and trade.',
    icon: Globe,
    keyFields: ['couCode'],
    displayField: 'couName',
    columns: [
      { field: 'couCode', label: 'Code' },
      { field: 'couName', label: 'Country' },
      { field: 'couShortName', label: 'Short Name', secondary: true },
      { field: 'couFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'couCode', label: 'Country Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. AE', section: 'Identity' },
      { name: 'couName', label: 'Country Name', type: 'text', required: true, maxLength: 30, placeholder: 'e.g. United Arab Emirates', section: 'Identity' },
      { name: 'couShortName', label: 'Short Name', type: 'text', maxLength: 15, placeholder: 'e.g. UAE', section: 'Identity' },
      { name: 'couFrzFlag', label: 'Freeze country', type: 'toggle', section: 'Status' },
    ],
    searchKeys: ['couCode', 'couName', 'couShortName'],
  },

  // ── Customer Group Type (OM_CUST_GROUP_TYPE) ──
  // Menu name "Customer Group Type" slugifies to customergrouptype, so the key
  // matches it directly and the sidebar link resolves with no MENU_ROUTES entry.
  customergrouptype: {
    key: 'customergrouptype',
    title: 'Customer Group Type',
    subtitle: 'Maintain customer group types (OM_CUST_GROUP_TYPE).',
    icon: Tag,
    keyFields: ['cgtCode'],
    displayField: 'cgtName',
    columns: [
      { field: 'cgtCode', label: 'Code' },
      { field: 'cgtName', label: 'Name' },
      { field: 'cgtShortName', label: 'Short Name', secondary: true },
      { field: 'cgtFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'cgtCode', label: 'Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. RETAIL', section: 'Group Type Info' },
      { name: 'cgtName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Group type name', section: 'Group Type Info' },
      { name: 'cgtShortName', label: 'Short Name', type: 'text', maxLength: 15, placeholder: 'Short name', section: 'Group Type Info' },
      { name: 'cgtFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Group Type Info' },
    ],
    searchKeys: ['cgtCode', 'cgtName', 'cgtShortName'],
  },

  // ── Supplier Category (OM_SUPP_CATEGORY) ──
  // Menu name "Supplier Category" slugifies to suppliercategory, matching the key,
  // so the sidebar link resolves with no MENU_ROUTES entry.
  suppliercategory: {
    key: 'suppliercategory',
    title: 'Supplier Category',
    subtitle: 'Maintain supplier categories (OM_SUPP_CATEGORY).',
    icon: Truck,
    keyFields: ['scCode'],
    displayField: 'scName',
    columns: [
      { field: 'scCode', label: 'Code' },
      { field: 'scName', label: 'Name' },
      { field: 'scShortName', label: 'Short Name', secondary: true },
      { field: 'scFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'scCode', label: 'Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. LOCAL', section: 'Category Info' },
      { name: 'scName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Category name', section: 'Category Info' },
      { name: 'scShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Category Info' },
      { name: 'scFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Category Info' },
    ],
    searchKeys: ['scCode', 'scName', 'scShortName'],
  },

  // ── Supplier (OM_SUPPLIER) — sections mirror the legacy Supplier tabs. ──
  supplier: {
    key: 'supplier',
    title: 'Supplier',
    subtitle: 'Maintain suppliers (OM_SUPPLIER), their addresses, category and bank details.',
    icon: Truck,
    keyFields: ['suppCode'],
    displayField: 'suppName',
    columns: [
      { field: 'suppCode', label: 'Code' },
      { field: 'suppName', label: 'Supplier' },
      { field: 'suppShortName', label: 'Short Name', secondary: true },
      { field: 'suppPhone', label: 'Phone', secondary: true },
      { field: 'suppVatNo', label: 'VAT No.', secondary: true },
      { field: 'suppFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'suppCode', label: 'Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. SP329', section: 'Supplier Info' },
      { name: 'suppName', label: 'Name', type: 'text', required: true, maxLength: 60, placeholder: 'Supplier name', section: 'Supplier Info' },
      { name: 'suppShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Supplier Info' },
      { name: 'suppLongName', label: 'Long Name', type: 'textarea', maxLength: 2000, placeholder: 'Full legal name', section: 'Supplier Info' },
      { name: 'suppChequeName', label: 'Name On Cheque', type: 'text', maxLength: 60, section: 'Supplier Info' },
      { name: 'suppScCode', label: 'Category', type: 'select', required: true, section: 'Supplier Info', optionsFrom: { master: 'suppliercategory', value: 'scCode', label: 'scName' } },
      { name: 'suppVatNo', label: 'Tax Registration No.', type: 'text', maxLength: 100, section: 'Supplier Info' },
      { name: 'suppMainAcntCode', label: 'Main Account', type: 'select', required: true, section: 'Supplier Info', optionsFrom: { master: 'mainaccount', value: 'mainAcntCode', label: 'mainAcntName' } },
      // Address — country → city → area cascade (same combos the DB enforces).
      { name: 'suppAdd1', label: 'Address', type: 'text', maxLength: 60, placeholder: 'Line 1', section: 'Address Info' },
      { name: 'suppAdd2', label: '', type: 'text', maxLength: 60, placeholder: 'Line 2', section: 'Address Info' },
      { name: 'suppAdd3', label: '', type: 'text', maxLength: 60, placeholder: 'Line 3', section: 'Address Info' },
      { name: 'suppCouCode', label: 'Country', type: 'select', required: true, section: 'Address Info', optionsFrom: { master: 'country', value: 'couCode', label: 'couName' } },
      { name: 'suppCitCode', label: 'City', type: 'select', required: true, section: 'Address Info', optionsFrom: { master: 'city', value: 'citCode', label: 'citName', filterBy: { field: 'suppCouCode', on: 'citCouCode' } } },
      { name: 'suppAreCode', label: 'Area', type: 'select', required: true, section: 'Address Info', optionsFrom: { master: 'area', value: 'areCode', label: 'areName', filterBy: [{ field: 'suppCouCode', on: 'areCouCode' }, { field: 'suppCitCode', on: 'areCitCode' }] } },
      // More info — contact, credit and bank details.
      { name: 'suppContact', label: 'Contact', type: 'text', maxLength: 15, section: 'More Info' },
      { name: 'suppPhone', label: 'Phone', type: 'text', maxLength: 30, section: 'More Info' },
      { name: 'suppTelexFax', label: 'Fax', type: 'text', maxLength: 30, section: 'More Info' },
      { name: 'suppEmail', label: 'Email', type: 'text', maxLength: 30, section: 'More Info' },
      { name: 'suppCrLmtAmt', label: 'Credit Limit', type: 'number', section: 'More Info' },
      { name: 'suppCrLmtDays', label: 'Credit Days', type: 'number', section: 'More Info' },
      { name: 'suppBankAcnt', label: 'Bank Account', type: 'text', maxLength: 15, section: 'More Info' },
      { name: 'suppBankName', label: 'Bank Name', type: 'text', maxLength: 30, section: 'More Info' },
      { name: 'suppBankBranch', label: 'Bank Branch', type: 'text', maxLength: 30, section: 'More Info' },
      { name: 'suppRemarks', label: 'Remarks', type: 'textarea', maxLength: 2000, section: 'More Info' },
      { name: 'suppFrzFlag', label: 'Freeze?', type: 'toggle', section: 'More Info' },
    ],
    searchKeys: ['suppCode', 'suppName', 'suppShortName', 'suppPhone', 'suppVatNo'],
    renderExtra: lazy(() => import('../../components/masters/SupplierChildren')),
    extraOnCreate: true,
  },

  // ── Item Group (OM_ITEM_GROUP) — with Sub Group + Division child grids. ──
  itemgroup: {
    key: 'itemgroup',
    title: 'Item Group',
    subtitle: 'Maintain item groups (OM_ITEM_GROUP), their sub-groups and divisions.',
    icon: Boxes,
    keyFields: ['igCode'],
    displayField: 'igName',
    columns: [
      { field: 'igCode', label: 'Code' },
      { field: 'igName', label: 'Name' },
      { field: 'igShortName', label: 'Short Name', secondary: true },
      { field: 'igDivnCode', label: 'Division', secondary: true },
      { field: 'igFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'igCode', label: 'Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. IG01', section: 'Group Info' },
      { name: 'igName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Group name', section: 'Group Info' },
      { name: 'igShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Group Info' },
      { name: 'igDivnCode', label: 'Division', type: 'select', section: 'Group Info', optionsFrom: { master: 'division', value: 'divnCode', label: 'divnName' } },
      { name: 'igFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Group Info' },
    ],
    searchKeys: ['igCode', 'igName', 'igShortName'],
    renderExtra: lazy(() => import('../../components/masters/ItemGroupChildren')),
  },

  // ── Item Type (OM_ITEM_TYPE) — with a Sub Type child grid. ──
  itemtype: {
    key: 'itemtype',
    title: 'Item Type',
    subtitle: 'Maintain item types (OM_ITEM_TYPE) and their sub-types.',
    icon: Layers,
    keyFields: ['itCode'],
    displayField: 'itName',
    columns: [
      { field: 'itCode', label: 'Code' },
      { field: 'itName', label: 'Name' },
      { field: 'itShortName', label: 'Short Name', secondary: true },
      { field: 'itFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'itCode', label: 'Code', type: 'text', required: true, maxLength: 10, upper: true, placeholder: 'e.g. RAW', section: 'Type Info' },
      { name: 'itName', label: 'Name', type: 'text', maxLength: 20, placeholder: 'Type name', section: 'Type Info' },
      { name: 'itShortName', label: 'Short Name', type: 'text', maxLength: 15, placeholder: 'Short name', section: 'Type Info' },
      { name: 'itFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Type Info' },
    ],
    searchKeys: ['itCode', 'itName', 'itShortName'],
    renderExtra: lazy(() => import('../../components/masters/ItemTypeChildren')),
  },

  // ── UOM (OM_UOM) — simple unit-of-measure master. ──
  uom: {
    key: 'uom',
    title: 'UOM',
    subtitle: 'Maintain units of measure (OM_UOM).',
    icon: Ruler,
    keyFields: ['uomCode'],
    displayField: 'uomName',
    columns: [
      { field: 'uomCode', label: 'Code' },
      { field: 'uomName', label: 'Name' },
      { field: 'uomShortName', label: 'Short Name', secondary: true },
      { field: 'uomFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'uomCode', label: 'Code', type: 'text', required: true, maxLength: 3, upper: true, placeholder: 'e.g. PCS', section: 'UOM Info' },
      { name: 'uomName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Unit name', section: 'UOM Info' },
      { name: 'uomShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'UOM Info' },
      { name: 'uomFrzFlag', label: 'Freeze?', type: 'toggle', section: 'UOM Info' },
    ],
    searchKeys: ['uomCode', 'uomName', 'uomShortName'],
  },

  // ── Item (OM_ITEM) — the item master. Child grids added via renderExtra. ──
  item: {
    key: 'item',
    title: 'Item',
    subtitle: 'Maintain items (OM_ITEM), their grouping, UOM and stock parameters.',
    icon: Package,
    keyFields: ['itemCode'],
    displayField: 'itemName',
    columns: [
      { field: 'itemCode', label: 'Code' },
      { field: 'itemName', label: 'Item' },
      { field: 'itemIgCode', label: 'Group', secondary: true },
      { field: 'itemUomCode', label: 'UOM', secondary: true },
      { field: 'itemFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'itemCode', label: 'Code', type: 'text', required: true, maxLength: 20, upper: true, placeholder: 'e.g. CP0717', section: 'Item Info' },
      { name: 'itemName', label: 'Name', type: 'text', required: true, maxLength: 100, placeholder: 'Item name', section: 'Item Info' },
      { name: 'itemShortName', label: 'Short Name', type: 'text', maxLength: 30, placeholder: 'Short name', section: 'Item Info' },
      { name: 'itemBrand', label: 'Brand', type: 'text', maxLength: 100, section: 'Item Info' },
      { name: 'itemIgCode', label: 'Group', type: 'select', section: 'Item Info', optionsFrom: { master: 'itemgroup', value: 'igCode', label: 'igName' } },
      { name: 'itemIsgCode', label: 'Sub Group', type: 'select', section: 'Item Info', optionsFrom: { master: 'itemsubgroup', value: 'isgCode', label: 'isgName', filterBy: { field: 'itemIgCode', on: 'isgIgCode' } } },
      { name: 'itemUomCode', label: 'Base UOM', type: 'select', section: 'Item Info', optionsFrom: { master: 'uom', value: 'uomCode', label: 'uomName' } },
      { name: 'itemCategory', label: 'Category', type: 'select', defaultValue: '0', section: 'Item Info', options: [{ value: '0', label: 'Stock Item' }, { value: '1', label: 'Non-Stock' }, { value: '2', label: 'Service' }] },
      { name: 'itemVed', label: 'VED Class', type: 'select', section: 'Item Info', options: [{ value: 'V', label: 'V: Vital' }, { value: 'E', label: 'E: Essential' }, { value: 'D', label: 'D: Desirable' }] },
      { name: 'itemAbc', label: 'Item Class', type: 'select', section: 'Item Info', options: [{ value: 'A', label: 'A: A Class' }, { value: 'B', label: 'B: B Class' }, { value: 'C', label: 'C: C Class' }] },
      { name: 'itemBatchYn', label: 'Batch?', type: 'toggle', section: 'Item Info' },
      { name: 'itemFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Item Info' },
      // More Info
      { name: 'itemItCode', label: 'Type', type: 'select', section: 'More Info', optionsFrom: { master: 'itemtype', value: 'itCode', label: 'itName' } },
      { name: 'itemIstCode', label: 'Sub Type', type: 'select', section: 'More Info', optionsFrom: { master: 'itemsubtype', value: 'istCode', label: 'istName', filterBy: { field: 'itemItCode', on: 'istItCode' } } },
      { name: 'itemLongName1', label: 'Long Name 1', type: 'textarea', maxLength: 2000, section: 'More Info' },
      { name: 'itemLongName2', label: 'Long Name 2', type: 'textarea', maxLength: 2000, section: 'More Info' },
      { name: 'itemDesc', label: 'Description', type: 'textarea', maxLength: 4000, section: 'More Info' },
      { name: 'itemArabic', label: 'Name (Arabic)', type: 'text', maxLength: 100, section: 'More Info' },
      { name: 'itemPurPrice', label: 'Purchase Price', type: 'number', section: 'More Info' },
      { name: 'itemVatPerc', label: 'VAT %', type: 'number', section: 'More Info' },
      { name: 'itemMinStk', label: 'Min Stock', type: 'number', section: 'More Info' },
      { name: 'itemMaxStk', label: 'Max Stock', type: 'number', section: 'More Info' },
      { name: 'itemRordLvl', label: 'Reorder Level', type: 'number', section: 'More Info' },
      { name: 'itemRordQty', label: 'Reorder Qty', type: 'number', section: 'More Info' },
      { name: 'itemLeadTime', label: 'Lead Time (days)', type: 'number', section: 'More Info' },
      { name: 'itemShelfMth', label: 'Shelf Life (months)', type: 'number', section: 'More Info' },
      { name: 'itemGrossWt', label: 'Gross Weight', type: 'number', section: 'More Info' },
      { name: 'itemNetWt', label: 'Net Weight', type: 'number', section: 'More Info' },
      { name: 'itemVol', label: 'Volume', type: 'number', section: 'More Info' },
      { name: 'itemExpiryYn', label: 'Has Expiry?', type: 'toggle', section: 'More Info' },
      { name: 'itemExpDate', label: 'Expiry Date', type: 'date', section: 'More Info' },
      { name: 'itemSnoYn', label: 'Serial No?', type: 'toggle', section: 'More Info' },
      { name: 'itemSupersededYn', label: 'Superseded?', type: 'toggle', section: 'More Info' },
    ],
    searchKeys: ['itemCode', 'itemName', 'itemShortName', 'itemBrand'],
    renderExtra: lazy(() => import('../../components/masters/ItemChildren')),
    extraOnCreate: true,
  },

  // ── Customer Group (OM_CUST_GROUP) ──
  customergroup: {
    key: 'customergroup',
    title: 'Customer Group',
    subtitle: 'Maintain customer groups (OM_CUST_GROUP), each under a group type.',
    icon: Contact,
    keyFields: ['cgCode'],
    displayField: 'cgName',
    columns: [
      { field: 'cgCode', label: 'Code' },
      { field: 'cgType', label: 'Type', secondary: true },
      { field: 'cgName', label: 'Name' },
      { field: 'cgShortName', label: 'Short Name', secondary: true },
      { field: 'cgFrzFlg', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'cgCode', label: 'Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. VIP', section: 'Group Info' },
      // CG_TYPE references OM_CUST_GROUP_TYPE — a dropdown from that master.
      {
        name: 'cgType', label: 'Group Type', type: 'select', required: true, section: 'Group Info',
        optionsFrom: { master: 'customergrouptype', value: 'cgtCode', label: 'cgtName' },
      },
      { name: 'cgName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Group name', section: 'Group Info' },
      { name: 'cgShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Group Info' },
      { name: 'cgGroupMatchAllow', label: 'Allow group match?', type: 'toggle', section: 'Options' },
      { name: 'cgGroupFocYn', label: 'Group FOC?', type: 'toggle', defaultValue: true, section: 'Options' },
      { name: 'cgFrzFlg', label: 'Freeze?', type: 'toggle', section: 'Options' },
    ],
    searchKeys: ['cgCode', 'cgName', 'cgShortName', 'cgType'],
  },

  // ── Division (FM_DIVISION) — composite key (company + code), with a Department child grid. ──
  division: {
    key: 'division',
    title: 'Division',
    subtitle: 'Maintain divisions (FM_DIVISION) and their departments, per company.',
    icon: Network,
    keyFields: ['compCode', 'divnCode'],
    displayField: 'divnName',
    columns: [
      { field: 'compCode', label: 'Company' },
      { field: 'divnCode', label: 'Code' },
      { field: 'divnName', label: 'Division' },
      { field: 'divnShortName', label: 'Short Name', secondary: true },
      { field: 'divnIncharge', label: 'In-charge', secondary: true },
      { field: 'frzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      // Key parts are set at create and locked afterwards — FM_DIVISION's primary
      // key is (DIVN_COMP_CODE, DIVN_CODE). Company is disabled always: it's
      // pre-filled from the app's active company (see emptyForm() in MasterPage)
      // and must not be changed inline — switch companies in the header instead.
      { name: 'divnCode', label: 'Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. D01', section: 'Division Info' },
      { name: 'divnName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Division name', section: 'Division Info' },
      { name: 'divnShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Division Info' },
      { name: 'divnHeader', label: 'Header', type: 'text', required: true, maxLength: 10, placeholder: 'Header', section: 'Division Info' },
      { name: 'divnIncharge', label: 'In-charge', type: 'text', maxLength: 15, placeholder: 'Person in charge', section: 'Division Info' },
      {
        name: 'compCode', label: 'Company', type: 'select', required: true, disabled: true, section: 'Division Info',
        optionsFrom: { master: 'company', value: 'compCode', label: 'compName' },
      },
      { name: 'frzFlag', label: 'Freeze?', type: 'toggle', section: 'Division Info' },
    ],
    searchKeys: ['compCode', 'divnCode', 'divnName', 'divnShortName'],
    renderExtra: lazy(() => import('../../components/masters/DivisionDepartments')),
    extraOnCreate: true,
  },

  // ── Expense (OM_EXPENSE) ──
  expense: {
    key: 'expense',
    title: 'Expense',
    subtitle: 'Maintain expense heads (OM_EXPENSE) and the accounts they post to.',
    icon: Banknote,
    keyFields: ['expCode'],
    displayField: 'expName',
    columns: [
      { field: 'expCode', label: 'Code' },
      { field: 'expName', label: 'Expense' },
      { field: 'expShortName', label: 'Short Name', secondary: true },
      { field: 'expMainAcntCode', label: 'Main A/C', secondary: true },
      { field: 'expSubAcntCode', label: 'Sub A/C', secondary: true },
      { field: 'expFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      // EXP_CODE/NAME/SHORT_NAME/ALLOC_BY/FRZ_FLAG are all NOT NULL. Oracle stores
      // '' as NULL, so each one has to be required or the insert fails with ORA-01400.
      { name: 'expCode', label: 'Expense Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. FRT', section: 'Expense Info' },
      { name: 'expName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'e.g. Freight Charges', section: 'Expense Info' },
      { name: 'expShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'e.g. Freight', section: 'Expense Info' },
      // OM_EXPENSE_C01 constrains this to W / V / R, so it has to be a fixed list —
      // a free-text box could produce a value the check constraint rejects.
      {
        name: 'expAllocBy', label: 'Allocate By', type: 'select', required: true, section: 'Expense Info',
        options: [
          { value: 'W', label: 'W' },
          { value: 'V', label: 'V' },
          { value: 'R', label: 'R' },
        ],
      },
      {
        name: 'expMainAcntCode', label: 'Main Account', type: 'select', section: 'Accounts',
        optionsFrom: { master: 'mainaccount', value: 'mainAcntCode', label: 'mainAcntName' },
      },
      // Sourced from FM_MAIN_SUB, not FM_SUB_ACCOUNT: OM_EXPENSE's foreign key is on
      // the main/sub PAIR, so only subs paired with the chosen main are selectable.
      {
        name: 'expSubAcntCode', label: 'Sub Account', type: 'select', section: 'Accounts',
        optionsFrom: {
          master: 'mainsub', value: 'msSubAcntCode', label: 'msSubAcntName',
          filterBy: { field: 'expMainAcntCode', on: 'msMainAcntCode' },
        },
      },
      { name: 'expFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Accounts' },
    ],
    searchKeys: ['expCode', 'expName', 'expShortName', 'expMainAcntCode'],
  },

  // ── Main account (FM_MAIN_ACCOUNT) ──
  mainaccount: {
    key: 'mainaccount',
    title: 'Main Account',
    subtitle: 'Maintain the GL control accounts (FM_MAIN_ACCOUNT).',
    icon: Landmark,
    keyFields: ['mainAcntCode'],
    displayField: 'mainAcntName',
    columns: [
      { field: 'mainAcntCode', label: 'Code' },
      { field: 'mainAcntName', label: 'Account' },
      { field: 'mainAcntShortName', label: 'Short Name', secondary: true },
      { field: 'mainAcntCatg', label: 'Category', secondary: true },
      { field: 'mainAcntType', label: 'Type', secondary: true },
      { field: 'mainFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'mainAcntCode', label: 'Account Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. 100100', section: 'Account Info' },
      { name: 'mainAcntName', label: 'Name', type: 'text', required: true, maxLength: 60, placeholder: 'Account name', section: 'Account Info' },
      { name: 'mainAcntShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Account Info' },
      // NOT NULL with database defaults — seeded so the user needn't know the codes.
      { name: 'mainAcntCatg', label: 'Category', type: 'text', required: true, maxLength: 2, upper: true, placeholder: 'e.g. CA', section: 'Classification' },
      { name: 'mainCtlAcntFlag', label: 'Control Account', type: 'text', required: true, maxLength: 1, upper: true, defaultValue: 'M', section: 'Classification' },
      { name: 'mainAcntType', label: 'Account Type', type: 'text', required: true, maxLength: 1, upper: true, defaultValue: 'E', section: 'Classification' },
      { name: 'mainBsLvlCode', label: 'BS Level Code', type: 'text', maxLength: 6, upper: true, section: 'Classification' },
      { name: 'mainIeLvlCode', label: 'IE Level Code', type: 'text', maxLength: 6, upper: true, section: 'Classification' },
      { name: 'mainTrnNo', label: 'TRN No.', type: 'text', maxLength: 100, section: 'Classification' },
      { name: 'mainOpenEntryFlag', label: 'Open entry?', type: 'toggle', defaultValue: true, section: 'Options' },
      { name: 'mainInterCompYn', label: 'Inter-company?', type: 'toggle', section: 'Options' },
      { name: 'mainFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Options' },
      { name: 'mainDesc', label: 'Description', type: 'textarea', maxLength: 2000, section: 'Options' },
    ],
    searchKeys: ['mainAcntCode', 'mainAcntName', 'mainAcntShortName'],
  },

  // ── Sub account (FM_SUB_ACCOUNT) ──
  subaccount: {
    key: 'subaccount',
    title: 'Sub Account',
    subtitle: 'Maintain the GL sub accounts (FM_SUB_ACCOUNT).',
    icon: Wallet,
    keyFields: ['subAcntCode'],
    displayField: 'subAcntName',
    columns: [
      { field: 'subAcntCode', label: 'Code' },
      { field: 'subAcntName', label: 'Account' },
      { field: 'subAcntShortName', label: 'Short Name', secondary: true },
      { field: 'subVatNo', label: 'VAT No.', secondary: true },
      { field: 'subFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'subAcntCode', label: 'Account Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. 200100', section: 'Account Info' },
      { name: 'subAcntName', label: 'Name', type: 'text', required: true, maxLength: 60, placeholder: 'Account name', section: 'Account Info' },
      { name: 'subAcntShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Account Info' },
      { name: 'subVatNo', label: 'VAT Number', type: 'text', maxLength: 100, section: 'Account Info' },
      { name: 'subInterCompYn', label: 'Inter-company?', type: 'toggle', section: 'Options' },
      { name: 'subFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Options' },
      { name: 'subDesc', label: 'Description', type: 'textarea', maxLength: 2000, section: 'Options' },
    ],
    searchKeys: ['subAcntCode', 'subAcntName', 'subAcntShortName'],
  },

  // ── Reason (OM_REASON) ──
  reason: {
    key: 'reason',
    title: 'Reason',
    subtitle: 'Maintain reason codes (OM_REASON) used across transactions.',
    icon: MessageSquare,
    keyFields: ['resCode'],
    displayField: 'resName',
    columns: [
      { field: 'resCode', label: 'Code' },
      { field: 'resName', label: 'Reason' },
      { field: 'resShortName', label: 'Short Name', secondary: true },
      { field: 'resFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'resCode', label: 'Reason Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. DMG', section: 'Reason Info' },
      { name: 'resName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'e.g. Damaged in transit', section: 'Reason Info' },
      { name: 'resShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'e.g. Damaged', section: 'Reason Info' },
      { name: 'resFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Reason Info' },
    ],
    searchKeys: ['resCode', 'resName', 'resShortName'],
  },

  // ── Terms (OM_TERM) ──
  term: {
    key: 'term',
    title: 'Terms',
    subtitle: 'Maintain payment terms (OM_TERM), due-date rules and instalments.',
    icon: FileText,
    keyFields: ['termCode'],
    displayField: 'termName',
    columns: [
      { field: 'termCode', label: 'Code' },
      { field: 'termShortName', label: 'Short Name' },
      { field: 'termName', label: 'Terms' },
      { field: 'termDays', label: 'Days', secondary: true },
      { field: 'termGraceDays', label: 'Grace', secondary: true },
      { field: 'termFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      // Every NOT NULL column is required — Oracle stores '' as NULL, so a blank
      // box would fail with ORA-01400 rather than saving an empty value.
      { name: 'termCode', label: 'Terms Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. N30', section: 'Terms Info' },
      { name: 'termShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'e.g. Net 30', section: 'Terms Info' },
      { name: 'termName', label: 'Description', type: 'textarea', required: true, maxLength: 2000, placeholder: 'Full terms wording', section: 'Terms Info' },
      { name: 'termDays', label: 'Days', type: 'number', section: 'Due Date' },
      { name: 'termGraceDays', label: 'Grace Days', type: 'number', required: true, section: 'Due Date' },
      { name: 'termDueCalcFrom', label: 'Due Calc From', type: 'text', required: true, maxLength: 1, upper: true, section: 'Due Date' },
      { name: 'termFixedDueDt', label: 'Fixed Due Date', type: 'date', section: 'Due Date' },
      { name: 'termLeadTime', label: 'Lead Time', type: 'number', required: true, section: 'Due Date' },
      { name: 'termPdcGraceDays', label: 'PDC Grace Days', type: 'number', required: true, section: 'Due Date' },
      { name: 'termLcMandatoryYn', label: 'LC mandatory?', type: 'toggle', section: 'Controls' },
      { name: 'termLpoMandatoryYn', label: 'LPO mandatory?', type: 'toggle', section: 'Controls' },
      { name: 'termCreditBalYn', label: 'Credit balance?', type: 'toggle', section: 'Controls' },
      { name: 'termFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Controls' },
      { name: 'termPaymentPerc1', label: 'Payment %', type: 'number', section: 'Instalment 1', required: true },
      { name: 'termCreditDays1', label: 'Credit Days', type: 'number', section: 'Instalment 1' },
      { name: 'termAddMonths1', label: 'Add Months', type: 'number', section: 'Instalment 1' },
      { name: 'termCalFiscal1', label: 'Cal / Fiscal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 1' },
      { name: 'termCbPdcNormal1', label: 'CB / PDC / Normal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 1', required: true },
      { name: 'termPaymentPerc2', label: 'Payment %', type: 'number', section: 'Instalment 2' },
      { name: 'termCreditDays2', label: 'Credit Days', type: 'number', section: 'Instalment 2' },
      { name: 'termAddMonths2', label: 'Add Months', type: 'number', section: 'Instalment 2' },
      { name: 'termCalFiscal2', label: 'Cal / Fiscal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 2' },
      { name: 'termCbPdcNormal2', label: 'CB / PDC / Normal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 2' },
      { name: 'termPaymentPerc3', label: 'Payment %', type: 'number', section: 'Instalment 3' },
      { name: 'termCreditDays3', label: 'Credit Days', type: 'number', section: 'Instalment 3' },
      { name: 'termAddMonths3', label: 'Add Months', type: 'number', section: 'Instalment 3' },
      { name: 'termCalFiscal3', label: 'Cal / Fiscal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 3' },
      { name: 'termCbPdcNormal3', label: 'CB / PDC / Normal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 3' },
      { name: 'termPaymentPerc4', label: 'Payment %', type: 'number', section: 'Instalment 4' },
      { name: 'termCreditDays4', label: 'Credit Days', type: 'number', section: 'Instalment 4' },
      { name: 'termAddMonths4', label: 'Add Months', type: 'number', section: 'Instalment 4' },
      { name: 'termCalFiscal4', label: 'Cal / Fiscal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 4' },
      { name: 'termCbPdcNormal4', label: 'CB / PDC / Normal', type: 'text', maxLength: 1, upper: true, section: 'Instalment 4' },
      { name: 'termBlShortName', label: 'Short Name (2nd language)', type: 'text', maxLength: 15, section: 'Bilingual' },
      { name: 'termBlName', label: 'Description (2nd language)', type: 'textarea', maxLength: 2000, section: 'Bilingual' },
    ],
    searchKeys: ['termCode', 'termName', 'termShortName'],
  },

  // ── Salesman (OM_SALESMAN) ──
  salesman: {
    key: 'salesman',
    title: 'Salesman',
    subtitle: 'Maintain salesmen (OM_SALESMAN), their supervisors and device access.',
    icon: Contact,
    keyFields: ['smCode'],
    displayField: 'smName',
    columns: [
      { field: 'smCode', label: 'Code' },
      { field: 'smName', label: 'Salesman' },
      { field: 'smShortName', label: 'Short Name', secondary: true },
      { field: 'smSupervisorCode', label: 'Supervisor', secondary: true },
      { field: 'smEmpCode', label: 'Employee', secondary: true },
      { field: 'smFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'smCode', label: 'Salesman Code', type: 'text', required: true, maxLength: 5, upper: true, placeholder: 'e.g. S01', section: 'Salesman Info' },
      { name: 'smName', label: 'Name', type: 'text', required: true, maxLength: 30, placeholder: 'Full name', section: 'Salesman Info' },
      { name: 'smShortName', label: 'Short Name', type: 'text', required: true, maxLength: 15, placeholder: 'Short name', section: 'Salesman Info' },
      { name: 'smDesc', label: 'Description', type: 'text', maxLength: 30, placeholder: 'Description', section: 'Salesman Info' },
      // A supervisor is itself a salesman, so the list comes from this same master.
      {
        name: 'smSupervisorCode', label: 'Supervisor', type: 'select', section: 'Reporting',
        optionsFrom: { master: 'salesman', value: 'smCode', label: 'smName' },
      },
      { name: 'smEmpCode', label: 'Employee Code', type: 'text', maxLength: 5, upper: true, placeholder: 'HR employee code', section: 'Reporting' },
      { name: 'smDeviceId', label: 'Device ID', type: 'text', maxLength: 100, placeholder: 'Handheld / POS device', section: 'Device Access' },
      { name: 'smAuthPin', label: 'Auth PIN', type: 'text', maxLength: 10, placeholder: 'Device PIN', section: 'Device Access' },
      { name: 'smFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Device Access' },
      { name: 'smFrzFlagDt', label: 'Frozen On', type: 'date', section: 'Device Access' },
    ],
    searchKeys: ['smCode', 'smName', 'smShortName', 'smEmpCode'],
    renderExtra: lazy(() => import('../../components/masters/SalesmanScope')),
    extraOnCreate: true,
  },
  // -- Customer (OM_CUSTOMER) - sections mirror the legacy tabs. --
  customer: {
    key: 'customer',
    title: 'Customer',
    subtitle: 'Maintain customers (OM_CUSTOMER), their addresses, visit days and credit.',
    icon: Contact,
    keyFields: ['custCode'],
    displayField: 'custName',
    columns: [
      { field: 'custCode', label: 'Code' },
      { field: 'custName', label: 'Customer' },
      { field: 'custShortName', label: 'Short Name', secondary: true },
      { field: 'custPhone', label: 'Phone', secondary: true },
      { field: 'custVatNo', label: 'VAT No.', secondary: true },
      { field: 'custFrzFlag', label: 'Status', kind: 'flag' },
    ],
    fields: [
      { name: 'custCode', label: 'Code', type: 'text', required: true, maxLength: 6, upper: true, placeholder: 'e.g. CC0033', section: 'Customer Info' },
      { name: 'custName', label: 'Name', type: 'text', required: true, maxLength: 60, placeholder: 'Customer name', section: 'Customer Info' },
      { name: 'custShortName', label: 'Short Name', type: 'text', maxLength: 15, placeholder: 'Short name', section: 'Customer Info' },
      // Long Name sits alongside Name / Short Name — keeps every "name" field together.
      { name: 'custLongName', label: 'Long Name', type: 'text', maxLength: 2000, placeholder: 'Full legal name', section: 'Customer Info' },
      { name: 'custParentName', label: 'Parent Name', type: 'text', maxLength: 30, placeholder: 'Parent customer', section: 'Customer Info' },
      { name: 'custType', label: 'Type', type: 'select', section: 'Customer Info', optionsFrom: { master: 'customergrouptype', value: 'cgtCode', label: 'cgtName' } },
      { name: 'custCgCode', label: 'Group', type: 'select', section: 'Customer Info', optionsFrom: { master: 'customergroup', value: 'cgCode', label: 'cgName' } },
      { name: 'custCsCode', label: 'Customer Class', type: 'text', maxLength: 5, upper: true, section: 'Customer Info' },
      { name: 'custDesc', label: 'Description', type: 'text', maxLength: 50, section: 'Customer Info' },
      { name: 'custMainAcntCode', label: 'Main Account', type: 'select', required: true, defaultValue: '110503', section: 'More Info', optionsFrom: { master: 'mainaccount', value: 'mainAcntCode', label: 'mainAcntName' } },
      { name: 'custSubAcntCode', label: 'Sub Account', type: 'text', maxLength: 10, upper: true, mirrorFrom: 'custCode', placeholder: 'Defaults to the customer code', section: 'More Info' },
      { name: 'custSmCode', label: 'Salesman', type: 'select', section: 'More Info', optionsFrom: { master: 'salesman', value: 'smCode', label: 'smName' } },
      { name: 'custContact', label: 'Contact', type: 'text', maxLength: 15, section: 'More Info' },
      { name: 'custPhone', label: 'Phone', type: 'text', maxLength: 15, section: 'More Info' },
      { name: 'custTelexFax', label: 'Fax', type: 'text', maxLength: 15, section: 'More Info' },
      { name: 'custEmailid', label: 'Email', type: 'text', maxLength: 150, section: 'More Info' },
      { name: 'custWebsite', label: 'Website', type: 'text', maxLength: 30, section: 'More Info' },
      { name: 'custVatNo', label: 'Tax Registration No.', type: 'text', maxLength: 100, section: 'More Info' },
      { name: 'custTradeLicenceNo', label: 'Trade Licence No.', type: 'text', maxLength: 20, section: 'More Info' },
      { name: 'custTradeLicenseExpDt', label: 'Licence Expiry', type: 'date', section: 'More Info' },
      { name: 'custBday', label: 'Birthday', type: 'date', section: 'More Info' },
      { name: 'custInvAdd1', label: 'Invoice Address', type: 'text', maxLength: 50, placeholder: 'Line 1', section: 'Invoice Address' },
      { name: 'custInvAdd2', label: '', type: 'text', maxLength: 30, placeholder: 'Line 2', section: 'Invoice Address' },
      { name: 'custInvAdd3', label: '', type: 'text', maxLength: 30, placeholder: 'Line 3', section: 'Invoice Address' },
      { name: 'custCouCode', label: 'Country', type: 'select', required: true, section: 'Invoice Address', optionsFrom: { master: 'country', value: 'couCode', label: 'couName' } },
      { name: 'custCitCode', label: 'City', type: 'select', required: true, section: 'Invoice Address', optionsFrom: { master: 'city', value: 'citCode', label: 'citName', filterBy: { field: 'custCouCode', on: 'citCouCode' } } },
      { name: 'custAreCode', label: 'Area', type: 'select', required: true, section: 'Invoice Address', optionsFrom: { master: 'area', value: 'areCode', label: 'areName', filterBy: [{ field: 'custCouCode', on: 'areCouCode' }, { field: 'custCitCode', on: 'areCitCode' }] } },
      { name: 'custDelAdd1', label: 'Delivery Address', type: 'text', maxLength: 50, placeholder: 'Line 1', section: 'Delivery Address' },
      { name: 'custDelAdd2', label: '', type: 'text', maxLength: 30, placeholder: 'Line 2', section: 'Delivery Address' },
      { name: 'custDelAdd3', label: '', type: 'text', maxLength: 30, placeholder: 'Line 3', section: 'Delivery Address' },
      { name: 'custDelCouCode', label: 'Country', type: 'select', required: true, section: 'Delivery Address', optionsFrom: { master: 'country', value: 'couCode', label: 'couName' } },
      { name: 'custDelCitCode', label: 'City', type: 'select', required: true, section: 'Delivery Address', optionsFrom: { master: 'city', value: 'citCode', label: 'citName', filterBy: { field: 'custDelCouCode', on: 'citCouCode' } } },
      { name: 'custDelAreCode', label: 'Area', type: 'select', required: true, section: 'Delivery Address', optionsFrom: { master: 'area', value: 'areCode', label: 'areName', filterBy: [{ field: 'custDelCouCode', on: 'areCouCode' }, { field: 'custDelCitCode', on: 'areCitCode' }] } },
      { name: 'custBldgName', label: 'Building', type: 'text', maxLength: 2000, section: 'Delivery Address' },
      { name: 'custFlatNo', label: 'Flat No.', type: 'text', maxLength: 15, section: 'Delivery Address' },
      { name: 'custRouteCode', label: 'Route', type: 'text', maxLength: 15, upper: true, section: 'Visit On' },
      { name: 'custSatYn', label: 'Saturday', type: 'toggle', section: 'Visit On' },
      { name: 'custSunYn', label: 'Sunday', type: 'toggle', section: 'Visit On' },
      { name: 'custMonYn', label: 'Monday', type: 'toggle', section: 'Visit On' },
      { name: 'custTueYn', label: 'Tuesday', type: 'toggle', section: 'Visit On' },
      { name: 'custWedYn', label: 'Wednesday', type: 'toggle', section: 'Visit On' },
      { name: 'custThuYn', label: 'Thursday', type: 'toggle', section: 'Visit On' },
      { name: 'custFriYn', label: 'Friday', type: 'toggle', section: 'Visit On' },
      { name: 'custExpMth', label: 'Expiry Months', type: 'number', section: 'Options' },
      { name: 'custCheckReqYn', label: 'Cheque required?', type: 'toggle', section: 'Options' },
      { name: 'custCreditControlYn', label: 'Credit control?', type: 'toggle', section: 'Options' },
      { name: 'custRegularYn', label: 'Regular customer?', type: 'toggle', section: 'Options' },
      { name: 'custRemarks', label: 'Remarks', type: 'textarea', maxLength: 500, section: 'Options' },
      { name: 'custFrzFlag', label: 'Freeze?', type: 'toggle', section: 'Options' },
    ],
    searchKeys: ['custCode', 'custName', 'custShortName', 'custPhone', 'custVatNo'],
    renderExtra: lazy(() => import('../../components/masters/CustomerCompanies')),
    extraOnCreate: true,
  },
};

export const getMasterConfig = (key: string): MasterConfig | undefined => MASTERS[key];
