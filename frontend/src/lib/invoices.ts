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
  status?: number | null;             // INVH_STATUS — 1 = Confirmed, 2 = Posted
}

export interface InvItem {
  sysId?: number;                 // INVI_SYS_ID — present on saved lines
  itemCode: string; uomCode: string; qty: number | null;
  qtyLs?: number | null; rate: number | null; foc?: boolean; desc?: string;
  discPerc?: number | null; taxCode?: string; taxPerc?: number | null;
  // Tax value from the OM/ERP tax function (TIDS_TAX_CALCULATE) — not a %.
  taxVal?: number | null;
  // OT_SO_ITEM.SOI_SYS_ID of the source SO line when this line was created via
  // Item Pull. Persisted to INVI_SOI_SYS_ID for traceability. Null on direct-
  // entry lines and preserved across save/load so a re-save keeps the link.
  soiSysId?: number | null;
}

/** One OT_INVOICE_TAX row for a saved invoice line. */
export interface LineTaxRow {
  sysId: number; type: string; taxCode: string; taxPerc: number | null;
  taxVal: number; lcVal: number; taxableAmt: number | null; mainAcnt: string; subAcnt?: string | null; afterDisc: string;
}

/** Tax breakdown (OT_INVOICE_TAX) for one invoice line. */
export const fetchLineTax = (sysId: number, inviSysId: number) =>
  api<LineTaxRow[]>(`/api/invoices/${sysId}/lines/${inviSysId}/tax`);

/** Fetch the server-rendered invoice PDF (FastReport) and open it in a new tab.
 *  Uses fetch (not a plain link) so the Bearer token is sent. */
export async function openInvoicePdf(sysId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/invoices/${sysId}/print`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error((await res.text().catch(() => '')) || `Print failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Live per-line tax value from the ERP tax function, for the item grid. */
export const calcInvoiceTax = (sysId: number, line: { itemCode: string; qty: number; rate: number; discPerc?: number }) =>
  api<{ taxVal: number; net: number }>(`/api/invoices/${sysId}/tax-calc`, { method: 'POST', body: JSON.stringify(line) });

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
  aprStatus?: string; status?: number; printStatus?: number | null; crUid?: string; crDt?: string; updUid?: string | null; updDt?: string | null;
}

/** Confirm an invoice — runs PROC_TIDS_OPR_CONFIRM (posts stock, sets INVH_STATUS=2). */
export const confirmInvoice = (sysId: number) =>
  api<{ status: number; message?: string }>(`/api/invoices/${sysId}/confirm`, { method: 'POST' });

export interface InvTotals {
  sysId: number; docTotal: number; totTax: number; totIncTax: number;
  // Refreshed grid from the server so the caller can drop a follow-up fetchInvoice
  // round-trip. Present when the save actually touched the grid or was a no-op.
  items?: (InvItem & { sysId: number })[];
}

/** Divisions available for the invoice form. Server first tries the txn-specific
 *  mapping (OM_TXN_DIVISION); falls back to FM_DIVISION for the caller's company. */
export const fetchDivisionsForTxn = (txnCode: string, compCode?: string) => {
  const qs = new URLSearchParams({ txnCode });
  if (compCode) qs.set('compCode', compCode);
  return api<{ mapped: boolean; rows: { divnCode: string; divnName: string }[] }>(
    `/api/invoices/divisions?${qs.toString()}`);
};

/** Customers eligible for an invoice: filtered by company + division +
 *  payment type via OM_CUSTOMER ⋈ OM_CUST_COMP_DIVN. */
export interface EligibleCustomer {
  custCode: string; custName: string;
  blackListed: string | null; greyListed: string | null; routeCode: string | null;
}
export const fetchEligibleCustomers = (divnCode: string, compCode?: string, payType = 'CR') => {
  const qs = new URLSearchParams({ divnCode, payType });
  if (compCode) qs.set('compCode', compCode);
  return api<EligibleCustomer[]>(`/api/invoices/eligible-customers?${qs.toString()}`);
};

/** Currency assigned to a customer's sub-account via FM_SUB_CURR (default AED). */
export const fetchSubCurrency = (subAcnt: string) =>
  api<{ currCode: string }>(`/api/invoices/sub-currency/${encodeURIComponent(subAcnt)}`);

/** Effective credit limit for a customer — division-level when supplied,
 *  otherwise the (customer, company) row on OM_CUST_COMP. */
