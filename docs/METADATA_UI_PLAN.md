# Metadata-Driven UI — Plan

**Goal:** change the ERP's screens from the database. Fields, labels, layout, list columns,
lookups, rules, buttons and whole new screens should change by editing rows and pressing
**Publish**, with no code change and no redeploy. The ERP must stay **as fast as today or faster**.

Status: **Phases 0–3 delivered (2026-10-18)** — every master and the main sales/purchase documents run from the database, and the **Screen Designer** (sidebar → Screens) changes them without code. See §10 for what shipped, what was measured, and what is still open. **Lookups and dependent lists** (Country → City → Area): §14.

---

## 1. What the research found

Numbers are from the live `ERPTIDS` schema (Oracle 19.3) and this repo, 2026-10-18.

| Finding | Why it matters |
|---|---|
| **About 70 ms per DB round trip.** The API reaches Oracle at `TECHORBIT.DYNDNS.ORG:1581` over the internet. `SELECT 1 FROM dual` takes 68–85 ms. | This is the main speed constraint. A metadata design that reads definitions from the DB on every request adds 70 ms or more to each one. Metadata **must** be served from memory. |
| **300 web screens** (`ADM_MENU` type `C`, web = `Y`) map to only **182 legacy form classes**. One invoice form serves **21 menus**, one sales-return form serves 15, MRV 9, supplier return 6, PO 4. They differ only by transaction code. | One screen definition plus a variant per menu covers most screens. 55 menus need just 5 document definitions. |
| A **config-driven master engine already exists**: `MasterPage.tsx` + `lib/masters/registry.ts` on the frontend, `MasterController` + `MasterRegistry.cs` on the backend. | The rendering is proven, so the plan reuses it. But the config is **hard-coded twice**, and it is bound to compiled EF entities, so a new table still needs C# and a redeploy. |
| 20 of the 39 backend masters are **child grids**, such as item → UOM → barcode, supplier → bank/terms, and customer → companies/price lists/salesman. They are rendered by **3,252 lines** of hand-written panels in `components/masters/`. | Parent/child is the most common pattern, and today it is pure code. As metadata `CHILD` sources it becomes data, and most of those panels can be retired. |
| 288 of 359 business tables have a **PK** and 143 have **FKs**. Only 9 have column comments. | A new screen can be scaffolded automatically from the data dictionary: key, required, max length, and FK → lookup. Labels still have to be written by hand. |
| **241 enabled triggers** hold the business rules. | A generic engine can write rows and let the existing triggers do the business logic. It does not need to re-implement them. |
| Legacy metadata tables exist (`ADM_FIELD_PARAMETER`, `ADM_FORM_ACN_BTNS`, `OM_FLEXI_FIELD`, `ERP_SEARCH_DEF`, `ADM_USER_TBL_LAYOUT`, …). Almost all are **empty** and WinForms-shaped. | **Leave them alone.** Build a clean schema instead, so the desktop VB app sharing this schema is unaffected. |
| 11 menus already use a legacy generic-page pattern: `MENU_WEB_ACTION = '../Common/Page:<VIEW>'`. | This proves the idea worked before. Phase 4 replaces it. |
| `ERPTIDS` has CREATE TABLE / TRIGGER / SEQUENCE / VIEW / PROCEDURE. It does **not** have `CHANGE NOTIFICATION`. No `UI_*` objects exist. | We can create everything we need. Oracle cannot push change events, so cache invalidation polls one version row (see §4.2). |
| `NLS_CHARACTERSET = AL32UTF8`, `NLS_LENGTH_SEMANTICS = BYTE`. | Arabic works. Label columns must be declared `VARCHAR2(n CHAR)`, because Arabic characters take 2 bytes each. |
| The API has **no response compression and no in-memory cache** today. | This is a quick, safe speed gain for every screen, metadata or not (Phase 0). |

---

## 2. Design principles

1. **Author in tables, run from compiled JSON.** People edit normal relational rows, which are easy to change with SQL, a designer UI, or FK checks. **Publish** validates them and compiles each screen into one JSON document. At runtime only the compiled JSON is read, and it comes from memory.
2. **Zero metadata DB calls per request.** The API keeps every published screen in memory and refreshes only what changed. The browser keeps definitions in IndexedDB, keyed by version.
3. **Identifiers never come from the client.** Table and column names come only from published metadata, and Publish checks them against Oracle's data dictionary. Values are always bind parameters. Metadata never contains free-text SQL. Filters are structured JSON, and PL/SQL actions must name a real procedure.
4. **The DB keeps the business rules.** Triggers and procedures stay the source of truth. Logic the metadata can't express goes into a named, code-registered **hook** (C#) or **custom component** (React). It never goes into code stored in the DB.
5. **Additive and reversible.** All new objects use the `UI_` prefix. **No existing table changes.** Old screens keep working until their metadata version reaches parity. Every publish is versioned and can be rolled back.

---

## 3. Architecture

```
            AUTHOR (draft)                      PUBLISH                     RUNTIME (hot path)
 ┌─────────────────────────────────┐   ┌──────────────────────────┐   ┌───────────────────────────────┐
 │ UI_SCREEN  UI_SOURCE UI_SECTION │   │ validate vs data dict.   │   │ API  MetadataStore (memory)    │
 │ UI_FIELD   UI_LOOKUP UI_ACTION  │──▶│ compile → JSON per screen│──▶│  • resolve overrides (cached)  │
 │ UI_OVERRIDE UI_MENU_SCREEN      │   │ UI_PUBLISHED (versioned) │   │  • prebuilt SQL per screen     │
 │ UI_THEME                        │   │ bump UI_META_VERSION     │   │  • poll UI_META_VERSION / 15 s │
 └─────────────────────────────────┘   └──────────────────────────┘   └──────────────┬────────────────┘
        ▲  Screen Designer (SuperAdmin)                                               │ ETag / 304
        │  or plain SQL + Publish                                                     ▼
        │                                                              Browser  IndexedDB cache by version
        │                                                               MetaScreen / MetaForm / MetaGrid
        └──────────────── preview draft ◀────────────────────────────── widgets + JSON-Logic rules
```

Data requests (`list / get / save`) go through a **generic Dapper engine**. It runs SQL that was
prebuilt from the compiled definition, and it reuses the existing `ISqlQuery` / EF connection and transaction.

---

## 4. The metadata schema

All new objects are `UI_*` and follow the house style in `db/`: one `.sql` per object, a column
prefix per table, `*_CR_UID / *_CR_DT / *_UPD_UID / *_UPD_DT`, and `PK_` / `IX_` names.

### 4.1 Authoring tables

