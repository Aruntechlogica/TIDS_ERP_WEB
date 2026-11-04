# TIDS ERP Web — Every Module on Metadata: Roadmap

**Goal.** Every web menu of the ERP opens a working screen built from metadata (the `UI_*` tables, changed in the
Screen Designer and published, with no code change and no redeploy), module by module, until the hand-coded
pages and the legacy `/api/master` engine can be retired.

**Status of this document:** plan, 2026-11-04. Built from the `ADM_MENU` export (repo root, 854 menus), the
seeds in `db/ui/seed/`, the routes in `frontend/src/lib/menuRoutes.ts` and the engine as it is on `main`
(`93a43aa`). Companion to `METADATA_UI_PLAN.md` (how the engine works) and `SCREEN_DESIGNER_GUIDE.md`
(how to use it).

---

## 1. Where we are

| | Menus | Share |
|---|---|---|
| Screen menus (type C, web) | **301** | 100 % |
| — on metadata today (seeded and linked) | 70 | 23 % |
| — masters ready to create (Screens → Masters from tables) | 60 | 20 % |
| — open a hand-coded page (Sales Invoice / Order / Return, MRV) | 24 | 8 % |
| — **open nothing on the web** | **147** | 49 % |
| Report menus (type R) | **384** | — |
| POS menus (type P, OPOS schema) | 31 | — |

What is already proven on metadata: masters with child lists, documents with lines, numbering, tax, line
pulls (including the Item Pull window), confirm / print buttons, variants per menu, txn code, company and group.
Sales Invoice (19 menus), Sales Return (11), Sales Order (3), MRV (7), Purchase Order (3), Purchase Return (2)
and 19 masters run from 6 + 19 definitions.

### By module (screen menus)

| Module | Screens | On metadata | Masters ready | Hand-coded | Nothing | Reports |
|---|---|---|---|---|---|---|
| Masters | 33 | 17 | 16 | – | – | 5 |
| Sales (+ Sales Return) | 36 | 28 | – | 8 | – | 12 |
| Purchase (+ Goods Receipt, Supplier Return / Invoice, Cost Invoice) | 28 | 10 | – | 11 | 7 | 1 |
| Inventory (+ Location Transfers, Internal Stock Transfer) | 28 | 6 | 1 | 3 | 18 | – |
| Accounts | 43 | 2 | 22 | – | 19 | 64 |
| Receivables / Payables | 15 | – | – | – | 15 | 61 |
| Processing | 31 | – | 2 | 2 | 27 | 1 |
| Operations / Reports / Report Manager | 24 | – | – | – | 24 | 163 |
| Device Related (HHT) | 29 | 6 | 12 | – | 11 | 37 |
| Administration / Service Masters | 15 | – | 7 | – | 8 | 3 |
| Other (root items, GPS, Calendar, Old Reports, WMS) | 19 | 1 | – | – | 18 | 37 |

The 147 "nothing" menus come from **about 100 legacy forms**: one form often serves several menus that differ
only by transaction code. Each form is one unit of work (Appendix A).

---

## 2. How each module is done

Every module goes through the same seven steps. A module is done only when the last one is ticked.

1. **Inventory.** The legacy form's tables, keys, triggers, sequences and procedures, read from the data
   dictionary (`USER_TABLES`, `USER_TRIGGERS`, `USER_SOURCE`). The desktop form is the behaviour reference.
2. **Design.** Choose the template (Master, Transaction, Item grid, Process, Query) and the behaviours. Logic
   the database already does stays in its triggers. Logic it doesn't do becomes a named hook, and only when no
   behaviour fits.
3. **Build.** A re-runnable seed in `db/ui/seed/<module>.sql`, plus code only for a missing engine feature (§3).
4. **Verify on ERPTIDS.** Validate and Preview, then **dry runs** (the whole save, triggers included, rolled
   back) for create, update, every txn code and the error paths. Row counts and number ranges must be checked
   unchanged afterwards.
5. **Accept.** The module's users try it on live with real data; differences from the desktop app are fixed or
   written down.
6. **Switch.** Link the menus (`UI_MENU_SCREEN`) and publish. `MS_ACTIVE = 'N'` switches a menu back at any time.
7. **Retire.** After sign-off, delete the hand-coded page and its controller, and update the docs.

