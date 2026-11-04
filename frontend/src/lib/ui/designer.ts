// API client for the Screen Designer (SuperAdmin). Draft rows travel as plain records keyed
// by their Oracle column names (FLD_LABEL_EN, …) — the designer edits the UI_* tables
// directly, and their constraints are the validation. Nothing is live until published.
import { api } from '../master';

export type Row = Record<string, unknown>;
const enc = encodeURIComponent;

export interface ScreenSummary { id: string; kind: string; title: string; frozen: boolean; activeVersion: number | null; publishedAt: string | null }

export interface Draft {
  screen: Row;
  sources: Row[];
  sections: Row[];
  fields: Row[];
  actions: Row[];
  overrides: Row[];
  menus: Row[];
  lookups: Row[];
  columns: { TABLE_NAME: string; COLUMN_NAME: string; DATA_TYPE: string; CHAR_LENGTH: number | null; NULLABLE: string }[];
  published: { PUB_VERSION: number; PUB_NOTE: string | null; PUB_CR_UID: string | null; PUB_AT: string } | null;
}

export interface CompileResult { status: string; errors?: string[]; warnings?: string[]; screen?: unknown; clientBytes?: number }
export interface PublishResult { status: string; version: number | null; errors: string[]; warnings: string[] }
export interface Version { version: number; hash: string; active: boolean; note: string | null; createdBy: string | null; createdAt: string; updatedBy: string | null; updatedAt: string | null; bytes: number }

/** Key columns per editable table (UI_OVERRIDE's comes from its sequence on insert). */
export const KEYS: Record<string, string[]> = {
  UI_SCREEN: ['SCR_ID'],
  UI_SECTION: ['SEC_SCR_ID', 'SEC_ID'],
  UI_FIELD: ['FLD_SCR_ID', 'FLD_SRC', 'FLD_ID'],
  UI_OVERRIDE: ['OVR_SYS_ID'],
  UI_MENU_SCREEN: ['MS_MENU_ID'],
  UI_LOOKUP: ['LKP_ID'],
  UI_SOURCE: ['SRC_SCR_ID', 'SRC_ID'],
  UI_ACTION: ['ACT_SCR_ID', 'ACT_ID'],
};

export const listScreens = () => api<ScreenSummary[]>('/api/ui/admin/screens');
export const getDraft = (id: string) => api<Draft>(`/api/ui/designer/screens/${enc(id)}`);
export const saveRow = (table: string, values: Row) =>
  api<{ rows: number }>(`/api/ui/designer/rows/${table}`, { method: 'POST', body: JSON.stringify({ values }) });
export const deleteRow = (table: string, key: Row) =>
  api<{ rows: number }>(`/api/ui/designer/rows/${table}?${new URLSearchParams(Object.entries(key).map(([k, v]) => [k, String(v)])).toString()}`, { method: 'DELETE' });

/** Compile the draft without publishing — errors block publish, warnings don't. */
export async function validate(id: string): Promise<CompileResult> {
  try { return await api<CompileResult>(`/api/ui/admin/screens/${enc(id)}/preview`, { method: 'POST' }); }
  catch (e) {
    // 422 carries the compile result as JSON in the message.
    try { return JSON.parse((e as Error).message) as CompileResult; } catch { throw e; }
  }
}

export async function publish(id: string, note: string): Promise<PublishResult> {
  try { return await api<PublishResult>(`/api/ui/admin/screens/${enc(id)}/publish`, { method: 'POST', body: JSON.stringify({ note }) }); }
  catch (e) {
    try { return JSON.parse((e as Error).message) as PublishResult; } catch { throw e; }
  }
}

export const history = (id: string) => api<Version[]>(`/api/ui/admin/screens/${enc(id)}/history`);
export const rollback = (id: string, version: number) =>
  api<PublishResult>(`/api/ui/admin/screens/${enc(id)}/rollback/${version}`, { method: 'POST' });

export const findTables = (q: string) => api<{ NAME: string; KIND: string }[]>(`/api/ui/designer/tables?q=${enc(q)}`);

/** What POST /api/ui/designer/masters/from-table did with one table. */
export interface MasterFromTableResult {
  status: 'published' | 'created' | 'exists' | 'failed';
  table: string;
  screenId: string | null;
  message: string;
  errors?: string[] | null;
  warnings?: string[] | null;
  version?: number | null;
  menusLinked?: string[] | null;
  menusSkipped?: string[] | null;
  lookupsCreated?: number;
}
/** One master screen from one table: the Master template, lookups for its foreign keys, menu links, optionally Publish. */
export const masterFromTable = (req: { table: string; screenId?: string; title?: string; menus?: string[]; publish: boolean; note?: string }) =>
  api<MasterFromTableResult>('/api/ui/designer/masters/from-table', { method: 'POST', body: JSON.stringify(req) });
