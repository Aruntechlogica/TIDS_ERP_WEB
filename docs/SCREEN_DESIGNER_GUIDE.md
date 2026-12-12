# Screen Designer — create a screen and put it on a menu

Every data-entry screen in TIDS ERP Web is built from settings stored in the database (the `UI_*` tables). You don't write a page for each module. You describe the screen in the **Screen Designer**, publish it, and link it to a menu.

---

## 1. Before you start

| You need | Why |
|---|---|
| A **Super Admin** login (for example `SUPERADMIN`) | Only Super Admins can open **Screens** and publish. |
| The **table** (or view) the screen saves to, e.g. `OM_BANK` | The designer reads its columns to build the fields. |
| The **menu** that should open it, e.g. `ERPBANK` | The menu must already exist in the ERP menu master. |
| A normal user with a company (e.g. `ADMIN`, company `001`) | You need one to test saving. Super Admin has no company, so it can't save records. |

Open **Screens** in the left menu (`/admin/screens`).

---

## 2. Create the screen from a template

Click **New** at the top of the *Screens* list. A four-step wizard opens. It only closes when you click **Cancel** or **✕**, so a stray click won't lose your choices.

**Step 1 — Template.** Pick what kind of screen it is:

| Template | Makes | Example |
|---|---|---|
| **Master** | A list with search, and a form | Bank, Salesman, Item Group |
| **Transaction** | Header tabs (Document Info, More Info, Record Info), a Net Amount card, an **Items** window, and Save / Cancel / Close | Sales Order, Purchase Order, MRV |
| **Item grid popup** | Adds another Items-style grid to an existing transaction screen | An Expenses grid on MRV |

**Step 2 — Tables.**
- Search for and pick the table for each slot, for example the header table `OT_SO_HEAD` and the items table `OT_SO_ITEM`.
- For an *Item grid popup*, also pick the screen that gets the grid, and give the grid an id, e.g. `expenses`.

**Step 3 — Fields.** The template has already matched its standard fields to your columns. For example:
- Document No. → `SOH_NO`
- Document Date → `SOH_DT`
- Customer → `SOH_CUST_CODE`, shown as a customer dropdown
- Item → `SOI_ITEM_CODE`, Quantity → `SOI_QTY`, Rate → `SOI_RATE`

What you can do on this step:
- **Change a match:** pick a different column in the **Column** box, or pick *— not used —* to leave the field out.
- **Calculated fields** (Amount, Total Discount, the Net Amount card) are worked out from other fields. A calculated field is left out when a field it needs isn't there.
- **Key and link** shows how records are numbered and how the items link to the header. If the link isn't found, choose the column.
- **Other columns** lists the rest of the table. For each one choose *Leave out*, *Show on form* (*Grid column* for items), or *Fixed value*. A fixed value is saved on every record but never shown, e.g. `D`, `0`, or `today` for a date.
- A column marked **needs a value** is required by the database, so it can't be left out. Show it, or give it a fixed value.

**Step 4 — Name & menu.**
- **Title**, and **Screen id**: lower-case and permanent. It becomes the address `/ui/<id>`.
- Optionally pick the **menu** that opens the screen.
- For a Transaction, also enter that menu's **transaction code**, e.g. `SO` or `LPO`. The screen only shows and numbers documents of that code. Each extra menu can have its own code, set later on the Menus tab.

Click **Create screen**.

The screen is saved as a **draft** and opens in the designer. A violet badge shows which template it came from. Continue below to fine-tune it, then publish.

Screens built from the Transaction template work out the base-unit quantity and line value on save. They use the same database routines as the hand-built PO and MRV screens (`FN_GET_QTY_BU`, `PROC_CALC_VALUE`).

---

## 2b. Design it visually (tab **Builder**)

A screen opens on the **Builder** tab, which has three parts:

| Left: **Columns** | Middle: the form | Right: **Settings** |
|---|---|---|
| The table's columns that aren't on the screen yet. A red * means the database needs a value. With items grids, pick which table at the top. | The form as users will see it: tabs, sections, the summary card (top right on the form), each Items window, and a **Hidden fields** tray. | Plain questions about whatever you clicked. |

**Add and move fields**
- **Add a column:** drag it from the left onto a section (or onto an Items window for item columns), or click its **+**. It drops exactly where you release it.
- **Move a field:** drag it to another place, another section, or onto a tab's name to put it on that tab.
- **Hide a field:** drag it into **Hidden fields**. It is still saved, just not shown. Drag it back out to show it again.
- **Add a tab:** click **+ Tab** (it gets an empty section to drop fields into). **Add a section to this tab** adds another block.

