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
export const findMenus = (q: string) => api<{ MENU_ID: string; MENU_SCR_NAME: string; MS_SCR_ID: string | null }[]>(`/api/ui/designer/menus?q=${enc(q)}`);

// ── Screen Builder templates (db/ui/23_UI_TEMPLATE.sql) ──

export interface TemplateSlot { id: string; label: string; hint: string | null; role: 'MAIN' | 'LINE' }
export interface Template {
  id: string; layout: 'MASTER' | 'TRANSACTION' | 'GRID'; name: string; nameAr: string | null; description: string | null;
  icon: string | null; version: number; builtIn: boolean; slots: TemplateSlot[];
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

export interface TableInfo { table: string; rows: number | null; pk: string[]; columns: { name: string; dataType: string; charLength: number | null; nullable: boolean }[] }
export const tableColumns = (table: string) => api<TableInfo>(`/api/ui/designer/tables/${enc(table)}/columns`);
