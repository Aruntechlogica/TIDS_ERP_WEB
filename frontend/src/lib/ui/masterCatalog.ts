// The master menus (ADM_MENU, type C, web) that had no metadata screen yet, with the table each one most
// likely maintains — the starting list of the Screen Designer's "Masters from tables" dialog.
//
// Worked out from the ADM_MENU export (repo root) by menu tree and legacy form, then checked against the
// EF mappings (src/ERP.Persistence/ERPDbContext.cs), the old /api/master registry and report SQL:
//   high    the table is certain (an EF entity, a backend master, or the menu names it: ../Common/Page:<TABLE>)
//   medium  strong evidence (the column other tables point at, report joins)
//   low     a guess from naming — confirm the table before creating
//   unknown the table still has to be found (the dialog's table box searches the schema)
// Only high and medium start ticked. Rows already done are simply reported as "exists" when run again.
//
// Not here on purpose: Users / Menus (they have their own pages), Chart of Account (a tree over the
// account masters, not one table), and the POS (type P) menus, whose tables live in the OPOS schema.

export type Confidence = 'high' | 'medium' | 'low' | 'unknown';

export interface MasterCandidate {
  /** Screen id to create (lower-case, permanent: the address /ui/<id>). */
  screenId: string;
  title: string;
  /** Oracle table or view in this schema; '' = still to be found. */
  table: string;
  /** ADM_MENU ids that should open it. */
  menus: string[];
  confidence: Confidence;
  note?: string;
}

