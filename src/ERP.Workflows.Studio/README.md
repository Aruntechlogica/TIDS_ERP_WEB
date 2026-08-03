# ERP Workflows — Studio (visual designer)

This is a **separate** ASP.NET host that runs the **Elsa Server API** with its own
admin login. It exists so you can **see and edit workflows in a browser** without
touching ERP code — the "change a workflow without redeploying" goal.

It is a different process from `ERP.API`, so its authentication is **completely
isolated** from the ERP's JWT — they never share an auth scheme.

```
Browser ── Elsa Studio (designer UI) ──HTTP──► ERP.Workflows.Studio (/elsa/api)
                                                        │  reads/writes
                                                        ▼
                                            shared Workflows store (SQLite/SqlServer/PostgreSql)
                                                        ▲  reads & executes
                                                        │
                                                     ERP.API (runtime)
```

## 1. Run the Server API (this project)

```bash
dotnet run --project src/ERP.Workflows.Studio --urls http://localhost:5099
```

Check it: `POST http://localhost:5099/elsa/api/identity/login` with
`{"username":"admin","password":"password"}` returns a token. **Change the admin
password and `Elsa:SigningKey` before any real use.**

## 2. Run the Studio UI (the designer) — no Docker

The designer is a second project, **ERP.Workflows.Studio.Ui** (Elsa's pre-built
Blazor designer). In a second terminal:

```bash
dotnet run --project src/ERP.Workflows.Studio.Ui
```

Then open **http://localhost:14000** and log in with the Elsa admin
(`admin` / `password` by default). It talks to the API at `Backend:Url`
(`http://localhost:5099/elsa/api`), which the server already allows via
`Elsa:StudioOrigin`.

> The Studio UI is Elsa's own shipped designer — this project is just a ~30-line
> host that boots it and points it at the API. Nothing here holds ERP data or auth.

### Docker alternative

If you'd rather not run the UI project, the official image works too:

```bash
docker run -t -i -e ELSASERVER__URL=http://host.docker.internal:5099/elsa/api -p 14000:8080 elsaworkflows/elsa-studio-v3:latest
```

## 3. Share the store with ERP.API (important)

The designer and the ERP runtime must use the **same** Workflows store, or the ERP
won't run what you author. Set the SAME `Workflows` section in **both**
`src/ERP.Workflows.Studio/appsettings.json` and `src/ERP.API/appsettings.json`:

- **SQLite (dev):** use the SAME ABSOLUTE path in both, e.g.
  `"ConnectionString": "Data Source=D:\\DESKTOP\\TIDS_ERP_WEB\\elsa.db;Cache=Shared"`
  (a relative `elsa.db` resolves to each app's own folder → two different files).
- **Deployment:** point both at one shared **SqlServer** or **PostgreSql**
  (`"Provider": "SqlServer"` + its connection string).

## Code workflows vs designer workflows (read this)

- The `CustomerTriggerWorkflow` (OM_CUSTOMER → FM_CUSTOMER) is a **code** workflow
  in `ERP.Workflows`. Code workflows appear in Studio **read-only** — you can view
  them but not edit, because they are compiled, not stored as JSON.
- To **edit in the browser**, build the workflow as a **designer workflow** in
  Studio. It is saved to the shared store as a versioned JSON definition, and the
  ERP runtime executes it — no code deploy, and it can differ per client.
- The low-level DB step (the FM_CUSTOMER insert/update/delete) stays a code
  activity for safety. In the designer you control the flow, conditions, and
  parameters around it. A generic "run SQL" activity could expose the SQL itself
  to the designer, but that lets anyone run arbitrary SQL — opt in deliberately.