export const fetchCreditLimit = (
  custCode: string, divnCode?: string, txnCode?: string, asofDt?: string,
) => {
  const qs = new URLSearchParams({ custCode });
  if (divnCode) qs.set('divnCode', divnCode);
  if (txnCode) qs.set('txnCode', txnCode);
  if (asofDt) qs.set('asofDt', asofDt);
  return api<{ creditLimit: number; source: 'division' | 'company' | 'none' }>(
    `/api/invoices/credit-limit?${qs.toString()}`);
};

/** Divisions attached to a customer via OM_CUST_COMP_DIVN — used by Sales
 *  Invoice / Sales Order to restrict the Division dropdown per customer. */
export const fetchCustomerDivisions = (custCode: string) =>
  api<{ divnCode: string }[]>(`/api/invoices/customer-divisions/${encodeURIComponent(custCode)}`);

/** Divisions attached to one (customer, company) row in OM_CUST_COMP_DIVN. */
export interface CustCompDivnRow {
  divnCode: string; smCode?: string | null; plCode?: string | null;
  payType?: string | null;
  creditLimit?: number | null; creditLimitInv?: number | null; creditLimitMth?: number | null;
  discPercentInv?: number | null; discValInv?: number | null;
  greyListedYn?: string | null; blackListedYn?: string | null;
  frzFlag?: string | null;
}
export const fetchCustomerCompanyDivisions = (cust: string, comp: string) =>
  api<CustCompDivnRow[]>(`/api/invoices/customer-companies/${encodeURIComponent(cust)}/${encodeURIComponent(comp)}/divisions`);
export const addCustomerCompanyDivision = (
  cust: string, comp: string,
  body: {
    divnCode: string; smCode: string; plCode?: string | null; payType?: string | null;
    creditLimit?: number | null; creditLimitInv?: number | null; creditLimitMth?: number | null;
    discPercentInv?: number | null; discValInv?: number | null;
    greyListed?: boolean; blackListed?: boolean;
  },
) => api<{ divnCode: string }>(`/api/invoices/customer-companies/${encodeURIComponent(cust)}/${encodeURIComponent(comp)}/divisions`,
  { method: 'POST', body: JSON.stringify(body) });
export const deleteCustomerCompanyDivision = (cust: string, comp: string, divn: string) =>
  api<void>(`/api/invoices/customer-companies/${encodeURIComponent(cust)}/${encodeURIComponent(comp)}/divisions/${encodeURIComponent(divn)}`,
    { method: 'DELETE' });

/** Locations for the header dropdown (OM_LOCATION), scoped to the user's company. */
export const fetchLocations = () =>
  api<{ locnCode: string; locnName: string }[]>('/api/invoices/locations');

/** "Ref From" options for a txn code (OM_TXN_HARDLINK → OM_TXN_TYPE). */
export const fetchRefFrom = (txnCode: string) =>
  api<{ code: string; label: string }[]>(`/api/invoices/ref-from?txnCode=${encodeURIComponent(txnCode)}`);

/** "Ref Code" options: previous txn codes (OM_TXN_LINK) of the chosen Ref From type. */
export const fetchRefCodes = (txnCode: string, refType: string) =>
  api<{ code: string; label: string }[]>(
    `/api/invoices/ref-codes?txnCode=${encodeURIComponent(txnCode)}&refType=${encodeURIComponent(refType)}`);

/** "Ref No" options: pending Sales Order documents (with un-invoiced qty) for the
 *  chosen Ref Code (SO txn type), scoped to the caller's company. */
export interface RefNoRow {
  sysId: number; no: number; dt: string; custCode: string; custName: string | null;
  locnCode: string; termCode: string | null; currCode: string | null;
  lpoNo: string | null; smCode: string; smName: string | null; delDt: string | null;
}
export const fetchRefNos = (refCode: string) =>
  api<RefNoRow[]>(`/api/invoices/ref-nos?refCode=${encodeURIComponent(refCode)}`);

