// Client for metadata screens: the screen definition (cached) and its generic data API.
//
// Definitions are cached per (user, screen, menu, company) in memory and localStorage
// together with their ETag. When the menu payload says the screen is still at the cached
// version, the screen opens with no request at all; otherwise a conditional GET usually
// comes back as a body-less 304.
import { API_BASE, getToken, getUserId } from '../auth';
import { getActiveCompCode } from '../companies';
import { api, type MasterApi, type MasterPage, type MasterRow } from '../master';
import { screenForMenu } from './menuLinks';
import type { UiScreen } from './types';

const enc = encodeURIComponent;

/**
 * The menu a screen was opened from: its id, or its id plus the document type picked on a menu that offers a
 * choice (Sales Invoice [ALL] → ISV; the server checks the pick against what the menu offers).
 */
export type MenuRef = string | null | undefined | { menu: string | null; txn?: string | null };
export const menuOf = (ref: MenuRef): string | null => (ref && typeof ref === 'object' ? ref.menu : ref ?? null);
export const txnOf = (ref: MenuRef): string | null => (ref && typeof ref === 'object' ? ref.txn ?? null : null);
const menuQuery = (ref: MenuRef, sep: '?' | '&' = '?') => {
  const p = new URLSearchParams();
  const menu = menuOf(ref), txn = txnOf(ref);
  if (menu) p.set('menu', menu);
  if (txn) p.set('txn', txn);
  const q = p.toString();
  return q ? `${sep}${q}` : '';
};

type Cached = { etag: string; screen: UiScreen };
const mem = new Map<string, Cached>();
const LS = 'ui-screen:';

function readCache(key: string): Cached | undefined {
  const hit = mem.get(key);
  if (hit) return hit;
  try {
    const raw = localStorage.getItem(LS + key);
    if (raw) { const v = JSON.parse(raw) as Cached; mem.set(key, v); return v; }
  } catch { /* storage blocked or corrupt — just fetch */ }
  return undefined;
}

function writeCache(key: string, v: Cached) {
  mem.set(key, v);
  try { localStorage.setItem(LS + key, JSON.stringify(v)); } catch { /* quota / private mode */ }
}

const inflight = new Map<string, Promise<UiScreen>>();

