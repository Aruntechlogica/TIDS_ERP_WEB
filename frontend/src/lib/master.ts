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
 */
export const listMaster = (key: string, includeFrozen = false) =>
  api<MasterRow[]>(`/api/master/${enc(key)}${includeFrozen ? '?includeFrozen=true' : ''}`);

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
export const createMaster = (key: string, body: MasterRow) =>
  api<MasterRow>(`/api/master/${enc(key)}`, { method: 'POST', body: JSON.stringify(body) });
export const updateMaster = (key: string, id: string, body: MasterRow) =>
  api<MasterRow>(`/api/master/${enc(key)}/${enc(id)}`, { method: 'PUT', body: JSON.stringify(body) });
export const deleteMaster = (key: string, id: string) =>
  api<void>(`/api/master/${enc(key)}/${enc(id)}`, { method: 'DELETE' });
