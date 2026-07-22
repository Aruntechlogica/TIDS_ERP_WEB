// Generic API client for the config-driven master screens (see components/MasterPage.tsx).
// One endpoint set (/api/master/:key) serves every registered master; the row shape is dynamic
// (keyed by the config's field names), so rows are plain records.
import { API_BASE, getToken } from './auth';

export type MasterRow = Record<string, unknown>;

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
    // Surface the server's message (e.g. "A record with … already exists.").
    let msg = `${init?.method ?? 'GET'} ${path} failed (${res.status})`;
    try { const b = await res.text(); if (b) msg = b; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const enc = encodeURIComponent;

export const listMaster = (key: string) => api<MasterRow[]>(`/api/master/${enc(key)}`);
export const getMaster = (key: string, id: string) => api<MasterRow>(`/api/master/${enc(key)}/${enc(id)}`);
export const createMaster = (key: string, body: MasterRow) =>
  api<MasterRow>(`/api/master/${enc(key)}`, { method: 'POST', body: JSON.stringify(body) });
export const updateMaster = (key: string, id: string, body: MasterRow) =>
  api<MasterRow>(`/api/master/${enc(key)}/${enc(id)}`, { method: 'PUT', body: JSON.stringify(body) });
export const deleteMaster = (key: string, id: string) =>
  api<void>(`/api/master/${enc(key)}/${enc(id)}`, { method: 'DELETE' });
