# Elsa Workflows — Database Triggers in the Application Layer

## Why this exists

Parts of the ERP's business logic live **inside Oracle as database triggers** —
code that runs automatically when a row changes. For example, `OM_CUSTOMER_TRG01`
copies each customer row from `OM_CUSTOMER` into `FM_CUSTOMER`.

Triggers **do not travel with the application**. If the ERP is pointed at a
database that has no triggers (e.g. Cassandra), that logic silently stops running.

The fix: reproduce trigger logic in the **application** as **Elsa workflows**, so
the ERP behaves the same on any database, and so the logic can be **versioned and
edited per client** — without redeploying code.

> **Elsa** is an open-source .NET workflow engine with a browser-based visual
> designer (Elsa Studio). We use it to hold the trigger-equivalent logic.

---

## The moving parts

```mermaid
flowchart TD
    subgraph ERP["ERP.API (the main app)"]
      DB[ERPDbContext.SaveChangesAsync]
      WF[ERP.Workflows<br/>engine + trigger bridge]
      DB -->|row changed event| WF
    end

    STORE[(Workflow store<br/>SQLite / SqlServer / PostgreSql)]
    WF -->|reads workflow definitions| STORE

    subgraph DESIGN["Authoring (separate processes)"]
      API[ERP.Workflows.Studio<br/>:5099 · workflow API + own login]
      UI[ERP.Workflows.Studio.Ui<br/>:14000 · Elsa Studio designer]
      UI -->|HTTP /elsa/api| API
      API -->|reads/writes definitions| STORE
    end
```

| Project | Role |
|---|---|
| **ERP.Workflows** | The engine, hosted inside `ERP.API`. Registers Elsa, holds the workflows, and runs the entity-change → workflow bridge. |
| **ERP.Workflows.Studio** | Separate ASP.NET host = the Elsa **Server API** + its **own admin login**. The designer talks to it. Isolated process ⇒ never clashes with the ERP JWT. |
| **ERP.Workflows.Studio.Ui** | Separate Blazor host of **Elsa Studio** — the ready-made browser designer. |

The three share **one workflow store**, so a workflow authored in Studio is
executed by the ERP runtime.

---

## How a "trigger as a workflow" runs

```mermaid
sequenceDiagram
    participant U as User / API
    participant Db as ERPDbContext
    participant Med as MediatR
    participant Br as EntityChangeWorkflowBridge
    participant Wf as CustomerTriggerWorkflow

    U->>Db: save an OM_CUSTOMER row
    Note over Db: only if Triggers:Mode = Workflow
    Db->>Db: snapshot the change (table, op, old/new by column)
    Db->>Db: base.SaveChangesAsync()  (write the row)
    Db->>Med: publish EntityChangedNotification
    Med->>Br: Handle(notification)
    Br->>Br: map table "OM_CUSTOMER" → CustomerTriggerWorkflow
    Br->>Wf: run workflow (change in IEntityChangeContext)
    Wf->>Wf: INSERT / UPDATE / DELETE FM_CUSTOMER via ISqlQuery
```

### The switch: `Triggers:Mode`

| Value | Meaning |
|---|---|
| `Database` | The connected DB has its native triggers. The app raises **nothing** — zero overhead. (Current Oracle setup.) |
| `Workflow` | The connected DB has **no** triggers. The app runs the logic through Elsa. |

This prevents double-writes: exactly one side does the work.

> ⚠️ Never run `Workflow` mode against a database that still has the native
> trigger — both would write and you'd get duplicate/again errors.

---

## The first ported trigger — `OM_CUSTOMER_TRG01`

The Oracle trigger keeps `FM_CUSTOMER` in sync with `OM_CUSTOMER`:

| Operation | What it does |
|---|---|
| INSERT | inserts 5 columns into `FM_CUSTOMER` (code, name, short name, main account, VAT no) |
| UPDATE | updates the customer's `FM_CUSTOMER` row (~27 columns) |
| DELETE | deletes the `FM_CUSTOMER` row |

Reproduced in [`ApplyCustomerTrigger`](../src/ERP.Workflows/Activities/ApplyCustomerTrigger.cs),
run by [`CustomerTriggerWorkflow`](../src/ERP.Workflows/Workflows/CustomerTriggerWorkflow.cs),
using `ISqlQuery` on the app's shared DB connection.

---

## Key files

