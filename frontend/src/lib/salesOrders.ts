// API client for the Sales Order transaction (OT_SO_*).
import { API_BASE, getToken } from './auth';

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

export interface SoListRow {
  sysId: number; no: number; date: string; custCode: string;
  divnCode: string; locnCode: string; currCode: string;
  docTotal: number | null; aprStatus: string;
}

export interface SoItem {
  itemCode: string; uomCode: string; qty: number | null;
  qtyLs?: number | null; rate: number | null; foc?: boolean; desc?: string;
  discPerc?: number | null;
}

export interface SoCreate {
  txnCode?: string;
  date?: string;
  custCode: string; locnCode: string; currCode: string; divnCode: string;
  smCode: string; termCode: string;
  exgeRate?: number; delDt?: string; lpoNo?: string; lpoDt?: string; lcNo?: string; remark?: string;
  items: SoItem[];
}

export const fetchSalesOrders = () => api<SoListRow[]>('/api/salesorders');
export const fetchSalesOrder = (sysId: number) => api<{ header: unknown; items: unknown[] }>(`/api/salesorders/${sysId}`);
export const createSalesOrder = (o: SoCreate) =>
  api<{ sysId: number; no: number }>('/api/salesorders', { method: 'POST', body: JSON.stringify(o) });