**Definition of done (per module):**
- every menu of the module opens its metadata screen;
- dry-run verified;
- permissions enforced (§3, F1);
- print works where the desktop app prints;
- accepted by its users;
- no hand-coded code left for it.

---

## 3. Foundations: engine work that unblocks whole modules

These are built once and then used by every module. Each one is placed in the wave that first needs it.

| # | Foundation | Why / who needs it | Size |
|---|---|---|---|
| F1 | **Menu permissions enforced** (`ADM_GROUP_MENU` view / insert / update / delete / print on every `/api/ui` call; button `ACT_PERM`) | Security, all modules. Today any signed-in user can call a metadata screen's data API. | M |
| F2 | **Document print** (PDF from a FastReport layout per screen, a `REPORT` action) | Every document. The existing invoice layout embeds its own Oracle connection and fails. | M |
| F3 | **Process screens** (kind `PROCESS`: a parameter form, a **Run** button that calls a PL/SQL procedure, the result shown) | Processing (27 menus): posting, month end, PDC processing, uploads, consolidation. | M |
| F4 | **Query screens** (kind `VIEW`: read-only list over a table or view, with filter fields such as date range, company and status, drill-down to a document, Excel export) | Queries, `../Common/Page:` modules (Delivery, Service, Collection, Closed documents), ledger drill-down. | M |
| F5 | **Report runner**: (a) the 165 *query reports*, whose SQL is on the menu row: parameter form from metadata, the `':P1'` placeholders turned into **bound** parameters, grid plus Excel / PDF; (b) the 235 Crystal `.rpt` reports, see decision D1 | Reports (384 menus). | L |
| F6 | **"All codes" menus**: a txn-code picker when a document menu has no code (`Sales Invoice [ALL]`, `Sales Return All`) | Sales, Purchase, Inventory. | S |
| F7 | **Lists under lists** (customer → company → divisions, salesman → company → divisions). *Child keys with a date: done (`UiRowKeys`, Item → Suppliers).* | Last hand-written panels: CustomerCompanies (Company + Divisions), SalesmanScope. | M |
| F8 | **Balanced-voucher behaviour** (debit = credit per voucher, account / sub-account validity, currency to local) | Accounts, Receivables, Payables (GL entry family). | M |
| F9 | **Arabic / RTL** rendering (labels already stored) | All modules, when the business asks. | M |

---

## 4. The waves: module by module

Sizes: **S** is a seed and a check, **M** is several screens or one foundation, **L** is a family of documents
with real business logic. Each wave ends with its module's definition of done.

### Wave 0 — Finish what is built (now)
- Run `db/ui/seed/apply_2026_11_04.sql` and publish customer, customergroup, itemtype, itemgroup, uom, supplier,
  division, item and inv.
- Then **Screens → Masters from tables**: 13 masters with a known table, plus the 47 that need their table confirmed.
- **Exit:** Masters module complete; Sales Invoice uses the Item Pull window. **Size S.**

### Wave 1 — Menus whose screen already exists (link only)
These forms are already on metadata; their remaining menus only need a link and their txn code. Each code must
exist in `OM_TXN` for the screen's type, and must be dry-run once.

| Screen | Menus to link |
|---|---|
| `inv` | `ERPVSI` Van Sale Invoice, `ERPOPT0114` Sales Invoice [ALL] (needs F6) |
| `sr` | `EDPCND` [CND], `VSR` [VSR], `WRT` [WRT], `OBRNSLRET` [CSV], `CLS` Sales Return All (F6) |
| `po` | `ERPOPT0012` [IPO], `ERPOPT0013` [SPO] |
| `prt` | `EDPPRTIMP` [PRI], `ERPOPT0042` / `EDPSUPRTN` [PRT], `ERPOPT0043` [PRC], `OBRNSUPRET` / `ERPSRT` [SRT], `ERPYRT` [YRT] |
| `mrv` | `ERPOPT0031`, `MRA` [MRA]; `OBRNCOST` and `ERPOPT0034` (costing, to check against the desktop form) |

Also: point `ERPADM001` / `USER` at the existing Users page and `ERPADM003` / `MENUADM` / `ADM003-EDP` at the
Menus page. **Exit:** Sales and Purchase document menus all open a screen. **Size S** (F6: S).

### Wave 2 — Security and print (F1, F2)
Needed before more modules go to users. **Size M.**