**Field settings (right panel)**

| Question | What it sets |
|---|---|
| Label | Caption in English and Arabic. |
| What kind of field? | Text, Long text, Number, Amount, Quantity, Date, Date & time, Dropdown, Yes/No, Display only, Colour, and on items grids, Item picker and Unit picker. |
| Dropdown → From a master / A fixed list | Pick an existing list, make a **New list from a table…** (below), or type the choices (code and text). For a list that depends on another field or fills in others, say which fields — a red box means nothing feeds it yet; **Suggest** wires it from the table's foreign keys and column names. **Edit / try the list** opens the list itself. |
| Rules | Must be filled in; can be changed *Always / Only when new / Never*; Hidden; CAPITAL LETTERS; lowest and highest number; total under an items column. |
| Starting value | Empty, a fixed value, today, now, the logged-in company or user, the menu's transaction code, the next document number, a copy of another field, or (items) a field of the header. |
| Place | Which section or tab the field sits in. |
| Help for the user | Placeholder and help text. |
| In the record list | Show as a column, its header, and whether the search box finds it. |
| Calculated value | A formula instead of typing (below). |
| Conditions | *Show only when…*, *Locked when…*, *Must be filled in when…* (below). |

Click a **section** or **tab** to change its title (English and Arabic), fields per row (1–4), which tab it is on, whether it shows while creating a record, *Show only when…*, or its order (tabs: *Move left / right*). A section can be removed once its fields have been moved out. Removing a tab removes its empty sections too.

### New dropdown list (lookup wizard)

On a Dropdown field, click **New list from a table…** and answer:

1. **Where do the choices come from?** Search for a table or view, e.g. `OM_REASON`. Its size is shown.
2. **What is saved, and what is shown?** The code column and the name column are guessed for you. Tick any columns to show in smaller text.
   Also: an optional **Arabic name** column, and how each choice **reads** — `DXB - Dubai` (the default), `Dubai`, `Dubai (DXB)` or `DXB`.
3. **Which rows?**
   - *Only active rows* (when the table has a freeze flag).
   - *Only the logged-in company's rows* (when it has a company column).
   - *Depends on a field*, e.g. cities whose country matches the form's Country. On an items grid it may depend on a header field.
   - Any other conditions: is, is not, is more than, is at least, is less than, is at most, starts with, is empty, is filled in — compared with a value you type, **the signed-in user**, **the signed-in company**, **the user's group**, or **the menu's transaction code**.
4. **When one is picked, also fill in…** e.g. picking a supplier fills its VAT number.
5. **Speed.** *Automatic* loads small lists (up to 2,000 rows) once and keeps them in memory. Big lists, and lists that depend on another field, are asked of the server: the first 50 rows at once, and as the user types when there are more (after 2 letters on very big tables). A list narrowed per user is never kept in memory.
6. **Name.** Every screen can reuse the list under this name.
7. **Try it.** Type sample values for what the list depends on (e.g. `UAE`) and **Run**: the first 25 rows it would offer, checked exactly as Publish checks it — before anything is saved.

**Editing a list that exists** (**Edit / try the list** on a field, or the pencil on the **Lists** tab) opens the same wizard. The list keeps its name and the names of what it depends on, because other screens may use it: the wizard says which. Each screen keeps the list it was published with until it is published again.

### Dependent lists: Country → City → Area

A dropdown can depend on other fields of the form. The rule lives in two places, both in the database:

- **The list** (`UI_LOOKUP`) says what it can be narrowed by — the City list: *rows whose `CIT_COU_CODE` matches a value*.
- **The field** (`UI_FIELD.FLD_LOOKUP_DEPS`) says where that value comes from on this screen — the invoice address City: *the invoice address Country*.

So one City list serves the invoice address, the delivery address, the supplier and the documents' customer address.

To set one up: make the field a Dropdown, pick the list (or make one with *Depends on a field*), and choose the field it depends on. Usually you don't have to: dropping a column like `CUST_DEL_ARE_CODE` onto the form wires it to `CUST_DEL_CIT_CODE` and `CUST_DEL_COU_CODE` by itself (the same address block wins), and a screen generated from a table takes its dependencies from the table's composite foreign keys.

What users get:

| When | What happens |
|---|---|
| The parent is empty | The field says *Select Country first* and offers nothing. |
| The parent changes | Everything below it is cleared — City **and** Area — and the list reloads for the new value. A slow answer for the old value is dropped. |
| A record opens | Its stored values show with their names, even if a big list didn't load them; a value that isn't valid for its parent is shown with an amber note, never silently cleared. |
| The record is saved | The server checks every value that changed, or whose parent changed, against the same list: a City of another Country is refused with *City: 'MUS' is not valid for the selected Country.* Unchanged old values are left alone. |

