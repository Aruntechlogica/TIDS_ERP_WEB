// The logged-in user's pinned (favourite) menus — ADM_USER_MENU.
// Un-pinning flags the row (UM_DELETE_YN = 'Y'); nothing is deleted server-side.
import { API_BASE, getToken } from './auth';

export interface Favorite {
  menuId: string;
  name: string;
  seqNo: number;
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
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchFavorites = () => api<Favorite[]>('/api/favorites');

export const pinMenu = (menuId: string, name: string) =>
  api<{ message: string }>('/api/favorites', {
    method: 'POST',
    body: JSON.stringify({ menuId, name }),
  });

export const unpinMenu = (menuId: string) =>
  api<{ message: string }>(`/api/favorites/${encodeURIComponent(menuId)}`, {
    method: 'DELETE',
  });
