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
  discPerc?: number | null; discVal?: number | null;
  // Tax fields — mirror the invoice line shape so the UI can carry the same
  // columns. Currently the SO backend ignores these on create; keeping them on
  // the client makes the item grid feel identical to the invoice's.
  taxCode?: string; taxPerc?: number | null; taxVal?: number | null;
}

export interface SoCreate {
  txnCode?: string;
  date?: string;
  custCode: string; locnCode: string; currCode: string; divnCode: string;
  smCode: string; termCode: string;
  exgeRate?: number; delDt?: string; lpoNo?: string; lpoDt?: string; lcNo?: string; remark?: string;
  // Customer + delivery address block (SOH_CUST_* / SOH_DEL_*). All optional —
  // populated from the customer master unless the user overrides them.
  custName?: string; custPhone?: string;
  custAdd1?: string; custAdd2?: string; custAdd3?: string;
  custCouCode?: string; custCitCode?: string; custAreCode?: string;
  delAdd1?: string; delAdd2?: string; delAdd3?: string;
  items: SoItem[];
}

export const fetchSalesOrders = () => api<SoListRow[]>('/api/salesorders');
export const fetchSalesOrder = (sysId: number) => api<{ header: unknown; items: unknown[] }>(`/api/salesorders/${sysId}`);
export const createSalesOrder = (o: SoCreate) =>
  api<{ sysId: number; no: number }>('/api/salesorders', { method: 'POST', body: JSON.stringify(o) });
/** Update header on an existing SO. Items are saved via the /items endpoint. */
export const updateSalesOrder = (sysId: number, o: Omit<SoCreate, 'items'> & { items?: SoItem[] }) =>
  api<{ sysId: number; no: number }>(`/api/salesorders/${sysId}`, {
    method: 'PUT', body: JSON.stringify({ ...o, items: [] }),
  });
/** Replace all lines on an existing SO — mirrors the invoice's items-save flow.
 *  The header totals are recomputed server-side from the new lines. */
export interface SoItemsSaveResponse {
  sysId: number;
  docTotal: number;
  items?: (SoItem & { sysId?: number })[];
}
export const saveSalesOrderItems = (sysId: number, items: SoItem[]) =>
  api<SoItemsSaveResponse>(`/api/salesorders/${sysId}/items`, {
    method: 'POST', body: JSON.stringify(items),
  });
/** Live per-line tax value from the ERP tax function, for the item grid. */
export const calcSoTax = (sysId: number, line: { itemCode: string; uomCode?: string; qty: number; qtyLs?: number; rate: number; discPerc?: number; discVal?: number }) =>
  api<{ taxVal: number; net: number }>(`/api/salesorders/${sysId}/tax-calc`, {
    method: 'POST', body: JSON.stringify(line),
  });