export const MASTER_CANDIDATES: MasterCandidate[] = [
  // ── Masters ──────────────────────────────────────────────────────────────
  { screenId: 'pricelist', title: 'Price List', table: 'OM_PRICE_LIST', menus: ['ERPOPM020', 'ERPOPM02A', 'ERPOPM02B', 'PHHT13'], confidence: 'high',
    note: 'One screen for Price List [ALL], [OPL], [OTHERS] and the device menu. Its items (OM_PRICE_LIST_ITEM) can be added later as a list.' },
  { screenId: 'itemuombarcode', title: 'Item UOM Barcode', table: 'OM_ITEM_UOM_BARCODE', menus: ['ERPOPM017', 'PHHT8'], confidence: 'high' },
  { screenId: 'location', title: 'Location', table: 'OM_LOCATION', menus: ['ERPOPM009', 'PHHT12'], confidence: 'high' },
  { screenId: 'locationgroup', title: 'Location Group', table: 'OM_LOCATION_GROUP', menus: ['ERPOPM050', 'PHHT11'], confidence: 'medium' },
  { screenId: 'itembrand', title: 'Item Brand', table: 'OM_MAKE', menus: ['ERPOPM003'], confidence: 'medium', note: 'OM_ITEM.ITEM_MAKE_CODE points at it.' },
  { screenId: 'costcenter', title: 'Cost Center', table: 'OM_COST_CENTER', menus: ['ERPOPM015'], confidence: 'low' },
  { screenId: 'attribute', title: 'Attributes', table: 'OM_ATTRIBUTE', menus: ['ERPOPM021'], confidence: 'low' },
  { screenId: 'analysis', title: 'Analysis', table: 'OM_ANALYSIS', menus: ['ERPOPM005'], confidence: 'low' },
  { screenId: 'servicetype', title: 'Service Type', table: 'OM_SERVICE_TYPE', menus: ['ERPOPM016'], confidence: 'low' },
  { screenId: 'route', title: 'Route', table: 'ERP_ROUTE', menus: ['CUSTROUTE'], confidence: 'low', note: 'OM_CUSTOMER.CUST_ROUTE_CODE points at it.' },
  { screenId: 'taxsetup', title: 'Tax Setup', table: 'ERP_OE_TAX_HEAD', menus: ['mnuftax'], confidence: 'medium' },
  { screenId: 'custrunningcredit', title: 'Customer Running Credit', table: 'OM_CUST_CREDIT_DIV', menus: ['ERPOPT018'], confidence: 'low' },
  { screenId: 'intransitsetup', title: 'Intransit Warehouse Setup', table: '', menus: ['ERPOPM051'], confidence: 'unknown' },
  { screenId: 'attributehistory', title: 'Attributes History', table: '', menus: ['ERPOPT022'], confidence: 'unknown', note: 'Read-only history in the desktop app.' },

  // ── Service masters (the legacy ../Common/Page:<TABLE> menus) ────────────
  { screenId: 'technician', title: 'Technician', table: 'OM_SERVICE_PER', menus: ['TCNCIAN'], confidence: 'high' },
  { screenId: 'parts', title: 'Parts', table: 'OM_PARTS', menus: ['PARTS'], confidence: 'high' },
  { screenId: 'servicestatus', title: 'Status', table: 'OM_STATUS', menus: ['STS'], confidence: 'high' },

  // ── Accounts > Masters ────────────────────────────────────────────────────
  { screenId: 'bank', title: 'Bank', table: 'ERP_FM_BANK', menus: ['ERPFNM015'], confidence: 'high' },
  { screenId: 'transaction', title: 'Transactions', table: 'FM_TRANSACTION', menus: ['ERPFNM010'], confidence: 'high' },
  { screenId: 'agreementactivity', title: 'Agreement Activity', table: 'ERP_FM_ACTIVITY', menus: ['ANT0010'], confidence: 'medium' },
  { screenId: 'accountcategory', title: 'Account Category', table: 'FM_ACNT_CATEGORY', menus: ['ERPFNM004'], confidence: 'low' },
  { screenId: 'consolidationgroup', title: 'Consolidation Group', table: 'FM_CONS_GROUP', menus: ['ERPFNM009'], confidence: 'low' },
  { screenId: 'parametermaster', title: 'Parameter Master', table: 'FM_PARAMETER', menus: ['ERPFNM014'], confidence: 'low' },
  { screenId: 'accountlevel', title: 'Account Level', table: 'FM_ACNT_LEVEL', menus: ['FM009'], confidence: 'low' },
  { screenId: 'agreementcategory', title: 'Rental Agreement Category', table: 'ERP_FM_AGRE_CATEGORY', menus: ['ERPFNM018'], confidence: 'low' },
  { screenId: 'statistic', title: 'Statistics', table: 'FM_STATISTIC', menus: ['ERPFNM013'], confidence: 'low' },
  { screenId: 'companygroup', title: 'Company Group Head', table: 'FM_COMP_GROUP', menus: ['ERPFNM021'], confidence: 'low' },
  { screenId: 'bankrecontype', title: 'Bank Reconciliation Type', table: '', menus: ['ERPFNM019'], confidence: 'unknown' },
  { screenId: 'custterms', title: 'Customer Terms and Conditions', table: '', menus: ['ERPFNM017'], confidence: 'unknown' },
  { screenId: 'generalreference', title: 'General Reference', table: '', menus: ['ERPFNM011'], confidence: 'unknown' },
  { screenId: 'intercompany', title: 'Inter Company Setup', table: '', menus: ['ERPACICS'], confidence: 'unknown' },

  // ── Accounts > Accounting Setup ───────────────────────────────────────────
  { screenId: 'validaccount', title: 'Valid Account Combination', table: 'FM_MAIN_SUB', menus: ['ERPFNS006'], confidence: 'medium' },
  { screenId: 'accountperiod', title: 'Account Period', table: 'FM_COMP_ACNT_YEAR', menus: ['ERPFNS001'], confidence: 'low' },
  { screenId: 'customeraccount', title: 'Customer Account', table: 'FM_SUB_COMP', menus: ['ERPFNS002'], confidence: 'low' },
  { screenId: 'supplieraccount', title: 'Supplier Account', table: '', menus: ['ERPFNS003'], confidence: 'unknown' },
  { screenId: 'salesaccount', title: 'Sales Account', table: '', menus: ['ERPFNS005'], confidence: 'unknown' },
  { screenId: 'stockaccount', title: 'Stock Account', table: '', menus: ['ERPFNS004'], confidence: 'unknown' },
  { screenId: 'agreementaccount', title: 'Rental Agreement Account', table: '', menus: ['ERPFNS007'], confidence: 'unknown' },
  { screenId: 'pdcaccount', title: 'PDC Account', table: '', menus: ['ERPFNS008'], confidence: 'unknown' },

  // ── Administration and other set-ups ──────────────────────────────────────
  { screenId: 'txnsetup', title: 'Transaction Setup', table: 'OM_TXN', menus: ['TRNSSETUP'], confidence: 'high',
    note: 'Drives document numbering for every transaction — review the generated screen before publishing.' },
  { screenId: 'stockconfirmsetup', title: 'Stock Confirmation Setup', table: '', menus: ['ERPSTK002'], confidence: 'unknown' },
  { screenId: 'configsettings', title: 'Configuration Settings', table: '', menus: ['ADMCONFIG'], confidence: 'unknown' },
  { screenId: 'domainuser', title: 'Domain User Permission', table: '', menus: ['ERPADMDM'], confidence: 'unknown' },
  { screenId: 'itempacking', title: 'Item Packing Definition', table: '', menus: ['IPCKDEF'], confidence: 'unknown' },

  // ── Device (HHT) masters: their tables are in the ROUTETRAC schema, which this API doesn't see ──
  { screenId: 'itempriority', title: 'Item Priority', table: '', menus: ['PHHT6', 'HHT02'], confidence: 'unknown', note: 'ROUTETRAC schema.' },
  { screenId: 'hhtsalesman', title: 'HHT Salesman', table: '', menus: ['PHHT10', 'HHT11'], confidence: 'unknown', note: 'ROUTETRAC schema.' },
  { screenId: 'hhtitem', title: 'HHT Item', table: '', menus: ['HHTITM'], confidence: 'unknown', note: 'ROUTETRAC schema.' },
  { screenId: 'scheme', title: 'Scheme Setup', table: '', menus: ['HHT04'], confidence: 'unknown', note: 'ROUTETRAC.FOC_SCHEME_HEAD.' },
  { screenId: 'salesmancustomer', title: 'Salesman-Customer Assigning', table: '', menus: ['HHT002', 'OBRNHHT04'], confidence: 'unknown', note: 'ROUTETRAC.SALESMAN_CUST.' },
  { screenId: 'salesmantxnrange', title: 'Salesman Transaction Range', table: '', menus: ['HHT05'], confidence: 'unknown' },
  { screenId: 'routeplan', title: 'Salesman Route Plan', table: '', menus: ['HHTRTPLN'], confidence: 'unknown', note: 'ROUTETRAC.CUST_SCHEDULE.' },
];