/** Full Sales Order (header + items) for the invoice's Ref No auto-populate. */
export interface RefSoItem {
  sysId: number; itemCode: string; uomCode: string; qty: number; qtyLs: number | null;
  rate: number; discPerc: number | null; foc: boolean; desc: string | null;
  // Server-computed via TIDS_TAX_CALCULATE using the SO's header context, for
  // display in the Item Pull modal. Invoice recomputes tax on Save Items.
  taxVal?: number | null;
  // Remaining pull-eligible qty = SOI_QTY_BU − SOI_DNI_QTY_BU − SOI_INVI_QTY_BU.
  // The modal seeds Qty from this and caps user input to it. `orderedQty` is
  // shown alongside so the user sees ordered vs remaining.
  remainingQty: number;
  orderedQty: number;
}
export interface RefSoHeader {
  sysId: number; no: number; date: string;
  custCode: string; custName: string | null; custPhone: string | null;
  custAdd1: string | null; custAdd2: string | null; custAdd3: string | null;
  custCouCode: string | null; custCitCode: string | null; custAreCode: string | null;
  delAdd1: string | null; delAdd2: string | null; delAdd3: string | null;
  locnCode: string; currCode: string; divnCode: string;
  smCode: string; termCode: string; exgeRate: number;
  lpoNo: string | null; lpoDt: string | null; delDt: string | null;
  lcNo: string | null; remark: string | null;
}
export const fetchRefNoDetail = (sysId: number) =>
  api<{ header: RefSoHeader; items: RefSoItem[] }>(`/api/invoices/ref-nos/${sysId}`);

/** Item search for the invoice grid popup (OM_ITEM + stock), by location + term. */
export type ItemHit = { itemCode: string; itemName: string; uomCode: string | null; barCode: string | null; stock: number };
export const searchItems = (term: string, locn: string) =>
  api<ItemHit[]>(`/api/invoices/items?term=${encodeURIComponent(term)}&locn=${encodeURIComponent(locn)}`);

/** Preview the next document number for a txn code — read-only, not consumed. */
export const fetchNextInvoiceNo = (txnCode: string) =>
  api<{ no: number }>(`/api/invoices/next-no?txnCode=${encodeURIComponent(txnCode)}`);

export const fetchInvoices = (txnCode: string) =>
  api<InvListRow[]>(`/api/invoices?txnCode=${encodeURIComponent(txnCode)}`);

/** Base-currency equivalent of a foreign amount via the Oracle function GET_LC_AMT. */
export const fetchLcAmount = (txnCode: string, currCode: string, fcAmount: number) =>
  api<{ lcAmount: number }>(
    `/api/invoices/lc-amount?txnCode=${encodeURIComponent(txnCode)}` +
    `&currCode=${encodeURIComponent(currCode)}&fcAmount=${fcAmount}`);

/** Reassign salesman on OM_CUST_COMP_DIVN (composite key: comp/cust/divn). */
export const updateCustCompDivnSalesman = (cust: string, comp: string, divn: string, smCode: string) =>
  api<{ smCode: string }>(
    `/api/invoices/customer-companies/${encodeURIComponent(cust)}/${encodeURIComponent(comp)}/divisions/${encodeURIComponent(divn)}/salesman`,
    { method: 'PUT', body: JSON.stringify({ smCode }) });

/** Current sell rate from FM_EXCHANGE_RATE for a currency (falls back to 1). */
export const fetchExchangeRate = (currCode: string) =>
  api<{ rate: number }>(`/api/invoices/exchange-rate?currCode=${encodeURIComponent(currCode)}`);

/** One OT_INVOICE_TAX row as returned by GET /{id} (per invoice line). */
export interface InvTaxRow {
  sysId: number; inviSysId: number | null; taxCode: string | null;
  taxPerc: number | null; taxVal: number | null; taxableAmt: number | null;
}

export const fetchInvoice = (sysId: number) =>
  api<{ header: InvHeaderRead; items: (InvItem & { sysId: number })[]; tax: InvTaxRow[] }>(`/api/invoices/${sysId}`);


/** Create the header (items optional — the two-step add saves items separately). */
export const createInvoice = (h: InvHeader & { items?: InvItem[] }) =>
  api<{ sysId: number; no: number }>('/api/invoices', { method: 'POST', body: JSON.stringify(h) });

/** Update an existing header (edit). */
export const updateInvoice = (sysId: number, h: InvHeader) =>
  api<{ sysId: number; no: number }>(`/api/invoices/${sysId}`, { method: 'PUT', body: JSON.stringify(h) });

/** Replace the item grid for an invoice and recompute totals. */
export const saveInvoiceItems = (sysId: number, items: InvItem[]) =>
  api<InvTotals>(`/api/invoices/${sysId}/items`, { method: 'POST', body: JSON.stringify({ items }) });
