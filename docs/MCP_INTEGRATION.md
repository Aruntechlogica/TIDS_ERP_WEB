# MCP Integration — How It Works

This project uses the **Model Context Protocol (MCP)** in two independent ways.
They share a name but solve different problems and never talk to each other:

| # | Integration | Role in MCP | Lives in | Transport | Talks to |
|---|-------------|-------------|----------|-----------|----------|
| 1 | **ERP‑as‑MCP‑server** | the ERP **is** a server | `src/ERP.API/Mcp` (`ErpMcpTools`, official `ModelContextProtocol.AspNetCore` SDK) | Streamable HTTP at `POST /mcp` | Oracle (read) + masters (read/write) |
| 2 | **Oracle developer MCP** | a standalone **server** for tooling | `tools/oracle-mcp/index.mjs` (Node) | stdio | Oracle directly, its own login |

A third piece is **not** MCP but reuses the exact same tool surface: the in‑app
**“Ask your ERP” / chat** box (`AssistantController` + `AiChat` + `AiAssistant`).

The important design idea: **one whitelisted tool surface, three consumers.**

```mermaid
flowchart TD
    subgraph Consumers
      A[External MCP client<br/>Claude Desktop / Code]
      B[In-app &quot;Ask your ERP&quot;<br/>ChatErp.tsx]
      C[In-app chat<br/>ChatErp.tsx]
    end

    A -->|JSON-RPC POST /mcp| MCP[McpController]
    B -->|POST /api/assistant/ask| ASK[AssistantController.Ask]
    C -->|POST /api/assistant/chat| CHAT[AssistantController.Chat]

    MCP --> AIA[IAiAssistant<br/>whitelisted reports]
    MCP --> MMS[MasterMcpService<br/>master read/write]
    ASK --> AIA
    CHAT --> AICHAT[AiChat] --> MMS

    AIA --> ORA[(Oracle ERP)]
    AIA --> SQLITE[(SQLite Approvals)]
    MMS --> ORA

    LM[Local LM Studio model] -. picks tool / report .- AIA
    LM -. picks tool .- AICHAT
```

> **The model never touches the database.** In every path the local model only
> *chooses a tool or a report id*. The actual query/write is hand‑written,
> parameterised C# scoped to the caller. Numbers come from the DB, never the model.

---

## 1. ERP‑as‑MCP‑server (`ErpMcpTools`)

**Files:** [`src/ERP.API/Mcp/ErpMcpTools.cs`](../src/ERP.API/Mcp/ErpMcpTools.cs) ·
[`src/ERP.API/Mcp/McpApiKeyMiddleware.cs`](../src/ERP.API/Mcp/McpApiKeyMiddleware.cs)
**Endpoint:** `POST /mcp` — Streamable HTTP, wired with the official
**`ModelContextProtocol.AspNetCore`** SDK (`AddMcpServer().WithHttpTransport()
.WithTools<ErpMcpTools>()` + `app.MapMcp("/mcp")`).
**Access:** a shared **API key** (`Mcp:ApiKey`), sent as the `X-API-Key` header
(or `Authorization: Bearer`). The endpoint is `AllowAnonymous` at the framework
level; the key check is the gate. An unset key makes `/mcp` return `503`.

Instead of hand‑rolling JSON‑RPC, each capability is a plain method decorated
with `[McpServerTool]` + `[Description]`. **The `Description` text is the contract**
— it is what the AI client reads to decide when and how to call the tool. The SDK
handles `initialize` / `tools/list` / `tools/call` / batching for us.

Any MCP client (ChatGPT, Claude Desktop/Code) points at `POST /mcp` with the API
key and gets the tools below — the client owns the conversation, the ERP owns the
truth.

### Tools exposed (from `ErpMcpTools`)

| Tool | Purpose |
|------|---------|
| `list_masters` | Which master screens can be read/created. |
| `describe_master` | Field names, types, which are required — call before creating. |
| `search_master` | Turn a spoken name (“retail group”) into the code a FK needs. |
| `create_master` | Write one master row. **Writes to the DB.** |
| `list_reports` | The read‑only reports this server can run. |
| `run_report` | Run one named report and return its rows as text. |

`create_master` and the read tools delegate to the same `MasterMcpService` /
`IAiAssistant` used by the in‑app chat, so there is still no free‑form SQL and no
table/column name from the caller.

### Who the caller is

There is **no per‑user login** on this transport — access is by shared API key —
so reports run as the **SYSTEM** identity with `IsSuperAdmin = false`. That keeps
SuperAdmin‑only reports unreachable. Master writes are audit‑stamped as SYSTEM.
If you need per‑user scoping instead, swap the API‑key gate for the ERP JWT and
build `AskContext` from `ICurrentUserService` + role claims.

