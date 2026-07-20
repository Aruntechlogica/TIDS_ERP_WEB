// API helpers for the User Management module.
import { API_BASE, getToken } from './auth';

export interface Group { id: string; name: string }
export interface UserRow {
  userId: string; userDesc: string; emailId: string | null;
  groupId: string; frozen: boolean; isSuperAdmin: boolean;
}
export interface CompanyOpt { code: string; name: string }
export interface Division { compCode: string; divnCode: string }
export interface UserDetail {
  userId: string; userDesc: string; groupId: string;
  emailId: string | null; telNo: string | null; telExtn: string | null; faxNo: string | null;
  empCode: string | null; sessions: number | null; rptSessions: number | null;
  frozen: boolean; forceChangePwd: boolean; allowChangePwd: boolean; isSuperAdmin: boolean;
  companies: string[]; divisions: Division[]; locations: string[];
}
export interface SaveUser {
  userId: string; userDesc: string; groupId: string;
  password?: string; emailId?: string; telNo?: string; telExtn?: string; faxNo?: string; empCode?: string;
  sessions?: number; rptSessions?: number;
  frozen: boolean; forceChangePwd: boolean; allowChangePwd: boolean; isSuperAdmin: boolean;
  companies: string[]; divisions: Division[]; locations: string[];
}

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
    let msg = `${init?.method ?? 'GET'} ${path} failed (${res.status})`;
    try { const b = await res.text(); if (b) msg = b; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchGroups = () => api<Group[]>('/api/users/groups');
export const createGroup = (g: { id: string; name: string }) =>
  api<Group>('/api/users/groups', { method: 'POST', body: JSON.stringify(g) });
// The GROUP_ID is the key, so only the name can change.
export const updateGroup = (groupId: string, name: string) =>
  api<Group>(`/api/users/groups/${encodeURIComponent(groupId)}`, {
    method: 'PUT', body: JSON.stringify({ id: groupId, name }),
  });

export const fetchUsersByGroup = (groupId: string) => api<UserRow[]>(`/api/users/groups/${encodeURIComponent(groupId)}/users`);
export const fetchCompanyOptions = () => api<CompanyOpt[]>('/api/users/companies');
export const fetchDivisions = (compCode: string) => api<{ code: string; name: string }[]>(`/api/users/companies/${encodeURIComponent(compCode)}/divisions`);
export const fetchLocations = () => api<{ code: string; name: string }[]>('/api/users/locations');
export const fetchUser = (userId: string) => api<UserDetail>(`/api/users/${encodeURIComponent(userId)}`);
export const createUser = (u: SaveUser) => api<{ message: string }>('/api/users', { method: 'POST', body: JSON.stringify(u) });
export const updateUser = (userId: string, u: SaveUser) => api<{ message: string }>(`/api/users/${encodeURIComponent(userId)}`, { method: 'PUT', body: JSON.stringify(u) });