The **Lists** tab shows every dropdown on the screen with what it depends on, and flags problems — a list nothing feeds (it would always be empty), a dependency on a field that isn't there, fields that depend on each other in a circle. **Wire missing dependencies** fixes what it can. Publish refuses the same problems.

No SQL is typed: the list only reads the table you picked, with the conditions you chose. Everything about the list — which table, which columns, the conditions, the speed setting — is stored in the database (`UI_LOOKUP`), so it is changed here, never in code.

**When the list needs a real query** (a join, a union, a calculation, "only rows still open"), write it once as a **database view** and point the lookup at the view. The query then lives in the database, where a DBA can change it without touching the app. Several lists already work this way: `UI_V_CURRENCY_BUY_RATE` (today's buying rate), `UI_V_PUR_TAX` (purchase tax codes), `UI_V_SO_INVOICEABLE` (orders still to invoice). A view is used exactly like a table in step 1, and can still take conditions and depend on another field.

Free-typed SQL is deliberately not accepted: a typed query can't be checked at publish, can't be bound safely against the values a user types, and can quietly scan a huge table. A view gives the same power with none of that.

### Which items the item picker offers (Items list)

The **Item picker** column of an items grid shows Item Code, Item Name, Barcode and Stock as the user types. Which items it offers is set on the column, under **What kind of field? → Items offered by the picker**:

- **Standard** (the default) — the built-in search: active items, not category 1, in stock at the document's location (service items always, with stock 100), 50 at a time.
- **Items list** — a list made here, with your own conditions. Pick one (e.g. `item_stock`) or click **New items list…**, then **Edit / try the list** to change its conditions.

An items list is an ordinary list (`UI_LOOKUP`) over a table or view, edited with the same wizard as a dropdown list:

| In the list | Becomes in the picker |
|---|---|
| The code column (*saved in the field*) | Item Code |
| The name column (*shown in the list*) | Item Name |
| Extra column `UOM_CODE` | fills the row's Unit when an item is picked |
| Extra column `BAR_CODE` | Barcode |
| Extra column `STOCK` | Stock |

The extra columns are found by name (or a name ending in `_UOM_CODE` / `_BAR_CODE` / `_STOCK`); the wizard ticks them for you when the view has them. The wizard always makes an items list **searched as you type** (by code or name, 50 at a time) — stock changes with every document, so it is never kept in memory.

The ready-made view **`UI_V_ITEM_STOCK`** has one row per company, location and item, with available stock (service items: 100 at every location), and columns for conditions: `ITEM_FRZ_FLAG`, `ITEM_CATEGORY`, `ITEM_IG_CODE` (group), `ITEM_IT_CODE` (type), `ITEM_MAKE_CODE`, `ITEM_BRAND`. The seeded list **`item_stock`** over it has today's rules as conditions, so choosing it changes nothing until you edit them:

- only active rows (`ITEM_FRZ_FLAG = N`) and only the logged-in company's rows (`COMP_CODE`);
- depends on a field: `LOCN_CODE` matches **Header: Location** (param `locn`);
- other conditions: `ITEM_CATEGORY` *is not* `1`, `STOCK` *is more than* `0`.

Examples: drop the stock condition to sell items that are out of stock; add `ITEM_IG_CODE` *is* `FOOD` for a food-only counter; add `STOCK` *is at least* `5`. The conditions also offer *is more than / is at least / is less than / is at most*.

What users get: the picker opens with the first 50 items and narrows as they type; with the location still empty it offers nothing (the list depends on it). **On save** the server checks every item that was typed or changed against the same list and conditions, at the line's location, and refuses one that isn't offered (*Item: 'X' is not valid for the selected Location.*). Lines already saved on the document are left alone, even if the item has since run out of stock.

Publish refuses an items list that is kept in memory (*Load once*), and warns when the list has no `STOCK`, `UOM_CODE` or `BAR_CODE` column (that picker column stays empty / the unit isn't filled) or waits for typed letters before it shows anything. Setup on a new database: run `db/ui/32_UI_V_ITEM_STOCK.sql`, then `db/ui/seed/item_stock_list.sql`.

### Formulas (Calculated value)

Click **Set** under *Calculated value* and build it like a calculator:
- Click fields, numbers, **+ − × ÷** and brackets, e.g. `Quantity × Rate − Discount`. **⌫** removes the last one.
- On the form, **Σ The total of a grid column** adds up an Items column, e.g. `Σ Items › Net Value`.
- **If … otherwise …** gives a different formula by condition, e.g. *if Discount is more than 0: Discount, otherwise Quantity × Rate × Disc % ÷ 100*.
- **Round to N decimals** (3 for amounts).

Click **Use this formula**. The field becomes read-only, because users never type a calculated value. **Stop calculating** makes it typed again.

**+ Calculated field** (under the column list) adds a value that isn't stored, such as a total shown on the form.

### Conditions (rules as sentences)

*Show only when…*, *Locked when…* and *Must be filled in when…* are written as sentences:
- *Customer Type* **is** *Credit*
- *Amount* **is more than** *0*
- *Active* **is on**
- *Remarks* **is filled in**
- *Code* **is one of** *A, B, C*

Add more conditions and choose **All of these** or **Any of these**. The form and the server check the same rule.

Rules and formulas written by hand still work. If one is too complex to show as sentences, the panel shows it as it is and offers to replace it.

**Advanced…** opens the full table view (tab **Fields**) for anything not asked here.

Changes collect in **Save N** at the top, exactly like the table views.

**Preview** saves your changes, builds the draft, and shows the real form: tabs, summary card, Items window, buttons. Saving is switched off there. Click **Refresh** after more changes. Dropdowns list data only for fields that are already published.

---

## 2c. Buttons on a record (tab **Buttons**)

Beside Save and Close, a saved record can carry buttons of its own — **Confirm**, **Post**, **Print**. Until now each one had to be written in SQL; the **Buttons** tab adds them.

Two kinds:

| Button | What it does |
|---|---|
| **Run a database procedure** | Runs one of your existing PL/SQL procedures, e.g. `PROC_TIDS_OPR_CONFIRM`. |
| **Open a document** | Opens what an address on the server returns — a print-out or PDF. Put a field in `{ }` and the record's value is used, e.g. `/api/invoices/{invhSysId}/print`. |

**Adding a procedure button**
1. Click **Run a database procedure**.
2. **Search for the procedure** by name. Only procedures that exist in this schema are offered.
3. Its **parameters appear by themselves**, with their types. For each one, say what fills it: a field of this record, a fixed value, the logged-in company or user, the menu's transaction code, today's date, or the date and time now. **Suggest** fills in the ones whose names match a column.
4. Set the **label** (English and Arabic), an **icon** and the **order** on the form.
5. **Ask first** gives a confirmation message, e.g. *"Confirm this invoice? It posts the stock."*
6. **Only available when…** hides or greys the button by a condition, written as sentences — e.g. *Status is empty*, so Confirm only shows on a document that isn't confirmed yet.
7. **Who can press it** ties the button to a menu permission (who may change, who may print…). The server checks it again when the button is pressed, so it can't be bypassed.

Everything is checked when you publish: the procedure must exist, and **each parameter name must be one the procedure actually takes** — a typo is reported as *"PROC_X has no parameter 'NOPE' (it takes SOSYSID)"*, rather than failing later in front of a user. The condition and the fields are checked the same way.

Buttons travel with a template saved from the screen, and the template review offers them like anything else.

---

## 2d. What the screen does on save (tab **Behaviours**)

A transaction screen needs some logic on save. Until now each document type needed a developer for it; the **Behaviours** tab switches it on and maps it instead. Each card has a switch, plain choices (★ = needed), and **Suggest**, which fills the choices from the column names.

| Behaviour | What it does | You choose |
|---|---|---|
| **Document numbering** | Gives a new document the next number for its transaction code: from the company's number range (OM_TXN_DOC_RANGE), or the next free number. Can also take the code from the menu, show each menu only its own code's documents, and fill an accounting month. | The number field, the transaction code field, what happens when the code has no number range, and the two menu switches. Optionally, the accounting month field and the date it comes from. |
| **Line calculation** (per Items grid) | On save, works out each line's quantity in the base unit and its value with the ERP's own routines (`FN_GET_QTY_BU`, `PROC_CALC_VALUE`), the same numbers the desktop ERP stores. | Which fields are the item, unit, quantity, rate, value and so on. Loose quantity, discounts and base-unit quantity are optional. |
| **Tax** (per Items grid) | The ERP's tax triggers write each line's tax when lines are saved. This shows it on every line when a document is opened, and the totals add it up. | Where to show it. *Add Tax Value and Tax columns to the grid* creates the columns. Also: the tax table (e.g. `OT_PO_TAX`) and its header id, line id, amount and code columns. |
| **Reference document** | For documents raised against another one (an MRV against a PO, a return against an MRV). On save it finds that document by code and number in this company, keeps its id, and links each line to the same item on it. A wrong number, or an item not on that document, stops the save with a message on that field. When a document is opened, it can also show the referenced document's date. | The fields holding its code, number and id; *only when* (e.g. Reference From is GRN); its table and columns; what to show; and, for linking lines, the grid, item field, linked-line field and that table's line columns. |

- **Checked on publish:** every field, table and column you choose is checked when you publish, so a wrong choice is reported then and never reaches users.
- **Built-in templates:** screens made from the **Transaction** template switch on *line calculation* and *tax* automatically. The tax table is found by the house naming: `OT_SO_ITEM` → `OT_SO_TAX`.
- **Saved templates:** a template saved from a screen carries its behaviours.

---

## 2e. Your own templates

### Save a screen as a template
Click **Save as template** at the top of a screen:
- Give it a **name** and a **description**. They show in the New screen wizard.
- Optionally note **what is in this version**.

Everything comes along: the tabs, sections, fields, labels, rules, formulas, starting values and list links.

Fields are matched by column name **without the table prefix**. A template saved from a Purchase Order (`PH_SUPP_CODE`, `PI_QTY`) therefore fits MRV (`GH_SUPP_CODE`, `GI_QTY`) or any table that uses the same names. Fields whose column the new table doesn't have are simply left out.

### New versions
On a screen that is linked to a saved template, **Save as template** offers **Update "<template>"**. That saves the screen as the template's next version (v2, v3…), and every version is kept.

### Templates manager
The template button next to **New** in the *Screens* list opens all templates, with:
- what each one is, its version, which screen it was saved from, and how many screens use it (and how many still have changes to review);
- **Versions:** every version with its note. **Roll back** makes an old version current again as a new version, so nothing is lost;
- **Rename** and **Hide / Show:** a hidden template stays out of the wizard, while screens built from it keep working;
- **Delete:** saved templates only. Built-in ones can only be hidden, and change with the app.

### Review and republish
When a template gets a new version, screens built from an older one show a **violet dot** in the Screens list and a banner: *"The … template has changed"*. Click **Review changes** to see what changed since this screen's version:
- **New** fields and sections are added if the screen's table has the column;
- **Changed** ones list what changed (label, field type, formula, rule…);
- **Removed** ones are switched off on this screen, never deleted.

New and changed items are ticked; removals are your decision. Click **Bring in N changes**, or **Keep this screen as it is** to mark it up to date without changing it.

What you bring in becomes draft changes, and the publish box opens. Check them, then **Publish**: users only see the changes once you do. Screens that don't review keep working exactly as before.

---

## 2f. Add a totals card (button **Totals card**)

A document's totals card is the block at the **top right**: the amounts above, and the amount the
customer pays in large type at the bottom. It is not special — it is simply the one section that sits
on **no tab**, holding a read-only field per amount, each one the total of a column of the items grid.

Screens built from **Transaction** (or from a saved document template) come with it. For a screen
that has an items grid but no card, the **Totals card** button at the top of the screen builds one:

1. Pick the **grid** the amounts come from, and the card's **title** (what shows in its header; the
   currency sits beside it).
2. Each row — *Net Amount, Gross Amount, Discount, Tax* — is matched to a grid column for you.
   Change any of them, or choose **leave this row out**. The **first** row is the amount payable.
3. **Stored in** writes that total to a column of the header table on save, so reports and other
   screens read it. Left as *Shown only*, the amount is worked out for display.
4. Click **Add N rows**. They arrive as unsaved changes: look at the card in the **Builder**, then
   **Save** and **Publish**.

Two things to know:

- A row whose column the screen hasn't got is left out. **Tax** usually is, until you switch on the
  **Tax** behaviour (tab *Behaviours*), which fills a tax value per line; add the row afterwards.
- A screen has only one card, so the button is hidden once it has one. To change a card you have,
  edit its section in the **Builder** — **+ Calculated field** adds another amount, with a **Σ** total
  over a grid column.

The card's rows come from the built-in **Totals card** template (layout *panel*), so what it suggests
is data, not code: the Templates manager lists it like any other.

---

## 2g. Many masters at once (button **Masters from tables**)

The table button next to **New screen** lists every master menu that has no screen yet — Price List, Location,
Bank, Item Brand, Technician … — with the table it most likely maintains.

1. **Check the rows.** *sure* and *likely* rows start ticked. *guess* rows name a table from the menu's name, and
   *find table* rows have none yet: type part of the table's name and pick it. The **Screen id** becomes the
   address `/ui/<id>`; **Menus** are the menu ids that should open it (several, comma-separated).
2. **Publish each screen** (ticked by default): each screen goes live as soon as it is made, and its menus open it.
   Untick it to get drafts you review first.
3. Click **Create N screens**. Each row reports as it finishes:
   - **Live v1** — done; **Open** takes you to it in the designer to refine labels and layout;
   - **Draft** — made, but Validate found a problem (shown); open it, fix it, publish;
   - **Already there** — a screen with that id exists; it is left as it is (missing menu links are added);
   - a red message — nothing was made (e.g. no such table); correct the row and run again.

Every screen is built from the **Master** template, exactly as *New screen → Master* would: a searchable list and
a form with every column, foreign keys as dropdowns, the company column filled from the login. A menu that
already opens another screen is never taken over — the row says so.

## 2h. Pulling lines from another document (Item Pull)

A field that picks a reference document — the Sales Invoice's **Sales Order** — can bring that document's
lines over. There are two ways, set in the field's pull (`FLD_PULL`):

- **At once:** picking the order replaces the Items with all of its open lines.

A pulled line gets what the reference has (item, unit, quantity, rate…); every other column starts from its **Starting value**. A line column whose starting value is *a header field* takes it from the header — the Sales Return's line **Reason** starts from the header Reason, because an invoice line has no reason. When such a column is required and the header field is still empty, **Item Pull** asks for it first (*Choose Reason first — every pulled line takes it.*) instead of failing on save.
- **In a window** (`"window": true` — the Sales Invoice works this way): picking the order fills the header only.
  **Item Pull** (beside Items, and in the Items window) lists the order's open lines; tick lines, change a
  quantity — never more than is left — and **Pull**. Pulling a line again adds to its row instead of repeating it.
  The lines are saved with the invoice (**Save / Update**), and its tax is worked out then.
- **Saving first** (`"save": true`): **Item Pull** saves the document before the window opens (a new invoice is
  created, even with no lines yet), and every pull is saved at once. The window stays open; what is left on the
  order is read again after each pull, so a line can never be pulled twice by mistake. **Close** shows the Items.
- **From several documents** (`"refs"` — the Sales Invoice works this way): the window lists the invoice's
  **Sales orders** on the left — the one picked on the header first — and **Add sales order** offers the other
  open orders with the same order type, customer, currency, location and division. Click an order to see its
  open lines on the right and pull them. The orders are kept in `OT_INVOICE_REF`, and each pulled line remembers
  its order (`INVI_INVR_SYS_ID`). An order can be removed (×) only while no invoice line comes from it.

**Set it up in the Builder.** Click the reference field (a dropdown on the header, such as **Ref No.**). Under
**Pull lines**, open **Pull lines into a grid** and click **Set up a pull**, then answer four steps:

1. **Grid to fill**: the grid the lines go into (Items).
2. **List of lines**: a list that is narrowed by the picked document (the open lines of one Sales Order), or
   **New list from a table or view…**. The list must be *live*. If it is kept in memory, click **Make it live**.
   If the list takes more than one value, choose which one the picked document fills.
3. **Columns**: for each grid field, the list column that fills it. **Suggest** matches them by name
   (`INVI_ITEM_CODE` ↔ `ITEM_CODE`). Picking a column the list doesn't send yet adds it to the list for you.
4. **How the lines arrive**: **Fill the grid at once**, or **Pick lines in a window**. With the window, choose
   the **Quantity** (capped at what is left), an optional **Loose quantity**, the **Same line** field (pulling
   that line again adds to its row) and the **Button** and **Window title** texts in English and Arabic. Switch
   on **Save the document when the window opens and after each pull** to save first.
5. **One document or several** (window only): **The picked … only**, or **Several, added in the window**. For
   several, answer:
   - **Kept in**: one of the screen's own lists (a CHILD source over the references table — for an invoice,
     `OT_INVOICE_REF`). The screen must have that list first.
   - **Documents that can be added**: a live list of documents (for an invoice, `doc_so_for_invoice` over the
     open orders), or **New list from a table or view…**. Under **Only documents with the same …**, choose the
     header field that narrows each of its values (order type, customer, currency …).
   - **A picked document fills**: which list column fills each field of the references list. **Suggest** fills
     the document id from the list's own value and the number from its `…_NO` column.
   - **The document's id** — the field the list of lines reads (step 2's value) — and optionally the **Grid field
     that keeps the document a line came from**.
   - The **Add button** and **Heading of the list** texts.

   Several documents always save first: the references are rows of the saved document.

