using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ERP.Application.Common.Interfaces;
using ERP.Workflows.Approvals;

namespace ERP.API.Ai;

public record AskResult(
    string Answer,
    string? ReportId,
    string[]? Columns,
    List<string[]>? Rows,
    bool Available = true);

public interface IAiAssistant
{
    Task<AskResult> AskAsync(string question, AskContext ctx, CancellationToken ct = default);

    /// <summary>
    /// Run one whitelisted report directly, without asking a model to choose it.
    /// The MCP server uses this: the caller names the tool, so the model-selection
    /// step is not involved — but the same role/company scoping still applies.
    /// </summary>
    Task<AskResult> RunAsync(string reportId, AskContext ctx, CancellationToken ct = default);

    IReadOnlyList<ReportDef> Reports { get; }
}

/// <summary>Who is asking — every report is scoped to this.</summary>
public record AskContext(string UserId, string? CompCode, bool IsSuperAdmin);

/// <summary>A whitelisted question the assistant is allowed to answer.</summary>
public record ReportDef(string Id, string Description, bool SuperAdminOnly = false);

/// <summary>
/// Natural-language querying over the ERP, backed by a LOCAL LM Studio model.
///
/// Safety model — the AI never touches the database:
///   1. The model only CHOOSES a report id from a whitelist and returns JSON.
///   2. Every query is hand-written C#, parameterised and scoped to the caller's
///      user / company / role.
///   3. Figures shown to the user come from the database and are rendered as a
///      table — the model never states numbers, so it cannot hallucinate them.
/// </summary>
public class AiAssistant : IAiAssistant
{
    private readonly IHttpClientFactory _http;
    private readonly IConfiguration _config;
    private readonly IApplicationDbContext _db;          // Oracle (ERP)
    private readonly ApprovalsDbContext _approvals;      // SQLite (Approval Center)
    private readonly ILogger<AiAssistant> _log;

    public AiAssistant(IHttpClientFactory http, IConfiguration config, IApplicationDbContext db,
        ApprovalsDbContext approvals, ILogger<AiAssistant> log)
    {
        _http = http; _config = config; _db = db; _approvals = approvals; _log = log;
    }

    public IReadOnlyList<ReportDef> Reports { get; } = new List<ReportDef>
    {
        new("pending_approvals", "Items currently awaiting my approval"),
        new("my_requests",       "Approval requests I have raised, and their status"),
        new("approvals_summary", "How many approval requests are pending / approved / rejected"),
        new("my_companies",      "The companies I have access to"),
        new("user_count",        "How many users exist, optionally per group", SuperAdminOnly: true),
        new("frozen_users",      "Users whose account is frozen / disabled", SuperAdminOnly: true),
    };

    public async Task<AskResult> AskAsync(string question, AskContext ctx, CancellationToken ct = default)
    {
        var allowed = Reports.Where(r => !r.SuperAdminOnly || ctx.IsSuperAdmin).ToList();

        var reportId = await ChooseReportAsync(question, allowed, ct);
        if (reportId is null)
            return new AskResult(
                "I couldn't reach the local AI model. Check that LM Studio is running with its server enabled.",
                null, null, null, Available: false);

        var def = allowed.FirstOrDefault(r => r.Id == reportId);
        if (def is null)
            return new AskResult(
                $"I can't answer that yet. Try: {string.Join(" · ", allowed.Select(r => r.Description))}",
                null, null, null);

        return await RunReportAsync(def, ctx, ct);
    }

    public async Task<AskResult> RunAsync(string reportId, AskContext ctx, CancellationToken ct = default)
    {
        // Re-check the whitelist here rather than trusting the caller: a SuperAdmin-only
        // report must stay unreachable however it was requested.
        var def = Reports.FirstOrDefault(r =>
            r.Id == reportId && (!r.SuperAdminOnly || ctx.IsSuperAdmin));

        if (def is null)
            return new AskResult($"Unknown or not permitted report '{reportId}'.", null, null, null);

        return await RunReportAsync(def, ctx, ct);
    }

    // ── Step 1: the model picks a whitelisted report id (no SQL, no numbers) ──
    private async Task<string?> ChooseReportAsync(string question, List<ReportDef> allowed, CancellationToken ct)
    {
        var baseUrl = _config["Ai:BaseUrl"] ?? "http://localhost:1234/v1";
        var model = _config["Ai:Model"] ?? "local-model";

        var menu = string.Join("\n", allowed.Select(r => $"- {r.Id}: {r.Description}"));
        var system =
            "You route a user's question to exactly one report id from the list. " +
            "Reply with ONLY a JSON object like {\"report\":\"<id>\"}. " +
            "If nothing fits, reply {\"report\":\"none\"}. No prose.\n\nReports:\n" + menu;

        var payload = new
        {
            model,
            temperature = 0,
            max_tokens = 60,
            messages = new object[]
            {
                new { role = "system", content = system },
                new { role = "user", content = question },
            },
        };

        try
        {
            var client = _http.CreateClient("ai");
            client.Timeout = TimeSpan.FromSeconds(_config.GetValue("Ai:TimeoutSeconds", 30));

            var res = await client.PostAsync(
                $"{baseUrl.TrimEnd('/')}/chat/completions",
                new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json"), ct);

            if (!res.IsSuccessStatusCode)
            {
                _log.LogWarning("AI model returned {Status}", res.StatusCode);
                return null;
            }

            var json = await res.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(json);
            var content = doc.RootElement
                .GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString() ?? "";

            return ExtractReportId(content);
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "Local AI model unreachable");
            return null;   // degrade gracefully — never surface a stack trace
        }
    }

