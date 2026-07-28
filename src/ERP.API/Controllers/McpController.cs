using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ERP.API.Ai;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Controllers;

/// <summary>
/// Model Context Protocol server — exposes the assistant's whitelisted reports as
/// MCP tools, so any MCP client (Claude Desktop, Claude Code, …) can query the ERP
/// through the same guard rails as the in-app "Ask ERP" box.
///
/// Transport is Streamable HTTP: a single POST endpoint speaking JSON-RPC 2.0.
///
/// Safety — unchanged from the assistant:
///   • Only the reports in <see cref="IAiAssistant.Reports"/> are callable; there is
///     no free-form SQL, and the client cannot name a table or column.
///   • Every report is hand-written, parameterised C# scoped to the caller's user,
///     company and role — the caller is the JWT on the request, not a claim in the
///     payload, so an MCP client cannot ask on someone else's behalf.
///   • SuperAdmin-only reports are filtered out of tools/list AND re-checked on call.
/// </summary>
[Authorize]
[ApiController]
[Route("mcp")]
public class McpController : ControllerBase
{
    // The revision of the spec this server implements. Clients send their own in
    // `initialize`; we answer with ours and let the client decide if it can talk to us.
    private const string ProtocolVersion = "2025-06-18";

    private readonly IAiAssistant _ai;
    private readonly ICurrentUserService _currentUser;
    private readonly ERP.API.Masters.MasterMcpService _masters;

    public McpController(IAiAssistant ai, ICurrentUserService currentUser,
                         ERP.API.Masters.MasterMcpService masters)
    {
        _ai = ai;
        _currentUser = currentUser;
        _masters = masters;
    }

    [HttpPost]
    public async Task<IActionResult> Rpc([FromBody] JsonElement body, CancellationToken ct)
    {
        // A batch is a JSON array; handle both shapes.
        if (body.ValueKind == JsonValueKind.Array)
        {
            var results = new List<object>();
            foreach (var item in body.EnumerateArray())
            {
                var r = await HandleAsync(item, ct);
                if (r is not null) results.Add(r);
            }
            // An all-notification batch gets no response body at all.
            return results.Count == 0 ? Accepted() : Ok(results);
        }

        var single = await HandleAsync(body, ct);
        return single is null ? Accepted() : Ok(single);
    }

    /// <summary>Returns null for notifications, which by JSON-RPC take no reply.</summary>
    private async Task<object?> HandleAsync(JsonElement req, CancellationToken ct)
    {
        var method = req.TryGetProperty("method", out var m) ? m.GetString() : null;
        var hasId = req.TryGetProperty("id", out var idEl) && idEl.ValueKind != JsonValueKind.Null;
        object? id = hasId
            ? (idEl.ValueKind == JsonValueKind.Number ? idEl.GetInt64() : idEl.GetString())
            : null;

        // Notifications (no id) — e.g. notifications/initialized. Acknowledge silently.
        if (!hasId) return null;

        switch (method)
        {
            case "initialize":
                return Ok(id, new
                {
                    protocolVersion = ProtocolVersion,
                    capabilities = new { tools = new { listChanged = false } },
                    serverInfo = new { name = "tids-erp", version = "1.0.0" },
                    instructions =
                        "Read-only reporting over the TIDS ERP. Every tool is scoped to the "
                        + "authenticated user's own company and role.",
                });

            case "ping":
                return Ok(id, new { });

            case "tools/list":
                return Ok(id, new { tools = Tools() });

            case "tools/call":
                return await CallAsync(id, req, ct);

            default:
                // -32601: method not found.
                return Error(id, -32601, $"Unknown method '{method}'.");
        }
    }

    private object[] Tools()
    {
        var ctx = Caller();
        var reportTools = _ai.Reports
            .Where(r => !r.SuperAdminOnly || ctx.IsSuperAdmin)
            .Select(r => new
            {
                name = r.Id,
                description = r.Description,
                // These reports take no arguments — they are scoped entirely by who is
                // asking, so there is nothing for the model to fill in (or get wrong).
                inputSchema = new
                {
                    type = "object",
                    properties = new { },
                    additionalProperties = false,
                },
            })
            .ToArray<object>();

        // Master tools: let an assistant describe and CREATE master records, so a
        // spoken instruction ("add customer Al Noor Trading…") becomes a real row.
        // Only masters in MasterRegistry are reachable; no table or column name ever
        // comes from the caller.
        var masterTools = new object[]
        {
            new
            {
                name = "list_masters",
                description = "List the master screens that can be read or created (customer, currency, country, …).",
                inputSchema = new { type = "object", properties = new { }, additionalProperties = false },
            },
            new
            {
                name = "describe_master",
                description = "Field names and types for one master — call this before create_master so you know what to fill in.",
                inputSchema = new
                {
                    type = "object",
                    required = new[] { "master" },
                    properties = new Dictionary<string, object>
                    {
                        ["master"] = new { type = "string", description = "Master key, e.g. customer." },
                    },
                },
            },
            new
            {
                name = "search_master",
                description = "Search a master by name or code — use it to turn a spoken name (\"retail group\") into the code another field needs.",
                inputSchema = new
                {
                    type = "object",
                    required = new[] { "master", "term" },
                    properties = new Dictionary<string, object>
                    {
                        ["master"] = new { type = "string" },
                        ["term"] = new { type = "string" },
                    },
                },
            },
            new
            {
                name = "create_master",
                description =
                    "Create one master record. `values` is an object of field name → value, using the names from "
                    + "describe_master. Confirm the details with the user before calling this — it writes to the database.",
                inputSchema = new
                {
                    type = "object",
                    required = new[] { "master", "values" },
                    properties = new Dictionary<string, object>
                    {
                        ["master"] = new { type = "string" },
                        ["values"] = new { type = "object", description = "Field name → value." },
                    },
                },
            },
        };

