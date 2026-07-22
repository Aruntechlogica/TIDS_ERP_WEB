# Menus & Master Screens

How the menu-driven navigation works, and the config-driven **master screen engine** built on top of it.

---

## Part 1 — How the menu system works

The sidebar is not hard-coded. It is rendered from the legacy `ADM_MENU` table, scoped to the
logged-in user's group **and** active company, mirroring the old desktop `frmMain.vb LoadCacheMenus`.

### 1.1 Data model

| Entity / Table | Purpose |
|---|---|
| `AdmMenu` / `ADM_MENU` | The menu catalogue (the tree itself). |
| `AdmGroupMenu` / `ADM_GROUP_MENU` | Which menus a **group** may see + per-menu operation flags (`GM_ALLOW_INSERT/UPDATE/DELETE/VIEW/PRINT/MAIL/EXPORT`). |
| `AdmGroupMenuComp` / `ADM_GROUP_MENU_COMP` | Which menus a group may see **in a specific company** (`CompCode`). This is the grant actually read at runtime. |
| `AdmUserMenu`, `AdmClientMenu`, `AdmCompanyMenu` | Finer user / client / company level menu overrides. |
| `AdmUserFavMenu` / `ADM_USER_FAV_MENU` | A user's pinned favourites. |

**Key `AdmMenu` fields** (see [AdmMenu.cs](../src/ERP.Domain/Entities/AdmMenu.cs)):

- `MenuId` — primary key.
- `MenuScrName` — display name shown in the sidebar.
- `MenuParentId` — parent menu id; `'*'` means a root node.
- `MenuActionType` — `M` = container/folder, `C` = form/screen, `R` = report, `N` = none. `R` and `N` are **hidden** from the web nav.
- `MenuWebAcess` — `'Y'` to appear on the web (others are filtered out).
- `MenuDispSeqNo` — ordering among siblings.
- `MenuTxnModule` / `MenuTxnType` / `MenuTxnCode` — optional transaction linkage for form menus (`F` = Finance, `O` = Operation).

> Oracle has no boolean type — flags are stored as `'Y'`/`'N'` strings and mapped to bools in code.

### 1.2 Backend — resolving a user's menus

`GET /api/menu/my-menus` — [MenuController.cs](../src/ERP.API/Controllers/MenuController.cs)

1. Identify the user (`AdmUser`); SuperAdmin (`USER_IS_SUPER_ADMIN = 'Y'`) sees the whole tree.
2. Load `ADM_MENU`, keep only `MenuActionType NOT IN ('N','R')` and `MenuWebAcess = 'Y'`.
3. Compute each node's depth (`MenuLevel`) by walking `MenuParentId` (the legacy `CONNECT BY` LEVEL).
4. For a standard user: read the allowed `MenuId`s for their group scoped to the **active company**
   from `AdmGroupMenuComp` (the active company comes from the signed `CompCode` JWT claim, set when the
   user picks a company). Falls back to `AdmGroupMenu` if there is no company mapping.
5. Walk **up** the tree from each allowed menu so parent containers are included.
6. Return an ordered, flat list (`MenuLevel` + `MenuDispSeqNo`).

Because menus are scoped to the active company, switching company re-issues the token and reloads the menu.

Admin maintenance lives in [MenusController.cs](../src/ERP.API/Controllers/MenusController.cs)
(`/api/menus/*` — menu CRUD, group assignment, permissions, txn lookups) and
[AdminController.cs](../src/ERP.API/Controllers/AdminController.cs).

### 1.3 Frontend — rendering the sidebar

[MainLayout.tsx](../frontend/src/components/MainLayout.tsx):

1. `fetchMyMenus()` loads the flat list.
2. It's turned into a tree via `MenuParentId` and rendered recursively (collapsible containers, leaf links).
3. Each leaf's target is resolved by `hrefFor()` → `routeForMenu(menuId, menuScrName)`.
4. Favourites (pinned menus) render in their own section at the top.

### 1.4 Menu → page resolution

[menuRoutes.ts](../frontend/src/lib/menuRoutes.ts) — `routeForMenu()` resolves a menu to a route in this order:

1. **`MENU_ROUTES`** — an explicit `MenuId → path` map (most stable; use to pin a specific menu).
2. **Master registry match** — if the menu's name slugifies to a registered master key
   (e.g. `"Company"` → `company`), it resolves to `/m/company` automatically. **This is why building a
   master + registering its config is all that's needed to light up the sidebar link.**
3. Legacy name-based fallbacks (`/users`, `/menus`).
4. `null` → the leaf shows a safe no-op (`'#'`) until its screen is built.

---

## Part 2 — Config-driven Master Screens (built this session)

### 2.1 The problem

Every "menu-wise page" (Company, Currency, Country, Division, Salesman, Terms, and the
Customer/Supplier/Item/Location groups — 20-40 screens) previously had **no page** — the sidebar links
went nowhere. Hand-writing a controller + API client + component per master does not scale.

### 2.2 The solution — one engine, config per master

A generic engine on both ends. Adding a master = **one backend registry entry + one frontend config +
one menu-route mapping**. No new controller or component.

```
Sidebar link ──(routeForMenu)──▶ /m/company
     ▼
App.tsx route  ──▶ MasterPage (list)  |  MasterForm (new / edit)
     ▼                                   ▼
lib/masters/registry.ts (MasterConfig)   lib/master.ts (generic API client)
     ▼
GET/POST/PUT/DELETE /api/master/company
     ▼
MasterController ──(MasterRegistry)──▶ EF Set(FmCompany) ──▶ FM_COMPANY (Oracle)
```