| File | What it is |
|---|---|
| `src/ERP.Workflows/WorkflowsModule.cs` | `AddErpWorkflows` — registers Elsa (management + runtime) with the configurable EF store, plus the bridge. |
| `src/ERP.Workflows/Bridge/EntityChangeWorkflowBridge.cs` | MediatR handler mapping a changed table → its workflow. |
| `src/ERP.Workflows/Bridge/IEntityChangeContext.cs` | Scoped carrier that hands the change to the workflow's activities. |
| `src/ERP.Workflows/Activities/ApplyCustomerTrigger.cs` | The OM_CUSTOMER → FM_CUSTOMER logic. |
| `src/ERP.Workflows/Workflows/CustomerTriggerWorkflow.cs` | The workflow that runs it. |
| `src/ERP.Application/Common/Events/EntityChangedNotification.cs` | The "row changed" event (table, op, keys, old/new values by **column name**). |
| `src/ERP.Persistence/ERPDbContext.cs` | Raises the event in `SaveChangesAsync`, gated by `Triggers:Mode`. |
| `src/ERP.Workflows.Studio/Program.cs` | Elsa Server API + admin login. |
| `src/ERP.Workflows.Studio.Ui/Program.cs` | Elsa Studio designer host. |

---

## Configuration

Set the **same** `Workflows` block in `ERP.API` and `ERP.Workflows.Studio` so the
runtime and the designer share one store.

`src/ERP.API/appsettings.json`:
```json
"Workflows": {
  "Provider": "Sqlite",
  "ConnectionString": "Data Source=elsa.db;Cache=Shared"
},
"Triggers": {
  "Mode": "Database"
}
```

| Key | Meaning |
|---|---|
| `Triggers:Mode` | `Database` (native triggers) or `Workflow` (app runs the logic) |
| `Workflows:Provider` | `Sqlite` \| `SqlServer` \| `PostgreSql` |
| `Workflows:ConnectionString` | Store connection (must match in ERP + Studio) |

> **SQLite sharing:** a relative `elsa.db` resolves to each app's own folder — two
> different files. Use the **same absolute path** in both, or a shared
> SqlServer/PostgreSql, so the designer and the ERP see the same workflows.

---

## Running the designer

Two terminals in the repo root:

```bash
dotnet run --project src/ERP.Workflows.Studio --urls http://localhost:5099
```
```bash
dotnet run --project src/ERP.Workflows.Studio.Ui
```

Open **http://localhost:14000**, log in `admin` / `password` (change these before
real use). `:5099` is API-only — a 404 at its root is expected.

---

## Editing workflows without code

- **Elsa Studio is a ready-made designer** — build/edit workflows visually and
  publish new versions live; the ERP runtime executes them. Definitions are stored
  (versioned) in the shared workflow store and can differ per client.
- **Code vs designer workflows:** the shipped `CustomerTriggerWorkflow` is a
  **code** workflow, so it appears in Studio **read-only**. To edit in the browser,
  author a **designer** workflow using the custom block below.

---

## The editable customer trigger — `SyncCustomerActivity`

**File:** [`src/ERP.Workflows.Studio/Activities/SyncCustomerActivity.cs`](../src/ERP.Workflows.Studio/Activities/SyncCustomerActivity.cs)

A custom Elsa activity (group **ERP → Customer**, type `ERP.SyncCustomerActivity`)
that reproduces `OM_CUSTOMER_TRG01` **as an editable designer block**:

- **INSERT** → the trigger's 5-column `FM_CUSTOMER` insert.
- **UPDATE** → the trigger's full ~27-column update, by `CUST_CODE`.
- **DELETE** → delete by `CUST_CODE`.

It connects to the ERP's Oracle DB with its own connection string
(`Erp:OracleConnectionString`, set in the Studio server's config) and runs the SQL
with Dapper. Registered in the Studio server via
`elsa.AddActivity<SyncCustomerActivity>()`, so it shows in the toolbox.

**Ready-made workflow:** [`docs/samples/customer-sync.export.json`](samples/customer-sync.export.json)
is an importable "Customer Sync" workflow (Flowchart root + the block, valid demo
values). In Studio: **Workflows → Definitions → ▾ menu → Import**. Then edit the
fields, **Publish**, **Run**.

> **Import format matters:** the Studio UI validates against the schema, so an
> import file must be Elsa's own **export** format (top-level `$schema`, `root` as
> `Elsa.Flowchart` with `activities`/`connections`). A bare custom-activity root
> renders as *"no designer registered for its type"*. Generate the file by importing
> a draft via `POST /elsa/api/workflow-definitions/import`, then `POST
> .../{definitionId}/export` and ship that.