        return reportTools.Concat(masterTools).ToArray();
    }

    private async Task<object> CallAsync(object? id, JsonElement req, CancellationToken ct)
    {
        if (!req.TryGetProperty("params", out var prms) ||
            !prms.TryGetProperty("name", out var nameEl) ||
            nameEl.GetString() is not { Length: > 0 } name)
            return Error(id, -32602, "params.name is required.");

        // Master tools first; anything else is a whitelisted report.
        switch (name)
        {
            case "list_masters":
                return Ok(id, TextResult(_masters.ListMasters()));

            case "describe_master":
            {
                var key = Str(prms, "master");
                var desc = _masters.Describe(key);
                return Ok(id, desc is null
                    ? TextResult($"Unknown master '{key}'.", isError: true)
                    : TextResult(desc));
            }

            case "search_master":
                return Ok(id, TextResult(_masters.Search(Str(prms, "master"), Str(prms, "term"))));

            case "create_master":
            {
                var key = Str(prms, "master");
                var values = new Dictionary<string, JsonElement>();
                if (prms.TryGetProperty("arguments", out var a) && a.TryGetProperty("values", out var v1))
                    values = Bag(v1);
                else if (prms.TryGetProperty("values", out var v2))
                    values = Bag(v2);

                var (ok, res) = await _masters.CreateAsync(key, values);
                return Ok(id, TextResult(res, isError: !ok));
            }
        }

        var result = await _ai.RunAsync(name, Caller(), ct);

        // Tool failures are reported inside the result with isError, not as a JSON-RPC
        // error — the spec keeps protocol errors and tool errors separate so the model
        // can see and react to the latter.
        return Ok(id, new
        {
            content = new object[] { new { type = "text", text = AsText(result) } },
            isError = !result.Available,
        });
    }

    /// <summary>
    /// Flatten a report into text for the model. Rows are rendered as TSV: figures
    /// come from the database and are passed through verbatim, so the model reports
    /// them rather than inventing them.
    /// </summary>
    private static string AsText(AskResult r)
    {
        if (r.Columns is null || r.Rows is null || r.Rows.Count == 0)
            return string.IsNullOrWhiteSpace(r.Answer) ? "No data." : r.Answer;

        var sb = new System.Text.StringBuilder();
        if (!string.IsNullOrWhiteSpace(r.Answer)) sb.AppendLine(r.Answer).AppendLine();
        sb.AppendLine(string.Join('\t', r.Columns));
        foreach (var row in r.Rows) sb.AppendLine(string.Join('\t', row));
        return sb.ToString().TrimEnd();
    }

    /// <summary>
    /// Who is asking — taken from the request's JWT, never from the payload, so a
    /// client cannot widen its own scope by claiming to be someone else.
    /// </summary>
    private AskContext Caller() => new(
        _currentUser.UserId ?? "SYSTEM",
        _currentUser.CompCode,
        User.IsInRole("SuperAdmin") || string.Equals(
            User.FindFirst("IsSuperAdmin")?.Value, "true", StringComparison.OrdinalIgnoreCase));

    /// <summary>Wrap a payload as MCP tool content.</summary>
    private static object TextResult(object payload, bool isError = false) => new
    {
        content = new object[]
        {
            new { type = "text", text = payload as string ?? JsonSerializer.Serialize(payload, new JsonSerializerOptions { WriteIndented = true }) },
        },
        isError,
    };

    /// <summary>Read a string argument from tools/call params (accepts either shape).</summary>
    private static string Str(JsonElement prms, string name)
    {
        if (prms.TryGetProperty("arguments", out var args) && args.TryGetProperty(name, out var v))
            return v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : v.ToString();
        return prms.TryGetProperty(name, out var d)
            ? (d.ValueKind == JsonValueKind.String ? d.GetString() ?? "" : d.ToString())
            : "";
    }

    private static Dictionary<string, JsonElement> Bag(JsonElement obj)
    {
        var d = new Dictionary<string, JsonElement>();
        if (obj.ValueKind == JsonValueKind.Object)
            foreach (var p in obj.EnumerateObject()) d[p.Name] = p.Value;
        return d;
    }

    private static object Ok(object? id, object result) =>
        new { jsonrpc = "2.0", id, result };

    private static object Error(object? id, int code, string message) =>
        new { jsonrpc = "2.0", id, error = new { code, message } };
}
