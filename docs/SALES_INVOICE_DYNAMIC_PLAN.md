# Sales Invoice: dynamic design and the pull window — Plan

**Update, 2026-11-26:** Item Pull now saves the invoice first and pulls from several Sales Orders kept in
`OT_INVOICE_REF` (`FLD_PULL` "save" / "refs"; `docs/METADATA_UI_PLAN.md` §18, `db/ui/seed/inv_multi_so.sql`).
That closes the "unsaved quantity" gap below and lifts "one Sales Order in v1".

**Status, 2026-11-06:** Phase 0 is coded and uncommitted; its database step and dry runs are waiting.

**Read this first: `main` moved after this plan was written.** Commit `93a43aa` (2026-11-04) added a generic pull window: `PullWindow.tsx`, `lib/ui/pull.ts`, and the `FLD_PULL` keys `window`, `qty`, `match`, `button`, `title`. So:

- **Phase 1 is mostly done.** Where sections 2 and 3 below differ from that code, the code wins. What stays open: subtracting unsaved quantity from what is available, and telling the user when a pull hits `LKP_MAX_ROWS`.
- **The window is not switched on yet.** `db/ui/seed/apply_2026_11_04.sql` has not been run and `inv` is still v2.
- **Phase 0 changed.** Delivery country, city and area come from the order's customer, because an order has none. Loose quantity is a new `qtyLs` key beside `qty`. **Defect 4 (LC tax) is not changed:** the old page does the same, so it is an accounting decision to take with the user.

**Goal:** the Sales Invoice runs fully from metadata, and a user can pull lines from a Sales Order through a real window: tick lines, set quantities, add them to the invoice. The window is configured in the Screen Designer, with no SQL.

**Decisions taken:** first version pulls from **one Sales Order**. **Live tax per line, stock in the item picker, the credit-limit panel, attach shortcuts and CSV** are in. The **hand-coded page stays until sign-off**.

---

## 1. What the research found

**The invoice is already on metadata.** Screen `inv` (v2, 72 fields, 19 transaction variants) is published and its menus open `/ui/inv`, so users are on it today. The work is closing gaps, not moving the screen.

| Fact | Consequence |
|---|---|
| 11 invoices, all direct. No line has ever been linked to a Sales Order. 8 orders exist, 6 invoiceable. | Pull has never run on real data. The first real pull is a first-time event and needs care. |
| Metadata pull: picking an order **replaces every grid line at once**, with no choice of lines or quantities. | This is the core gap. |
| The hand-coded page has a real window, `ItemPullModal` (`SalesInvoice.tsx:2587`): tick, edit quantity, clamp to remaining, merge a second pull. Sales Return has a private copy. | Build the generic window from it, then retire both copies. |
| `FLD_PULL` can only be set by SQL. | The designer needs a Pull card. |
| The grid's `ItemPicker` already shows stock, and `MetaGrid` already has CSV import. | Those two items are small. |

**How pull works in the legacy ERP.** Header `OT_INVOICE_REF` rows list the orders; `PROC_SO_ROUGH_NEW` copies their lines into the work table `ERP_SO_ITEM_ROUGH`; the user ticks `SOI_PULL_FLAG` and enters `SOI_PULL_QTY`; a trigger on that table inserts `OT_INVOICE_ITEM`. That table is empty and nothing in the web app calls it.

**We will not use the work table.** It needs a saved invoice first, leaves state behind, and writes row by row at ~70 ms each. We keep its rules and do the work in the form, saving through the normal engine. `OT_INVOICE_REF` + `INVI_INVR_SYS_ID` remain the correct home if several orders are added later.

**Who owns the quantities.** `OT_INVOICE_ITEM_TRG01` calls `PROC_OT_INVOICE_ITEM_01` whenever `INVI_QTY_BU` changes, which maintains `SOI_INVI_QTY_BU` and refuses over-invoicing. The window is a convenience; **the database stays the authority**.

### Defects to fix first

