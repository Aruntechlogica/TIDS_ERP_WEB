# TIDS ERP — MCP Integration

How the ERP exposes its capabilities to AI assistants (Claude, ChatGPT) through the
**Model Context Protocol (MCP)**, how to secure it, and how to connect a client.

> Source of truth: `src/ERP.API/Program.cs`, `src/ERP.API/Mcp/*`, `src/ERP.API/Masters/MasterMcpService.cs`.

---

## 1. What it is

The ERP runs an **MCP server** inside `ERP.API`. An MCP server publishes a set of
**tools** — named, described functions — that an MCP-capable AI client can call. The AI
client owns the conversation; the ERP owns the data and only ever does what a tool
explicitly allows.

- **SDK:** official `ModelContextProtocol.AspNetCore`.
- **Transport:** Streamable HTTP.
- **Endpoint:** `POST /mcp` on the ERP API host.
- **Auth:** a single shared API key (`Mcp:ApiKey`).

Registered in `Program.cs`:

```csharp
builder.Services
    .AddMcpServer()
    .WithHttpTransport()
    .WithTools<ERP.API.Mcp.ErpMcpTools>();
...
app.UseMcpApiKey("/mcp");          // API-key gate (before routing)
app.MapMcp("/mcp").AllowAnonymous(); // endpoint; the gate above does the auth
```

---

## 2. Endpoint & URL

| Environment | URL |
|---|---|
| Local dev | `https://localhost:<api-port>/mcp` |
| Live (IIS) | `https://<erp-api-host>/mcp` — the **`TIDS ERP API`** site in IIS, **not** Default Web Site |

The MCP endpoint lives on the **API** site. On the live server that is the IIS site named
`TIDS ERP API`.

---

## 3. Authentication

Access to `/mcp` is gated by one shared key. Configuration key:

```jsonc
// appsettings.json (and appsettings.Production.json on the live server)
"Mcp": {
  "ApiKey": "<a long random secret>"
}
```

Behaviour (`McpApiKeyMiddleware`):

- **No `Mcp:ApiKey` configured →** the endpoint returns **503** (refused, never left open).
- **Wrong / missing key →** **401 Unauthorized**.
- **Correct key →** the request proceeds. Comparison is constant-time (no timing guess).

### How a client supplies the key (any one of):

| Method | Example | Use for |
|---|---|---|
| `X-API-Key` header | `X-API-Key: <key>` | Machine clients (Claude Desktop/Code). **Preferred.** |
| `Authorization: Bearer` | `Authorization: Bearer <key>` | Machine clients. |
| Query string | `…/mcp?key=<key>` | Web connector UIs (claude.ai / ChatGPT) that **can't** send a custom header. |

> ⚠️ The `?key=` form can appear in proxy/IIS logs. Use the **header** for
> machine-to-machine clients; use `?key=` only for the web connector UIs that require a
> plain URL.

---

## 4. Tools exposed

All defined in `ErpMcpTools` (`[McpServerTool]`). The `Description` on each is the contract
the model reads to decide when to call it.

| Tool | Kind | What it does |
|---|---|---|
| `list_masters` | read | Lists the master screens available (customer, currency, country, …) with each one's key + display field. |
| `describe_master` | read | Field names, types and required fields for one master. Call before `create_master`. |
| `search_master` | read | Search a master by name/code — turns a spoken name into the code another field needs. |
| `create_master` | **write** | Creates one master record. **Writes to the ERP database.** Values are `field → value` using names from `describe_master`. |
| `list_reports` | read | Lists the read-only reports the server can run. |
| `run_report` | read | Runs one named report and returns its rows as text. Figures come straight from the DB. |

### Typical call sequence (creating a customer by voice)

```
list_masters            → find the "customer" key
describe_master(customer)→ learn required fields (e.g. main account, sub account)
search_master(...)      → resolve any codes the user named in words
create_master(customer, { custCode, custName, ... })   ← confirm with user first (write)
```

---

## 5. Safety model

The MCP surface is deliberately narrow — it is **not** a raw SQL gateway.

- **No identifiers from the caller.** No table or column name ever comes from the AI. Every
  call flows through `MasterMcpService` / `MasterRegistry` and hand-written, parameterised
  C#. The model can only touch masters that are whitelisted in `MasterRegistry`.
- **Writes are limited to `create_master`** on whitelisted masters — no update/delete/bulk
  via MCP.
- **No per-user login on this transport.** Access is by the shared key, so tool actions run
  as the **SYSTEM** identity. Writes are stamped as SYSTEM.
- **SuperAdmin reports stay unreachable** — `AskContext.IsSuperAdmin` is hard-coded `false`
  for MCP callers, so privileged reports cannot be run over MCP.
- **Reports are read-only** and return values straight from the database.

---

## 6. Connecting a client

### Claude Desktop / Claude Code (HTTP MCP server, header auth)

Point the client at the endpoint and send the key as a header. Example MCP server entry:

```jsonc
{
  "mcpServers": {
    "tids-erp": {
      "type": "http",
      "url": "https://<erp-api-host>/mcp",
      "headers": { "X-API-Key": "<key>" }
    }
  }
}
```

### claude.ai / ChatGPT web connector (URL only)

These UIs accept only a URL, so put the key in the query string:

```
https://<erp-api-host>/mcp?key=<key>
```

---

## 7. Operations checklist

- [ ] `Mcp:ApiKey` set to a long random secret in the **live** `appsettings.Production.json`
      (empty key ⇒ endpoint 503).
- [ ] The key is delivered to clients over a secure channel, never committed to git.
- [ ] Endpoint reached over **HTTPS** only.
- [ ] After changing `Mcp:ApiKey`, **restart the `TIDS ERP API` site / recycle its app pool**
      so the new value is read (ASP.NET Core reads config at startup).
- [ ] Rotate the key by changing config + restarting the API and updating each client.

---

## 8. Extending the tool surface

To add a capability, add a method to `ErpMcpTools`:

```csharp
[McpServerTool(Name = "my_tool")]
[Description("Plain, accurate sentence — this is what the model reads to decide to call it.")]
public object MyTool([Description("what this arg is")] string arg) => ...;
```

Keep the same safety rules: go through `MasterMcpService` / a whitelisted path, never accept
a table or column name from the caller, and confirm before any write.
