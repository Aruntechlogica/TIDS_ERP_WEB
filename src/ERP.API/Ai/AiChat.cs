using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using ERP.API.Masters;

namespace ERP.API.Ai;

/// <summary>One turn of the conversation as the browser sees it.</summary>
public record ChatTurn(string Role, string Content);

/// <summary>
/// A create the model has proposed but that has NOT been written. The browser shows
/// it for confirmation; only an explicit confirm call actually inserts the row.
/// </summary>
public record CreatePlan(string Master, Dictionary<string, JsonElement> Values);

/// <summary>A mandatory field the user still has to supply.</summary>
public record MissingField(string Name, string Label, string Type, bool IsKey, string? Lookup, string? LookupProp);

/// <summary>What the chat endpoint hands back.</summary>
public record ChatReply(string Reply, CreatePlan? Plan, bool Available);

public interface IAiChat
{
    Task<ChatReply> ChatAsync(IReadOnlyList<ChatTurn> history, AskContext ctx, CancellationToken ct = default);
}

/// <summary>
/// Free-form chat over the masters, backed by the same LOCAL model as "Ask your ERP".
///
/// Safety — the model still cannot reach the database on its own:
///   • Read tools (list/describe/search) run server-side against <see cref="MasterRegistry"/>,
///     so no table or column name ever comes from the model.
///   • create_master is INTERCEPTED, never executed here. The arguments come back as a
///     <see cref="CreatePlan"/> for the user to confirm; the write happens in a separate
///     request, stamped from the caller's JWT.
/// </summary>
public class AiChat : IAiChat
{
    // A small local model can loop; cap the tool round-trips so one question cannot spin.
    private const int MaxToolRounds = 6;

    private readonly IHttpClientFactory _http;
    private readonly IConfiguration _config;
    private readonly ILogger<AiChat> _log;
    private readonly MasterMcpService _masters;

    public AiChat(IHttpClientFactory http, IConfiguration config, ILogger<AiChat> log, MasterMcpService masters)
    {
        _http = http;
        _config = config;
        _log = log;
        _masters = masters;
    }