export const findMenus = (q: string) => api<{ MENU_ID: string; MENU_SCR_NAME: string; MS_SCR_ID: string | null }[]>(`/api/ui/designer/menus?q=${enc(q)}`);

// ── Screen Builder templates (db/ui/23_UI_TEMPLATE.sql) ──

export interface TemplateSlot { id: string; label: string; hint: string | null; role: 'MAIN' | 'LINE' }
export interface Template {
  id: string; layout: 'MASTER' | 'TRANSACTION' | 'GRID' | 'PANEL'; name: string; nameAr: string | null; description: string | null;
  icon: string | null; version: number; builtIn: boolean; slots: TemplateSlot[];
  /** PANEL only (db/ui/28): the block this template adds to a screen that already exists. */
  panel: PanelBody | null;
}

/** One row of a PANEL template's block: which grid column it totals, and the header column that stores it. */
export interface PanelRow {
  key: string; label: string; labelAr?: string | null;
  /** Patterns on the grid column's field id and column name: what this row totals, and what it never is. */
  grid?: string | null; gridNot?: string | null;
  /** A pattern on the header table's unused columns: where the total is stored. */
  column?: string | null; columnNot?: string | null;
  /** The order in which rows claim a grid column, so a vague pattern asks after the specific ones. */
  pick?: number | null;
}
export interface PanelBody {
  section: { id: string; title: string; titleAr?: string | null; seq?: number };
  rows: PanelRow[];
}

/** What the wizard sends: the template, the tables, and every choice the admin changed. */
export interface TemplateRequest {
  templateId: string;
  tables: Record<string, string>;
  targetScreen?: string | null;
  slotId?: string | null;
  map?: Record<string, string>;                                         // "slot.role" → column ('' = leave out)
  extras?: Record<string, { mode: ExtraMode; value?: string | null }>;  // "slot.COLUMN"
  links?: Record<string, string>;                                       // slot → "LINE_COL=PARENT_COL"
  screenId?: string; title?: string; menuId?: string | null; txnCode?: string | null;
}
export type ExtraMode = 'show' | 'skip' | 'fixed';

export interface PlanSlot {
  id: string; label: string; hint: string | null; role: 'MAIN' | 'LINE'; table: string | null; keyGen: string; pk: string[];
  compCol: string | null; link: string | null; linkCandidates: string[] | null; parentPk: string[] | null; columns: string[];
}
export interface PlanField {
  slot: string; role: string | null; id: string; column: string | null; label: string; widget: string; section: string | null;
  origin: 'role' | 'key' | 'link'; required: boolean; readOnly: string; hidden: boolean; calculated: boolean; lookup: string | null;
  active: boolean; note: string | null; matchable: boolean;
}
export interface PlanExtra { slot: string; column: string; label: string; widget: string; mode: ExtraMode; value: string | null; mustHave: boolean; dataType: string }
export interface Plan {
  template: { templateId: string; layout: string; templateName: string; templateVersion: number };
  slots: PlanSlot[]; fields: PlanField[]; extras: PlanExtra[];
  sections: { id: string; kind: string; title: string | null; parent: string | null; grid: string | null }[];
  errors: string[]; warnings: string[]; suggestedId: string | null; suggestedTitle: string | null; needsTxnCode: boolean;
}

export const listTemplates = () => api<Template[]>('/api/ui/designer/templates');
export const planTemplate = (req: TemplateRequest) =>
  api<Plan>('/api/ui/designer/templates/plan', { method: 'POST', body: JSON.stringify(req) });
export const createFromTemplate = (req: TemplateRequest) =>
  api<{ screenId: string }>('/api/ui/designer/templates/create', { method: 'POST', body: JSON.stringify(req) });

export interface TableInfo {
  table: string; rows: number | null; pk: string[]; columns: { name: string; dataType: string; charLength: number | null; nullable: boolean }[];
  /** Whole foreign keys: a composite one (CUST_ARE_CODE, CUST_CIT_CODE, CUST_COU_CODE → OM_AREA) is what wires dependent lists. */
  fks?: { columns: string[]; refTable: string; refColumns: string[] }[];
}
export const tableColumns = (table: string) => api<TableInfo>(`/api/ui/designer/tables/${enc(table)}/columns`);

// ── Lookups: try a list before saving it, and see which screens use it ──

