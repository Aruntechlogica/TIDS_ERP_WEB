#!/usr/bin/env node
// Oracle developer MCP server for the TIDS ERP database.
//
// Purpose: let an MCP client (Claude Code / Desktop) INSPECT and CHANGE database
// objects — triggers, tables, constraints — without pasting DDL back and forth.
//
// Safety model:
//   • Connection details come ONLY from environment variables — nothing is
//     hardcoded, and no credential is ever logged.
//   • Read tools (list/describe/get-source, and SELECT queries) are always on.
//   • The write tool (execute_sql) is DISABLED unless ORACLE_MCP_ALLOW_WRITES=true,
//     and even then the MCP client shows you the exact statement and asks for your
//     approval before it runs — that approval is the gate for altering a trigger.
//   • A read query is rejected if it isn't a single SELECT/WITH; the write tool
//     refuses obviously destructive statements (DROP DATABASE, TRUNCATE) outright.
//
// Env:
//   ORACLE_USER, ORACLE_PASSWORD, ORACLE_CONNECT   (required)
//     ORACLE_CONNECT e.g. "localhost:1521/ERPTIDS" or a TNS alias
//   ORACLE_MCP_ALLOW_WRITES=true                   (optional; enables execute_sql)
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema, ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import oracledb from 'oracledb';

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.fetchAsString = [oracledb.CLOB]; // trigger/source bodies come back as text

const USER = process.env.ORACLE_USER;
const PASSWORD = process.env.ORACLE_PASSWORD;
const CONNECT = process.env.ORACLE_CONNECT;
const ALLOW_WRITES = process.env.ORACLE_MCP_ALLOW_WRITES === 'true';

if (!USER || !PASSWORD || !CONNECT) {
  console.error('[oracle-mcp] Set ORACLE_USER, ORACLE_PASSWORD and ORACLE_CONNECT.');
  process.exit(1);
}

// One pooled connection, opened lazily and reused.
let pool;
async function withConn(fn) {
  if (!pool) pool = await oracledb.createPool({ user: USER, password: PASSWORD, connectString: CONNECT, poolMin: 0, poolMax: 4 });
  const conn = await pool.getConnection();
  try { return await fn(conn); }
  finally { await conn.close(); }
}

const asText = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
const asError = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true });

// A query is a "read" only if it is a lone SELECT / WITH. Anything else is a write.
const isReadOnly = (sql) => /^\s*(select|with)\b/i.test(sql) && !/;\s*\S/.test(sql.trim().replace(/;\s*$/, ''));
const isBanned = (sql) => /\b(drop\s+database|truncate|shutdown|drop\s+user)\b/i.test(sql);

const server = new Server(
  { name: 'tids-oracle', version: '1.0.0' },
  { capabilities: { tools: {} } },
);

// ── Tool catalogue ──────────────────────────────────────────────────────
const READ_TOOLS = [
  {
    name: 'list_triggers',
    description: 'List triggers, optionally for one table. Returns name, table, event and status.',
    inputSchema: { type: 'object', properties: { table: { type: 'string', description: 'Table name to filter by (optional).' } } },
  },
  {
    name: 'get_source',
    description: 'Full source of a trigger, procedure, function, package or view — use this before editing one.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Object name, e.g. TRG_HST_OM_SALESMAN_COMP_DIVN.' },
        type: { type: 'string', description: 'TRIGGER | PROCEDURE | FUNCTION | PACKAGE | PACKAGE BODY | VIEW. Defaults to TRIGGER.' },
      },
    },
  },
  {
    name: 'describe_table',
    description: 'Columns of a table: name, type, length, nullable, default.',
    inputSchema: { type: 'object', required: ['table'], properties: { table: { type: 'string' } } },
  },
  {
    name: 'list_constraints',
    description: 'Constraints on a table (PK/FK/check/unique) with their columns and search condition.',
    inputSchema: { type: 'object', required: ['table'], properties: { table: { type: 'string' } } },
  },
  {
    name: 'run_query',
    description: 'Run a single read-only SELECT and return up to 200 rows. Rejected if the statement is not a lone SELECT/WITH.',
    inputSchema: { type: 'object', required: ['sql'], properties: { sql: { type: 'string' } } },
  },
];