export function getScreen(id: string, ref?: MenuRef): Promise<UiScreen> {
  const menu = menuOf(ref);
  const key = [getUserId() ?? '', id, menu ?? '', getActiveCompCode() ?? '', txnOf(ref) ?? ''].join('|');
  const hit = readCache(key);
  const known = menu ? screenForMenu(menu) : undefined;
  if (hit && known && known.scrId === id && known.version === hit.screen.version) return Promise.resolve(hit.screen);

  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    const res = await fetch(`${API_BASE}/api/ui/screens/${enc(id)}${menuQuery(ref)}`, {
      headers: { Authorization: `Bearer ${getToken()}`, ...(hit ? { 'If-None-Match': hit.etag } : {}) },
    });
    if (res.status === 304 && hit) return hit.screen;
    if (!res.ok) throw new Error((await res.text()) || `Screen '${id}' failed to load (${res.status})`);
    const screen = (await res.json()) as UiScreen;
    writeCache(key, { etag: res.headers.get('ETag') ?? '', screen });
    return screen;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** The generic data API for one screen, shaped like /api/master so MasterPage/MasterForm use it as-is. */
export function screenApi(menu?: MenuRef): MasterApi {
  return {
    page: (id, opts = {}) => {
      const p = new URLSearchParams();
      if (opts.search) p.set('search', opts.search);
      p.set('offset', String(opts.offset ?? 0));
      p.set('limit', String(opts.limit ?? 30));
      if (opts.date) { p.set('dateField', opts.date.field); p.set('from', opts.date.from); p.set('to', opts.date.to); }
      return api<MasterPage>(`/api/ui/data/${enc(id)}/page?${p.toString()}${menuQuery(menu, '&')}`);
    },
    get: (id, rowId) => api<MasterRow>(`/api/ui/data/${enc(id)}/${enc(rowId)}${menuQuery(menu)}`),
    create: (id, body) => api<MasterRow>(`/api/ui/data/${enc(id)}${menuQuery(menu)}`, { method: 'POST', body: JSON.stringify(body) }),
    update: (id, rowId, body) => api<MasterRow>(`/api/ui/data/${enc(id)}/${enc(rowId)}${menuQuery(menu)}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id, rowId) => api<void>(`/api/ui/data/${enc(id)}/${enc(rowId)}${menuQuery(menu)}`, { method: 'DELETE' }),
    runAction: (id, rowId, actionId) => api<MasterRow>(
      `/api/ui/data/${enc(id)}/${enc(rowId)}/actions/${enc(actionId)}${menuQuery(menu)}`, { method: 'POST' }),
    dryRun: (id, rowId, body) => api<MasterRow>(
      `/api/ui/data/${enc(id)}${rowId ? `/${enc(rowId)}` : ''}?dryRun=true${menuQuery(menu, '&')}`,
      { method: rowId ? 'PUT' : 'POST', body: JSON.stringify(body) }),
  };
}

/** Opens what an API path returns (e.g. a PDF) in a new tab — fetched with the user's token. */
export async function openReport(path: string) {
  const res = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error((await res.text()) || `Report failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface UiOption { value: string; label: string; extras?: string[] | null; labelAr?: string | null }

/**
 * Lookup options. `params` are the lookup's dependency values (e.g. { citCouCode: 'UAE' });
 * `extra` picks a line field's lookup ({ src: 'items' }), a field's line pull ({ pull: 'true' }) or one
 * option by its code ({ value: 'DXB' }). `signal` aborts the request when a newer one replaces it.
 */
export function lookup(screen: string, field: string, params: Record<string, string>, menu?: MenuRef, q?: string,
  extra?: Record<string, string>, signal?: AbortSignal, draft = false) {
  const p = new URLSearchParams({ ...params, ...extra });
  if (q) p.set('q', q);
  if (menuOf(menu)) p.set('menu', menuOf(menu)!);
  if (txnOf(menu)) p.set('txn', txnOf(menu)!);
  // The designer's Preview reads its lists from the draft it just compiled, not the published screen.
  const base = draft ? `/api/ui/designer/screens/${enc(screen)}/draft-lookup` : `/api/ui/lookup/${enc(screen)}`;
  return api<UiOption[]>(`${base}/${enc(field)}?${p.toString()}`, { signal });
}

/** A field's server value (FLD_SERVER) for the form's current values. */
export const serverValue = (screen: string, field: string, values: Record<string, unknown>, menu?: MenuRef) =>
  api<{ value: unknown }>(`/api/ui/data/${enc(screen)}/value/${enc(field)}${menuQuery(menu)}`, { method: 'POST', body: JSON.stringify(values) });

/**
 * A line grid's values as typed, worked out by the screen's hook (an invoice line's value and tax): per line in order,
 * the fields it fills (null for a line it can't read yet). `id`: the stored document, if any. `off`: nothing to preview.
 */
export type LinePreview = { lines: (Record<string, unknown> | null)[]; off?: boolean };
export const previewLines = (screen: string, source: string, id: string | null, body: Record<string, unknown>, menu?: MenuRef) =>
  api<LinePreview>(`/api/ui/data/${enc(screen)}/preview/${enc(source)}${id ? `?id=${enc(id)}${menuQuery(menu, '&')}` : menuQuery(menu)}`,
    { method: 'POST', body: JSON.stringify(body) });

/** A stored line's breakdown (FLD_DETAIL): rows in the detail's column order. */
export const lineDetail = (screen: string, source: string, field: string, id: string, row: string, menu?: MenuRef) =>
  api<{ rows: unknown[][] }>(`/api/ui/data/${enc(screen)}/detail/${enc(source)}/${enc(field)}?id=${enc(id)}&row=${enc(row)}${menuQuery(menu, '&')}`);

/** Runs a field action ("+ Attach …") with the form's values; answers the value the dropdown takes. */
export const fieldAction = (screen: string, actionId: string, values: Record<string, unknown>, menu?: MenuRef) =>
  api<{ value: unknown }>(`/api/ui/data/${enc(screen)}/field-actions/${enc(actionId)}${menuQuery(menu)}`, { method: 'POST', body: JSON.stringify(values) });

/** The document types a menu lets the user pick (empty when the menu fixes its code). */
export const docTypes = (screen: string, menu: string) =>
  api<{ value: string; label: string }[]>(`/api/ui/data/${enc(screen)}/doc-types?menu=${enc(menu)}`);