    public async Task<ChatReply> ChatAsync(IReadOnlyList<ChatTurn> history, AskContext ctx, CancellationToken ct = default)
    {
        // The running message list for the model. Tool calls and their results live only
        // inside this turn — the browser keeps just the user/assistant text.
        var messages = new List<object>
        {
            new { role = "system", content = SystemPrompt() },
        };
        foreach (var t in history)
            messages.Add(new { role = t.Role == "assistant" ? "assistant" : "user", content = t.Content });

        for (var round = 0; round < MaxToolRounds; round++)
        {
            var (ok, message) = await CallModelAsync(messages, ct);
            if (!ok)
                return new ChatReply(
                    "I couldn't reach the local AI model. Check that LM Studio is running with its server enabled.",
                    null, Available: false);

            var calls = ToolCalls(message);
            if (calls.Count == 0)
                return new ChatReply(Text(message), null, Available: true);

            // Keep the assistant's tool-call message in the transcript, or the follow-up
            // tool results have nothing to attach to.
            messages.Add(RawAssistant(message));

            foreach (var call in calls)
            {
                var name = call.Name;
                var args = ParseArgs(call.Arguments);

                // The one tool we refuse to run: hand it back for confirmation instead.
                if (name == "create_master")
                {
                    var master = Str(args, "master");
                    var values = args.TryGetValue("values", out var v) && v.ValueKind == JsonValueKind.Object
                        ? v.EnumerateObject().ToDictionary(p => p.Name, p => p.Value)
                        : new Dictionary<string, JsonElement>();

                    if (!MasterRegistry.TryGet(master, out var def))
                    {
                        messages.Add(ToolResult(call.Id, $"Unknown master '{master}'."));
                        continue;
                    }

                    // Mandatory fields cannot be invented. Two distinct failures to catch:
                    //   • the field is simply absent;
                    //   • the KEY is present but fabricated — told to ask, a small model
                    //     will happily stitch "Sajad77387833" out of the name and phone.
                    // A key is therefore only accepted if it is a whole word the user typed.
                    var missing = new List<MissingField>();

                    foreach (var prop in _masters.RequiredProps(def))
                    {
                        var supplied = ValueOf(values, prop);
                        var isKey = def.KeyProps.Contains(prop);
                        var field = def.Fields.FirstOrDefault(f => f.Prop == prop);

                        // A lookup value must be a code that actually exists. Without this a
                        // model asked for two account codes in a row will put the same value
                        // in both, and "not empty" would wave it through.
                        var badLookup = field?.LookupMaster is { } lk
                                        && !string.IsNullOrWhiteSpace(supplied)
                                        && !_masters.CodeExists(lk, supplied, field!.LookupProp);

                        var satisfied = !string.IsNullOrWhiteSpace(supplied)
                                        && !badLookup
                                        && (!isKey || KeyWasGiven(history, supplied!));
                        if (satisfied) continue;

                        missing.Add(new MissingField(
                            Camel(prop),
                            field?.Label ?? MasterMcpService.Label(prop),
                            field is null ? "text" : field.IsDate ? "date" : field.IsNumeric ? "number" : "text",
                            isKey,
                            field?.LookupMaster,
                            field?.LookupProp));
                    }

                    if (missing.Count > 0)
                    {
                        // Send the model back to ASK, one field per turn. Asked for three
                        // things at once, a small model tends to answer for the user;
                        // naming only the first keeps each turn unambiguous.
                        var next = missing[0];

                        // For a code from another master, show real options — nobody can be
                        // expected to recall an account code from memory.
                        var choices = next.Lookup is null ? "" : _masters.OptionsText(next.Lookup, next.LookupProp);

                        var bad = ValueOf(values, next.Name);
                        var wasInvalid = next.Lookup is not null && !string.IsNullOrWhiteSpace(bad);

                        messages.Add(ToolResult(call.Id,
                            (wasInvalid
                                ? $"Cannot create: '{bad}' is not a valid {next.Label} code. Do not reuse a value from another field. "
                                : $"Cannot create yet: {next.Label} ({next.Name}) is required and the user has not given it. ")
                            + (next.IsKey ? "It is a unique code you must never invent. " : "")
                            + (choices.Length > 0
                                ? $"Existing {next.Label} codes: {choices}. "
                                  + $"List these for the user and ask them to pick one or type another {next.Label} code. "
                                : $"Ask the user for {next.Label} ONLY, in one short plain sentence. Ask for nothing else. ")
                            + "Do not call create_master again until they answer."));
                        continue;
                    }

                    return new ChatReply(
                        Text(message) is { Length: > 0 } t ? t : $"Here is the {master} I'll create — check it and confirm.",
                        new CreatePlan(master, values),
                        Available: true);
                }

                messages.Add(ToolResult(call.Id, RunReadTool(name, args)));
            }
        }

        return new ChatReply("I got stuck working that out — try rephrasing it.", null, Available: true);
    }

    /// <summary>Read-only tools, all bounded by the master registry.</summary>
    private string RunReadTool(string name, Dictionary<string, JsonElement> args) => name switch
    {
        "list_masters" => Json(_masters.ListMasters()),
        "describe_master" => Json(_masters.Describe(Str(args, "master")) ?? (object)new { error = "Unknown master." }),
        "search_master" => Json(_masters.Search(Str(args, "master"), Str(args, "term"))),
        _ => $"Unknown tool '{name}'.",
    };

