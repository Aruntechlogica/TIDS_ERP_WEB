// Shared auth/menu helpers for the app shell.
import { setMenuScreens } from './ui/menuLinks';

// The office reaches the API on its LAN address; users coming in through the
// public IP (NAT) must use the public API port instead, so pick by page host.
const PUBLIC_API_BASE = import.meta.env.VITE_API_BASE_PUBLIC;
export const API_BASE =
  PUBLIC_API_BASE && window.location.hostname === new URL(PUBLIC_API_BASE).hostname
    ? PUBLIC_API_BASE
    : import.meta.env.VITE_API_BASE ?? 'http://localhost:5084';

const REMEMBER_KEY = 'erp_remember_user';

export function getToken(): string | null {
  const token = localStorage.getItem('erp_token') ?? sessionStorage.getItem('erp_token');
  if (!token) return null;
  // An expired token would otherwise keep the app "logged in" while every API
  // call 401s. Treat it as signed out and clear it.
  if (isTokenExpired(token)) { clearToken(); return null; }
  return token;
}

export function clearToken(): void {
  localStorage.removeItem('erp_token');
  sessionStorage.removeItem('erp_token');
}

/** True once the JWT's `exp` has passed. */
export function isTokenExpired(token: string): boolean {
  const exp = decodeJwt(token).exp;
  if (typeof exp !== 'number') return false;   // no exp claim — let the API decide
  return Date.now() >= exp * 1000;
}

// ── "Remember me": persist the username so it's pre-filled next visit ──
export const getRememberedUser = () => localStorage.getItem(REMEMBER_KEY);
export const setRememberedUser = (userId: string) => localStorage.setItem(REMEMBER_KEY, userId);
export const clearRememberedUser = () => localStorage.removeItem(REMEMBER_KEY);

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
  /** Lucide icon name from ADM_MENU.MENU_IMAGE; null falls back to the name rules. */
  menuImage: string | null;
  /** Transaction type (e.g. 'INV') for Form menus; drives routing to the txn screen. */
  menuTxnType: string | null;
  /** Transaction code (e.g. 'ISV') — the specific document type within the txn screen. */
  menuTxnCode: string | null;
  isSuperAdmin: boolean;
  /** The published metadata screen this menu opens (UI_MENU_SCREEN), or null for the hand-built one. */
  scrId?: string | null;
  scrVersion?: number | null;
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
  const menus: MenuItem[] = await res.json();
  setMenuScreens(menus);   // so routeForMenu can send these menus to their metadata screens
  return menus;
}