| # | Defect | Effect |
|---|---|---|
| 1 | `REMAINING_QTY` is in **base units** but lands in the order's UOM | A 12-per-carton line pulls **12× too much**. Both pages have this. |
| 2 | `UI_V_SO_INVOICE_LINES` has no company column | An order id can read another company's lines |
| 3 | The order fill omits delivery name, country, city, area | Blank delivery address; tax reads delivery country |
| 4 | `InvoiceHook` sets LC tax equal to FC tax (`UiHooks.cs:325`) | Wrong on foreign-currency invoices. Legacy uses `GET_LC_AMT`. |
| 5 | Calculation failures fall back silently to qty × rate and tax 0 (`UiHooks.cs:99-112`) | A failed tax calculation looks like zero tax |
| 6 | Print fails on `RptInvoice.frx`; the fix sits unmerged on `claude/blissful-proskuriakova-d57ad4` (916b673) | Invoices can't be printed |

---

## 2. The design

**A pull is configuration on the reference field.** Extend `FLD_PULL` with an optional `window`, rather than a new table. Existing pulls keep today's behaviour, older code ignores the new key, and no designer table is added.

```json
{"into":"items","lookup":"doc_so_invoice_lines","param":"soh",
 "map":{"inviSoiSysId":"SOI_SYS_ID","inviItemCode":"ITEM_CODE","inviUomCode":"UOM_CODE",
        "inviQty":"QTY","inviQtyLs":"QTY_LS","inviRate":"RATE","inviDiscPerc":"DISC_PERC",
        "inviFocFlag":"FOC_FLAG","inviItemDesc1":"ITEM_DESC"},
 "window":{"title":{"en":"Item Pull"},
           "columns":[{"col":"ITEM_CODE","label":{"en":"Item"}},{"col":"ITEM_DESC","label":{"en":"Description"}},
                      {"col":"UOM_CODE","label":{"en":"UOM"}},{"col":"RATE","label":{"en":"Rate"},"kind":"money"}],
           "key":"inviSoiSysId","qty":"inviQty","qtyLs":"inviQtyLs",
           "remaining":"REMAINING_BU","units":"UNITS","mode":"merge"}}
```

**How it behaves**

1. Picking the order fills the header as it does now, but **no longer touches the grid**.
2. An **Item Pull** button sits beside Items on the form. It shows once a reference is picked, and hides on a confirmed invoice.
3. The window lists the order's open lines. Nothing is ticked at first. A ticked line's quantity starts at what remains and can be lowered, never raised past it.
4. **Available = remaining − what this unsaved form has already added for that line.** Saved lines are already counted by the database, so only the change since load is subtracted (the `children.ts` pattern, against `original.current`).
5. **Add** merges into an existing line with the same `key`, otherwise appends. Other lines are untouched.
6. Save goes through the normal engine. The trigger makes the final check.

A screen with no `window` keeps the old replace-on-pick behaviour, so Sales Return is unaffected until it opts in.

**What stays in code, deliberately:** tax and price logic stay in `InvoiceHook` and the database. Converting the hook to behaviours is not needed for anything requested, and carries real risk on the tax path.

---

## 3. Phases

Each phase ships on its own. **Order inside every phase: deploy code first, then apply metadata, then publish.** Live and local share one database and live picks up a publish within 15 s.

### Phase 0 — Fix the foundation (S)
- `db/ui/31_UI_V_INVOICE_PULL.sql`: add to the line view `COMP_CODE`, `UNITS` (`OM_ITEM_UOM.IU_UNITS`), `REMAINING_BU`, `QTY`, `QTY_LS`; add delivery columns to `UI_V_SO_INVOICEABLE`. **Keep `REMAINING_QTY` as it is** until `inv` is republished, because live's published snapshot reads it.
- `UiHooks.cs`: LC tax through `GET_LC_AMT`; a failed calculation refuses the save instead of writing zero.
- Bring in the print fix (916b673).
- Update `db/ui/seed/inv.sql`: `LKP_COMP_COL`, the map, the delivery fill. Re-run `27_INV_DOCUMENT_LAYOUT.sql` after it, or the layout is lost.

### Phase 1 — The pull window (M)
- `UiCompiler.cs` (pull block ~340): validate `window`. Also refuse `LKP_MIN_CHARS > 0` and any lookup param left unfed on a pull.
- `UiResolver.cs`: `ClientPull` carries columns and indexes.
- `UiDataEngine.cs`: tell the browser when a pull hit `LKP_MAX_ROWS`, instead of cutting silently.
- New `components/PullWindow.tsx`, built from `ItemPullModal`, plus `lib/ui/pull.ts` for available and merge logic with tests.
- `adapter.ts`, `MasterPage.tsx`: the button, and rows added through `setLines`. Use `latestRequest` so a slow reply can't overwrite a newer pick.

