# TIDS Oracle MCP server

A small MCP server that lets an AI client (Claude Code / Desktop) **inspect and
change** the ERP's Oracle objects — triggers, tables, constraints — instead of
copy-pasting DDL back and forth. Standalone: its own process, its own DB login,
nothing shared with the ERP web API.

## Tools

**Read (always available)**

| Tool | What it does |
|---|---|
| `list_triggers` | List triggers, optionally for one table |
| `get_source` | Full source of a trigger / procedure / function / package / view |
| `describe_table` | Columns: type, length, nullable, default |
| `list_constraints` | PK / FK / check / unique constraints and their columns |
| `run_query` | A single read-only `SELECT` (max 200 rows) |

**Write (only when explicitly enabled)**

| Tool | What it does |
|---|---|
| `execute_sql` | Runs DDL/DML — `CREATE OR REPLACE TRIGGER`, `ALTER TABLE`, `UPDATE`, … |

## Safety

- **Credentials come only from environment variables.** Nothing is hardcoded; no
  credential is logged. Use a login with the least privilege that still lets you
  read the data dictionary and alter the objects you intend to change.
- **`execute_sql` is disabled** unless the server starts with
  `ORACLE_MCP_ALLOW_WRITES=true`. When enabled, the MCP client still shows you the
  exact statement and asks for approval before it runs — that approval is the gate.
- **`run_query` refuses anything that isn't a lone `SELECT`/`WITH`.**
- **`execute_sql` blocks** `DROP DATABASE`, `TRUNCATE`, `SHUTDOWN`, `DROP USER`.

## Setup

1. Install once:
   ```bash
   cd tools/oracle-mcp && npm install
   ```
2. Set the connection env vars (do NOT commit these):
   ```bash
   export ORACLE_USER=your_dev_user
   export ORACLE_PASSWORD=...
   export ORACLE_CONNECT=localhost:1521/ERPTIDS   # host:port/service, or a TNS alias
   ```
   `oracledb` runs in **thin mode** by default, so no Oracle Instant Client is needed
   for these operations.
3. The project `.mcp.json` already registers it (read-only). Reload MCP servers in
   your client; you should see `tids-oracle` with the read tools.

## Enabling writes (to change a trigger)

Flip the flag for the session where you want to make changes:

```bash
export ORACLE_MCP_ALLOW_WRITES=true
```

or set `"ORACLE_MCP_ALLOW_WRITES": "true"` in `.mcp.json`. Then `execute_sql`
appears as a tool. Typical flow for the `TRG_HST_OM_SALESMAN_COMP_DIVN` fix:

1. `get_source` on the trigger to read its current body.
2. Ask the AI to propose the corrected `CREATE OR REPLACE TRIGGER ...`.
3. `execute_sql` runs it — you approve the exact statement in the client first.

Leave writes **off** by default and only turn them on deliberately.