### 2.3 Backend

**[MasterRegistry.cs](../src/ERP.API/Masters/MasterRegistry.cs)** — the whitelist of masters.
Each `MasterDef` declares the entity type, key property, display property, editable fields, `Y/N` flag
fields, and optional audit columns. The **Company** master is registered against the existing
`FmCompany` entity (`FM_COMPANY`).

**[MasterController.cs](../src/ERP.API/Controllers/MasterController.cs)** — one generic controller at
`/api/master/{key}` with list / get / create / update / delete. It uses reflection over
`ERPDbContext.Set(Type)` so it **reuses EF's existing column mapping** for `FM_COMPANY` — no raw SQL.

- Table/column identifiers come only from the server-side registry (never the request) → no injection surface.
- Oracle `'Y'/'N'` flag columns are surfaced to the client as bools.
- Audit columns (if the table has them) are stamped from `ICurrentUserService`.
- Follows existing conventions: materialise then map in memory, null-check a fetched key instead of `AnyAsync` (avoids ORA-00904).

### 2.4 Frontend

| File | Role |
|---|---|
| [lib/master.ts](../frontend/src/lib/master.ts) | Generic API client (`listMaster`, `getMaster`, `createMaster`, `updateMaster`, `deleteMaster`). |
| [lib/masters/registry.ts](../frontend/src/lib/masters/registry.ts) | The `MasterConfig` map — columns, form fields, sections, search keys. Company config lives here. |
| [components/MasterPage.tsx](../frontend/src/components/MasterPage.tsx) | The whole UI: the **list** page, the **create/edit** page (`MasterForm`), the field renderer, and the Company **revenue** section. |
| [App.tsx](../frontend/src/App.tsx) | Routes `/m/:key`, `/m/:key/new`, `/m/:key/:id/edit`. |

**List page** — a single card whose header holds the whole toolbar (title + count, search, refresh,
**New** button); a table driven by `config.columns` with Edit / Delete per row; delete confirm dialog; toasts.

**Create / Edit page** (`MasterForm`) — a **single unified card**, rendered inside the main layout (not a modal):

- Card header with a real **back button** + title + breadcrumb.
- Fields grouped into **sections** (from `field.section`); a section with ≥3 fields spans the full width,
  smaller sections sit side by side — so all sections fit in one layout.
- Footer with Cancel / Save.
- Field types supported: `text`, `number`, `select` (SearchableSelect), `toggle` (⇄ `Y/N`), `textarea`, `color`.
- Client-side validation (required, maxLength) mirrors the DB limits; the server re-validates.

**Company revenue section** — when **editing a company**, a **Revenue** panel appears as a section
**inside** the form card (right side): a headline KPI with YoY %, an accent-tinted mini area chart
(Recharts), stat tiles, and a "View full report" link.

> ⚠️ **The revenue figures are SAMPLE data** (deterministic per company code), clearly tagged `Sample`.
> There is no revenue API yet. To make it real, add an endpoint (e.g.
> `GET /api/master/company/{code}/revenue`) that aggregates the `FM_*` finance tables and point
> `buildRevenue()` at it — the panel UI stays the same.

### 2.5 Company master — fields

Backed by `FM_COMPANY`. Editable columns: `COMP_CODE` (key), `COMP_NAME`, `COMP_SHORT_NAME`,
`COMP_NAME_IN_AR`, `COMP_ADD_1`, `COMP_VAT_NO`, `COMP_BACKGND_COLOR`, and the `COMP_FRZ_FLAG` freeze flag
(`'Y'` hides the company from the switcher). This is the same table the header **Company Switcher** reads,
so edits are reflected there immediately.

---

## Part 3 — How to add a NEW master (the payoff)

Example: adding a **Currency** master.

1. **Backend** — add one entry to `MasterRegistry.Defs` in
   [MasterRegistry.cs](../src/ERP.API/Masters/MasterRegistry.cs):
   ```csharp
   ["currency"] = new MasterDef {
       EntityType = typeof(FmCurrency),
       KeyProp = nameof(FmCurrency.CurrCode),
       DisplayProp = nameof(FmCurrency.CurrName),
       Fields = new[] { /* MasterField per column */ },
   },
   ```
   If the legacy table has no EF entity yet, add a ~15-line entity + `ToTable`/`HasColumnName` mapping in
   [ERPDbContext.cs](../src/ERP.Persistence/ERPDbContext.cs) and a `DbSet`.

2. **Frontend** — add one `MasterConfig` to `MASTERS` in
   [registry.ts](../frontend/src/lib/masters/registry.ts) (columns, fields, sections, searchKeys).

3. **Menu link** — name the `ADM_MENU` row to match the key (`"Currency"` → `currency`) so it auto-resolves,
   or pin its `MenuId` in `MENU_ROUTES`.

No new controller, API client, or component. The list, create, edit, delete, search, validation, and
(where applicable) the section layout all come for free.

---

## Part 4 — Local setup notes

- **Connection string & JWT secret** are stored in .NET **user-secrets** (per-machine, not in the repo).
  On a new machine, set them from `src/ERP.API`:
  ```
  dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<oracle-connection-string>"
  dotnet user-secrets set "JwtSettings:Secret" "<32+ char random string>"
  ```
  Use **single quotes** around a connection string that contains `$` so the shell doesn't eat part of the password.
- **Run:** `dotnet run --project src/ERP.API` (→ `http://localhost:5084`) and `npm run dev` in `frontend/`.
