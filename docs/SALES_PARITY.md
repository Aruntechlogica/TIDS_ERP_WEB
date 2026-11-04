# Sales module — every feature of the old pages, on metadata

The old hand-coded pages are `frontend/src/components/SalesInvoice.tsx`, `SalesOrder.tsx` and `SalesReturn.tsx`
(about 6,200 lines). This is the checklist of everything they do, read from their code on 2026-11-04. The Sales module
is done when every line is ✅ on the metadata screens `inv`, `so` and `sr`. Each feature is built as a **generic**
metadata capability, so Purchase, Inventory and Accounts get it too; the Sales screens then switch it on with data.

✅ already on metadata · 🔧 being built (generic) · 📄 data only (seed)

## Menus

| # | Old behaviour | Status | How on metadata |
|---|---|---|---|
| M1 | 17 invoice, 9 return, 3 order menus | ✅ | `UI_MENU_SCREEN` with `{"txnCode":…}` |
| M2 | Van Sale Invoice offers four codes (VSI, V01, V02, V03) | ✅ | menu param `txnCodes`, document-type picker (M4) |
| M3 | Other Returns [CND], Van Sales Returns [VSR], Whole Sales Returns [WRT], Sales Return [CSV] | ✅ | links to `sr` |
| M4 | Sales Invoice [ALL], Sales Return All: pick the document type first | ✅ | menu param `txnType`: picker of that type's codes; the server checks the pick |
| M5 | Delivery Note [DN] opens the invoice page with code DN | ✅ | link to `inv`, `{"txnCode":"DN"}` |

## List

| # | Old behaviour | Status | How on metadata |
|---|---|---|---|
| L1 | Search box | ✅ | searchable fields |
| L2 | Date filter: Today, Yesterday, Last 7 / 30 days, This / Last month, This / Last year, Custom | ✅ | screen setting: the list's date field; presets in the list toolbar |
| L3 | Export the list to Excel (CSV), exactly as filtered | ✅ | list toolbar |
| L4 | Export the list to PDF (printable table) | ✅ | list toolbar |
| L5 | Status as words: Draft, Approved, Confirmed, Posted (coloured) | ✅ | a list column worked out per row by a formula (status, else approval), coloured by option tone |
| L6 | Net, Tax, Total columns as amounts | ✅ | list column kind `money` |
| L7 | Open a document; New; Refresh; delete a return | ✅ | |

## Header

