// Generic API client for the config-driven master screens (see components/MasterPage.tsx).
// One endpoint set (/api/master/:key) serves every registered master; the row shape is dynamic
// (keyed by the config's field names), so rows are plain records.
import { API_BASE, getToken } from './auth';

export type MasterRow = Record<string, unknown>;

/**
 * A failed save. `field` is set when the server could trace the problem to one
 * field (see MasterController.SaveError), so the form can show the message under
 * that input instead of in a banner.
 */
export class ApiError extends Error {
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

/** Authenticated JSON fetch against the API; failures throw ApiError with the server's message. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getToken()}`,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    // Surface the server's message (e.g. "A record with … already exists."), and
    // its field when the body is a structured SaveError.
    let msg = `${init?.method ?? 'GET'} ${path} failed (${res.status})`;
    let field: string | undefined;
    try {
      const body = await res.text();
      if (body) {
        msg = body;
        try {
          const parsed = JSON.parse(body) as { field?: string; message?: string };
          if (parsed && typeof parsed === 'object' && parsed.message) {
            msg = parsed.message;
            field = parsed.field ?? undefined;
          }
        } catch { /* plain-text message */ }
      }
    } catch { /* ignore */ }
    throw new ApiError(msg, field);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const enc = encodeURIComponent;

/**
 * The URL id for a row. A composite key (Division = company + code) joins its parts
 * with '~', in the same order the backend's KeyProps declares them — the separator
 * is safe because legacy codes are alphanumeric.
 */
export const rowId = (row: MasterRow, keyFields: string[]): string =>
  keyFields.map(k => (row[k] == null ? '' : String(row[k]))).join('~');

/**
 * Frozen rows are hidden by default — DELETE freezes rather than removes, so the
 * server filters them out unless asked. Pass true to include them (how a frozen
 * record is found again and un-frozen).
 *
 * Session cache: master data rarely changes mid-session, so we memoise the last
 * response per (key, includeFrozen) with a 5-minute TTL. Any mutation via
 * upsertMasterRow / removeMasterRow invalidates the affected key. Callers that
 * need a fresh read (rare) can pass forceRefresh.
 */
const MASTER_TTL_MS = 5 * 60 * 1000;
const masterCache = new Map<string, { at: number; rows: MasterRow[] }>();
const masterInflight = new Map<string, Promise<MasterRow[]>>();
const masterKey = (key: string, includeFrozen: boolean) => `${key}|${includeFrozen ? 'F' : ''}`;

export const listMaster = (key: string, includeFrozen = false, forceRefresh = false): Promise<MasterRow[]> => {
  const cacheKey = masterKey(key, includeFrozen);
  const now = Date.now();
  if (!forceRefresh) {
    const hit = masterCache.get(cacheKey);
    if (hit && now - hit.at < MASTER_TTL_MS) return Promise.resolve(hit.rows);
    const inflight = masterInflight.get(cacheKey);
    if (inflight) return inflight;
  }
  const p = api<MasterRow[]>(`/api/master/${enc(key)}${includeFrozen ? '?includeFrozen=true' : ''}`)
    .then(rows => { masterCache.set(cacheKey, { at: Date.now(), rows }); return rows; })
    .finally(() => { masterInflight.delete(cacheKey); });
  masterInflight.set(cacheKey, p);
  return p;
};

// Cached lists belong to one user and one company: drop them all when either changes.
if (typeof window !== 'undefined') {
  const clear = () => { masterCache.clear(); masterInflight.clear(); };
  window.addEventListener('erp-session-ended', clear);
  window.addEventListener('erp-company-changed', clear);
}

/** Drop cached rows for a master key (call after upserts/deletes to that master). */
export const invalidateMaster = (key: string) => {
  masterCache.delete(masterKey(key, false));
  masterCache.delete(masterKey(key, true));
};

/** One page of a master's list, with server-side search — used by the list screen.
 *  `total` is null for large (projected) masters where an exact count is skipped;
 *  `hasMore` drives the "load more" gate in that case. */
export interface MasterPage { rows: MasterRow[]; total: number | null; hasMore: boolean }
export const listMasterPage = (key: string, opts: { search?: string; offset?: number; limit?: number } = {}) => {
  const p = new URLSearchParams();
  if (opts.search) p.set('search', opts.search);
  p.set('offset', String(opts.offset ?? 0));
  p.set('limit', String(opts.limit ?? 30));
  return api<MasterPage>(`/api/master/${enc(key)}/page?${p.toString()}`);
};
export const getMaster = (key: string, id: string) => api<MasterRow>(`/api/master/${enc(key)}/${enc(id)}`);
export const createMaster = async (key: string, body: MasterRow) => {
  const r = await api<MasterRow>(`/api/master/${enc(key)}`, { method: 'POST', body: JSON.stringify(body) });
  invalidateMaster(key); return r;
};
export const updateMaster = async (key: string, id: string, body: MasterRow) => {
  const r = await api<MasterRow>(`/api/master/${enc(key)}/${enc(id)}`, { method: 'PUT', body: JSON.stringify(body) });
  invalidateMaster(key); return r;
};
export const deleteMaster = async (key: string, id: string) => {
  await api<void>(`/api/master/${enc(key)}/${enc(id)}`, { method: 'DELETE' });
  invalidateMaster(key);
};

/**
 * Where a master screen reads and writes its rows. MasterPage / MasterForm default to the
 * hand-registered /api/master endpoints; metadata screens plug in /api/ui/data instead
 * (lib/ui/api.ts → screenApi), with the same shapes.
 */
export interface MasterApi {
  /** `date` limits the list to a field's inclusive date range (the list's date filter). */
  page(key: string, opts?: { search?: string; offset?: number; limit?: number; date?: { field: string; from: string; to: string } }): Promise<MasterPage>;
  get(key: string, id: string): Promise<MasterRow>;
  create(key: string, body: MasterRow): Promise<MasterRow>;
  update(key: string, id: string, body: MasterRow): Promise<MasterRow>;
  remove(key: string, id: string): Promise<void>;
  /** SuperAdmin test: run the whole save (triggers included) and roll it back. id null = create. */
  dryRun?(key: string, id: string | null, body: MasterRow): Promise<MasterRow>;
  /** Runs a server action on a saved row; returns the row as it now is. */
  runAction?(key: string, id: string, actionId: string): Promise<MasterRow>;
}

export const masterApi: MasterApi = {
  page: listMasterPage, get: getMaster, create: createMaster, update: updateMaster, remove: deleteMaster,
};
