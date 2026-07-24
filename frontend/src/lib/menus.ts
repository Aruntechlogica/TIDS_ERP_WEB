// API helpers for the Menu Management module.
import { API_BASE, getToken } from './auth';

export interface MenuNode {
  id: string;
  name: string;
  parentId: string | null;
  level: number;
  /** 'M' = container menu (can hold sub-menus), 'C' = form/screen. */
  actionType: string | null;
}
export interface MenuGroup { id: string; name: string; count: number }

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getToken()}`,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    // Surface the server's validation message (e.g. "Menu 'X' already exists.").
    const body = await res.text().catch(() => '');
    throw new Error(body || `${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchMenuTree = () => api<MenuNode[]>('/api/menus/tree');
export const fetchMenuGroups = () => api<MenuGroup[]>('/api/menus/groups');
export const fetchGroupMenus = (groupId: string) => api<string[]>(`/api/menus/groups/${encodeURIComponent(groupId)}/menus`);

// ── Company-scoped grants (ADM_GROUP_MENU_COMP) ──
// This is the table the runtime menu loader reads, so a menu only appears for a
// user once it is granted to their group IN their active company.
export interface CompanyOption { code: string; name: string }

export const fetchMenuCompanies = () => api<CompanyOption[]>('/api/menus/companies');

/**
 * Sentinel for "every company". Reading with it shows only menus granted in ALL
 * companies; saving applies the selection to each of them. Not a possible
 * COMP_CODE — that column is VARCHAR2(3).
 */
export const ALL_COMPANIES = '__ALL__';

// The other axis: which companies ONE menu is granted in, for a group.
export const fetchMenuCompanyGrants = (groupId: string, menuId: string) =>
  api<string[]>(`/api/menus/groups/${encodeURIComponent(groupId)}/menus/${encodeURIComponent(menuId)}/companies`);

export const saveMenuCompanyGrants = (groupId: string, menuId: string, compCodes: string[]) =>
  api<{ message: string; count: number }>(
    `/api/menus/groups/${encodeURIComponent(groupId)}/menus/${encodeURIComponent(menuId)}/companies`,
    { method: 'PUT', body: JSON.stringify({ compCodes }) },
  );

export const fetchGroupCompanyMenus = (groupId: string, compCode: string) =>
  api<string[]>(`/api/menus/groups/${encodeURIComponent(groupId)}/companies/${encodeURIComponent(compCode)}/menus`);

export const saveGroupCompanyMenus = (groupId: string, compCode: string, menuIds: string[]) =>
  api<{ message: string; count: number }>(
    `/api/menus/groups/${encodeURIComponent(groupId)}/companies/${encodeURIComponent(compCode)}/menus`,
    { method: 'POST', body: JSON.stringify({ menuIds }) },
  );
export const saveGroupMenus = (groupId: string, menuIds: string[]) =>
  api<{ message: string; count: number }>(`/api/menus/groups/${encodeURIComponent(groupId)}/menus`, {
    method: 'POST',
    body: JSON.stringify({ menuIds }),
  });

// ── Menu Entry (General tab) — mirrors the legacy desktop ERPMenu screen ──
// Action types (from frmMain.vb): M = Menu (container), C = Form/command,
// R = Report, N = None. 'R' and 'N' are excluded from the navigation tree.
export const ACTION_TYPES = [
  { value: 'M', label: 'Menu', hint: 'Container / parent node' },
  { value: 'C', label: 'Form', hint: 'Opens a screen' },
  { value: 'R', label: 'Report', hint: 'Hidden from the tree' },
  { value: 'N', label: 'None', hint: 'Hidden from the tree' },
] as const;

export interface MenuEntry {
  isRoot: boolean;
  menuId: string;
  menuScrName: string;
  menuActionType: string | null;
  menuAction: string | null;
  menuParentId: string | null;
  menuRemarks: string | null;
  menuDispSeqNo: number | null;
  menuHelpText1: string | null;
  menuHelpText2: string | null;
  menuWebAction: string | null;
  menuWebAcess: string | null;
  /** Form menus only. 'F' = Finance, 'O' = Operation, null = not linked. */
  menuTxnModule: string | null;
  menuTxnType: string | null;
  menuTxnCode: string | null;
}

// ── Transaction linkage (shown only for Action Type = 'C' / Form) ──
// Operation reads OM_TXN_TYPE → OM_TXN; Finance reads FM_TRANS_TYPE →
// FM_TRANSACTION. The code list depends on the selected type, so it is
// re-fetched whenever the module or type changes.
export const TXN_MODULES = [
  { value: 'O', label: 'Operation' },
  { value: 'F', label: 'Finance' },
] as const;

export interface TxnLookup { code: string; name: string }

export const fetchTxnTypes = (module: string) =>
  api<TxnLookup[]>(`/api/menus/txn-types/${encodeURIComponent(module)}`);

export const fetchTxnCodes = (module: string, txnType: string) =>
  api<TxnLookup[]>(`/api/menus/txn-codes/${encodeURIComponent(module)}/${encodeURIComponent(txnType)}`);

export const fetchMenuEntry = (menuId: string) =>
  api<MenuEntry>(`/api/menus/${encodeURIComponent(menuId)}`);

export const createMenu = (entry: MenuEntry) =>
  api<MenuEntry>('/api/menus', { method: 'POST', body: JSON.stringify(entry) });

export const updateMenu = (menuId: string, entry: MenuEntry) =>
  api<MenuEntry>(`/api/menus/${encodeURIComponent(menuId)}`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  });

// ── Per-menu operation permissions (ADM_GROUP_MENU GM_ALLOW_* flags) ──
export interface MenuPermission {
  menuId: string;
  insert: boolean;
  update: boolean;
  delete: boolean;
  view: boolean;
  print: boolean;
  mail: boolean;
  export: boolean;
}

export const fetchGroupPermissions = (groupId: string) =>
  api<MenuPermission[]>(`/api/menus/groups/${encodeURIComponent(groupId)}/permissions`);

export const saveMenuPermissions = (groupId: string, menuId: string, perm: MenuPermission) =>
  api<{ message: string }>(
    `/api/menus/groups/${encodeURIComponent(groupId)}/menus/${encodeURIComponent(menuId)}/permissions`,
    { method: 'PUT', body: JSON.stringify(perm) },
  );
