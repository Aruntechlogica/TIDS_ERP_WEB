// Shared auth/menu helpers for the app shell.

export const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:5084';

export function getToken(): string | null {
  return localStorage.getItem('erp_token') ?? sessionStorage.getItem('erp_token');
}

// Decode a JWT payload (no verification — just to read claims client-side).
export function decodeJwt(token: string): Record<string, unknown> {
  try {
    const payload = token.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json);
  } catch {
    return {};
  }
}

// The logged-in user's ID (JWT "sub" / NameIdentifier claim).
export function getUserId(): string | null {
  const token = getToken();
  if (!token) return null;
  const claims = decodeJwt(token);
  return (claims.sub as string) ?? (claims.nameid as string) ?? null;
}

export function isSuperAdmin(): boolean {
  const token = getToken();
  if (!token) return false;
  const claims = decodeJwt(token);
  return claims.IsSuperAdmin === 'true' || claims.IsSuperAdmin === true;
}

export interface MenuItem {
  menuId: string;
  menuScrName: string;
  menuParentId: string | null;
  menuAction: string | null;
  menuActionType: string | null;
  menuLevel: number | null;
  menuDispSeqNo: number | null;
  isSuperAdmin: boolean;
}

// Loads the menus the logged-in user is allowed to see.
// Backend (MenuController.GetMyMenus) mirrors frmMain.vb LoadCacheMenus.
export async function fetchMyMenus(): Promise<MenuItem[]> {
  const token = getToken();
  if (!token) return [];
  const res = await fetch(`${API_BASE}/api/menu/my-menus`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Failed to load menus (${res.status})`);
  return res.json();
}
