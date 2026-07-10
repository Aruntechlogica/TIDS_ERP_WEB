// API helpers for the SuperAdmin Administration page.
// Workflow: pick a Company → pick a User in that company → edit that user's
// group menu permissions for the company (stored in ADM_GROUP_MENU_COMP).
import { API_BASE, getToken } from './auth';

export interface Company { id: string; name: string; clientId: string | null }
export interface AdminUser { id: string; name: string; groupId: string }
export interface Menu { id: string; name: string; parentId: string | null }

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchCompanies = () => api<Company[]>('/api/admin/companies');

export const fetchUsersByCompany = (compCode: string) =>
  api<AdminUser[]>(`/api/admin/companies/${encodeURIComponent(compCode)}/users`);

export const fetchAllMenus = () => api<Menu[]>('/api/admin/menus');

export const fetchPermissions = (compCode: string, userId: string) =>
  api<{ groupId: string; menuIds: string[] }>(
    `/api/admin/permissions?compCode=${encodeURIComponent(compCode)}&userId=${encodeURIComponent(userId)}`,
  );

export const savePermissions = (compCode: string, userId: string, menuIds: string[]) =>
  api<{ message: string; count: number }>('/api/admin/permissions', {
    method: 'POST',
    body: JSON.stringify({ compCode, userId, menuIds }),
  });