| # | Old behaviour | Status | How on metadata |
|---|---|---|---|
| H1 | Tabs: Info, Customer, Delivery Address, Record Info | ✅ | TAB sections |
| H2 | Divisions limited to the document type (OM_TXN_DIVISION, else the company's) | ✅ | `doc_txn_division` |
| H3 | Division → only customers attached to it (credit customers) | ✅ | `doc_divn_customer` |
| H4 | Customer → its terms, currencies and salesmen only; a single option is picked for you | ✅ | dependent lookups, auto-pick |
| H5 | Changing a parent clears what depends on it | ✅ | dependency clearing |
| H6 | Customer fills name, phone, addresses, salesman | ✅ | lookup fill |
| H7 | Currency fills today's rate (base currency = 1) | ✅ | lookup fill |
| H8 | Raised From → Order Type → Order No.; picking it fills the header | ✅ | dependent lookups + fill |
| H9 | Item Pull window (invoice ← order lines; return ← invoice lines) | ✅ | `FLD_PULL` `"window": true` |
| H10 | Quick attach without leaving the document: customer to division (with salesman and credit limit), a term, a currency, a salesman | 🔧 | "add" on a dropdown opens a small metadata form, then reloads the list |
| H11 | Credit limit card (PROC_GLMINUSCUR_VAL, by division when one is picked) | ✅ | server value (`FLD_SERVER`, procedure OUT) in the totals card, shown once a customer is picked — `sales_totals.sql` |
| H12 | Totals in document currency **and** base currency (GET_LC_AMT); one column when they are the same | ✅ inv · ⚠️ so/sr | Gross / Disc. / Tax / Net rows (hidden line formulas totalled), the same × the GET_LC_AMT factor (server value) as "(AED)" rows shown only for another currency. **Open:** the order's and return's *Tax* row — their tax lives in trigger-written tax tables; needs the Tax behaviour set on those tables (checked on ERPTIDS) |
| H13 | A new document's date is the last day of the open accounting month (OM_COMP_PARAMETER `CPMTH`) when today is past it | ✅ | server value `"when":"new"` from view `UI_V_OPEN_PERIOD` (db/ui/31); the old page did this on the invoice only |
| H14 | Dates shown as dd-Mon-yyyy | ✅ | `PrettyDateInput` on every date field and grid cell; list dates too |
| H15 | Required fields: message under the field; first one revealed on its tab | ✅ | |
| H16 | Number shown only after save | ✅ | |
| H17 | Confirm (posts stock), greyed once confirmed or with no items; confirmed documents locked | ✅ | PROC action, enable rule, lock rule |
| H18 | Print (PDF); the button reads "Printed / Reprint" once printed | ✅ | the template's embedded Oracle connection removed at load (`Reporting/ReportTemplate.cs`), so print works; label rule `$label` on the button; saves first, reloads after |
| H19 | Cancel discards edits | ✅ | |
| H20 | Unsaved changes: warning before switching company, signing out or leaving | ✅ | metadata forms register with `lib/dirtyTracker`; closing the tab warns too |

## Items

| # | Old behaviour | Status | How on metadata |
|---|---|---|---|
| I1 | Item picker with location stock; UOM picker; description fill | ✅ | |
| I2 | Gross, Disc % / Disc value (value wins), net, live | ✅ | `FLD_CALC` |
| I3 | Tax per line, live while typing (TIDS_TAX_CALCULATE) | ✅ inv | `POST api/ui/data/{scr}/preview/{source}` runs the screen hook's own line computation (InvoiceHook: PROC_CALC_VALUE + TIDS_TAX_CALCULATE) in a rolled-back transaction; the form asks 0.5 s after the typed cells or the header change and fills Value / Tax by row. As on the old page, tax needs the stored header, so a new invoice shows it from its first save. SO / SR: no line tax on their old pages either |
| I4 | Tax / VAT breakdown under a line (OT_*_TAX components) | 🔧 | line detail rows from a lookup |
| I5 | Keyboard: Enter moves cell to cell, Enter on the last cell adds a line; Alt+N add, Alt+E export, Alt+P print; shortcuts help | ✅ | `MetaGrid` keyboard and shortcuts panel |
| I6 | Export, Import CSV, Print | ✅ | |
| I7 | Download an import template | ✅ | `MetaGrid` toolbar |
| I8 | Remove a line; FOC | ✅ | |

## Where each piece lives

| Feature | Engine / browser | Data |
|---|---|---|
| M2, M4 | `Metadata/UiMenuTxn.cs` (server checks the pick), `GET /api/ui/data/{scr}/doc-types`, list picker in `MasterPage.tsx` | `UI_MENU_SCREEN.MS_PARAMS` `txnCodes` / `txnType` — `db/ui/seed/sales_parity.sql` |
| L2 | `UiDataEngine.PageAsync` date range (`dateField`, `from`, `to`), presets in `lib/ui/listView.ts` | a list column with `FLD_LIST_KIND = 'date'` |
| L3, L4 | `MasterPage.tsx` exports (every page, up to 5,000 rows), `lib/ui/listView.ts` | — |
| L5 | `UiDataEngine` list formula columns (`ListCalcs`), tones in the list cell | `listStatus` fields in `sales_parity.sql` |
| L6 | list kinds `money`, `date` | `FLD_LIST_KIND` |
| H11–H13 | `FLD_SERVER` (db/ui/31): `UiCompiler.Server.cs` checks it at publish, `UiDataEngine.ServerValueAsync` runs it (rolled back), `POST /api/ui/data/{scr}/value/{field}`, the form asks when its fields change | `sales_totals.sql` |
| H14, H18, H20, I5, I7 | `PrettyDateInput`, `Reporting/ReportTemplate.cs` + `$label` rule, dirty tracker in `MasterForm`, `MetaGrid` keyboard / template | `sales_parity.sql` (print label) |
| H9 | `FLD_PULL` window (`PullWindow.tsx`) | `inv_item_pull.sql`, `sales_parity.sql` |

Tests: `UiListCalcTests`, `UiRowKeysTests`, `UiPullDefTests` (API); `listView.test.ts`, `pull.test.ts` (frontend).

## Acceptance on the live database (old page beside the new)

Run with a normal user on company 001, the same documents open in the old page (`/txn/INV/ISV` …) and the new one
(the menu). Tick each when it behaves the same.

1. Each Sales menu opens a screen; [ALL] and Van Sale Invoice ask for the document type first and list only that type.
2. List: the same documents, columns and statuses; search; every date preset and a custom range give the same rows;
   Excel and PDF hold what the list shows.
3. New invoice: division → customers; customer → its terms / currencies / salesmen (single ones picked); addresses
   filled; rate filled; required-field messages.
4. From a sales order: header filled; Item Pull lists the open lines; quantities capped; a second pull adds to the row.
5. Save (dry run first as SuperAdmin), then reopen: lines, values, tax and totals equal the old page's for the same input.
6. Confirm; the document locks; Print opens the PDF.
7. Sales Return against an invoice: Item Pull of returnable lines; over-return refused with the trigger's message.
8. Sales Order: create, edit, approve status in the list.