    // Worth keeping intact: a small model will happily stop after describe_master and
    // ASK "shall I create it?", which strands the user — the confirmation card only
    // appears once create_master is actually called. The last two lines prevent that.
    private static string SystemPrompt() =>
        "You are the TIDS ERP assistant. You chat normally, and you can look up and create master records.\n\n"
        + "Creating a record is a TOOL SEQUENCE. Never stop half way:\n"
        + "1. Call describe_master to learn the exact field names. Never invent a field name.\n"
        + "2. Use search_master ONLY to turn a NAME the user gave into a code. Never use it to check a code\n"
        + "   the user typed — the server validates codes and will tell you if one is wrong. An empty search\n"
        + "   result does NOT mean the user's code is invalid.\n"
        + "3. Call create_master with ONLY the fields the user actually gave you. Do NOT make up, guess, or hallucinate values for optional fields. If the user didn't explicitly provide a value for a field, leave it out.\n\n"
        + "describe_master marks some fields \"required\": true. Those MUST come from the user and can "
        + "never be generated or guessed. If the user has not given every required field, ask for the "
        + "missing ones in one short plain sentence and do NOT call create_master yet. Never make up a code.\n\n"
        + "NEVER ask the user for confirmation and NEVER say you are about to create something.\n"
        + "A confirmation screen is shown automatically after create_master, so asking is wrong and wastes their time.\n"
        + "After describe_master your very next action MUST be a create_master tool call, not a text reply.\n\n"
        + "If the user is just chatting, reply normally without calling any tool.";

    /// <summary>The tool menu handed to the model — the same surface as the MCP server.</summary>
    private static object[] ToolSpecs() => new object[]
    {
        Fn("list_masters", "List the master screens that can be read or created.",
            new { type = "object", properties = new { } }),
        Fn("describe_master", "Field names and types for one master. Call before create_master.",
            new
            {
                type = "object",
                required = new[] { "master" },
                properties = new Dictionary<string, object> { ["master"] = new { type = "string" } },
            }),
        Fn("search_master", "Search a master by name or code to resolve a code another field needs.",
            new
            {
                type = "object",
                required = new[] { "master", "term" },
                properties = new Dictionary<string, object>
                {
                    ["master"] = new { type = "string" },
                    ["term"] = new { type = "string" },
                },
            }),
        Fn("create_master", "Propose creating one master record. `values` maps field name to value.",
            new
            {
                type = "object",
                required = new[] { "master", "values" },
                properties = new Dictionary<string, object>
                {
                    ["master"] = new { type = "string" },
                    ["values"] = new { type = "object" },
                },
            }),
    };

    private static object Fn(string name, string description, object parameters) =>
        new { type = "function", function = new { name, description, parameters } };

    // ── model transport ──────────────────────────────────────────────────

    private async Task<(bool ok, JsonElement message)> CallModelAsync(List<object> messages, CancellationToken ct)
    {
        var baseUrl = _config["Ai:BaseUrl"] ?? "http://localhost:1234/v1";
        var model = _config["Ai:Model"] ?? "local-model";

        var payload = new
        {
            model,
            temperature = 0.2,
            max_tokens = _config.GetValue("Ai:ChatMaxTokens", 800),
            messages,
            tools = ToolSpecs(),
        };

        try
        {
            var client = _http.CreateClient("ai");
            client.Timeout = TimeSpan.FromSeconds(_config.GetValue("Ai:ChatTimeoutSeconds", 120));

            var res = await client.PostAsync(
                $"{baseUrl.TrimEnd('/')}/chat/completions",
                new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json"), ct);

            if (!res.IsSuccessStatusCode)
            {
                _log.LogWarning("AI chat returned {Status}", res.StatusCode);
                return (false, default);
            }

            var json = await res.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(json);
            // Clone: the element must outlive the JsonDocument.
            return (true, doc.RootElement.GetProperty("choices")[0].GetProperty("message").Clone());
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "Local AI model unreachable");
            return (false, default);
        }
    }

    private record Call(string Id, string Name, string Arguments);

    private static List<Call> ToolCalls(JsonElement message)
    {
        var list = new List<Call>();
        if (!message.TryGetProperty("tool_calls", out var tc) || tc.ValueKind != JsonValueKind.Array)
            return list;

        foreach (var c in tc.EnumerateArray())
        {
            if (!c.TryGetProperty("function", out var f)) continue;
            list.Add(new Call(
                c.TryGetProperty("id", out var id) ? id.GetString() ?? "" : "",
                f.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "",
                f.TryGetProperty("arguments", out var a) ? a.GetString() ?? "{}" : "{}"));
        }
        return list;
    }