### Wave 3 — Inventory documents
| Legacy form | Menus | Notes |
|---|---|---|
| Stock Adjustment (`formStkAdjListing`) | 7: ADJ, OPB opening stock, CLR value adjustment … | Transaction template, line values |
| Location Transfer Request / Out / In (`FormLTR/LTO/LTIListing`) | 9 across Inventory, root, LT In/Out, Device | LTI pulls from LTO (pull window) |
| Physical Stock Take (`FormPhysicalStockListing`) | 3, incl. HHT upload | Stock-take lines, variance |
| Reservation (`formListing`) | 3 | |
| Item Packing (`frmListing`) | 1 | Production-style header / lines |

**Exit:** Inventory module complete. **Size L.**

### Wave 4 — Purchase completion
Supplier Invoice, Cost Invoice (3 menus), MRV costing, MRV batch info, SIM documents (collection, fax receiving,
status). **Size M.**

### Wave 5 — Accounts documents (F8)
| Legacy form | Menus |
|---|---|
| GL voucher (`formGLTransListing`) | Gen. Ledger Entry, Receivables Entry, Payables Entry (+ test / ALL menus): one definition, variants per menu |
| Correction / Reverse / Allocation / Write-off JV | 4 |
| PDC Receipts [PDC] / PDC Issues [PDI] | 2 |
| Cash Deposit / Cheque Deposit | 2 |
| Bank / Customer Reconciliation, Matching / Unmatching (customer, supplier, group) | 7 |
| Customer Agreement Division | 1 |

**Exit:** Accounts, Receivables and Payables transactions complete. **Size L.**

### Wave 6 — Processing (F3)
Financial Entry Generation, GL Transaction Posting, PDC processing (receipt, issue, clear / bounce), Month End,
Month Change, Consolidation, Allocation Processing, Stock Confirmation (6 menus), POS Sales Upload, HHT
upload / migration. Each one is the existing procedure behind a parameter form. **Size M.**

### Wave 7 — Queries and module views (F4)
GL Query, Posted Transactions, Open Entry Status, PDC Query, Stock Query, Ledger Drill Down; Delivery / Service /
Collection modules and Closed Documents (`../Common/Page:` views); Customer Ageing; Chart of Account as a
read-only tree first. **Size M.**

### Wave 8 — Reports (F5)
- 165 query reports first: runner plus parameter forms, by module (Sales, Stock, Accounts, Receivables).
- Then the 235 Crystal reports, as decided in D1.
- Printing utilities (barcode, shelf labels, document and voucher printing) become report actions.

**Size L.**

### Wave 9 — Device (HHT) and POS
- The HHT masters and set-ups use the ROUTETRAC schema and the POS menus use OPOS. Both need views or synonyms
  in ERPTIDS first (decision D3).
- GPS tracking and My Calendar: keep as custom components or retire.

**Size M–L.**

### Wave 10 — Retire and polish
- Delete `SalesInvoice.tsx`, `SalesOrder.tsx`, `SalesReturn.tsx` and `MaterialReceipt.tsx` and their
  controllers.
- Delete the `/m/:key` routes, `lib/masters/registry.ts` and `MasterController` (`MasterRegistry` stays while AI
  / MCP use it).
- Remove the last hand-written panels after F7.
- Arabic / RTL (F9).

**Size M.**

---

## 5. Decisions needed

| # | Question | Options | Recommendation |
|---|---|---|---|
| D1 | The 235 Crystal `.rpt` reports | (a) a small render service on the Windows server (Crystal runtime) that the API calls; (b) convert each to FastReport; (c) leave them in the desktop app | **(a)** for coverage; convert to FastReport only reports that change often |
| D2 | Query-report SQL stored in `ADM_MENU` | (a) run it as stored, read-only, with bound parameters; (b) move each into a database view | **(a)** now, (b) for reports that are edited often |
| D3 | Device (ROUTETRAC) and POS (OPOS) | in scope with views / synonyms, or out of scope | Decide with the business; POS is a separate product |
| D4 | Order of waves | as above, or business priority | Waves 0–2 first in any order; after that, by business priority |
| D5 | How changes reach the database | (a) Claude Code on an office PC with database access (Remote Control); (b) a working `tids-oracle` connection for the cloud session; (c) admin runs each seed | **(a)**: lets every module be inventoried, built and dry-run end to end |

---

## 6. Risks

