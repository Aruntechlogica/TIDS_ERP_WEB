// API client for the Sales Invoice transaction (OT_INVOICE_*).
// One screen serves every ADM_MENU 'INV' sub-menu; the txn code distinguishes
// the document type (Credit ISV, Cash, Wholesale, Export, Delivery Note, …).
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

export interface InvListRow {
  sysId: number; no: number; txnCode: string; date: string;
  custCode: string; custName: string | null; divnCode: string; locnCode: string;
  currCode: string; docTotal: number | null; totTax: number | null;
  totIncTax: number | null; aprStatus: string;
}

export interface InvItem {
  itemCode: string; uomCode: string; qty: number | null;
  qtyLs?: number | null; rate: number | null; foc?: boolean; desc?: string;
  taxCode?: string; taxPerc?: number | null;
}

// The full invoice header — used both to create/update and to load for edit.
export interface InvHeader {
  txnCode: string;
  type?: string;
  date?: string;
  // Invoice Info
  refFrom?: string; refTxnCode?: string; refNo?: number | null;
  custCode: string; locnCode: string; delLocnCode?: string;
  currCode: string; divnCode: string; termCode: string;
  lpoDt?: string; delDt?: string;
  // More Info
  smCode: string; exgeRate?: number | null; lpoNo?: string; deptCode?: string; remark?: string;
  // Customer Info
  custName?: string; custPhone?: string;
  custAdd1?: string; custAdd2?: string; custAdd3?: string;
  custCouCode?: string; custCitCode?: string; custAreCode?: string;
  // Delivery Address Info
  delCustName?: string; delAdd1?: string; delAdd2?: string; delAdd3?: string;
  delCouCode?: string; delCitCode?: string; delAreCode?: string;
}

// Read model returned by GET /{id} — header plus totals & audit for Record Info.
export interface InvHeaderRead extends InvHeader {
  sysId: number; no: number;
  docTotal?: number | null; totTax?: number | null; totIncTax?: number | null;
  aprStatus?: string; crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null;
}

export interface InvTotals { sysId: number; docTotal: number; totTax: number; totIncTax: number }

/** Currency assigned to a customer's sub-account via FM_SUB_CURR (default AED). */
export const fetchSubCurrency = (subAcnt: string) =>
  api<{ currCode: string }>(`/api/invoices/sub-currency/${encodeURIComponent(subAcnt)}`);

/** Locations for the header dropdown (OM_LOCATION), scoped to the user's company. */
export const fetchLocations = () =>
  api<{ locnCode: string; locnName: string }[]>('/api/invoices/locations');

/** Preview the next document number for a txn code — read-only, not consumed. */
export const fetchNextInvoiceNo = (txnCode: string) =>
  api<{ no: number }>(`/api/invoices/next-no?txnCode=${encodeURIComponent(txnCode)}`);

export const fetchInvoices = (txnCode: string) =>
  api<InvListRow[]>(`/api/invoices?txnCode=${encodeURIComponent(txnCode)}`);

export const fetchInvoice = (sysId: number) =>
  api<{ header: InvHeaderRead; items: (InvItem & { sysId: number })[]; tax: unknown[] }>(`/api/invoices/${sysId}`);

/** Create the header (items optional — the two-step add saves items separately). */
export const createInvoice = (h: InvHeader & { items?: InvItem[] }) =>
  api<{ sysId: number; no: number }>('/api/invoices', { method: 'POST', body: JSON.stringify(h) });

/** Update an existing header (edit). */
export const updateInvoice = (sysId: number, h: InvHeader) =>
  api<{ sysId: number; no: number }>(`/api/invoices/${sysId}`, { method: 'PUT', body: JSON.stringify(h) });

/** Replace the item grid for an invoice and recompute totals. */
export const saveInvoiceItems = (sysId: number, items: InvItem[]) =>
  api<InvTotals>(`/api/invoices/${sysId}/items`, { method: 'POST', body: JSON.stringify({ items }) });