---

## 2. Oracle developer MCP (`tools/oracle-mcp`)

**File:** [`tools/oracle-mcp/index.mjs`](../tools/oracle-mcp/index.mjs) · **Docs:** [`tools/oracle-mcp/README.md`](../tools/oracle-mcp/README.md)
**Registered in:** [`.mcp.json`](../.mcp.json) as server **`tids-oracle`**
**Transport:** stdio (spawned as `node tools/oracle-mcp/index.mjs`)

A **standalone Node process** — its own DB login, nothing shared with the web
API. Its job is to let a developer (via Claude Code) **inspect and change Oracle
objects** (triggers, tables, constraints) instead of pasting DDL back and forth.
Built on `@modelcontextprotocol/sdk` with `oracledb` in thin mode (no Instant
Client needed).

### Tools

**Read (always on):** `list_triggers`, `get_source`, `describe_table`,
`list_constraints`, `run_query` (a lone `SELECT`/`WITH`, ≤200 rows).

**Write (opt‑in):** `execute_sql` — only appears when the server is started
with `ORACLE_MCP_ALLOW_WRITES=true`. Blocks `DROP DATABASE`, `TRUNCATE`,
`SHUTDOWN`, `DROP USER`.

### Configuration (`.mcp.json`)

```json
{
  "mcpServers": {
    "tids-oracle": {
      "command": "node",
      "args": ["tools/oracle-mcp/index.mjs"],
      "env": {
        "ORACLE_USER": "${ORACLE_USER}",
        "ORACLE_PASSWORD": "${ORACLE_PASSWORD}",
        "ORACLE_CONNECT": "${ORACLE_CONNECT}",
        "ORACLE_MCP_ALLOW_WRITES": "false"
      }
    }
  }
}
```

Credentials come **only** from environment variables (`ORACLE_USER`,
`ORACLE_PASSWORD`, `ORACLE_CONNECT` e.g. `localhost:1521/ERPTIDS`). Nothing is
hardcoded or logged. One lazily‑opened pooled connection is reused.

> This is the server that answers the `mcp__tids-oracle__*` tools during a
> Claude Code session — separate from anything the running ERP does.

---

## 3. The shared tool surface (used by both #1 and the in‑app chat)

### `MasterMcpService` — the master read/write core

**File:** [`src/ERP.API/Masters/MasterMcpService.cs`](../src/ERP.API/Masters/MasterMcpService.cs)

The single implementation of master operations, reused verbatim by the MCP
server, the in‑app chat, and the confirm endpoint. It is built entirely on
`MasterRegistry` and the EF model — **no table or column name ever comes from
the client**:

- `ListMasters()` / `Describe(key)` — metadata from the registry.
- `RequiredProps(def)` — computes mandatory fields from the **EF model’s NOT‑NULL
  columns** + registry key parts, minus audit columns and defaulted fields. So it
  stays correct if the mapping changes.
- `Search(key, term)` — free‑text over a master’s string columns.
- `CodeExists(...)` / `OptionsText(...)` — validate a lookup code / offer real choices.
- `CreateAsync(key, values)` — only registered, editable properties are set; EF
  maps them to real columns; audit stamped from the JWT; length‑clamped;
  duplicate keys and `DbUpdateException` returned as errors.

### `IAiAssistant` — whitelisted reports

**File:** [`src/ERP.API/Ai/AiAssistant.cs`](../src/ERP.API/Ai/AiAssistant.cs)

Two‑step, DB‑safe natural‑language reporting backed by a **local LM Studio model**:

1. **Model picks a report id** from a whitelist (`ChooseReportAsync`) — returns
   JSON like `{"report":"pending_approvals"}`, no SQL, no numbers.
2. **Hand‑written C# runs** the report (`RunReportAsync`), scoped to the caller’s
   user/company/role. Approval data comes from the **SQLite** Approvals DB;
   company/user data from **Oracle**.

`RunAsync(reportId, ...)` lets the MCP server run a named report directly
(skipping model selection) while **re‑checking the whitelist** so SuperAdmin‑only
reports stay unreachable.

### `IAiChat` — free‑form chat with *proposed* creates

**File:** [`src/ERP.API/Ai/AiChat.cs`](../src/ERP.API/Ai/AiChat.cs)

Same local model, same tool menu as the MCP server, but a tool‑calling loop
(max 6 rounds). The crucial difference:

> **`create_master` is intercepted, never executed here.** The proposed values
> are returned to the browser as a `CreatePlan` for the user to confirm. The
> write happens only on a separate `chat/confirm` request.

It also hardens a *small* model against itself:
- Required fields must come from the user, asked **one at a time**.
- A **key** is only accepted if the user actually typed it (whole‑word or
  code‑word introduced) — stops the model stitching a code out of a name + phone.