| Risk | Mitigation |
|---|---|
| A module goes live with different behaviour from the desktop app | Dry runs on ERPTIDS for every path; user acceptance before switching; per-menu switch-back (`MS_ACTIVE`) |
| Business logic hidden in VB forms, not in triggers | Step 1 reads the form and its procedures; such logic becomes a named hook with a test |
| Shared database with the desktop app | Child lists save row by row; no table changes; every seed is additive and re-runnable |
| Engine grows without bounds | New capability only as a foundation (§3) used by several modules; one-offs stay hooks |
| Reports are the biggest block (384) | Query reports reuse one runner; the Crystal decision (D1) is made early |
| No database access from the cloud session | Decision D5 before Wave 3 |

---

## 7. Tracking

One line per wave, ticked when its definition of done is met.

- [ ] Wave 0: finish masters and Item Pull
- [ ] Wave 1: link-only menus (+ F6)
- [ ] Wave 2: permissions (F1) and print (F2)
- [ ] Wave 3: Inventory
- [ ] Wave 4: Purchase completion
- [ ] Wave 5: Accounts documents (F8)
- [ ] Wave 6: Processing (F3)
- [ ] Wave 7: Queries and views (F4)
- [ ] Wave 8: Reports (F5)
- [ ] Wave 9: Device and POS
- [ ] Wave 10: Retire and polish

---

## Appendix A — Legacy forms with no metadata screen yet

Screen menus (type C, web) that open nothing or a hand-coded page, grouped by module and legacy form; brackets
hold the transaction code. Masters waiting in *Masters from tables* (`lib/ui/masterCatalog.ts`) are not repeated
here. Generated from `ADM_MENU.sql`; the live menu table may have changed since the export.

**Reports**

- FormParam — `RPTSTSLS` Sales Forecast(Customer wise); `RPTFCT` Sales Forecast(Area wise)
- ERPReportRunner — `ERPRPT001` Report Center
- formStockQueryReportListing — `QRYSTK` Stock Query Report Without Value [PLR]; `ERPQRY001` Stock Query Report [PLR]
- FormDesigner — `RPTCUSTRPT` Report Designer
- Form1 — `RPTSALCOMP` Sales Margin Across Company [L]; `RPTSALAMT` Sales Margin With Amt [L]; `SALESALLCO` Sales Report Across Company [L]; `SALRPTBTH` Sales Margin With Qty [L]; `SALRPTQTY` Sales Margin [L]; `RPTSR` Sales Report [L]; `SAL001` Sales Margin without val [L]; `salrpttax` Sales Margin With Tax [L]
- frmStockAgeing — `RPTAGEING3` Stock Ageing

**Report Manager**

- formRptMgr — `RPT009` Report Manager
- Reports_Menu:REPCEN — `REPCEN` Report Center

**Operations**

- FormShelfItemBarcode — `OBRNSHELS` Shelf Label Printing [Multiple]
- FormBarcode — `EDPBARCODE` Barcode Printing; `ERPBARCGEN` Barcode Generator; `DOTBCODE` Item Barcode Printing
- frmSalesRegister — `RPTSALEREG` Sales Register
- Print — `ERPRPT0081` Document Printing
- FormShelfBarCode — `OBRNSHELFB` Shelf Label Print

**Location Transfer In**

- FormLTIListing — `ERPOPT0061` Location Transfer In [LTI]

**Accounts**

- formChartMain — `ERPFNM012` Chart Of Account
- formGLTransListing — `ERPFNT001` Gen.Ledger Entry; `GLQRY` Gen.Ledger Query; `ACNT33` GL Test; `MNUGLALL` ALL TRANSACTIONS
- formCorrectionEntry — `ERPFNT003` Correction Journal Voucher
- formRevJV — `ERPFNT0016` Reverse Journal Voucher
- formAgreementListing — `FM0021` Customer Agreement Division
- FormReconsListing — `ERPFNP010` Bank Reconcilation
- formGLPostedDetails — `ERPFNQ001` Posted Transactions
- ERPReportRunner — `ERPRPT003A` Accounts Report
- ReportRunner — `ERPRPT003S` Statement Of Account GL
- formAllocListing — `ERPFNT004` Allocation Journal Voucher
- frmChequePrnt — `ERPFNT018` Cheque Printing
- FrmGLDocPrint — `REP0030` Voucher Printing
- frmOpenEntryQuery — `ERPFNQ003` Open Entry Status
- frmMainform — `FRMBSACW` LedgerDrill Down Across Company Wise; `FRMBSCW` Ledger Drill Down Company Wise
- frmWriteOff — `ERPWRTOFF` Write Off Journal

