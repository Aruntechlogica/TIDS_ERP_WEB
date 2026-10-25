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

## 2. Create the screen

1. Click **New** (top of the *Screens* list).
2. **Table or view**: type part of the name (e.g. `BANK`) and pick the table.
3. **Screen id**: a short lower-case id without spaces, e.g. `bank` or `bank_branch`. This id is permanent and appears in the URL `/ui/bank`.
4. **Title (optional)**: what users see, e.g. *Bank*. If you leave it blank, the title comes from the table name.
5. **Open it from a menu (optional)**: search and pick the menu now, or link it later (step 5).
6. Click **Create**.

The designer adds one field for every column, with a label and a widget guessed from the column, and puts the fields in a default layout. The screen is a **draft** (amber badge) until you publish it.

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
- **Lookup deps**: filter a dropdown by another field, e.g. cities of the chosen country: `[{"param":"citCouCode","field":"suppCouCode"}]`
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

The **History** tab lists every published version and its note.

---

## 9. Test it

1. Log in as a normal user (e.g. `ADMIN`) and select the company.
2. Open the menu from the sidebar, or go to `/ui/<screen id>` directly.
3. Create a record, then save, edit, search the list and delete.
4. **Open** (top of the designer) opens the screen in a new browser tab.

---

## 10. Quick checklist

- [ ] **New** → pick the table → screen id → Create
- [ ] **Fields**: labels, widgets, required, list columns, lookups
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