const WRITE_TOOL = {
  name: 'execute_sql',
  description:
    'Run a DDL/DML statement (e.g. CREATE OR REPLACE TRIGGER, ALTER TABLE, UPDATE). '
    + 'Changes the database — the client will show the exact statement for your approval first. '
    + 'Only available when the server is started with ORACLE_MCP_ALLOW_WRITES=true.',
  inputSchema: { type: 'object', required: ['sql'], properties: { sql: { type: 'string' } } },
};

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: ALLOW_WRITES ? [...READ_TOOLS, WRITE_TOOL] : READ_TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  try {
    switch (name) {
      case 'list_triggers':
        return asText(await withConn(async (c) => {
          const sql = args.table
            ? `SELECT trigger_name, table_name, triggering_event, status FROM user_triggers WHERE table_name = UPPER(:t) ORDER BY trigger_name`
            : `SELECT trigger_name, table_name, triggering_event, status FROM user_triggers ORDER BY table_name, trigger_name`;
          const r = await c.execute(sql, args.table ? { t: args.table } : {});
          return r.rows;
        }));

      case 'get_source':
        return asText(await withConn(async (c) => {
          const type = (args.type || 'TRIGGER').toUpperCase();
          const r = await c.execute(
            `SELECT text FROM user_source WHERE name = UPPER(:n) AND type = :ty ORDER BY line`,
            { n: args.name, ty: type });
          if (r.rows.length === 0) {
            // Triggers live in user_triggers.trigger_body, not always user_source.
            const t = await c.execute(
              `SELECT description, trigger_body FROM user_triggers WHERE trigger_name = UPPER(:n)`, { n: args.name });
            if (t.rows.length === 0) return `No ${type} named ${args.name} found.`;
            return `${t.rows[0].DESCRIPTION || ''}\n${t.rows[0].TRIGGER_BODY || ''}`;
          }
          return r.rows.map((x) => x.TEXT).join('');
        }));

      case 'describe_table':
        return asText(await withConn(async (c) => {
          const r = await c.execute(
            `SELECT column_name, data_type, data_length, nullable, data_default
               FROM user_tab_columns WHERE table_name = UPPER(:t) ORDER BY column_id`, { t: args.table });
          return r.rows;
        }));

      case 'list_constraints':
        return asText(await withConn(async (c) => {
          const r = await c.execute(
            `SELECT c.constraint_name, c.constraint_type, cc.column_name, cc.position, c.search_condition, c.r_constraint_name
               FROM user_constraints c
               LEFT JOIN user_cons_columns cc ON cc.constraint_name = c.constraint_name
              WHERE c.table_name = UPPER(:t)
              ORDER BY c.constraint_type, c.constraint_name, cc.position`, { t: args.table });
          return r.rows;
        }));

      case 'run_query': {
        if (!isReadOnly(args.sql)) return asError('run_query only accepts a single SELECT/WITH statement. Use execute_sql for changes.');
        return asText(await withConn(async (c) => {
          const r = await c.execute(args.sql, {}, { maxRows: 200 });
          return { rowCount: r.rows.length, rows: r.rows };
        }));
      }

      case 'execute_sql': {
        if (!ALLOW_WRITES) return asError('Writes are disabled. Restart the server with ORACLE_MCP_ALLOW_WRITES=true to enable execute_sql.');
        if (isBanned(args.sql)) return asError('That statement is blocked (drop database / truncate / shutdown / drop user).');
        return asText(await withConn(async (c) => {
          const r = await c.execute(args.sql, {}, { autoCommit: true });
          return { ok: true, rowsAffected: r.rowsAffected ?? null };
        }));
      }

      default:
        return asError(`Unknown tool '${name}'.`);
    }
  } catch (e) {
    return asError(`Oracle error: ${e.message}`);
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[oracle-mcp] ready' + (ALLOW_WRITES ? ' (writes ENABLED)' : ' (read-only)'));