- A **lookup** value must be a code that really exists (`CodeExists`) — stops the
  model reusing one field’s value in another.

---

## In‑app request flow (browser)

**Component:** [`frontend/src/components/ChatErp.tsx`](../frontend/src/components/ChatErp.tsx) via `lib/chat.ts`.

```mermaid
sequenceDiagram
    participant U as User (browser)
    participant AC as AssistantController
    participant Chat as AiChat
    participant LM as Local model
    participant M as MasterMcpService

    U->>AC: POST /api/assistant/chat (history)
    AC->>Chat: ChatAsync(turns, ctx from JWT)
    loop up to 6 rounds
      Chat->>LM: messages + tool specs
      LM-->>Chat: tool_call (list/describe/search/create)
      alt read tool
        Chat->>M: run read tool
        M-->>Chat: JSON result
      else create_master
        Chat-->>AC: ChatReply { Plan } (NOT written)
      end
    end
    AC-->>U: reply (+ plan)
    U->>AC: POST /api/assistant/chat/confirm (plan)
    AC->>M: CreateAsync(master, values)
    M-->>AC: { ok, row } (audit from JWT)
    AC-->>U: created
```

**Endpoints on `AssistantController`** (`[Authorize]`, `api/assistant`):

| Endpoint | Purpose |
|----------|---------|
| `GET  /suggestions` | Example questions this user may ask. |
| `POST /ask` | One‑shot report question → `IAiAssistant.AskAsync`. |
| `POST /chat` | Free‑form chat → `IAiChat.ChatAsync` (may return a `Plan`). |
| `POST /chat/confirm` | Commit a confirmed create → `MasterMcpService.CreateAsync`. |

---

## Configuration reference

**Local model (LM Studio)** — read by `AiAssistant` and `AiChat` from config:

| Key | Default | Used for |
|-----|---------|----------|
| `Ai:BaseUrl` | `http://localhost:1234/v1` | OpenAI‑compatible endpoint |
| `Ai:Model` | `local-model` | model name |
| `Ai:TimeoutSeconds` | `30` | report routing call |
| `Ai:ChatTimeoutSeconds` | `120` | chat tool loop |
| `Ai:ChatMaxTokens` | `800` | chat replies |

If the model is unreachable, both paths **degrade gracefully** with a message to
start LM Studio — never a stack trace.

**DI registration** — [`src/ERP.API/Program.cs`](../src/ERP.API/Program.cs):

```csharp
builder.Services.AddHttpClient("ai");
builder.Services.AddScoped<IAiAssistant, AiAssistant>();
builder.Services.AddScoped<IAiChat, AiChat>();
builder.Services.AddScoped<MasterMcpService>();
```

**Oracle dev MCP** — env vars only (see §2); never commit credentials.

---

## Safety model (all paths)

1. **The model never reaches the DB.** It only chooses a report id or a tool name.
2. **No free‑form SQL, no table/column names from the client** — everything goes
   through `MasterRegistry` + hand‑written, parameterised C#.
3. **Scope is the JWT, not the payload** — user, company and role are taken from
   the authenticated request, so a caller cannot act as someone else.
4. **Role gating is enforced twice** — SuperAdmin‑only reports are hidden from
   `tools/list` and re‑checked on call.
5. **Writes are gated:**
   - In‑app chat: `create_master` is *proposed*, then confirmed by the user.
   - MCP server: `create_master` writes, but the MCP client shows the call first.
   - Oracle dev MCP: `execute_sql` is off unless `ORACLE_MCP_ALLOW_WRITES=true`,
     and the client approves the exact statement.
6. **Figures are verbatim from the DB**, rendered as tables — the model reports
   them, it cannot invent them.

---

## File map

| Concern | File |
|---------|------|
| MCP server (SDK tools) | `src/ERP.API/Mcp/ErpMcpTools.cs` |
| MCP API‑key gate | `src/ERP.API/Mcp/McpApiKeyMiddleware.cs` |
| Master read/write core | `src/ERP.API/Masters/MasterMcpService.cs` |
| Whitelisted reports | `src/ERP.API/Ai/AiAssistant.cs` |
| Chat tool loop (proposes creates) | `src/ERP.API/Ai/AiChat.cs` |
| In‑app HTTP endpoints | `src/ERP.API/Controllers/AssistantController.cs` |
| Browser chat UI | `frontend/src/components/ChatErp.tsx` |
| Oracle developer MCP (Node) | `tools/oracle-mcp/index.mjs` |
| Oracle MCP registration | `.mcp.json` |
| Oracle MCP guide | `tools/oracle-mcp/README.md` |
| DI wiring | `src/ERP.API/Program.cs` |
