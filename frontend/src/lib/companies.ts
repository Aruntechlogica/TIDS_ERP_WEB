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
  // Broadcast so any mounted screen (e.g. the master list) can re-scope its
  // data to the new company without waiting for a full app reload.
  window.dispatchEvent(new CustomEvent('erp-company-changed', { detail: { compCode } }));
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

// ── Colour helpers ────────────────────────────────────────────────
const PALETTE = ['#2a54c0', '#0891b2', '#7c3aed', '#c026d3', '#059669', '#ea580c', '#dc2626', '#0284c7'];

/** '#abc' → '#aabbcc'. Returns null when not a hex colour. */
function normalizeHex(raw: string): string | null {
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s.slice(1).split('').map(ch => ch + ch).join('')).toLowerCase();
  return null;
}

const toRgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (rgb: number[]) => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Perceived brightness, 0 (black) → 1 (white). */
const luminance = ([r, g, b]: number[]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Deterministic colour from the company code — distinct and always readable. */
function fallbackColor(compCode: string): string {
  let hash = 0;
  for (const ch of compCode) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

/**
 * A stable accent colour for a company.
 *
 * Uses COMP_BACKGND_COLOR when it's a usable hex value, but that column often
 * holds very pale colours (they were background tints in the desktop app). We
 * render white text on this colour, so anything too light is darkened until it
 * is legible — keeping the company's hue rather than discarding it.
 */
export function companyColor(c: Company): string {
  const hex = normalizeHex(c.color ?? '');
  if (!hex) return fallbackColor(c.compCode);

  let rgb = toRgb(hex);

  // Near-white/grey carries no hue worth keeping — use a vivid fallback instead.
  const [r, g, b] = rgb;
  const isGreyish = Math.max(r, g, b) - Math.min(r, g, b) < 12;
  if (luminance(rgb) > 0.9 || (isGreyish && luminance(rgb) > 0.6)) return fallbackColor(c.compCode);

  // Darken until white text on it is comfortably readable.
  let guard = 0;
  while (luminance(rgb) > 0.55 && guard++ < 20) rgb = rgb.map(v => v * 0.85) as [number, number, number];

  return toHex(rgb);
}

/**
 * The company's current accounting year (FM_COMP_ACNT_YEAR, CAY_PREV_CURR_NEXT
 * = 'C'). Null when the company has no year set up yet — which is the case for a
 * company that was only just created.
 */
export const fetchAccountingYear = (compCode: string) =>
  api<{ compCode: string; year: string | null }>(
    `/api/companies/${encodeURIComponent(compCode)}/accounting-year`);

/**
 * One OM_COMP_PARAMETER row for the given company. `value` is null when the
 * PARA_CODE isn't defined for the company — callers pick a sensible fallback
 * rather than error out.
 */
export const fetchCompParameter = (compCode: string, code: string) =>
  api<{ compCode: string; code: string; value: string | null }>(
    `/api/companies/${encodeURIComponent(compCode)}/parameter/${encodeURIComponent(code)}`);

/** Trailing-12-month revenue for the company (real invoice totals). */
export interface CompanyRevenueData {
  compCode: string;
  months: { m: string; v: number }[];
  thisYear: number;
  lastYear: number;
  yoyPct: number;
  total: number;
  orders: number;
}
export const fetchCompanyRevenue = (compCode: string) =>
  api<CompanyRevenueData>(`/api/companies/${encodeURIComponent(compCode)}/revenue`);
