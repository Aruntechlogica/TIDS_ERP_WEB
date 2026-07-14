// API helpers for the Menu Management module.
import { API_BASE, getToken } from './auth';

export interface MenuNode { id: string; name: string; parentId: string | null; level: number }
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
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchMenuTree = () => api<MenuNode[]>('/api/menus/tree');
export const fetchMenuGroups = () => api<MenuGroup[]>('/api/menus/groups');
export const fetchGroupMenus = (groupId: string) => api<string[]>(`/api/menus/groups/${encodeURIComponent(groupId)}/menus`);
export const saveGroupMenus = (groupId: string, menuIds: string[]) =>
  api<{ message: string; count: number }>(`/api/menus/groups/${encodeURIComponent(groupId)}/menus`, {
    method: 'POST',
    body: JSON.stringify({ menuIds }),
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