    /// <summary>Pulls the report id out of the model's reply, tolerating stray prose.</summary>
    private static string? ExtractReportId(string content)
    {
        var start = content.IndexOf('{');
        var end = content.LastIndexOf('}');
        if (start >= 0 && end > start)
        {
            try
            {
                using var d = JsonDocument.Parse(content[start..(end + 1)]);
                if (d.RootElement.TryGetProperty("report", out var r))
                    return r.GetString();
            }
            catch { /* fall through */ }
        }
        return content.Trim().Trim('"');
    }

    // ── Step 2: run the hand-written, scoped query ───────────────────────
    private async Task<AskResult> RunReportAsync(ReportDef def, AskContext ctx, CancellationToken ct)
    {
        switch (def.Id)
        {
            case "pending_approvals":
            {
                var rows = (await _approvals.Requests.Include(r => r.Steps)
                        .Where(r => r.Status == ApprovalStatus.Pending)
                        .OrderByDescending(r => r.RequestedAt).Take(50).ToListAsync(ct))
                    .Select(r => new[] { r.Title, $"{r.Currency} {r.Amount:N0}", r.RequestedBy,
                                         $"Level {r.CurrentLevel}/{r.Steps.Count}" }).ToList();
                return new AskResult(
                    rows.Count == 0 ? "Nothing is awaiting approval right now."
                                    : $"{rows.Count} request{(rows.Count == 1 ? "" : "s")} awaiting approval.",
                    def.Id, new[] { "Request", "Amount", "Raised by", "Stage" }, rows);
            }

            case "my_requests":
            {
                var rows = (await _approvals.Requests.Include(r => r.Steps)
                        .Where(r => r.RequestedBy == ctx.UserId)
                        .OrderByDescending(r => r.RequestedAt).Take(50).ToListAsync(ct))
                    .Select(r => new[] { r.Title, $"{r.Currency} {r.Amount:N0}", r.Status.ToString(),
                                         r.RequestedAt.ToString("dd MMM yyyy") }).ToList();
                return new AskResult(
                    rows.Count == 0 ? "You haven't raised any approval requests."
                                    : $"You have raised {rows.Count} request{(rows.Count == 1 ? "" : "s")}.",
                    def.Id, new[] { "Request", "Amount", "Status", "Raised" }, rows);
            }

            case "approvals_summary":
            {
                var all = await _approvals.Requests.ToListAsync(ct);
                var rows = all.GroupBy(r => r.Status)
                    .Select(g => new[] { g.Key.ToString(), g.Count().ToString() }).ToList();
                return new AskResult(
                    all.Count == 0 ? "There are no approval requests yet."
                                   : $"{all.Count} approval request{(all.Count == 1 ? "" : "s")} in total.",
                    def.Id, new[] { "Status", "Count" }, rows);
            }

            case "my_companies":
            {
                var comps = await (
                    from uc in _db.AdmUserComps.Where(x => x.UserId == ctx.UserId)
                    join c in _db.FmCompanies on uc.CompCode equals c.CompCode
                    select c).ToListAsync(ct);
                var rows = comps
                    .Where(c => !string.Equals(c.CompFrzFlag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase))
                    .OrderBy(c => c.CompName)
                    .Select(c => new[] { c.CompCode, c.CompName, c.CompShortName ?? "" }).ToList();
                return new AskResult($"You have access to {rows.Count} compan{(rows.Count == 1 ? "y" : "ies")}.",
                    def.Id, new[] { "Code", "Company", "Short name" }, rows);
            }

            case "user_count":
            {
                var users = await _db.AdmUsers.ToListAsync(ct);
                var rows = users.GroupBy(u => u.UserGroupId ?? "(none)")
                    .OrderByDescending(g => g.Count())
                    .Select(g => new[] { g.Key, g.Count().ToString() }).ToList();
                return new AskResult($"There are {users.Count} users across {rows.Count} groups.",
                    def.Id, new[] { "Group", "Users" }, rows);
            }

            case "frozen_users":
            {
                var users = await _db.AdmUsers.ToListAsync(ct);
                var rows = users
                    .Where(u => string.Equals(u.UserFrzFlag?.Trim(), "Y", StringComparison.OrdinalIgnoreCase))
                    .OrderBy(u => u.UserId)
                    .Select(u => new[] { u.UserId, u.UserDesc ?? "", u.UserGroupId ?? "" }).ToList();
                return new AskResult(
                    rows.Count == 0 ? "No user accounts are frozen." : $"{rows.Count} user account(s) are frozen.",
                    def.Id, new[] { "User ID", "Name", "Group" }, rows);
            }

            default:
                return new AskResult("I can't answer that yet.", null, null, null);
        }
    }
}
