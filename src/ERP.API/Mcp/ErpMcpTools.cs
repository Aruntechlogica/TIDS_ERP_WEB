using System.ComponentModel;
using System.Text;
using System.Text.Json;
using ModelContextProtocol.Server;
using ERP.API.Ai;
using ERP.API.Masters;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Mcp;

/// <summary>
/// The ERP's tool surface for the Model Context Protocol, exposed with the official
/// <c>ModelContextProtocol.AspNetCore</c> SDK. Each method decorated with
/// <see cref="McpServerToolAttribute"/> becomes a tool any MCP client (ChatGPT,
/// Claude Desktop/Code, …) can call at <c>POST /mcp</c>.
///
/// The AI client handles the conversation; these methods are the only capabilities it
/// gets. The <see cref="DescriptionAttribute"/> text is the contract the model reads to
/// decide when and how to call each tool — keep it plain and accurate.
///
/// Safety is unchanged from the in-app assistant: no table or column name ever comes
/// from the caller. Everything flows through <see cref="MasterMcpService"/> /
/// <see cref="MasterRegistry"/> and hand-written, parameterised C#. Access to the whole
/// endpoint is gated by an API key (see Program.cs); tool writes are stamped as the
/// SYSTEM user because there is no per-user login on this transport.
/// </summary>
[McpServerToolType]
public sealed class ErpMcpTools
{
    private readonly MasterMcpService _masters;
    private readonly IAiAssistant _ai;
    private readonly ICurrentUserService _currentUser;

    public ErpMcpTools(MasterMcpService masters, IAiAssistant ai, ICurrentUserService currentUser)
    {
        _masters = masters;
        _ai = ai;
        _currentUser = currentUser;
    }

    [McpServerTool(Name = "list_masters")]
    [Description("List the master screens that can be read or created (customer, currency, country, …). Returns each master's key and its key/display field.")]
    public object ListMasters() => _masters.ListMasters();

    [McpServerTool(Name = "describe_master")]
    [Description("Field names, types and which fields are required for one master. Call this before create_master so you know exactly what to fill in.")]
    public object DescribeMaster(
        [Description("Master key from list_masters, e.g. 'customer'.")] string master)
        => _masters.Describe(master) ?? (object)new { error = $"Unknown master '{master}'." };

    [McpServerTool(Name = "search_master")]
    [Description("Search a master by name or code. Use it to turn a spoken name (\"retail group\") into the code another field needs.")]
    public object SearchMaster(
        [Description("Master key, e.g. 'customer'.")] string master,
        [Description("Free-text term to search for across the master's text fields.")] string term)
        => _masters.Search(master, term);

    [McpServerTool(Name = "create_master")]
    [Description("Create one master record. Confirm the details with the user first — this WRITES to the ERP database. `values` is an object of field name → value, using the names from describe_master.")]
    public async Task<object> CreateMaster(
        [Description("Master key, e.g. 'customer'.")] string master,
        [Description("Object mapping field name to value, e.g. {\"custCode\":\"AL01\",\"custName\":\"Al Noor Trading\"}.")] JsonElement values)
    {
        var bag = new Dictionary<string, JsonElement>();
        if (values.ValueKind == JsonValueKind.Object)
            foreach (var p in values.EnumerateObject()) bag[p.Name] = p.Value;

        var (ok, result) = await _masters.CreateAsync(master, bag);
        return ok ? result : new { error = result };
    }

    [McpServerTool(Name = "list_reports")]
    [Description("List the read-only reports this server can run (e.g. my companies, user counts). Use run_report with one of the returned ids.")]
    public object ListReports() =>
        _ai.Reports.Select(r => new { id = r.Id, description = r.Description }).ToList();

    [McpServerTool(Name = "run_report")]
    [Description("Run one named read-only report from list_reports and return its rows as text. Figures come straight from the database.")]
    public async Task<string> RunReport(
        [Description("Report id from list_reports, e.g. 'my_companies'.")] string reportId,
        CancellationToken ct)
    {
        var result = await _ai.RunAsync(reportId, Caller(), ct);
        return AsText(result);
    }

    /// <summary>
    /// Who the report runs as. There is no per-user login on the MCP transport (access
    /// is by shared API key), so this is the SYSTEM identity — SuperAdmin-only reports
    /// stay unreachable because <see cref="AskContext.IsSuperAdmin"/> is false.
    /// </summary>
    private AskContext Caller() =>
        new(_currentUser.UserId ?? "SYSTEM", _currentUser.CompCode, IsSuperAdmin: false);

    private static string AsText(AskResult r)
    {
        if (r.Columns is null || r.Rows is null || r.Rows.Count == 0)
            return string.IsNullOrWhiteSpace(r.Answer) ? "No data." : r.Answer;

        var sb = new StringBuilder();
        if (!string.IsNullOrWhiteSpace(r.Answer)) sb.AppendLine(r.Answer).AppendLine();
        sb.AppendLine(string.Join('\t', r.Columns));
        foreach (var row in r.Rows) sb.AppendLine(string.Join('\t', row));
        return sb.ToString().TrimEnd();
    }
}