/** Same rules as the server: a screen id is lower-case letters, digits and _, up to 40. */
export const SCREEN_ID = /^[a-z][a-z0-9_]{0,39}$/;
/** An Oracle table name as the server accepts it (unquoted, upper-case). */
export const TABLE_NAME = /^[A-Z][A-Z0-9_$#]{0,127}$/;
/** An ADM_MENU id. */
export const MENU_ID = /^[A-Za-z0-9_-]{1,10}$/;

/** The screen id the server would suggest for a table: OM_MAKE → make, ERP_FM_BANK → bank. */
export const suggestScreenId = (table: string): string =>
  table.trim().toUpperCase().replace(/^(ERP_)?(OM|FM|OT|FT|OS|OR|ADM|HRM|HRT|MT|PM)_/, '').replace(/_(HEAD|HDR|H)$/, '')
    .toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/^[^a-z]+/, '').slice(0, 40);

/** "ERPOPM020, PHHT13" → ["ERPOPM020", "PHHT13"]. */
export const parseMenus = (text: string): string[] =>
  [...new Set(text.split(/[\s,;]+/).map(m => m.trim()).filter(Boolean))];

/** Why a row can't be run as it stands, or null when it can. */
export function rowProblem(r: { table: string; screenId: string; menus: string[] }): string | null {
  if (!r.table.trim()) return 'Pick the table first.';
  if (!TABLE_NAME.test(r.table.trim().toUpperCase())) return `'${r.table}' is not a table name.`;
  if (!SCREEN_ID.test(r.screenId.trim())) return 'Screen id: lower-case letters, digits and _.';
  const bad = r.menus.find(m => !MENU_ID.test(m));
  return bad ? `'${bad}' is not a menu id.` : null;
}