**Two ways to model the three operations:**
- **One block** — set `Operation` to INSERT/UPDATE/DELETE (the switch is inside the
  activity).
- **Visual** — a `Switch` on `Operation` with three branches, one block each
  (matches the trigger's `IF INSERTING / UPDATING / DELETING` visually).

**Column limits that bite (from the table DDL):** `FM_CUSTOMER.CUST_CODE` is
`VARCHAR2(6)` (a 7-char code → `ORA-12899`), and `CUST_SHORT_NAME` is `NOT NULL`
(empty → `ORA-01400`). Provide valid values.

---

## Setup notes / gotchas (learned the hard way)

**Elsa engine (ERP.Workflows / ERP.Workflows.Studio):**
- Requires Elsa **3.7.1** — it targets .NET 10 and its EF provider depends on EF
  Core 10, so it coexists with the solution. (Elsa 3.5.3 pulled EF Core 8/9 and
  crashed — that's why an earlier attempt was removed.)
- EF store attach lives in `Elsa.Persistence.EFCore.Modules.*`; provider methods
  (`UseSqlite/UseSqlServer/UsePostgreSql`) are in
  `Elsa.Persistence.EFCore.Extensions.*` and clash as type-vs-namespace, so they
  are imported via `using static`.
- `UseLiquid` needs the extra `Elsa.Liquid` package; `UseJavaScript` is included.

**Elsa Studio designer (ERP.Workflows.Studio.Ui):**
- `builder.WebHost.UseStaticWebAssets()` is required, or `_framework`/`_content`
  assets 404 when the environment is Production.
- The token is attached to API calls by setting
  `BackendApiConfig.ConfigureHttpClientBuilder → AuthenticationHandler =
  typeof(AuthenticatingApiHttpMessageHandler)`. Without it every API call is 401.
- Login needs `services.UseElsaIdentity()` (else an `IAuthorizationService` DI
  error at startup).
- In `Pages/_Host.cshtml`: render the app with `render-mode="Server"` (not
  `ServerPrerendered`); the MudExtensions assets are under
  `_content/CodeBeam.MudBlazor.Extensions/`; and `designer.entry.js` is an ES
  module — load it with `<script type="module">`.
- The designer needs the **BlazorMonaco** editor scripts or opening a workflow
  throws *"blazorMonaco was undefined"*. Add before `blazor.server.js`:
  `_content/BlazorMonaco/jsInterop.js`,
  `_content/BlazorMonaco/lib/monaco-editor/min/vs/loader.js`, an inline
  `require.config({ paths: { vs: '…/min/vs' } })`, then `…/vs/editor/editor.main.js`.

---

## Deploying to a live Windows/IIS server

### The engine (inside ERP.API) — uses the existing app pool

- Elsa is compiled into ERP.API. When `Workflows:Enabled = true` it runs in the
  **existing ERP site + app pool** — no new IIS site or pool needed.
- The app pool identity must be able to **write the workflow store**:
  - SQLite (`Data Source=elsa.db`): the app folder must be writable, OR point it at
    a writable path (`Data Source=D:\\erp-data\\elsa.db`).
  - Recommended for servers: a shared **SQL Server / PostgreSQL**
    (`"Provider": "SqlServer"` + connection string) the app pool can reach.
- **Keep `Triggers:Mode = Database` on the live Oracle DB.** The native trigger
  already runs; `Workflow` mode would double-write. With `Enabled = true` +
  `Mode = Database`, the engine is loaded but idle (it does not run the customer
  workflow) — that only kicks in on a trigger-less database.
- Elsa cannot affect other apps on the server: in-process library, isolated app
  pool, no system-wide install.

### The Studio designer — its own IIS site(s), internal only

The designer is two separate apps; host them as **new IIS sites/app pools**, and
keep them **off the public internet** (VPN/intranet only).

1. Publish each project:
   ```bash
   dotnet publish src/ERP.Workflows.Studio     -c Release -o C:\inetpub\elsa-api
   dotnet publish src/ERP.Workflows.Studio.Ui  -c Release -o C:\inetpub\elsa-studio
   ```
2. Create an IIS site for each folder (own app pool, "No Managed Code"), each on its
   own port/host binding — e.g. API on `:5099`, UI on `:14000`.
3. Point them at the **same shared store** as ERP.API (set the same `Workflows`
   section), and set the UI's `Backend:Url` to the API site
   (`http://<host>:5099/elsa/api`) and the API's `Elsa:StudioOrigin` to the UI site.
4. **Security before it is reachable by anyone:**
   - Change the admin password (default `admin` / `password`).
   - Set a real `Elsa:SigningKey` (replace the `CHANGE-ME` placeholder).
   - Restrict access to internal networks; never expose it publicly.

> Simplest alternative: don't host Studio on the server at all — run it locally
> (`dotnet run`) on an admin machine when you need to design workflows. The store
> is shared, so what you design is still executed by the live ERP.

### CI/CD — GitHub Actions (`.github/workflows/deploy-elsa.yml`)

A **separate** workflow from the ERP deploy, so it only runs when the Elsa projects
change (`paths:` filter) or on manual dispatch. Same self-hosted-runner +
`app_offline.htm` + `robocopy` pattern as `deploy.yml`:

- Publishes `ERP.Workflows.Studio` → `C:\inetpub\elsa-api` and
  `ERP.Workflows.Studio.Ui` → `C:\inetpub\elsa-studio`.
- `robocopy … /XF app_offline.htm appsettings.Production.json` — so **server-only
  secrets survive** every deploy.

**Server-only `appsettings.Production.json` (protected from overwrite):**
- `C:\inetpub\elsa-api`: `Workflows` store, `Elsa:SigningKey`, `Elsa:Admin`
  (custom login), and `Erp:OracleConnectionString` (for the Sync Customer block).
- `C:\inetpub\elsa-studio`: `Backend:Url` = `http://localhost:5099/elsa/api`.
- `C:\inetpub\tids-erp-api`: set `Workflows:Enabled` here to control the engine on
  live without a code change.

### Two IIS gotchas that produce runtime errors

1. **App-pool write access (500 on Workflows → Definitions).** The deploy runner
   (`NT AUTHORITY\NETWORK SERVICE`) getting write is **not** enough — the *site's
   app-pool identity* (`IIS AppPool\elsa-api`) must also have **Modify** on
   `C:\inetpub\elsa-api`, or SQLite `elsa.db` can't be written and every store call
   500s:
   ```powershell
   icacls "C:\inetpub\elsa-api" /grant "IIS AppPool\elsa-api:(OI)(CI)M" /T
   ```
2. **Firewall for the designer.** `localhost:14000` works over RDP but external
   access times out until you open the port:
   ```powershell
   New-NetFirewallRule -DisplayName "Elsa Studio UI 14000" -Direction Inbound -Protocol TCP -LocalPort 14000 -Action Allow
   ```
   Only `14000` needs opening — the UI calls the API server-side on localhost.

### Custom Studio admin login (config-based, hashed)

`UseAdminUserProvider()` is **hardcoded to admin/password and ignores config**. To
set real credentials, the Studio server registers a **config-based user + role
provider** with a hashed password (see `Program.cs`):

- Reads `Elsa:Admin:AdminUserName` / `Elsa:Admin:AdminPassword` (plaintext) from
  config, hashes with `new DefaultSecretHasher().HashSecret(pwd)`
  (`EncodeSecret()` / `EncodeSalt()`), registers a `User` with role `admin`, and a
  `Role` "admin" with permissions `["*"]`.
- Falls back to the built-in `admin`/`password` when `Elsa:Admin` is unset or equals
  the defaults.

## Roadmap

| Phase | Status |
|---|---|
| 1. Elsa engine + configurable store + `Triggers:Mode` | ✅ done |
| 2. Entity-change → workflow bridge | ✅ done |
| 3. First trigger (`OM_CUSTOMER_TRG01`) ported (code) | ✅ done |
| 4. Elsa Studio designer — deployed to IIS, isolated auth, custom login | ✅ done |
| 5. Editable `SyncCustomerActivity` + importable "Customer Sync" workflow | ✅ done |
| 6. CI/CD (`deploy-elsa.yml`) for the Studio apps | ✅ done |
| Next | (a) Auto-fire the designer workflow on ERP customer save (ERP dispatches the stored definition, shared store). (b) Port remaining triggers one by one. |

## Where things run (summary)

| Piece | Process | Port | Purpose |
|---|---|---|---|
| Elsa engine + bridge | inside `tids-erp-api` | (ERP's) | runs code trigger workflows on data changes (when `Triggers:Mode=Workflow`) |
| Elsa Server API | `elsa-api` | 5099 | workflow store API + admin login for the designer |
| Elsa Studio UI | `elsa-studio` | 14000 | the browser designer (internal only) |
