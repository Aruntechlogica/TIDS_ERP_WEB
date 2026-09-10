// API client for the Sales Return transaction (OT_CUST_SALE_RET_*).
// One screen serves every ADM_MENU 'SARTN' sub-menu; the txn code distinguishes
// the document type (Credit Return [CRN], …).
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

export interface SrListRow {
  sysId: number; no: number; txnCode: string; date: string;
  custCode: string; divnCode: string | null; locnCode: string;
  currCode: string; docTotal: number | null; aprStatus: string;
  status?: number | null; resCode?: string | null;
}

export interface SrItem {
  sysId?: number;
  itemCode: string; uomCode: string;
  qty: number | null; qtyLs?: number | null;
  rate: number | null; discPerc?: number | null; discVal?: number | null;
  desc?: string; itemName?: string; resCode?: string;
  /** Source OT_INVOICE_ITEM.INVI_SYS_ID when the line was pulled from an invoice. */
  inviSysId?: number | null;
}

export interface SrHeader {
  txnCode: string;
  date?: string;
  refFrom?: string; refTxnCode?: string; refNo?: number | null; refSysId?: number | null;
  custCode: string; locnCode: string; delLocnCode?: string;
  currCode: string; divnCode?: string;
  smCode: string; exgeRate?: number | null;
  remark?: string; resCode?: string; custRef?: string;
}

export interface SrHeaderRead extends SrHeader {
  sysId: number; no: number;
  docTotal?: number | null;
  aprStatus?: string; status?: number | null; printStatus?: number | null;
  crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null;
}

export const fetchSalesReturns = (txnCode: string) =>
  api<SrListRow[]>(`/api/sales-returns?txnCode=${encodeURIComponent(txnCode)}`);

export const fetchSalesReturn = (sysId: number) =>
  api<{ header: SrHeaderRead; items: (SrItem & { sysId: number; tax?: number })[]; totTax?: number }>(`/api/sales-returns/${sysId}`);

export const createSalesReturn = (h: SrHeader & { items?: SrItem[] }) =>
  api<{ sysId: number; no: number }>('/api/sales-returns', { method: 'POST', body: JSON.stringify(h) });

export const updateSalesReturn = (sysId: number, h: SrHeader) =>
  api<{ sysId: number; no: number }>(`/api/sales-returns/${sysId}`, { method: 'PUT', body: JSON.stringify(h) });

export interface SrItemsSaveResponse {
  sysId: number;
  docTotal: number;
  items?: (SrItem & { sysId?: number })[];
}
export const saveSalesReturnItems = (sysId: number, items: SrItem[]) =>
  api<SrItemsSaveResponse>(`/api/sales-returns/${sysId}/items`,
    { method: 'POST', body: JSON.stringify({ items }) });

/** Confirm a Sales Return — runs PROC_TIDS_OPR_CONFIRM (posts stock, sets CSRH_STATUS=2). */
export const confirmSalesReturn = (sysId: number) =>
  api<{ status: number; message?: string }>(`/api/sales-returns/${sysId}/confirm`, { method: 'POST' });

/** Fetch the server-rendered Sales Return PDF (FastReport) and open it. */
export async function openSalesReturnPdf(sysId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/sales-returns/${sysId}/print`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error((await res.text().catch(() => '')) || `Print failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface ReturnRefNoRow {
  sysId: number; no: number; dt: string;
  custCode: string; custName: string | null;
  locnCode: string; termCode: string | null; currCode: string | null;
  lpoNo: string | null; smCode: string; smName: string | null;
  delDt: string | null; txnCode: string; divnCode: string | null;
}
const RET_TTL_MS = 5 * 60 * 1000;
const retCache = new Map<string, { at: number; data: unknown }>();
const retInflight = new Map<string, Promise<unknown>>();
function retCached<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const hit = retCache.get(key);
  if (hit && Date.now() - hit.at < RET_TTL_MS) return Promise.resolve(hit.data as T);
  const inflight = retInflight.get(key);
  if (inflight) return inflight as Promise<T>;
  const p = loader()
    .then(d => { retCache.set(key, { at: Date.now(), data: d }); return d; })
    .finally(() => { retInflight.delete(key); });
  retInflight.set(key, p as Promise<unknown>);
  return p;
}
export const invalidateReturnLookups = (prefix: string) => {
  for (const k of Array.from(retCache.keys())) if (k.startsWith(prefix)) retCache.delete(k);
};

/** Ref Code options for a return: previous txn codes (OM_TXN_LINK ⋈ OM_TXN). */
export const fetchReturnRefCodes = (txnCode: string) =>
  retCached(`refCodes|${txnCode}`, () =>
    api<{ code: string; label: string }[]>(`/api/sales-returns/ref-codes?txnCode=${encodeURIComponent(txnCode)}`));

export const fetchReturnRefNos = (refCode: string, includeReturnSysId?: number | null) => {
  // Cache key includes the edit sysId so a re-open of the same return keeps
  // its source invoice in the list even after every line is returned.
  const key = `refNos|${refCode}|${includeReturnSysId ?? ''}`;
  const qs = includeReturnSysId != null ? `&includeReturnSysId=${includeReturnSysId}` : '';
  return retCached(key, () =>
    api<ReturnRefNoRow[]>(`/api/sales-returns/ref-nos?refCode=${encodeURIComponent(refCode)}${qs}`));
};

export interface ReturnRefItem {
  sysId: number; itemCode: string; uomCode: string;
  qty: number; qtyLs: number | null; rate: number;
  discPerc: number | null; discVal: number | null;
  fcVal: number | null; foc: boolean; taxVal: number | null;
  desc: string | null;
  remainingQty: number; invoicedQty: number;
}
export interface ReturnRefHeader {
  sysId: number; no: number; date: string;
  custCode: string; custName: string | null;
  locnCode: string; currCode: string; divnCode: string | null;
  smCode: string; exgeRate: number; txnCode: string;
}
export const fetchReturnRefNoDetail = (sysId: number) =>
  api<{ header: ReturnRefHeader; items: ReturnRefItem[] }>(`/api/sales-returns/ref-nos/${sysId}`);

/** Live tax preview for one line — matches the DB trigger's calculation. */
export const salesReturnTaxCalc = (sysId: number, line: { itemCode: string; uomCode?: string; qty: number; qtyLs?: number; rate: number; discPerc: number; discVal?: number }) =>
  api<{ taxVal: number; net: number }>(`/api/sales-returns/${sysId}/tax-calc`, { method: 'POST', body: JSON.stringify(line) });

export const deleteSalesReturn = (sysId: number) =>
  api<void>(`/api/sales-returns/${sysId}`, { method: 'DELETE' });
