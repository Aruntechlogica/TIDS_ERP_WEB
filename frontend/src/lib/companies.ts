// The logged-in user's companies (ADM_USER_COMP × FM_COMPANY) and switching.
// Selecting a company re-issues the JWT with a signed CompCode claim, which
// scopes menu loading (ADM_GROUP_MENU_COMP) server-side.
import { API_BASE, getToken } from './auth';

export interface Company {
  compCode: string;
  name: string;
  shortName: string | null;
  nameAr: string | null;
  address: string | null;
  vatNo: string | null;
  color: string | null;       // COMP_BACKGND_COLOR — per-company accent
  clientId: string | null;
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
    const body = await res.text().catch(() => '');
    throw new Error(body || `${init?.method ?? 'GET'} ${path} failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fetchMyCompanies = () =>
  api<{ active: string | null; companies: Company[] }>('/api/companies/mine');

/** Switches company and stores the newly-issued, company-scoped token. */
export async function selectCompany(compCode: string): Promise<string> {
  const { token } = await api<{ token: string; compCode: string }>('/api/companies/select', {
    method: 'POST',
    body: JSON.stringify({ compCode }),
  });
  // Replace the token wherever it currently lives (remember-me vs session).
  if (localStorage.getItem('erp_token')) localStorage.setItem('erp_token', token);
  else sessionStorage.setItem('erp_token', token);
  return token;
}

/** The active company code from the current token's claims. */
export function getActiveCompCode(): string | null {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return (claims.CompCode as string) ?? null;
  } catch { return null; }
}

/** A stable accent colour for a company: its own colour, or derived from its code. */
export function companyColor(c: Company): string {
  const raw = (c.color ?? '').trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw;
  if (/^#[0-9a-f]{3}$/i.test(raw)) return raw;
  // Deterministic fallback so each company still looks distinct.
  const palette = ['#2a54c0', '#0891b2', '#7c3aed', '#c026d3', '#059669', '#ea580c', '#dc2626', '#0284c7'];
  let hash = 0;
  for (const ch of c.compCode) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}