### Phase 2 — Live tax per line (M)
- New `POST /api/ui/calc/{scr}`: one round trip for the changed rows, reusing `LineValues`.
- Optional `CalculateAsync` on `IScreenHook`; `InvoiceHook` implements it.
- **Check first** that the tax function writes nothing in this mode; the old `/tax-calc` is the model.
- `MetaGrid`: 350 ms debounce. Also fires on UOM and Loose, which the old page missed. The totals card follows.

### Phase 3 — Remaining features (M)
- **Credit panel:** a registered panel `CreditLimit` (`panels.ts`, `UiRegistry.Components`) on the existing `credit-limit` endpoint. Document forms must learn to show a panel, since today only the master layout does.
- **Attach shortcuts:** new optional `FLD_ATTACH`, naming one of `customer | term | currency | salesman`, checked against a registry. Reuses the existing endpoints.
- **Stock:** already in `ItemPicker`. Verify it, and confirm it follows the header location.
- **CSV:** `importCsv` exists. Add export and a template, and make sure import never drops `inviSoiSysId`, which the old page does.

### Phase 4 — Screen Designer (M)
- A **Pull** card: choose the reference field, the lines list, the columns, quantity and remaining, and map the fields. No JSON. Reuse `Card`, `Pick` and `useTable` from `behaviours.tsx`.
- Add `FLD_PULL` to `JSON_COLS`, list pull lookups in the Lists tab, and carry pulls in templates.
- **Fix `buildRow` in `lookup.tsx`:** saving a pull's list through the wizard today resets it to 50 rows, or empties it.
- An Attach choice on the field panel and the Credit panel in Layout.

### Phase 5 — Sign-off (S)
- Move Sales Return to `PullWindow` and delete its private modal.
- Walk the side-by-side checklist with you. Only after your approval, retire `SalesInvoice.tsx` and its routes. `InvoiceController` keeps the endpoints still in use (`items`, `print`, credit) until they are moved.

---

## 4. Risks

| Risk | Handling |
|---|---|
| **Editing a saved pulled invoice.** Lines are deleted and re-inserted, so `PROC_OT_INVOICE_ITEM_01` reverses then re-adds the order's invoiced quantity. It should balance, but it has never run on real data. | A dry run covers create. **Edit needs one real test invoice, created only with your approval** on a test customer or order. |
| **Price check.** `TRG01` refuses a rate that differs from the customer's price list unless `INVI_RES_CODE` is set. | Pulled lines can hit `DIFFERENCE IN RATE`. Show the message on the line; check with a dry run. |
| **Confirm** procedures commit by themselves. | Never run in tests. |
| **Rule change:** picking an order no longer fills the grid. | Intended, but tell users. |
| **Unit conversion** relies on `OM_ITEM_UOM` having the row. | Inner join hides unconvertible lines, so use an outer join and flag them. |

**To confirm with you during Phase 0:** cash invoices only list customers with pay type `CR` (`doc_divn_customer`), and unconfirmed orders are currently pullable. Both match the old page, but neither looks intended.

---

## 5. Testing

- **Unit:** `lib/ui/pull.test.ts` (available, merge, base-unit caps); compiler checks in `tests/ERP.API.Tests`.
- **Database dry runs** (`ERP_DB_TESTS=1`, rolled back, on a draft pilot): full and partial pull; a carton UOM gives the right base quantity; over-pull refused by the trigger; another company's order refused; pulled tax matches the order's stored total (order 7: 40.5 + 2.03 = 42.53).
- **Browser:** the designer's Preview for the window, then the real form after deploy.
- **Every phase:** `npm run build`, `dotnet publish -c Release`, all tests, and the hosting files unchanged.

---

## 6. Not in this plan

Several orders on one invoice and delivery-note pulls (the design leaves room; `OT_DN_*` is empty and has no web screen); charges (`OT_INVOICE_EXP`, also absent from the old page); per-line tax breakdown; `ACT_PERM` enforcement; Arabic layout.