export interface LookupTry {
  rows?: { value: string; label: string; labelAr?: string | null; extras?: string[] | null }[];
  /** The list's params → the column each narrows. */
  params?: Record<string, string>;
  errors?: string[]; warnings?: string[]; message?: string;
}
/** Compile one UI_LOOKUP row (saved or not) with the Publish checks and run it — 25 rows, read-only. */
export async function tryLookup(body: { row: Row; params?: Record<string, string>; q?: string; value?: string; menu?: Record<string, string> }): Promise<LookupTry> {
  try { return await api<LookupTry>('/api/ui/designer/lookups/test', { method: 'POST', body: JSON.stringify(body) }); }
  catch (e) {
    // 422 / 400 carry their result as JSON in the message.
    try { return JSON.parse((e as Error).message) as LookupTry; } catch { return { errors: [(e as Error).message] }; }
  }
}
export interface LookupUse { SCR_ID: string; SCR_TITLE: string; SRC: string; FLD_ID: string; FLD_LABEL: string | null; HOW: 'list' | 'pull'; LIVE_VERSION: number | null }
export const lookupUsage = (id: string) => api<LookupUse[]>(`/api/ui/designer/lookups/${enc(id)}/usage`);

// ── Templates made from screens, versions, review (Screen Builder Phase 4) ──

export interface ManagedTemplate {
  TPL_ID: string; TPL_LAYOUT: string; TPL_NAME_EN: string; TPL_DESC_EN: string | null; TPL_ICON: string | null; TPL_VERSION: number;
  TPL_SYSTEM: 'Y' | 'N'; TPL_FRZ_FLAG: 'Y' | 'N'; TPL_FROM_SCR_ID: string | null; TPL_AT: string; TPL_BY: string | null; USED: number; BEHIND: number;
}
export interface TemplateVersion { TV_VERSION: number; TV_NOTE: string | null; TV_CR_UID: string | null; TV_CR_DT: string; BYTES?: number }
export interface BehindScreen { SCR_ID: string; SCR_TEMPLATE_ID: string; SCR_TEMPLATE_VER: number | null; TPL_VERSION: number; TPL_NAME_EN: string }
export interface ReviewChange { id: string; kind: 'add' | 'change' | 'remove'; what: 'field' | 'section' | 'behaviours' | 'action'; label: string; slot: string; props: string[]; applicable: boolean; note: string | null }
export interface TemplateReview {
  templateId: string; templateName: string; screenVersion: number; templateVersion: number; upToDate: boolean; baselineMissing: boolean;
  versions: TemplateVersion[]; changes: ReviewChange[];
}

export const saveAsTemplate = (body: { screenId: string; templateId?: string | null; name?: string; description?: string; note?: string }) =>
  api<{ templateId: string; version: number }>('/api/ui/designer/templates/from-screen', { method: 'POST', body: JSON.stringify(body) });
export const manageTemplates = () => api<ManagedTemplate[]>('/api/ui/designer/templates/manage');
export const templateVersions = (id: string) => api<TemplateVersion[]>(`/api/ui/designer/templates/${enc(id)}/versions`);
export const rollbackTemplate = (id: string, version: number) =>
  api<{ version: number }>(`/api/ui/designer/templates/${enc(id)}/rollback/${version}`, { method: 'POST' });
export const templateMeta = (id: string, body: { name?: string; description?: string; hidden?: boolean }) =>
  api<{ rows: number }>(`/api/ui/designer/templates/${enc(id)}/meta`, { method: 'POST', body: JSON.stringify(body) });
export const deleteTemplate = (id: string) => api<{ rows: number }>(`/api/ui/designer/templates/${enc(id)}`, { method: 'DELETE' });
export const screensBehind = () => api<BehindScreen[]>('/api/ui/designer/templates/behind');
export const templateReview = (screenId: string) => api<TemplateReview>(`/api/ui/designer/screens/${enc(screenId)}/template-review`);
export const applyTemplateReview = (screenId: string, apply: string[]) =>
  api<{ applied: number; skipped: string[]; version: number }>(`/api/ui/designer/screens/${enc(screenId)}/template-review`, { method: 'POST', body: JSON.stringify({ apply }) });

// ── Buttons on a screen (Actions tab, Phase 7) ──

export interface ProcedureArg { NAME: string; DATATYPE: string; INOUT: string; POSITION: number }
export const findProcedures = (q: string) => api<{ NAME: string; KIND: string }[]>(`/api/ui/designer/procedures?q=${enc(q)}`);
export const procedureArguments = (name: string) =>
  api<{ name: string; arguments: ProcedureArg[] }>(`/api/ui/designer/procedures/${enc(name)}/arguments`);