The card lists anything Publish would refuse; it says **Ready** when the pull is complete. **Preview** shows the
button and the window with the draft's settings. **Remove the pull** switches it off. The list of open lines
is usually a database view written by a DBA (the designer can't create views); the card does the rest.

## 2i. A master's own lists (side rail)

Customer, Supplier, Item, Item Group, Item Type and Division show their lists — payment terms, banks, UOMs,
barcodes, sub groups, departments … — as buttons on the right-hand rail. Each opens a grid; changes are saved
with the record, row by row. They are ordinary designer content: a list is a *child* table with its own
section (Layout tab), and its columns are fields of that table (Fields tab, pick the list in the source box).
A key column such as an item's UOM can be typed on a new row only; to change it, remove the row and add another.

---

## 3. Shape the fields (tab **Fields**)

Each row is one field. Change a value, then click **Save** at the top; the button shows how many changes are unsaved.

| Column | What it does |
|---|---|
| ↑ ↓ | Order of the field on the form. |
| Label / Label (AR) | Caption in English and in Arabic. |
| Widget | `text`, `number`, `money`, `qty`, `date`, `datetime`, `toggle`, `select`, `lookup`, `textarea`, `color`, `display` (read-only). |
| Section | The section or tab the field sits in (see step 4). |
| Req. | Field must be filled in. |
| Edit | `always`, `on create` (locked after the first save, which suits codes), or `never`. |
| Hide | Keep the column but don't show it. |
| List / List header | Show it as a column in the record list, optionally with a shorter header. |
| Search | The list search box also searches this field. |
| 🗑 | Remove the field from the screen. The database column is not touched. |

Click **›** on a row for more settings:

- **Placeholder, Help text, Max length, Upper-case**
- **Lookup (dropdown source)**: picks values from another master, e.g. currency or supplier.
- **Default**, in JSON:
  - `{"const":"N"}` is a fixed value;
  - `{"ctx":"compCode"}` is the logged-in company;
  - `{"today":true}` is today's date;
  - `{"menu":"txnCode"}` is a value passed in by the menu.
- **Options** for a `select`: `[{"value":"C","en":"Cash","ar":"نقدي"}]`
- **Lookup deps**: filter a dropdown by another field, e.g. cities of the chosen country: `[{"param":"citCouCode","field":"suppCouCode"}]`. Every param of the list must be fed; on an items grid a field may name a header field as `"$parent.<field>"`.
- **Lookup fill**: copy columns when a value is picked: `{"sohCustName":"CUST_NAME"}`
- **Show only when / Read-only when / Required when**: rules such as `{"==":[{"var":"custType"},"C"]}`
- **Switched off**: hides the field everywhere without deleting it.

To bring back a column you removed earlier, pick it in the box at the top right of the tab and click **Add**.

**Item lines (grids).** On a document screen with item lines, such as Purchase Order or MRV, use the **source** drop-down at the top left of the tab. It switches between the header table (MAIN) and each line table (for example `items`).

---

## 4. Arrange the layout (tab **Layout**)

Sections group fields on the form.

1. To add a section, type an id (e.g. `bankInfo`) and click **Add section**. Then fill in **Title** and **Order**.
2. **Kind**:
   - `SECTION` is a block of fields.
   - `TAB` is a tab heading. Put sections inside it with **On tab**.
3. The **document style** (the Sales Order look, with tabs, a totals panel on the right and an Items button) is used when the screen has `TAB` sections:
   - A tab with no sections inside it holds its own fields.
   - A section that isn't on any tab and isn't a grid becomes the **summary/totals panel**.
4. **On create**: the section shows only while creating a new record.
5. **Off**: hide the whole section.

Then go back to **Fields** and set each field's **Section**.

---

## 5. Assign the screen to a menu (tab **Menus**)

1. In **Find a menu to link**, type the menu name or id (e.g. `ERPBANK`).
2. Pick it from the list. If the menu already opens another screen, the list says *now opens …*, and linking moves it to this screen.
3. **Active**: on = the menu opens this screen. Off = the menu goes back to its old screen. Use Off to roll back without deleting anything.
4. **Params (JSON)**: values passed to the screen. Mostly this is the transaction code, so one screen can serve several menus:
   - `{"txnCode":"LPO"}` on the *Local Purchase Order* menu
   - `{"txnCode":"CPO"}` on the *Cash Purchase Order* menu

   A field whose default is `{"menu":"txnCode"}` picks this up.
5. Click **Save**.

### Give users the menu

Linking only decides **which screen** a menu opens. Users still need **access** to the menu:

1. Open **Menu Permissions** (or **Menus** in the admin sidebar).
2. Pick the user or user group.
3. Tick the menu (view / add / edit / delete as required) and save.

The menu then appears in that user's left sidebar after they log in again or refresh.

---

## 6. Variants (tab **Variants**, optional)

Change the screen for one company, user group, menu or transaction code without copying it.

| Change | Of | For | Value | Changes (JSON) |
|---|---|---|---|---|
| FIELD | `suppVatNo` | company | `002` | `{"hidden":true}` |
| FIELD | `custName` | user group | `ASIF` | `{"label":{"en":"Client"}}` |
| SCREEN | whole screen | txn code | `PRN` | `{"title":{"en":"No Tax Purchase Return"}}` |

When several variants apply, the most specific one wins: menu or txn first, then company, then group. Tick **Off** to pause a variant.

---

## 7. Settings (tab **Settings**)

- **Title** and **Title (AR)**, **Subtitle**, **Icon**.
- **Row headline field**: the field shown as the record's name in lists.
- **Rows per page**.
- **Screen switched off (frozen)**: hides the screen everywhere.
- **Server hook**: extra save logic written by developers in C# (`UiHooks.cs`), for example document numbers and tax lines. This is read-only here.
- **Delete screen**: removes the design only. The table and its data are kept.

---

## 8. Validate and publish

1. Click **Validate**. Fix every red error; amber warnings are advice.
2. Click **Publish**, type a short note in **What changed?** (e.g. *Added Bank screen*), then press Enter.
3. The badge turns green, e.g. **Live v1**. Users get the new version the next time they open the screen.

Changes you save but don't publish stay in the draft. Users keep seeing the last published version.

A problem that names a field or section — *"field 'items.piQty': …"* — is a **button**: click it and the designer opens the Design view, selects that field and shows its settings. A problem about a behaviour opens the Behaviours tab.

The **History** tab lists every published version and its note.

### Saving, discarding, and not losing work

- **Save** (or **Ctrl+S**, ⌘S on a Mac) saves every change you made since the last save. The button shows how many are waiting.
- **Discard** throws those changes away and puts the screen back to the last saved draft. It asks first.
- If you try to close or reload the browser tab with unsaved changes, the browser warns you. Unsaved changes live only in your tab, so they are lost if you ignore the warning.

---

## 9. Test it

1. Log in as a normal user (e.g. `ADMIN`) and select the company.
2. Open the menu from the sidebar, or go to `/ui/<screen id>` directly.
3. Create a record, then save, edit, search the list and delete.
4. **Open** (top of the designer) opens the screen in a new browser tab.

---

## 9b. Speed

Metadata screens are **not** slower than hand-written ones, because the work happens when you publish, not when a user opens the screen.

| | What happens | Measured |
|---|---|---|
| **A user opens a screen** | The server hands over the version compiled at publish, from memory. No metadata is read from the database. | ~20 ms |
| **The app loads after login** | The Screen Designer, the document screens and the charts are downloaded only when first opened, so they are not part of the login download. | about a third of what it was |
| **Opening a screen in the designer** | Every draft row comes in one database round trip. | ~0.35 s |
| **Validate / Publish** | Compiles the whole screen and checks every field, table and column. | ~1.5–2 s |

What the designer reads about your tables (their columns, sizes and indexes) is kept for **one minute**, because those barely ever change and the database is far away. So if someone adds or drops a column while you are working, the designer may take up to a minute to notice it.

Nothing here is cached for users: they always get the published version, and the moment you publish, everyone picks it up within about 15 seconds.

---

## 10. Quick checklist

- [ ] **New** → template → tables → check the fields → name & menu → Create screen
- [ ] **Builder** (or **Fields**): drag the columns you need, set labels, types, rules and starting values
- [ ] **Layout**: sections or tabs, then set each field's Section
- [ ] **Menus**: link the menu, set Active and Params → **Save**
- [ ] **Menu Permissions**: give users or groups access to the menu
- [ ] **Validate** → **Publish** (with a note)
- [ ] Test as a normal user with a company

## Troubleshooting

| Problem | Fix |
|---|---|
| Menu still opens the old screen | The link isn't Active, or the screen isn't published. |
| Menu doesn't show in the sidebar | The user has no permission for that menu (Menu Permissions). |
| "Company is required" on save | You are logged in as Super Admin. Use a user with a company. |
| A field I added doesn't appear | Check **Hide**, **Switched off**, its **Section**, and any **Show only when** rule, then publish again. |
| Publish button gives 403 | Your user isn't a Super Admin. |
| A document number or tax isn't calculated | That needs a server hook. Ask a developer. |
| The item picker shows no items, or no stock / barcode | With an **Items list**: is the header's location filled (the list depends on it)? Does the list have `STOCK`, `BAR_CODE`, `UOM_CODE` extra columns? Publish lists these as warnings. Switch back to **Standard** for the built-in search. |