**(root)**

- FormLTOListing — `EDPSTO` Location Transfer Out [STO]
- FormLTIListing — `EDPSTI` Location Transfer In [STI]
- formPrintEntry — `EDPPRINT` Print; `ERPRPT002` Print
- formCustAgeing — `QHHT01` Customer Ageing
- formExchangeList — `HHT09` Item Exchange
- formSmCustVisit — `HHT12` Customer Visiting
- Print — `RPTPRTPRNT` New Print; `RPTNEWPRNT` Print LTI
- frmSmkBarcode — `ERPOPT025` Barcode Printing
- formListing — `ERPOPT008` Reservation
- DisplayReportForm — `ERPRPT003` Transaction Report
- Page:DELIVERY_MODULE_VIEW — `DELMOD` Delivery Module
- Page:DELIVERED_VIEW — `CLSDOC` Closed Documents
- Page:SERVICE_MODULE_VIEW — `SERMOD` Service Module
- Page:OT_COLLECTION_MODULE — `COLMOD` Collection Module

**Sales**

- formInvListing — `ERPOPT0114` Sales Invoice [ALL]; `ERPVSI` VAN SALE INVOICE *(+17 already on metadata)*
- formSalesReturnListing — `EDPCND` Other Returns [CND]; `CLS` Sales Return All; `VSR` VAN SALES Returns [VSR]; `WRT` Whole Sales Returns [WRT] *(+9 already on metadata)*
- formDelyNoteListing — `DN` Delivery Note [DN]

**Inventory**

- formListing — `EDPRES` Reservation [RES]; `RSV` RESERVATION [RSV]
- FormCInvListing — `ERPOPT0161` Cost Invoice [CIN]
- formStkAdjListing — `ERPOPT0071` Stock Adjustment [ADJ]; `OBRNOPSTK` Opening Stock Entry [OPB]; `CLR` Value Adjustments [CLR]; `ADJHHT` Stock Adjustment frm HHT [ADJ]; `ADJ` Stock Adjustment; `ERPPDJ` Production Adjustment [PDJ]; `ERPVDJ001` Value Adjustments [VDJ]
- FormLTRListing — `EDPLTR` Location Transfer Request [ETR]
- FormPhysicalStockListing — `ERPPHYSTK` Physical Stock Take [PHY]; `HHTSTKTAKE` HHT Stock Upload [PHY]; `HHTPHY` PHYSTK FRM HHT [PHY]
- FormLTOListing — `EDPLTO` Location Transfer Out [ETO]
- FormLTIListing — `EDPLTI` Location Transfer In [ETI]
- frmListing — `IPCKTXN` Item Packing [PRO]

**Administration**

- formAdministration — `ERPADM001` Users
- formMenuMain — `ERPADM003` Menus; `MENUADM` Menus - Accounts; `ADM003-EDP` Menus-EDP
- ERPReportAdmin — `ERPRPT006` Report Administration
- frmDBTune — `D001` Database Tuning; `D002` List of Sessions [LOCKED]

**Purchase**

- formGRNListing — `OBRNCOST` Material Receipt Costing [MRV/MRI]; `MRA` MATERIAL RECEIPT ADJUSTMENT[MRA] *(+4 already on metadata)*
- FormPurOrderListing — `ERPOPT0012` Purchase Order [IPO]; `ERPOPT0013` Service Purchase Order [SPO] *(+3 already on metadata)*
- formSuppReturnListing — `EDPPRTIMP` Purchase Return Imports [PRI] *(+2 already on metadata)*
- formListing — `SIMACT` SIM Document Collection
- frmListing — `OBRNBATCHG` MRV Batch Info
- frmFaxRec — `FAXREC` SIM Fax Receiving
- frmSimSummary — `SIMHIST` Sim Status Details

**Processing**

