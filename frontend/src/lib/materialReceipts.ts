// Material Receipt Voucher (menu code MRV) — API client. Mirrors
// salesReturns.ts so the MRV page follows the same shape as SR/Invoice.
import { API_BASE, getToken } from './auth';

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${getToken()}`,
    },
  });
  if (!res.ok) throw new Error((await res.text().catch(() => '')) || `Request failed (${res.status})`);
  if (res.status === 204) return undefined as unknown as T;
  return (await res.json()) as T;
}

export interface MrvListRow {
  sysId: number; no: number; date: string;
  suppCode: string; locnCode: string;
  currCode: string | null; divnCode: string | null;
  docTotal: number | null; aprStatus: string | null;
  status: number | null;
  suppInvRef: string | null; suppInvDt: string | null;
}

export interface MrvItem {
  sysId?: number;
  itemCode: string; uomCode: string;
  qty: number | null; qtyLs?: number | null;
  rate: number | null; foc?: boolean; desc?: string;
  discPerc?: number | null; discVal?: number | null;
  shipQty?: number | null; shipQtyLs?: number | null;
}

export interface MrvHeader {
  txnCode: string;
  date?: string;
  refFrom?: string; refTxnCode?: string; refNo?: number | null; refSysId?: number | null;
  suppCode: string; locnCode: string;
  currCode: string; divnCode?: string;
  exgeRate?: number | null;
  suppDelRef?: string; suppInvRef?: string; suppInvDt?: string;
  discPerc?: number | null; discVal?: number | null;
  remark?: string;
}

export interface MrvHeaderRead extends MrvHeader {
  sysId: number; no: number;
  docTotal?: number | null;
  aprStatus?: string | null; status?: number | null;
  crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null;
}

export const fetchMaterialReceipts = (txnCode: string) =>
  api<MrvListRow[]>(`/api/material-receipts?txnCode=${encodeURIComponent(txnCode)}`);

export const fetchMaterialReceipt = (sysId: number) =>
  api<{ header: MrvHeaderRead; items: (MrvItem & { sysId: number })[] }>(`/api/material-receipts/${sysId}`);

export const createMaterialReceipt = (h: MrvHeader & { items?: MrvItem[] }) =>
  api<{ sysId: number; no: number }>('/api/material-receipts', { method: 'POST', body: JSON.stringify(h) });

export const updateMaterialReceipt = (sysId: number, h: MrvHeader) =>
  api<{ sysId: number; no: number }>(`/api/material-receipts/${sysId}`, { method: 'PUT', body: JSON.stringify(h) });

export interface MrvItemsSaveResponse {
  sysId: number;
  docTotal: number | null;
  items?: (MrvItem & { sysId?: number })[];
}
export const saveMaterialReceiptItems = (sysId: number, items: MrvItem[]) =>
  api<MrvItemsSaveResponse>(`/api/material-receipts/${sysId}/items`, {
    method: 'POST', body: JSON.stringify({ items }),
  });

export const deleteMaterialReceipt = (sysId: number) =>
  api<void>(`/api/material-receipts/${sysId}`, { method: 'DELETE' });

export const fetchMaterialReceiptNextNo = (txnCode: string) =>
  api<{ no: number }>(`/api/material-receipts/next-no?txnCode=${encodeURIComponent(txnCode)}`);