    /// <summary>Echo the assistant's tool-call message back verbatim.</summary>
    private static object RawAssistant(JsonElement message) =>
        JsonSerializer.Deserialize<object>(message.GetRawText())!;

    private static object ToolResult(string id, string content) =>
        new { role = "tool", tool_call_id = id, content };

    private static string Text(JsonElement message) =>
        message.TryGetProperty("content", out var c) && c.ValueKind == JsonValueKind.String
            ? c.GetString() ?? "" : "";

    private static Dictionary<string, JsonElement> ParseArgs(string raw)
    {
        try
        {
            using var d = JsonDocument.Parse(string.IsNullOrWhiteSpace(raw) ? "{}" : raw);
            return d.RootElement.ValueKind == JsonValueKind.Object
                ? d.RootElement.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Clone())
                : new Dictionary<string, JsonElement>();
        }
        catch { return new Dictionary<string, JsonElement>(); }
    }

    // Words that mark the next token as an identifier rather than a phone or a name.
    private static readonly string[] CodeWords = { "CODE", "ID", "REF", "NO", "NUMBER" };

    /// <summary>
    /// Did the user actually NOMINATE this key, as opposed to the model helping itself to
    /// some other value they typed? Two failures seen in practice from a small model:
    ///   • stitching a code out of two words ("sajad" + "77387833");
    ///   • promoting the phone number to the customer code.
    /// Both are caught by requiring the value to be either labelled ("code C1001") or the
    /// user's entire reply — which is what answering "what code?" with "323" looks like.
    /// </summary>
    private static bool KeyWasGiven(IReadOnlyList<ChatTurn> history, string value)
    {
        var target = Normalise(value);
        if (target.Length == 0) return false;

        var userTurns = history.Where(t => t.Role != "assistant").ToList();
        if (userTurns.Count == 0) return false;

        // The whole reply is the code — the answer to "what code should I use?".
        if (Normalise(userTurns[^1].Content) == target) return true;

        // Or it is introduced by a code word: "code C1001", "id: 323", "ref no 77".
        foreach (var turn in userTurns)
        {
            var words = turn.Content.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
            for (var i = 0; i < words.Length - 1; i++)
            {
                if (!CodeWords.Contains(Normalise(words[i]))) continue;
                // Allow one filler token, so "code is C1001" and "code: C1001" both pass.
                for (var j = i + 1; j < Math.Min(i + 3, words.Length); j++)
                    if (Normalise(words[j]) == target) return true;
            }
        }
        return false;
    }

    /// <summary>Compare codes ignoring case and punctuation, so "c-7001" matches "C7001".</summary>
    private static string Normalise(string? s) =>
        new string((s ?? "").Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();

    /// <summary>Read a proposed value by CLR property name, accepting either casing.</summary>
    private static string? ValueOf(Dictionary<string, JsonElement> values, string prop)
    {
        foreach (var kv in values)
            if (string.Equals(kv.Key, Camel(prop), StringComparison.OrdinalIgnoreCase)
                || string.Equals(kv.Key, prop, StringComparison.OrdinalIgnoreCase))
                return kv.Value.ValueKind == JsonValueKind.String ? kv.Value.GetString() : kv.Value.ToString();
        return null;
    }

    private static string Camel(string s) =>
        string.IsNullOrEmpty(s) ? s : char.ToLowerInvariant(s[0]) + s[1..];

    private static string Str(Dictionary<string, JsonElement> args, string name) =>
        args.TryGetValue(name, out var v)
            ? (v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : v.ToString())
            : "";

    private static string Json(object o) =>
        JsonSerializer.Serialize(o, new JsonSerializerOptions { WriteIndented = false });
}