| Table | One row per | Key columns |
|---|---|---|
| `UI_SCREEN` | screen definition | `SCR_ID` (e.g. `customer`, `invoice`), `SCR_KIND` (`MASTER`/`DOCUMENT`/`VIEW`/`CUSTOM`), `SCR_TITLE_EN/AR`, `SCR_ICON`, `SCR_DISPLAY_FLD`, `SCR_COMPONENT` (registered React component, null = generic), `SCR_HOOK` (registered C# hook), `SCR_PAGE_SIZE`, `SCR_FRZ_FLAG` |
| `UI_SOURCE` | table/view a screen reads and writes | `SRC_ROLE` (`MAIN`/`LINE`/`CHILD`), `SRC_TABLE`, `SRC_KEY_COLS`, `SRC_PARENT_SRC`, `SRC_LINK_COLS`, `SRC_KEY_GEN` (`NONE`/`SEQ:<name>`/`MAX+1`/`DOCNO` → `O_GEN_DOC_NO`), `SRC_COMP_COL` (company scoping, enforced by the server), `SRC_FILTER` (structured JSON), `SRC_READONLY`, audit-column mapping |
| `UI_SECTION` | layout block | `SEC_TAB`, `SEC_TITLE_EN/AR`, `SEC_SEQ`, `SEC_COLS` (1–4), `SEC_COMPONENT` (custom panel, replacing today's `renderExtra`), `SEC_VISIBLE_RULE` |
| `UI_FIELD` | field on a screen | see below |
| `UI_LOOKUP` | reusable list of values | `LKP_SOURCE`, `LKP_VALUE_COL`, `LKP_LABEL_COL`, `LKP_EXTRA_COLS`, `LKP_FILTER` (with params bound from other fields), `LKP_CACHE` (`STATIC`/`COMPANY`/`NONE`), `LKP_MIN_CHARS`, `LKP_MAX_ROWS` |
| `UI_ACTION` | button | `ACT_PLACE` (toolbar/row/form/line), `ACT_TYPE` (`BUILTIN`/`PROC`/`HOOK`/`NAVIGATE`/`REPORT`), `ACT_TARGET`, `ACT_PARAMS` (field → proc-param map), `ACT_CONFIRM_EN/AR`, `ACT_ENABLE_RULE`, `ACT_PERM` (→ `ADM_GROUP_MENU` flag) |
| `UI_MENU_SCREEN` | menu → screen link | `MS_MENU_ID` (= `ADM_MENU.MENU_ID`), `MS_SCR_ID`, `MS_PARAMS` (e.g. `{"txnCode":"CDI"}`). It replaces the `MENU_ROUTES` map and the slug guessing in `menuRoutes.ts`. |
| `UI_OVERRIDE` | scoped change | `OVR_TARGET` (field/section/action/screen), `OVR_SCOPE` (`MENU`/`TXN`/`COMPANY`/`GROUP`), `OVR_SCOPE_VAL`, `OVR_PROPS` JSON (e.g. `{"hidden":true,"label":{"en":"Client"}}`; allowed keys per target are listed in `UiRegistry.OverrideProps`). The most specific scope wins: base < menu/txn < company < group. |
| `UI_THEME` | company theme | `THM_COMP_CODE` (`*` = default), `THM_TOKENS` JSON (accent, which defaults from `FM_COMPANY.COMP_BACKGND_COLOR`, plus radius, density and font) |
| `UI_USER_PREF` | personal grid layout | the user's column order, widths and hidden columns per screen. Kept out of `UI_OVERRIDE` so it never fragments the shared cache. |

**`UI_FIELD` columns:** `FLD_ID` (camelCase name used by the API), `FLD_SRC`, `FLD_COLUMN`,
`FLD_LABEL_EN/AR`, `FLD_WIDGET` (`text number money qty date toggle select lookup textarea color item uom display`),
`FLD_SEC`, `FLD_SEQ`, `FLD_SPAN`, `FLD_REQUIRED`, `FLD_READONLY` (`Y`/`N`/`NEW_ONLY`), `FLD_HIDDEN`,
`FLD_UPPER`, `FLD_MAX_LEN`, `FLD_MIN/MAX`, `FLD_PATTERN`, `FLD_FORMAT`, `FLD_PLACEHOLDER_EN/AR`,
`FLD_HELP_EN/AR`, `FLD_DEFAULT` (`{"const":"M"}` · `{"ctx":"compCode"}` · `{"field":"custCode"}` · `{"today":true}`),
`FLD_MIRROR_FROM`, `FLD_LOOKUP`, `FLD_LOOKUP_DEPS`, `FLD_VISIBLE_RULE / READONLY_RULE / REQUIRED_RULE / CALC` (JSON-Logic),
`FLD_FLAG_VALUES` (`Y,N`), and list settings: `FLD_IN_LIST`, `FLD_LIST_SEQ`, `FLD_LIST_WIDTH`, `FLD_LIST_KIND`, `FLD_SEARCHABLE`, `FLD_TOTAL`.

Everything in today's `MasterFieldConfig` / `MasterField` maps one-to-one onto a column above.
That lets the importer in Phase 1 move the existing screens without retyping anything.

### 4.2 Runtime tables

```sql
-- One compiled, validated JSON document per published screen version.
CREATE TABLE ERPTIDS.UI_PUBLISHED (
  PUB_SCR_ID   VARCHAR2(40 BYTE)  NOT NULL,
  PUB_VERSION  NUMBER             NOT NULL,
  PUB_JSON     CLOB               NOT NULL CONSTRAINT CK_UI_PUBLISHED_JSON CHECK (PUB_JSON IS JSON),
  PUB_HASH     VARCHAR2(64 BYTE)  NOT NULL,          -- ETag
  PUB_ACTIVE   CHAR(1 BYTE)       DEFAULT 'Y' NOT NULL,
  PUB_NOTE     VARCHAR2(250 CHAR),
  PUB_CR_UID   VARCHAR2(10 BYTE),
  PUB_CR_DT    DATE               DEFAULT SYSDATE,
  CONSTRAINT PK_UI_PUBLISHED PRIMARY KEY (PUB_SCR_ID, PUB_VERSION)
);

-- Single row. Publish/rollback bumps it; every API node polls it (1 tiny query / 15 s).
CREATE TABLE ERPTIDS.UI_META_VERSION (
  MV_ID       NUMBER(1) DEFAULT 1 NOT NULL CONSTRAINT CK_UI_META_VERSION_ONE CHECK (MV_ID = 1),
  MV_VERSION  NUMBER    NOT NULL,
  MV_UPD_DT   DATE      DEFAULT SYSDATE,
  CONSTRAINT PK_UI_META_VERSION PRIMARY KEY (MV_ID)
);
```

Rolling back means re-activating an older `PUB_VERSION` and bumping `MV_VERSION`.
Edits to draft rows never reach users until someone publishes.

### 4.3 Compiled screen (what the browser receives)

```json
{
  "id": "company", "version": 7, "kind": "MASTER",
  "title": { "en": "Company", "ar": "الشركة" }, "icon": "Building2",
  "keys": ["compCode"], "display": "compName",
  "perms": { "insert": true, "update": true, "delete": false, "print": true },
  "sections": [
    { "id": "identity", "title": { "en": "Identity" }, "cols": 2 },
    { "id": "revenue",  "component": "CompanyRevenue", "onCreate": false }
  ],
  "fields": [
    { "id": "compCode", "label": { "en": "Company Code" }, "widget": "text", "section": "identity",
      "required": true, "maxLength": 3, "upper": true, "readonly": "NEW_ONLY", "list": { "seq": 1 } },
    { "id": "compFrzFlag", "label": { "en": "Freeze company" }, "widget": "toggle", "section": "identity",
      "list": { "seq": 6, "kind": "flag" } }
  ],
  "actions": [ { "id": "print", "type": "BUILTIN", "perm": "print" } ]
}
```

The SQL text, table names and column names are **never sent to the browser**. They stay on the server.

---

## 5. Backend runtime

| Piece | What it does |
|---|---|
| **`MetadataStore`** (singleton) | Loads every active `UI_PUBLISHED` row at startup (300 screens × ~10–20 KB, a few MB at most). A `BackgroundService` polls `UI_META_VERSION` every 15 s. When the version moves, it fetches **only the changed** screens. The node that ran Publish refreshes instantly. |
| **Override resolver** | Applies `UI_OVERRIDE` for the request's menu, txn, company and group, then caches the result in `IMemoryCache` under the key `(screen, version, menu, comp, group)`. |
| **Compiler + validator** (on Publish) | Checks every table, column, type and length against `ALL_TAB_COLUMNS`, every lookup source, every `PROC` against `USER_PROCEDURES`, and every hook/component name against the code registries. A broken definition **cannot be published**. |
| **SQL builder** (at load, not per request) | Builds the list, page, get, insert, update and delete SQL once per screen. Paging uses `OFFSET … FETCH NEXT`, and the list selects only list columns. Stable SQL text also keeps ODP.NET's statement cache hitting. |
| **Generic data engine** | Dapper over the existing `ISqlQuery` connection. It **enforces company scoping server-side** (`SRC_COMP_COL` = the JWT `CompCode`), stamps audit columns, validates on the server with the same metadata, maps `Y/N` ↔ bool, and saves header + lines in **one transaction** so the triggers fire as they do today. When a table has an `*_UPD_DT` column, it is used as an optimistic-concurrency check. |
| **Permissions** | Reuses `ADM_GROUP_MENU` (`GM_ALLOW_INSERT/UPDATE/DELETE/VIEW/PRINT/EXPORT`), checked on the server for every call. |
| **Hooks** (`IScreenHook`) | The escape hatch for logic: `OnLoad`, `Validate`, `BeforeSave`, `AfterSave`, `Calculate`. Hooks are registered by name in code. Example: the `customer` special case now in `MasterController.Get` (`custPayType` from `OM_CUST_PAYMENT_TERM`) becomes a `CustomerHook`. |

**Endpoints:**

```
GET  /api/ui/screens/{scr}?menu=…          resolved definition (ETag → 304)
GET  /api/ui/data/{scr}?search=&offset=&limit=&sort=
GET  /api/ui/data/{scr}/{id}               record (+ lines for documents)
POST|PUT|DELETE /api/ui/data/{scr}[/{id}]
GET  /api/ui/lookup/{lkp}?q=&<dep params>
POST /api/ui/action/{scr}/{act}            PROC / HOOK actions
POST /api/ui/calc/{scr}                    document line/totals via hook (debounced)
/api/ui/admin/*                            draft CRUD, preview, publish, history, rollback, generate-from-table
```

`GET /api/menu/my-menus` also returns `scrId` + `scrVersion` for each menu, so the browser knows whether its cached definition is current without asking.

---

## 6. Frontend runtime

| Piece | What it does |
|---|---|
| **`MetaScreen` / `MetaForm`** | A generic list page and form. They are built from the existing `MasterPage.tsx` UI, so screens **look the same as today**: card header, search, infinite scroll, sections, tabs, delete confirm, toasts. |
| **`MetaGrid`** | An editable grid for master child rows (Phase 1) and document lines (Phase 3): columns from metadata, keyboard navigation, a totals row, and simple `FLD_CALC` formulas (e.g. `qty × rate − disc`) evaluated **in the browser, instantly**. Tax, price and stock come from the hook via `/calc`. |
| **Widget registry** | Maps `FLD_WIDGET` to a component, reusing `SearchableSelect`, `ItemPicker`, `ItemUomPicker` and the date input from `SalesInvoice`. Which widget a field uses is set in the data. A **new kind** of widget still needs code. |
| **Rules** | JSON-Logic for visible, readonly, required and calc rules. The same expressions run on the server (a .NET JSON-Logic library), so hidden-in-UI and validated-on-save always agree. There is no `eval`. |
| **Custom components** | `SCR_COMPONENT` / `SEC_COMPONENT` name a lazily loaded React component, such as `CompanyRevenue`, `CustomerCompanies`, or a fully bespoke screen. This is today's `renderExtra`, now chosen from data. |
| **Cache** | Definitions live in IndexedDB keyed by `scr + version + company`. When the version matches the menu payload, a screen opens with **zero network calls for its definition**. Static lookups are cached per company and version. |
| **Routing** | One route, `/ui/:scr`, resolved from `UI_MENU_SCREEN`. The old `/m/:key` keeps working until each screen is switched over. |

---

## 7. Screen Designer (SuperAdmin)

- Lists screens with draft-vs-published status.
- Field editor: drag to reorder, assign section or tab, labels in EN and AR, widget, required/readonly/hidden, lookup, defaults.
- A simple rule builder that writes JSON-Logic.
- **Live preview of the draft** using the real renderer and real data, read-only.
- **Publish with a note**, plus version history, diff and **one-click rollback**.
- **Generate from table:** pick any table or view, and the wizard reads the data dictionary.
  PK → key, NOT NULL → required, `DATA_LENGTH` → max length, FK → lookup, a `Y/N` check constraint → toggle, DATE → date picker.
  `*_CR_UID/_CR_DT/_UPD_UID/_UPD_DT` are detected as audit columns, and labels are guessed from column names with the table prefix removed.
  The result is a working draft in seconds.
- Override editor by menu/txn, company and group. Example: hide *Arabic Name* for company 002, or relabel *Customer* to *Client* for one group.
- Direct SQL edits to the draft tables also work. They go live on Publish.

---

## 8. Speed budget ("ERP must be fast")

Each phase must meet these targets **and** be no slower than the Phase 0 baseline of the screen it replaces.

| Operation | Target | How |
|---|---|---|
| Metadata reads per API request | **0 DB calls** | in-memory `MetadataStore` and resolver cache |
| Change propagation after Publish | ≤ 15 s (instant on the publishing node) | version-row poll, one tiny query per node |
| Opening a screen's definition | **0 network** when cached, otherwise 1 call of about 5–20 KB gzipped | version in the menu payload, IndexedDB, ETag/304 |
| List page (30 rows) | 1 DB round trip, p95 < 300 ms (including ~70 ms network) | prebuilt projected SQL, `FETCH NEXT`, search on indexed columns, no `COUNT(*)` on big tables (`hasMore`) |
| Static lookup (currency, country, UOM…) | 0 DB calls | cached per company and version |
| Large lookup (customer, item: 6.5k items, 12.6k UOM rows) | 1 call, ≤ 50 rows | indexed prefix search, 2+ characters, 250 ms debounce |
| Save document with N lines | 1 transaction, a few round trips (not N) | batched/array-bound line inserts. **This matters at 70 ms per trip: 50 lines one by one would take 3.5 s.** |
| Bundle | renderer < 60 KB gz, widgets/custom panels lazy | code-splitting |
| **Quick wins in Phase 0 (all screens)** | | response compression (Brotli/Gzip), `IMemoryCache` for hot lookups, and a check that ODP.NET pooling and statement-cache settings are in the connection string |

The current `MasterController` loads **whole tables** into memory for small masters and uses reflection.
Prebuilt Dapper SQL with projection should make masters **faster**, not slower.

---

## 9. Safety and governance

- **No SQL injection surface:** identifiers come only from dictionary-validated published metadata, values are bound, filters are structured JSON, and `PROC` actions must exist in `USER_PROCEDURES`.
- **Multi-company isolation is enforced on the server** (`SRC_COMP_COL` from the signed JWT claim), never by the client.
- **Drafts never affect users.** Publish is atomic, versioned and reversible.
- **Only SuperAdmin can edit metadata** (existing `SuperAdmin` policy). Every publish records who, when and a note.
- **The desktop VB app is unaffected:** only new `UI_*` objects are added, with no change to existing tables, triggers or `ADM_MENU`.

---

## 10. Phases

Each phase ships on its own and can be used immediately. Sizes are relative: S, M, L.

### Phase 0 — Foundation (S–M) — ✅ delivered 2026-10-18
- DDL for every `UI_*` table, the sequence and `UI_META_VERSION` (`db/UI_*.sql`, house style).
- `MetadataStore`, version poller, compiler + dictionary validator, publish/rollback endpoints, ETag.
- Quick wins: response compression and `IMemoryCache`.
- **Speed baseline:** measure today's master list/save and the invoice list/open/save.
- **Exit:** a hand-written `company` definition is served from memory with 0 DB hits, and a published change shows up in under 15 s.

**What shipped**

| Piece | Where |
|---|---|
| 12 `UI_*` objects, applied to `ERPTIDS` (numbered in apply order; `99_DROP_ALL.sql` removes them) | `db/ui/01…12_*.sql` |
| Company master seed — a mirror of today's `registry.ts` config, EN + AR labels | `db/ui/seed/company.sql` |
| Compiled-definition model, allowlists, JSON settings | `src/ERP.API/Metadata/UiDefinition.cs`, `UiRegistry.cs`, `UiJson.cs` |
| Compiler + data-dictionary validator | `src/ERP.API/Metadata/UiCompiler.cs` |
| Publish / rollback / history (one transaction, row-locked, no-op on identical hash) | `src/ERP.API/Metadata/UiPublisher.cs` |
| In-memory store + 15 s version poller | `src/ERP.API/Metadata/MetadataStore.cs`, `MetadataPoller.cs` |
| Override resolver + browser projection (cached bytes + ETag) | `src/ERP.API/Metadata/UiResolver.cs` |
| Endpoints (below) | `src/ERP.API/Controllers/UiController.cs` |
| GET-only Brotli/Gzip compression, `IMemoryCache`, `Metadata` settings | `Program.cs`, `appsettings.json` |
| `ISqlQuery.QueryWithLobsAsync` (LOBs inline — no per-LOB round trip), `OracleClobParameter` | `ERP.Persistence/Services/` |

```
GET  /api/ui/screens/{scr}?menu=…                any signed-in user — memory only, ETag/304
GET  /api/ui/admin/status                        SuperAdmin — what this node serves, DB reads so far
GET  /api/ui/admin/screens                       SuperAdmin — drafts + active version
POST /api/ui/admin/screens/{scr}/preview?menu=   SuperAdmin — compile + show the browser payload, no publish
POST /api/ui/admin/screens/{scr}/publish         SuperAdmin — body {"note":"…"}
GET  /api/ui/admin/screens/{scr}/history         SuperAdmin
POST /api/ui/admin/screens/{scr}/rollback/{ver}  SuperAdmin
POST /api/ui/admin/refresh                       SuperAdmin — reload now instead of waiting for the poll
```

Until the Designer (Phase 2) exists, a screen is authored by editing the `UI_*` rows in SQL and calling
`publish`. `preview` first shows every error and warning without touching what users see.

**Verified (two API nodes on the live `ERPTIDS` schema)**

| Check | Result |
|---|---|
| Serve the published screen 2,000× (20 concurrent) | **0** metadata DB reads; p50 **4.6 ms** (200) / **2.4 ms** (304); ~3,000–6,000 req/s |
| Publish on node 2 → node 1 serves it | **8.0 s** (≤ 15 s poll) |
| Rollback on node 1 → node 2 serves it | **7.2 s** |
| Re-publish an unchanged draft | `unchanged`, no new version |
| Broken draft (typo column, date widget on VARCHAR2, oversize max length, unknown rule var, bad override key) | **422, all 5 caught**, live version kept serving |
| Overrides: company 002 / group ASIF / menu ERPFNM001 | correct in all 4 contexts; group beats company; separate ETag per context |
| Security | browser payload has no table/column names; non-admin → 403 on admin; no token → 401 |
| Brotli | Company definition 3,828 → 1,310 bytes |

Publish history holds two test versions (v2 "propagation test", v3 "override test (temporary)") by the
synthetic user `CLAUDE`; v1 is active and the draft matches it.

**Speed baseline (read paths, 20 sequential requests each, API on this machine, DB remote)**

| Endpoint | p50 | p95 | raw → Brotli bytes |
|---|---|---|---|
| `GET /api/ui/screens/company` (new, from memory) | 1.6 ms | 36.8 ms | 3,802 → 1,295 |
| `GET /api/master/company` | 84 ms | 192 ms | 1,626 → 484 |
| `GET /api/master/currency` | 85 ms | 127 ms | 1,815 → 439 |
| `GET /api/master/item/page` (30 rows of ~6.5k) | 88 ms | 218 ms | 3,591 → 757 |
| `GET /api/master/item/page?search=BOX` | 90 ms | 136 ms | 1,552 → 450 |
| `GET /api/master/customer/page` | 84 ms | 134 ms | 10,420 → 2,262 |
| `GET /api/invoices?txnCode=ISV` (11 invoices in the DB) | 251 ms | 374 ms | 2,669 → 537 |
| `GET /api/invoices/1293` (open one) | 318 ms | 469 ms | 1,191 → 608 |

A master list costs about one ~70 ms round trip today; invoice list/open about 3–5. These are the numbers
Phase 1 (masters) and Phase 3 (documents) must match or beat. **Saves were not measured on purpose:**
an invoice save fires the stock/tax triggers and consumes a real document number in a shared database —
Phase 3 will measure saves against a test company/transaction set up for that.

### Phase 1 — Masters on metadata (M)
- Generic data engine (list/page/get/create/update/delete) with company scoping, audit stamping, concurrency and `ADM_GROUP_MENU` permissions.
- `MetaScreen` / `MetaForm`, widgets, rules, IndexedDB cache, and `scrId/scrVersion` in the menu payload.
- **Importer:** converts the 19 frontend `MasterConfig`s and the 39 backend `MasterDef`s into `UI_*` rows. The EF model supplies table and column names, so nothing is retyped and nothing is lost.
- Existing special cases become hooks. Custom panels are wired through `SEC_COMPONENT` at first, so nothing is lost on day one.
- **Child grids as data:** a `CHILD` source renders as an inline editable grid on the parent form. Then the hand-written child panels (`ItemChildren`, `SupplierChildren`, `ItemGroupChildren`, `DivisionDepartments`, …) are replaced one at a time. `CompanyRevenue` (a chart) stays a component.
- **Parity:** old `/m/:key` and new `/ui/:scr` run side by side, with a per-screen switch in `UI_MENU_SCREEN`.
- Then the remaining legacy master menus are generated from their tables.
- **Exit:** every master runs on metadata with identical behaviour and speed at or above baseline. `registry.ts` / `MasterRegistry.cs` are retired after parity.

**✅ Delivered 2026-10-18**

| Piece | Where |
|---|---|
| Generic data engine: page (with exact total in the same query), get, create, update, delete, lookups; Y/N ↔ bool, dates, defaults, mirrors, required/max-length/pattern/min/max, JSON-Logic rules, key generation (`MAX+1`, `SEQ:`), duplicate check, Oracle errors → the right field | `src/ERP.API/Metadata/UiDataEngine.cs`, `Controllers/UiDataController.cs` (`/api/ui/data/*`, `/api/ui/lookup/*`) |
| JSON-Logic evaluator, identical on both sides | `Metadata/UiLogic.cs`, `frontend/src/lib/ui/logic.ts` |
| Server hooks (`IScreenHook`); first one: item code may not contain spaces | `Metadata/UiHooks.cs` |
| Importer: `registry.ts` + `MasterRegistry` → `UI_*` rows (19 screens, 16 lookups, 19 menu links) | `tools/ui-import/extract-registry.mjs`, `generate.mjs` → `db/ui/seed/masters.sql` |
| Frontend: metadata screens render through the existing `MasterPage` / `MasterForm` (same look, same custom panels) via an adapter; definitions cached per version (no request when the menu says it's current) | `frontend/src/lib/ui/*`, `components/MetaScreen.tsx`, routes `/ui/:scr` |
| Menus open metadata screens: `my-menus` carries `scrId` / `scrVersion`; `routeForMenu` checks it first | `MenuController.cs`, `lib/ui/menuLinks.ts`, `lib/menuRoutes.ts` |
| List-column headers that differ from form labels | `db/ui/13_UI_FIELD_LIST_LABEL.sql` |

Verified: 13/13 write-path checks against `OM_REASON` (create, duplicate → 409, missing/too-long → field errors in 2–5 ms, update, freeze, search, delete → 404, static and parameterised lookups); list pages at **~87–95 ms** (one round trip, = today's ~85 ms baseline) **with exact totals** even for Item (6,518 rows, where `/api/master` returns none); Company, Supplier (3 tabs, dependent Country → City lookups, its custom panel) render in the real app. The compiler found a real bug while importing: `registry.ts` let Currency Name take 25 characters, but `FM_CURRENCY.CURR_NAME` holds 15 — fixed.

Still open from this phase:
- **Child grids as data** — the hand-written child panels still render (via `SEC_COMPONENT`); turning them into `CHILD` sources is next.
- **Per-operation permissions** from `ADM_GROUP_MENU` are not enforced by the engine yet (same as `/api/master` today).
- **Arabic / RTL rendering** — Arabic labels are stored, published and edited; the UI still renders English.
- The old `/m/:key` screens and `registry.ts` stay until each screen is signed off; set `UI_MENU_SCREEN.MS_ACTIVE = 'N'` to send a menu back to its old screen.

### Phase 2 — Screen Designer (M)
- §7 in full: editor, preview, publish, history, rollback, generate-from-table, overrides.
- **Exit:** a non-developer can add a field or build a new master screen from a table and publish it, with no deploy.

**✅ Delivered 2026-10-18** — sidebar → **Screens** (SuperAdmin), `/admin/screens`.

| Tab | What you change |
|---|---|
| **Fields** | order (↑ ↓), label EN / AR, widget, section, required, editable (always / on create / never), hidden, list column + header, searchable; ▸ for placeholder, help, max length, lookup, defaults, options, and show-when / read-only-when / required-when rules; add any column of the table; remove a field |
| **Layout** | sections and tabs: title EN / AR, order, which tab, custom panel, shown on create, switched off |
| **Variants** | per company / user group / menu / txn code: hide, relabel, make required … (`{"hidden":true}`, `{"label":{"en":"Client"}}`) |
| **Menus** | which ADM_MENU entries open the screen; switch a link off to fall back to the old screen |
| **Settings** | title, subtitle, icon, row headline field, page size, freeze; **Delete screen** (unpublishes it at once) |
| **History** | every published version, by whom, with its note; **Make live** rolls back |

**Validate** compiles the draft and lists errors (block publishing) and warnings; **Publish** saves and goes live
(~15 s on every server). **New** generates a working screen from any table or view: keys, NOT NULL → required,
`Y/N` checks and one-character `…_FLAG` / `…_YN` columns → toggles, DATE → date, long text → textarea, foreign keys →
lookups, audit columns stamped automatically.

Verified in the browser: changed Customer's Name label (EN + Arabic) in the designer → Save & publish → v2 live →
the live Customer form showed "Customer Name"; then reverted (v1 live again). Generated a screen from `ERP_FM_BANK`
→ 0 errors / 0 warnings → published → served the 5 real banks → deleted (unpublished at once). Backend:
`Controllers/UiDesignerController.cs` (`/api/ui/designer/*`); frontend: `components/ScreenDesigner.tsx`, `lib/ui/designer.ts`.

### Phase 3 — Documents: header + lines (L)
- `LINE`/`CHILD` sources, `MetaGrid`, client-side calc formulas, hooks for tax/price/stock, `DOCNO` numbering via `O_GEN_DOC_NO`, and "pull from" (SO → Invoice) as an action.
- Existing `InvoiceController` / `SalesReturnController` logic **moves into hooks**. It is reused, not rewritten.
- Migration order runs from lowest to highest risk: **MRV** (418 LOC) → **Sales Return** → **Sales Order** → **Invoice** (2,853 LOC).
- Txn variants via `UI_MENU_SCREEN.MS_PARAMS` + overrides: **55 menus from 5 definitions**.
- **Exit:** those 55 menus run from metadata. Each hand-coded component is retired only after parity.

**✅ Delivered 2026-10-18** — 40 menus run from 4 document definitions (`db/ui/seed/mrv.sql`, `so.sql`, `sr.sql`, `inv.sql`).

| Screen | Tables | Menus (txn codes) | The hook does — the database's triggers do the rest |
|---|---|---|---|
| MRV | `OT_GR_HEAD` / `ITEM` | 7 (MRV, MRI, MRN, MRP, YSR, ISR) | line values, ship qty, accounting month |
| Sales Order | `OT_SO_HEAD` / `ITEM` | 3 (SO, TSO) | line values, line numbers — triggers: qty-bu, tax rows, header totals |
| Sales Return | `OT_CUST_SALE_RET_*` | 11 (CRN, CSV, ESR, DSC, WRN, YRV, YTR, CNT, CNE, CSC, STR) | line values — triggers: returned qty on the invoice, over-return check, tax rows, confirm lock |
| Sales Invoice | `OT_INVOICE_*` | 19 (ISV, ESI, CDI, ISM, CRI, WGC, WGR, IST, NTI, WIN, YCI, YRI, YST, IWH, DNE, DNT, EXP, SIN, SIV) | value + tax of every line in one PL/SQL round trip, header totals — triggers: tax rows, sales-order invoiced qty, FOC / price list / item group / stock / print and confirm locks |

Engine features, all data-driven and reusable by the next document:

| Feature | Metadata |
|---|---|
| Line grids with live formulas and totals | `UI_SOURCE` role `LINE`, `FLD_CALC`, `FLD_TOTAL` |
| Document numbers | `{"docNo":"<txn field>"}` (`O_GEN_DOC_NO`); `{"docNoOrMax":…}` falls back to MAX+1 when the txn has no range (Sales Order only — invoices and returns are tax documents) |
| Confirmed documents are read-only | `SRC_LOCK_RULE`, `SRC_LOCK_MSG_*` |
| Lookup fill: picking an option copies columns into other fields (customer → address and delivery country, currency → today's rate) | `FLD_LOOKUP_FILL` (`db/ui/16`) |
| A required dependent list with one valid option is picked for the user (the customer's only term / salesman / currency) | automatic |
| Line pull: picking a reference (the return's invoice, the invoice's sales order) loads its open lines | `FLD_PULL` (`db/ui/18`) |
| Lookup selects inside grid cells (the return reason) | `FLD_LOOKUP` on a line field |
| Record actions on a saved document: **Confirm** (a procedure, validated at publish, arguments bound by name) and **Print** (an API path, e.g. the PDF) | `UI_ACTION` place `FORM`, type `PROC` / `REPORT` |
| Dependent and menu-filtered lookups cached per value (customers of a division: ~2 ms instead of ~95 ms) | `LKP_CACHE` = `COMPANY` / `STATIC` |
| Hook stages: `ValidateAsync`, `BeforeSaveAsync`, `BeforeLinesAsync` (header written, key known — the invoice tax engine reads it), `AfterSaveAsync`; `Fills` declares the visible fields a hook fills | `Metadata/UiHooks.cs` |
| Dry run (SuperAdmin): the whole save — numbering, triggers, tax — then rolled back | `?dryRun=true`, the flask button on the form |

Lookup views (read-only, additive): `db/ui/15`, `17`, `19`, `20`.

A save is: checks in memory → header insert → one PL/SQL block for all line values (and tax) → one
`INSERT … SELECT … UNION ALL` for all lines (a multi-table `INSERT ALL` broke the stateful compound trigger
`TRG_UPD_OT_SO_HEAD_TOT`) → the header totals. A 2-line invoice dry run takes ~1 s end to end at ~70 ms per
round trip; the old invoice save made 2–3 round trips per line, plus app-side copies of trigger checks that
were removed with Elsa (commit `c376f5a`).

Verified with dry runs only — no test document was saved, and doc ranges, invoice / order counters and row
counts were checked unchanged afterwards: MRV (2 lines, 29.4); Sales Order create (MAX+1 number, 18.9 + 10.5)
and update; future date → the trigger's message; Sales Return direct and against invoice 1766 (only the
still-returnable line is pulled), over-return → "Returning quantity exceeds the Issued quantity"; Invoice
direct (30.6 + 1.53 tax = 32.13) and from sales order 7, which reproduces that order's stored total
(40.5 + 2.03 = 42.53); over-invoicing → "Entered Or Resv. Quantity exceeds available Quantity in Sales
Order"; Confirm on a confirmed invoice refused before the procedure runs. In the browser: customer fill,
term / salesman / currency auto-pick, INR rate 0.044, the invoice and sales-order pulls, the reason select,
lock banner, Confirm / Print buttons.

Still open from this phase:
- **Live tax per grid line** — the invoice grid shows tax after saving; the old page called `/tax-calc` per line as you typed.
- The old pages' **"attach a customer / term / currency / salesman"** shortcuts and the **credit-limit** banner.
- **Delivery-note (DN) references** on invoices; `ACT_PERM` / `ADM_GROUP_MENU` permissions on actions.
- **Invoice Print** fails before this work too: `Reports/RptInvoice.frx` embeds an `OracleDataConnection` the FastReport build can't load.
- The hand-coded pages and their controllers (`SalesOrder.tsx`, `SalesReturn.tsx`, `SalesInvoice.tsx`, the MRV page) stay until sign-off; `UI_MENU_SCREEN.MS_ACTIVE = 'N'` sends a menu back to its old page.

### Phase 4 — Views, reports, theming (M)
- Read-only `VIEW` screens over Oracle views. These replace the 11 legacy `../Common/Page:<VIEW>` menus.
- Report-parameter forms for the 384 `R` menus, from metadata, feeding the existing FastReport pipeline.
- Per-company theme (`UI_THEME`): accent, logo, density. Configurable dashboard widgets.

---

## 11. Data change vs. code change, after this work

| Data only (Designer or SQL + Publish) | Still needs code |
|---|---|
| Add, remove or reorder fields; sections and tabs | A brand-new **kind** of widget |
| Labels in EN and AR, placeholders, help text | Complex business logic (a new **hook**) |
| Required / readonly / hidden, plus conditional rules | A fully bespoke screen (a new **component**) |
| Defaults, mirrors, lookups and dependent filters | |
| List columns, search fields, page size | |
| Buttons that call existing PL/SQL procedures | |
| **New master or view screens on any table or view** | |
| Variants per menu, txn code, company or group; theme | |

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| Over-generalising complex documents (the invoice has heavy tax, stock and SO-pull logic) | Documents come last (Phase 3). Logic stays in hooks and triggers, and metadata drives only layout. A screen can stay fully custom. |
| A bad publish breaks a screen for everyone | Dictionary validation blocks a broken publish, preview comes first, and rollback is one click. |
| The rule language keeps growing until it is a programming language | Keep to a JSON-Logic subset. Anything bigger becomes a hook. |
| Latency to the remote DB | The design minimises round trips. For production, host the API **next to** the database: same LAN or data centre. |
| Drift while old and new engines coexist | The importer generates metadata **from** the existing configs. Each screen is switched over and the old config deleted, one at a time. |

---

## 13. Decisions needed before Phase 0

| # | Question | Recommendation |
|---|---|---|
| 1 | First slice | **Masters first** (Phase 0 → 1): fastest value and lowest risk |
| 2 | Override scopes | **Menu/txn + company + group.** Per-user only for personal grid layout |
| 3 | Object prefix | **`UI_`** (short and distinct), or `ADM_UI_` to match module prefixes |
| 4 | Arabic | **Store EN + AR labels from day one** (cheap). Turn on RTL layout later |
| 5 | Rules language | **JSON-Logic** (libraries on both sides, no `eval`) |

---

## 14. Lookups and dependent lists (2026-10-30)

**Where a lookup lives.** Everything about a dropdown is a database row, compiled and checked at Publish:

| Row | Says | Example |
|---|---|---|
| `UI_LOOKUP` | **What** the list offers: the table or view, the code it saves (`LKP_VALUE_COL`), the name it shows (`LKP_LABEL_COL`, `LKP_LABEL_AR_COL`), how a choice reads (`LKP_DISPLAY`), extra columns, the company column, conditions (`LKP_FILTER`), order, cache mode, min chars, max rows. | City: `OM_CITY`, `CIT_CODE` → `CIT_NAME`, narrowed by param `citCouCode` on `CIT_COU_CODE`. |
| `UI_FIELD.FLD_LOOKUP` / `FLD_LOOKUP_DEPS` | **Which** list a field picks from, and **where** each param comes from on this screen (another field, or `$parent.<field>` for a grid line). | Invoice address City: `[{"param":"citCouCode","field":"custCouCode"}]`; delivery City: the same list fed by `custDelCouCode`. |
| `UI_FIELD.FLD_LOOKUP_FILL` | What picking an option copies into other fields. | Customer → address. |

The split lets one list serve every screen that needs it. Publish snapshots each list into the screen's
compiled JSON, so a published screen never changes because someone edited a list; it picks the change up
when it is published again (the designer lists the screens to republish).

**Conditions are structured, never SQL.** `LKP_FILTER` entries are `{"col","op"}` plus exactly one of
`value` (a constant), `ctx` (`compCode`, `userId`, `groupId`, `clientId` — from the signed JWT), `menu`
(a param of the published menu link, e.g. `txnCode`) or `param` (fed by a field). Every column is checked
against the data dictionary; every value is a bind parameter. Joins, unions and calculations go in a
`UI_V_*` view, which the lookup then reads like a table.

**Publish checks (UiCompiler → UiLookupRules)**, in addition to tables and columns existing:

| Refused (error) | Why |
|---|---|
| A param of the list that the field doesn't feed | It binds NULL, so the list is always empty — the MRV / Purchase Return "Reference Code" lists were silently empty this way (fixed: `db/ui/seed/lookup_fixes.sql`). |
| A dep naming an unknown param or field, a param fed twice, a field depending on itself or a cycle of fields | The field could never be filled in. |
| A param named `q`, `src`, `menu`, `pull` or `value` | Those names are the endpoint's own. |
| `LIKE` on a param | A user could send `%` and list everything. |
| `STATIC` cache with a company/ctx filter; `COMPANY` cache with a per-user filter | One company's or user's list would be served to another. |
| Unknown `LKP_DISPLAY`, a missing Arabic label column | — |

Warnings (allowed): the list's code column is longer than, or of another type than, the field's column; a
parent field's type differs from the filter column it feeds; a searched list on a big table without min chars.

**Runtime (`GET /api/ui/lookup/{screen}/{field}`)** — reachable only through a published screen's field; the
client never names a list or a table.

- `q` searches a searched (`NONE`) list (contains, value or name); `LKP_MIN_CHARS` is enforced on the server.
- `value` returns the one option with that code under the given parents — the label of a stored value in edit mode.
- A missing parent returns an empty list. An Oracle conversion error (a non-numeric code for a NUMBER column) is a 400, not a 500.
- Cache (`IMemoryCache`, 5 minutes): key = the list's definition + company (`COMPANY` lists) + every per-request
  filter value (ctx / menu / params, length-prefixed so no two value lists collide) + the source table's data
  generation on this node (bumped by every save, delete and action the engine commits, so a city added through
  the City screen shows at once). Empty answers are not kept, so arbitrary param values cost a query, never memory.

**Save check (`UiLookupCheck.cs`)**: before the save opens its transaction, every lookup value it writes — and
every fixed-option (`FLD_OPTIONS`) value — must be a legal pick of the same list, under this save's parent
values and with the list's own conditions (active rows, the user's locations, the company). *Changed values
only*: on update a value that didn't change, with parents that didn't change, is accepted even if the list no
longer offers it — the probe asks "is it in the list, or does the stored row already hold it with these
parents?" — so legacy rows still save when an unrelated field is edited. All checks of a document (header
and lines) go in **one** `UNION ALL` round trip; none when nothing changed or a cached list already holds the
value. A failure lands on the field (`City: 'MUS' is not valid for the selected Country.`) or the grid cell.

**Browser (`lib/ui/lookups.ts`, MasterForm, MetaGrid, SearchableSelect)**:

- A parent change clears every field below it, transitively (Country → City → Area even when Area names only City), then applies the pick's fill; fields the fill sets keep their values.
- A dependency change empties the old options at once, aborts the previous request and ignores late answers.
- Missing parent: *Select Country first*, nothing to pick. Searched lists ask the server as you type (250 ms debounce) once they may hold more rows than one answer.
- Edit mode: a stored value outside the loaded page is fetched by `value=` and shown with its name; one that isn't valid for its parent is flagged in amber, never cleared behind the user's back.
- Grid cells: dependent lists per row (row cells or header fields), loaded once per distinct parent value; an unknown stored value shows as "CODE (not in list)".
- Module caches of master lists and lookups are dropped on logout and on company switch.

**Designer**: the lookup wizard edits existing lists (keeping their id and param names, showing the screens that
use them), sets the display format and Arabic name column, builds conditions on the signed-in user / company /
group or the menu's txn code, lets grid lists depend on header fields, and **Try it** runs the unsaved list with
sample parent values (`POST /api/ui/designer/lookups/test`, read-only, 25 rows). Dropping a column wires its
dependencies by column name (the same address block wins); **Suggest** and the **Lists** tab's *Wire missing
dependencies* also use the table's composite foreign keys; *Generate from table* turns composite foreign keys into
chains (`OM_CUSTOMER`'s `(ARE, CIT, COU) → OM_AREA` gives Country → City → Area, reusing existing lists).
The Preview tab's dropdowns read the draft it just compiled.

**Not covered (still open):** per-operation permissions from `ADM_GROUP_MENU` (unchanged on purpose — SuperAdmin
keeps full access, the data endpoints keep their current guards); RTL layout (Arabic option names are sent and
used once the page language is Arabic); cleaning the legacy duplicate country rows (`OMAN`/`OMAN` has no cities,
`OMN`/`OMAN` has Muscat and Musandam — a data decision).

**Tests:** `tests/ERP.API.Tests` (xUnit; `dotnet test`): the rules, cache keys and probe SQL; with
`ERP_DB_TESTS=1` also every screen through the Publish checks and the Country → City → Area lists and save
checks on ERPTIDS (dry runs only). `frontend`: `npm test` (vitest) for clearing, races, option text and the
designer's dependency helpers.

**Deploy:** `db/ui/29_UI_LOOKUP_DISPLAY.sql`, then `db/ui/seed/lookup_fixes.sql`, then publish `mrv` and `prt`.

## 15. A master's own lists: CHILD grids on the side rail (2026-11-03)

**Why.** The Customer form's right-hand rail (Company, Payment Details, Currency, Pricelist, and the
per-company Divisions) was one hand-written panel, `CustomerCompanies.tsx`, on the old `/api/master`
endpoints — which return the **whole** table, filtered by customer in the browser. Nothing in it could be
changed from the Screen Designer. These lists now move onto metadata one at a time, Payment Details first.

**What a CHILD source is.** A `UI_SOURCE` row with role `CHILD` under the screen's `MAIN` source (one level),
linked by `SRC_LINK_COLS` (`CPT_CUST_CODE=CUST_CODE`), placed by a section whose `SEC_SRC` names it. On a
master form it is a **side-rail button** (`UI_SECTION.SEC_ICON`, `db/ui/30`) that opens its grid in a popup;
edits stay on the form until **Save**, like a document's items, and a new record can carry its rows from the start.

**How it saves — the difference from a LINE source.** Document lines are replaced as a set (delete all,
insert all). That is wrong for a master's own records: the desktop VB app writes the same tables, and a
web save that "makes the table match my grid" would delete a row someone added meanwhile, re-fire every
insert/delete trigger (credit checks, sub-account currencies) and lose columns the screen doesn't show
(`CCO_CREDIT_USED`, trigger-assigned system ids). So a CHILD source is saved **row by row**
(`UiDataEngine.SaveChildRowsAsync`), and only what the user did is written:

| The browser sends (`lib/ui/children.ts`) | The engine does |
|---|---|
| a row without `_key` | INSERT, with the parent's link values |
| a row with `_key` and `_changed: true` | UPDATE that stored row — only the columns the screen shows, never the link / company columns; refused if the row is gone |
| a row with `_key`, not changed | nothing: not checked, not written (legacy values never block a save) |
| `_removed: { <source>: [keys] }` | DELETE those rows — scoped to this parent, so a key of another record can't reach its rows |

`_key` is the stored row's key as loaded (`GET` adds it to every CHILD row); the form computes `_changed`
and `_removed` against what it loaded (`original`), so rows it never loaded are never touched. Deletes run
first, so a row removed and added back with the same key saves. The lookup save check (§14) and field checks
run on new and changed rows only.

**New records and triggers.** On a new record, a row the database's own triggers already made isn't
inserted twice: with a salesman, `TRG_DEVICE_CUST_UPD` creates the term `002 / WS01 / CASH` (plus
`OM_CUST_COMP` and `OM_CUST_COMP_DIVN` rows), and it shows in the grid after the save. `FM_DIVISION` has no
`WS01` today, so the screen can't offer that row yet; three customers' stored terms already use it, and the
grid keeps such a value, marked "(not in list)", and saves it as long as it isn't changed. `TRG_CUST_CODE_GEN`
only numbers a customer whose code is blank (`WHEN NEW.CUST_CODE IS NULL`), which the screen doesn't allow,
because a key field is always required.

**Publish refuses** a CHILD source under anything but `MAIN`, `SRC_MIN_ROWS` on a CHILD source, and a
`sumOf` over one (a save never holds every row, so neither can be kept true); the "give lines generated
keys" warning is for LINE sources only. A natural composite key (Payment Details: customer, company,
division, term) is fine — an edited key column is an UPDATE of that row.

**Moving a list over.** Add the CHILD source, its fields and its section (e.g.
`db/ui/seed/customer_payment_terms.sql`), publish the screen, and the hand-written panel hides its own copy
(`MOVED` in `CustomerCompanies.tsx`, by source id). Next: Pricelist (`OM_CUST_COMP_PRICE_LIST`, needs a key),
Currency (`FM_SUB_CURR`, linked by the sub-account, has INSERT/DELETE triggers), Company (credit limit and
its Divisions — the divisions become their own customer-level list with a Company column).

**Order on a shared database.** The API that saves CHILD rows one by one must be live **before** a screen
with a CHILD source is published: an older API reads one as a LINE source and would save it as a set.

**Tests.** `tests/ERP.API.Tests/ChildRowsDbTests.cs` (`ERP_DB_TESTS=1`) runs the save as dry runs on customer
ACM through the draft pilot screen `customer_pt`, watching the rows inside the transaction with a probe hook;
`frontend`: `lib/ui/children.test.ts`.

**Deploy:** `db/ui/30_UI_SECTION_ICON.sql`; deploy the API and frontend; then
`db/ui/seed/customer_payment_terms.sql` and publish `customer`.

## 16. Every master on metadata (2026-11-04)

**Where things stood.** All 19 hand-registered masters already ran on metadata (`db/ui/seed/masters.sql`,
`company.sql`). What was left: the hand-written child panels on those screens, and the master menus that
open no screen at all. Reading the `ADM_MENU` export (repo root) by menu tree and legacy form gave **92**
master / set-up menus (type `C`, web): 20 linked, **72** opening nothing — about 57 distinct tables once
menus that share a legacy form are merged.

**1. Menus that only needed a link** — `db/ui/seed/master_menu_links.sql`. Device Related › Masters runs the
same legacy forms as menus already on metadata: PHHT2 → customergroup, PHHT3 → customer, PHHT4 → itemtype,
PHHT5 → itemgroup, PHHT7 → uom. The importer matched menus by name and missed these "… Master" ones.
Insert-only: a menu already linked is left alone.

**2. The masters' own lists as CHILD grids** — `db/ui/seed/master_children.sql`, same pattern as §15:

| Screen | Lists (source id) | Old panel |
|---|---|---|
| itemtype | Sub Types (`subTypes`, OM_ITEM_SUB_TYPE; update audit `IST_MOD_*` named explicitly) | `ItemTypeChildren` switched off |
| supplier | Payment Terms (`terms`), Banks (`banks`) | `SupplierChildren` switched off |
| itemgroup | Sub Groups (`subGroups`), Divisions (`divisions`, the division list follows the row's company) | `ItemGroupChildren` switched off — its division dropdown was empty once a company was picked |
| division | Departments (`departments`, linked by company + division) | `DivisionDepartments` switched off |
| item | UOM (`uoms`), Barcodes (`barcodes`, `IUB_SYS_ID` MAX+1) | `ItemChildren` keeps Suppliers, hides the two (`MOVED`) |
| customer | Currency (`currencies`, FM_SUB_CURR by `CUST_SUB_ACNT_CODE`), Price List (`priceLists`, by company) | `CustomerCompanies` keeps Company + Divisions, hides the two (`MOVED`) |

A switched-off panel is `SEC_FRZ_FLAG = 'Y'`, so the Layout tab turns it back on. Key cells are `NEW_ONLY`:
the grid now locks them on stored rows (`GridColumn.newOnly`), so an item's UOM can't be retyped into another
UOM that barcodes and documents already point at — the row is removed instead. Grids gained a date cell.

Still hand-written, because the engine can't express them yet:
- **a list under a list** (customer → company → divisions, salesman → company → divisions): `CustomerCompanies`
  (Company + Divisions) and `SalesmanScope` stay;
- ~~a key holding a date~~ — done: row ids now write a date as `yyyy-MM-dd` and read it back as a date
  (`Metadata/UiRowKeys.cs`, `UiRowKeysTests`), so Item → Suppliers (OM_SUPP_ITEM, key ends in `SI_EFF_FRM_DT`) is a
  CHILD list too (`db/ui/seed/item_suppliers.sql`) and the `ItemChildren` panel is switched off;
- `CompanyRevenue` (a chart) stays a component, as planned.

**3. Masters from tables** — the remaining menus. The Screen Designer's **Masters from tables** button lists
them (`frontend/src/lib/ui/masterCatalog.ts`: menu ids, the table each most likely maintains, and how sure
that is). Each ticked row is one call to `POST /api/ui/designer/masters/from-table`
(`UiDesignerController.Masters.cs`), which:
1. makes a STATIC lookup for each single-column foreign key of the table (the wizard's generator's
   `EnsureLookupAsync`), so the plan turns those columns into dropdowns;
2. plans and creates the screen from the built-in **Master** template (`TemplateCreate` — the New screen
   wizard's own path: company column, sequence keys, required = NOT NULL without a default);
3. links the menus — insert-only, never taking a menu that already opens another screen;
4. publishes, if asked; a draft the compiler rejects stays a draft and the dialog shows the first error.
A screen id that exists is left as it is (only its missing menu links are added), so the dialog can be run
again. The tables marked *sure* come from EF mappings, the old `/api/master` registry or the menu itself
(`../Common/Page:<TABLE>`); *guess* and *find table* rows start unticked. The device (HHT) masters' tables live
in the ROUTETRAC schema, which `USER_TAB_COLUMNS` doesn't see, and the POS (type P) ones in OPOS — both need a
view in ERPTIDS first.

**Deploy order:** deploy the API + frontend (main does it); run `db/ui/seed/master_menu_links.sql` and publish
customergroup, customer, itemtype, itemgroup, uom; with `db/ui/30` applied, run `db/ui/seed/master_children.sql`
and publish itemtype, supplier, itemgroup, division, item, customer; then open **Screens → Masters from tables**.

**Checked here:** the API builds and its 23 non-DB tests pass; the frontend type-checks, builds and passes
vitest (catalogue integrity in `lib/ui/masterCatalog.test.ts`); the dialog was rendered with every result state.
The seeds and the endpoint were **not** run against ERPTIDS from this session (no database access) — Validate
in the designer reports any column or lookup they get wrong before anything is published.

## 17. The pull window: Sales Invoice "Item Pull" on metadata (2026-11-04)

**Why.** On the old `SalesInvoice.tsx` page, picking the Ref No (Sales Order) fills the header only; an
**Item Pull** button then opens a window of that order's lines still to invoice — tick lines, change a
quantity (never above what is left), Pull — and a line pulled again adds to its row. The metadata invoice
pulled *every* open line the moment the order was picked, replacing the grid. Now the window is metadata too.

**What changed — data, not code, decides it.** `FLD_PULL` (db/ui/18) takes optional keys; no DDL change:

| Key | Meaning |
|---|---|
| `"window": true` | picking the value only fills the header (`FLD_LOOKUP_FILL`); the lines are picked in the window |
| `"qty": "<line field>"` | the editable quantity, starting at and capped by its mapped column (`REMAINING_QTY`); lines with nothing left aren't offered |
| `"match": "<line field>"` | a pulled line whose value is already on the grid adds its quantity to that row (`inviSoiSysId` — one invoice line per order line) |
| `"button"`, `"title"` | labels: text or `{"en":…, "ar":…}`; default "Item Pull" |

Publish checks them: `qty` and `match` must be fields the pull maps, `qty` a number field; window keys without
`"window": true` are a warning. Screens published before keep pulling on pick (`UiPullDef` / `ClientPull`
default the new settings; `UiPullDefTests`).

**Browser.** `components/PullWindow.tsx` is generic: its columns are the target grid's own (labels, widgets,
and formulas — the line Value is the grid's `FLD_CALC`, totalled when the column has `FLD_TOTAL`). The button
sits beside the grid buttons and in the Items window's header, greyed until the reference is picked and hidden
on a locked record. The rules — offered lines, the cap, the merge, the blank first row making way — are in
`lib/ui/pull.ts` (`pull.test.ts`).

**Not like the old page:** tax per line isn't previewed in the window (the old page called `TIDS_TAX_CALCULATE`
per line on open); the `inv` hook computes it on save, as for every metadata invoice line. And the lines arrive
in the form and are saved with **Save / Update**, rather than saved at once.

**Other screens.** Any pull can use the window: Sales Return's invoice pull (`sr`), for instance, needs only
`"window": true, "qty": "<its qty field>", "match": "<its invoice-line field>"` added to its `FLD_PULL`.

**Deploy:** deploy the API + frontend; run `db/ui/seed/inv_item_pull.sql` (it merges the keys into the live
`FLD_PULL`, keeping designer edits); publish `inv`.

## 18. Item Pull from several Sales Orders, saved first (2026-11-26)

**Why.** The user wanted the ERP's own model: Item Pull (or Save) saves `OT_INVOICE_HEAD` first, and the pull
window keeps the invoice's Sales Order references in `OT_INVOICE_REF` — add more orders there, click one, pull
its lines. One invoice can pull from several orders. Decided with the user: an added order must match the
invoice's customer, currency, location and division; a reference is removed only once no line comes from it;
the window stays open after a pull; the invoice saves without lines.

**`FLD_PULL` keys (no DDL change).**

| Key | Meaning |
|---|---|
| `"save": true` | Item Pull saves the document before the window opens; every pull / reference change is saved at once (the unsaved-quantity gap of §17 is gone) |
| `"refs": {…}` | pull from several references: `into` (a CHILD source — saved row by row), `lookup` (live list of documents that may be added), `params` (each list param ← a header field), `map` (reference field ← list column), `key` (the reference field the lines list reads), `link` (optional line field that keeps the reference row's key), `add`, `title` |

`refs` needs `"window": true` and implies `save`. Publish (`UiPullRules`, `UiPullDefTests`) refuses: `into` not a
CHILD source of the field's source; a missing or cached list; a list param no header field feeds, or a param the
list doesn't have; a map column outside LKP_EXTRA_COLS; a `key` the map doesn't fill; a `link` that isn't a grid
field. `GET /api/ui/lookup/{scr}/{fld}?pull=refs` serves the list (`pull=true` stays the lines).

**Server.** A new reference row is probed against its list with THIS save's header values and company
(`UiLookupCheck.cs`, the same one-round-trip probe as lookups), so a request can't add another customer's order.
A duplicate (`OT_INVOICE_REF_UK`, two users at once) reads "That Sales Order is already on this document".
`OT_INVOICE_REF` has no triggers; `INVR_SYS_ID` comes from `SEQ_OT_INVOICE_REF`. Quantities stay the triggers'.

**Browser.** `MasterForm.openPull` validates, adds the header's order as the first reference (the refs list
asked for that one value), and saves — a new record moves to its edit page, which reopens the window. The
window (`PullWindow.tsx`, refs mode) lists the references on the left with Add / ×, the open lines of the one
clicked on the right. A pull writes only the lines, an add / remove only the references (`withOnly`; a CHILD
grid left out of the body is no longer read as "all rows removed" — `children.ts`). The references grid is a
hidden grid (`MasterConfig.hiddenGrids`). The designer's Preview can't save, so there the window works in memory.

**Designer.** The Pull card's step 4 has the save switch; step 5 "One document or several" sets up `refs`
(`pullCard.ts` reads / writes it keeping unknown keys; its problems mirror Publish).

**Known limits.** Lines pulled before this change carry no `INVI_INVR_SYS_ID`, so they don't stop their
reference being removed until they are pulled into again (one live invoice, 1353). Confirm on an invoice with no
lines is as on the old page.

**Sales Return too (2026-12-12).** `db/ui/seed/sr_multi_inv.sql` gives the return the same window: invoices kept in
`OT_CUST_SALE_RET_REF` (list `doc_inv_for_return` — confirmed invoices with quantity left, same invoice type, customer,
currency, location, division), lines linked through `CSRI_CSRR_SYS_ID`. Unlike `OT_INVOICE_REF`, that table has real
foreign keys (to the header, and from the lines), so the engine now deletes a document's sources last-first
(`UiDataEngine.DeleteAsync`). Lines still carry base units (`REMAINING_QTY`; every invoice line is in its base unit
today). Dry runs: `ReturnRefsDbTests`.

**Deploy:** deploy the API + frontend FIRST; then run `db/ui/seed/inv_multi_so.sql` (drafts: the list, the
`refs` source and fields, `inviInvrSysId`, items min rows → none, the merged `FLD_PULL`); then publish `inv`.