- formStkConfHeadEntry — `ERPSTKGRN` Stock Confirmation [Accounts]; `ERPSTK001` Stock Confirmation [Manual]; `STKINV002` Stock Confirmation [Invoice]; `ACCADJ` Stock Confirmation [ADJ]; `ERPSTKCO2` Stock Confirmation [GRN]; `ERPSTK0011` Stock Confirmation [Auto]
- formFinancialPosting — `FEGTESTING` FEG For Testing; `ERPFNP003` Financial Entry Generation; `ERPFNP3CST` Financial Entry Generation Cost; `ERPFEGSLES` Financial Entry Generation Sales
- frmTransactionPosting — `ACPR002` GL Transaction Posting; `ERPFNP005` GL Transaction Processing
- formPDCConf — `ERPPDCConf` PDC Processing; `PDCRECP` PDC Receipt Processing; `PDCISSPROC` PDC Issue Processing
- frmConsolidate — `ERPFNP007` Consolidate Process
- formMthClose — `ERPFNP006` Month End Process
- FormConfirmationListing — `ERPFNP001` PDC Clear / Bounce Process; `ERPFNP001I` PDC Receipt Confirmation
- frmAgAlocProcess — `ERPFNP004` Credit Note Processing
- formAllocProEntry — `ERPFNP002` Allocation Processing
- frmGroupConsolidation — `PROC100` Customer Group Consolidation
- FormUpload — `ERPFNT017` PDC Uploading
- frmPosTranPosting — `POSUPD` POS Sales Upload
- frmDataMigration — `OBRNHHT01` ERP To HHT Data Migration
- frmUploadtoPalm — `HHTUPLOAD` HHT Upload
- frmSalesCustChange — `OBRNHHT03` HHT Salesman Customer Changing
- frmMonthChange — `OBRNMNTHCH` Month Change Process
- ERPReportRunner — `ERPPRC001` Process Center ['P']

**Receivables**

- FormCustReconsListing — `ERPFNT012` Customer Reconcilation
- frmMain — `ERPFNT010` UnMatching; `ERPFNT007` Matching / Unmatching
- FormDepositListing — `ERPFNT006` Cash Deposit
- formPdcListing — `ERPFNT005` PDC Receipts [PDC]
- formGLTransListing — `ERPFNT0001` Receivables Entry; `RECT100` Rec. Entry Test
- FormChequeDepositListing — `ERPFNT008` Cheque Deposit
- FormPDCQuery — `ERPFNQ002` PDC Query
- frmCustMatching — `ERPFNT020` Customer Group Matching

**Supplier Invoice**

- formSupInvListing — `ERPOPT019` Supplier Invoice

**Supplier Return**

- formSuppReturnListing — `ERPOPT0042` Supplier Return [PRT]; `ERPOPT0043` Supplier Return[PRC]; `EDPSUPRTN` Purchase Return [PRT]; `OBRNSUPRET` Supplier Return[SRT]

**Cost Invoice**

- FormCInvListing — `ERPOPT0162` Cost Invoice - One; `ERPOPT0163` Cost Invoice - Two

**Device Related**

- Form1 — `PHHT10` Salesman Master; `HHTDS1` Document Search; `DEV000001` Device Service Validator
- frmSalesCustChange — `HHT03` Customer Changing
- FormLTRListing — `HHT009` Location Transfer Request[VTR]
- FormLTOListing — `HHT010` Location Transfer Out
- FormLTIListing — `HHT011` Location Transfer In
- frmUploadtoPalm — `HHT0001` Upload to PALM
- frmGRVConfirmationListing — `HHT10` GRV Confirmation
- frmDataMigration — `HHT1` Data Migration
- frmSmkBarcode — `HHT0025` EDP Barcode Printing
- formSmCustVisit — `HHTQ002` Salesman Customer Visit

**Payables**

- frmMain — `ERPFNT013` Supplier Matching / Unmatching; `ERPFNT014` Supplier Unmatching
- formGLTransListing — `ERPFNT0002` Payables Entry; `PAY010` Payable Test
- formPdcIssListing — `ERPFNT009` PDC Issues [PDI]

**Goods Receipt**

- formGRNListing — `ERPOPT0031` Material Receive Voucher; `ERPOPT0034` Goods Receipt Costing *(+1 already on metadata)*

**Location Transfer Out**

- FormLTOListing — `ERPOPT0051` Location Transfer Out [LTO]

**Calander**

- frmMain — `ERPCAL1` My Calendar

**Sales Return**

- formSalesReturnListing — `OBRNSLRET` Sales Return [CSV]

**Service Masters**

- Page:ADM_USER — `USER` User

**GPS**

- MainForm — `GPSTRACK` GPS TRACKING

**Internal Stock Transfer**

- formSuppReturnListing — `ERPYRT` YSR Returns [YRT]; `ERPSRT` ISR Return [SRT]
