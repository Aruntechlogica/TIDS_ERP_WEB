using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;

namespace ERP.API.Metadata;

/// <summary>
/// Screen Builder, Phase 5 — behaviours: the logic a transaction screen used to need a C# hook for,
/// switched on and mapped in the Screen Designer (UI_SCREEN.SCR_BEHAVIOURS, db/ui/25). They run next
/// to the screen's hook, if it has one, on every save and load:
///
///   lineValues  each line's base-unit quantity and value from the ERP's own FN_GET_QTY_BU /
///               PROC_CALC_VALUE (<see cref="LineValues"/>), as the hand-made PO / MRV screens do
///   tax         each line's tax as the ERP's tax triggers wrote it (OT_PO_TAX …), shown on load
///   reference   "against document X": finds the referenced header (company + txn + number), stores
///               its id, links each line to the same item on it, and shows its columns (its date …)
///
/// Every field id, table and column in a behaviour is checked at Publish (<see cref="Validate"/>);
/// table and column names reach SQL only after that, and are re-checked here as identifiers.
/// </summary>
public static partial class UiBehaviours
{
    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex IdentRx();

    private static string? S(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static JsonElement? O(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Object ? v : null;

    private static string Col(string? c) =>
        c is not null && IdentRx().IsMatch(c) ? c : throw new InvalidOperationException($"'{c}' is not a column name");

    // ── Publish: what they need and what they fill ─────────────────────────

    /// <summary>Tables a behaviour reads, so Publish loads their columns with the screen's own.</summary>
    public static IEnumerable<string> Tables(JsonElement? behaviours)
    {
        if (behaviours is not { ValueKind: JsonValueKind.Array } list) yield break;
        foreach (var b in list.EnumerateArray())
        {
            if (S(b, "table") is { } t) yield return t.ToUpperInvariant();
            if (O(b, "lines") is { } l && S(l, "table") is { } lt) yield return lt.ToUpperInvariant();
        }
    }

    /// <summary>"source.fieldId" of every field a behaviour sets, which therefore needs no column, default or user input.</summary>
    public static HashSet<string> Filled(JsonElement? behaviours)
    {
        var set = new HashSet<string>(StringComparer.Ordinal);
        if (behaviours is not { ValueKind: JsonValueKind.Array } list) return set;
        foreach (var b in list.EnumerateArray())
        {
            var src = S(b, "source") ?? "main";
            switch (S(b, "type"))
            {
                case "lineValues":
                    foreach (var k in new[] { "value", "qtyBu", "discVal", "qtyLs" }) if (S(b, k) is { } f) set.Add($"{src}.{f}");
                    break;
                case "tax":
                    foreach (var k in new[] { "value", "code" }) if (S(b, k) is { } f) set.Add($"{src}.{f}");
                    break;
                case "reference":
                    if (S(b, "id") is { } id) set.Add($"main.{id}");
                    if (O(b, "show") is { } show) foreach (var p in show.EnumerateObject()) set.Add($"main.{p.Name}");
                    if (O(b, "lines") is { } l && S(l, "ref") is { } r) set.Add($"{S(l, "source") ?? "items"}.{r}");
                    break;
            }
        }
        return set;
    }

    /// <summary>Check every behaviour against the screen's fields and the data dictionary; the valid ones are kept.</summary>
    public static List<JsonElement> Validate(JsonElement? behaviours, Action<string, string> error,
        Func<string, IReadOnlySet<string>?> fieldsOf, Func<string, string?> roleOf, Func<string, IReadOnlyDictionary<string, UiColumnInfo>?> columnsOf)
    {
        var kept = new List<JsonElement>();
        if (behaviours is null) return kept;
        if (behaviours.Value.ValueKind != JsonValueKind.Array) { error("behaviours", "SCR_BEHAVIOURS must be a JSON array"); return kept; }
        var n = 0;
        foreach (var b in behaviours.Value.EnumerateArray())
        {
            var type = S(b, "type");
            var where = $"behaviour {++n} ({type ?? "?"})";
            var ok = true;
            void Fail(string m) { error(where, m); ok = false; }
            void Field(string? src, JsonElement e, string key, bool required)
            {
                var id = S(e, key);
                if (id is null) { if (required) Fail($"needs \"{key}\""); return; }
                if (src is null || fieldsOf(src)?.Contains(id) != true) Fail($"\"{key}\": '{id}' is not a field of {src ?? "?"}");
            }
            IReadOnlyDictionary<string, UiColumnInfo>? Table(JsonElement e)
            {
                var t = S(e, "table")?.ToUpperInvariant();
                if (t is null || !IdentRx().IsMatch(t)) { Fail("needs a \"table\""); return null; }
                var cols = columnsOf(t);
                if (cols is null) Fail($"table {t} does not exist");
                return cols;
            }
            void Column(IReadOnlyDictionary<string, UiColumnInfo>? cols, JsonElement e, string key, bool required)
            {
                var c = S(e, key)?.ToUpperInvariant();
                if (c is null) { if (required) Fail($"needs \"{key}\""); return; }
                if (cols is not null && !cols.ContainsKey(c)) Fail($"\"{key}\": {c} is not a column of {S(e, "table")}");
            }
            string? Line(JsonElement e)
            {
                var src = S(e, "source");
                if (src is null || roleOf(src) is not ("LINE" or "CHILD")) { Fail($"\"source\": '{src}' is not a grid of this screen"); return null; }
                return src;
            }

            switch (type)
            {
                case "lineValues":
                {
                    var src = Line(b);
                    foreach (var k in new[] { "item", "uom", "qty", "rate", "value" }) Field(src, b, k, true);
                    foreach (var k in new[] { "qtyLs", "discPerc", "discVal", "qtyBu" }) Field(src, b, k, false);
                    break;
                }
                case "tax":
                {
                    var src = Line(b);
                    Field(src, b, "value", true);
                    Field(src, b, "code", false);
                    var cols = Table(b);
                    foreach (var k in new[] { "headCol", "lineCol", "valueCol" }) Column(cols, b, k, true);
                    Column(cols, b, "codeCol", false);
                    if (b.TryGetProperty("where", out var w))
                    {
                        if (w.ValueKind != JsonValueKind.Array) Fail("\"where\" must be a list of {col, op, value}");
                        else foreach (var x in w.EnumerateArray())
                        {
                            Column(cols, x, "col", true);
                            if (S(x, "op") is not ("=" or "<>" or "IS NULL" or "IS NOT NULL")) Fail("\"where\": op must be =, <>, IS NULL or IS NOT NULL");
                        }
                    }
                    break;
                }
                case "reference":
                {
                    foreach (var k in new[] { "txn", "no", "id" }) Field("main", b, k, true);
                    if (O(b, "when") is { } when) Field("main", when, "field", true);
                    var cols = Table(b);
                    foreach (var k in new[] { "idCol", "txnCol", "noCol" }) Column(cols, b, k, true);
                    Column(cols, b, "compCol", false);
                    if (O(b, "show") is { } show)
                        foreach (var p in show.EnumerateObject())
                        {
                            if (fieldsOf("main")?.Contains(p.Name) != true) Fail($"\"show\": '{p.Name}' is not a field of main");
                            var c = p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString()!.ToUpperInvariant() : "";
                            if (cols is not null && !cols.ContainsKey(c)) Fail($"\"show\": {c} is not a column of {S(b, "table")}");
                        }
                    if (O(b, "lines") is { } lines)
                    {
                        var src = Line(lines);
                        Field(src, lines, "item", true);
                        Field(src, lines, "ref", true);
                        var lcols = Table(lines);
                        foreach (var k in new[] { "headCol", "idCol", "itemCol" }) Column(lcols, lines, k, true);
                    }
                    break;
                }
                default:
                    Fail("type must be lineValues, tax or reference");
                    break;
            }
            if (ok) kept.Add(b.Clone());
        }
        return kept;
    }

    // ── Runtime ─────────────────────────────────────────────────────────────

    /// <summary>Inside the save, after the line formulas: references first (they link the lines), then line values.</summary>
    public static async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        foreach (var b in ctx.Screen.Behaviours.Where(b => S(b, "type") == "reference"))
            if (await ReferenceAsync(ctx, doc, b) is { } err) return err;
        foreach (var b in ctx.Screen.Behaviours.Where(b => S(b, "type") == "lineValues"))
        {
            if (!doc.Lines.TryGetValue(S(b, "source")!, out var lines) || lines.Count == 0) continue;
            // Roles a grid doesn't have get a scratch key: LineValues sets it and the engine ignores it.
            await LineValues.ApplyAsync(ctx, lines, new LineValues.Fields(S(b, "item")!, S(b, "uom")!, S(b, "qty")!, S(b, "qtyLs") ?? "~qtyLs",
                S(b, "rate")!, S(b, "discPerc") ?? "~discPerc", S(b, "discVal") ?? "~discVal", S(b, "value")!, S(b, "qtyBu")));
        }
        return null;
    }

    private static async Task<UiFieldError?> ReferenceAsync(UiHookContext ctx, UiDocument doc, JsonElement b)
    {
        var h = doc.Header;
        var idField = S(b, "id")!;
        var lines = O(b, "lines");
        void Clear()
        {
            h[idField] = null;
            if (lines is { } l && doc.Lines.TryGetValue(S(l, "source")!, out var rows)) foreach (var r in rows) r[S(l, "ref")!] = null;
        }
        if (O(b, "when") is { } when && !string.Equals(Text(h.GetValueOrDefault(S(when, "field")!)), S(when, "equals"), StringComparison.Ordinal)) { Clear(); return null; }
        var txn = Text(h.GetValueOrDefault(S(b, "txn")!));
        var no = h.GetValueOrDefault(S(b, "no")!);
        if (string.IsNullOrEmpty(txn) || no is null or "") { Clear(); return null; }

        var where = $"{Col(S(b, "txnCol"))} = :txn AND {Col(S(b, "noCol"))} = :no";
        var p = new DynamicParameters(new { txn, no });
        if (S(b, "compCol") is { } cc) { where += $" AND {Col(cc)} = :comp"; p.Add("comp", ctx.CompCode); }
        var refId = await ctx.Sql.ExecuteScalarAsync<decimal?>($"SELECT MAX({Col(S(b, "idCol"))}) FROM {Col(S(b, "table"))} WHERE {where}", p);
        if (refId is null) return new UiFieldError(S(b, "no"), $"No {txn} {no} in this company.");
        h[idField] = refId;

        if (lines is not { } lc || !doc.Lines.TryGetValue(S(lc, "source")!, out var mine) || mine.Count == 0) return null;
        var theirs = (await ctx.Sql.QueryAsync<(decimal Id, string? Item)>(
            $"SELECT {Col(S(lc, "idCol"))}, {Col(S(lc, "itemCol"))} FROM {Col(S(lc, "table"))} WHERE {Col(S(lc, "headCol"))} = :refId ORDER BY 1",
            new { refId })).ToList();
        var itemField = S(lc, "item")!;
        for (var i = 0; i < mine.Count; i++)
        {
            var item = Text(mine[i].GetValueOrDefault(itemField));
            if (string.IsNullOrEmpty(item)) continue;
            var hit = theirs.FirstOrDefault(t => t.Item == item);
            if (hit.Item is null) return new UiFieldError($"{S(lc, "source")}.{i}.{itemField}", $"{item} is not on {txn} {no}.");
            mine[i][S(lc, "ref")!] = hit.Id;
        }
        return null;
    }

    /// <summary>After a record is read: each line's tax, and the referenced document's columns.</summary>
    public static async Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row)
    {
        foreach (var b in ctx.Screen.Behaviours)
        {
            if (S(b, "type") == "tax") await TaxAsync(ctx, row, b);
            else if (S(b, "type") == "reference" && O(b, "show") is { } show && Get(row, S(b, "id")!) is { } rid && rid is not "")
            {
                var cols = show.EnumerateObject().Select(p => (Field: p.Name, Col: Col(p.Value.GetString()!.ToUpperInvariant()))).ToList();
                var got = (await ctx.Sql.QueryAsync<dynamic>(
                    $"SELECT {string.Join(", ", cols.Select((c, i) => $"{c.Col} AS C{i}"))} FROM {Col(S(b, "table"))} WHERE {Col(S(b, "idCol"))} = :rid",
                    new { rid })).FirstOrDefault() as IDictionary<string, object?>;
                if (got is null) continue;
                for (var i = 0; i < cols.Count; i++)
                    row[cols[i].Field] = got[$"C{i}"] is DateTime d ? d.ToString("yyyy-MM-dd") : got[$"C{i}"] is DBNull ? null : got[$"C{i}"];
            }
        }
    }

    private static async Task TaxAsync(UiHookContext ctx, IDictionary<string, object?> row, JsonElement b)
    {
        var src = S(b, "source")!;
        if (!row.TryGetValue(UiDataEngine.LinesKey, out var lo) || lo is not IDictionary<string, object?> all
            || !all.TryGetValue(src, out var lines) || lines is not IEnumerable<Dictionary<string, object?>> list) return;
        // The header's key and each line's key, as fields of this screen.
        var mainSrc = ctx.Screen.Sources.First(s => s.Role == "MAIN");
        var lineSrc = ctx.Screen.Sources.FirstOrDefault(s => s.Id == src);
        var headKey = ctx.Screen.Fields.FirstOrDefault(f => f.Source == mainSrc.Id && f.Column == mainSrc.KeyColumns[0])?.Id;
        var lineKey = lineSrc is null ? null : ctx.Screen.Fields.FirstOrDefault(f => f.Source == src && f.Column == lineSrc.KeyColumns[0])?.Id;
        if (headKey is null || lineKey is null || Get(row, headKey) is not { } hid) return;

        var where = $"{Col(S(b, "headCol"))} = :hid AND {Col(S(b, "lineCol"))} IS NOT NULL";
        var p = new DynamicParameters(new { hid });
        if (b.TryGetProperty("where", out var w) && w.ValueKind == JsonValueKind.Array)
        {
            var i = 0;
            foreach (var x in w.EnumerateArray())
            {
                var op = S(x, "op");
                if (op is "IS NULL" or "IS NOT NULL") where += $" AND {Col(S(x, "col")?.ToUpperInvariant())} {op}";
                else { where += $" AND {Col(S(x, "col")?.ToUpperInvariant())} {(op == "<>" ? "<>" : "=")} :w{i}"; p.Add($"w{i}", S(x, "value")); }
                i++;
            }
        }
        var code = S(b, "codeCol") is { } cc ? $"LISTAGG(DISTINCT {Col(cc.ToUpperInvariant())}, ', ') WITHIN GROUP (ORDER BY {Col(cc.ToUpperInvariant())})" : "NULL";
        var line = Col(S(b, "lineCol")?.ToUpperInvariant());
        var tax = (await ctx.Sql.QueryAsync<(decimal LineId, decimal Value, string? Code)>(
            $"SELECT {line}, NVL(SUM({Col(S(b, "valueCol")?.ToUpperInvariant())}), 0), {code} FROM {Col(S(b, "table")?.ToUpperInvariant())} WHERE {where} GROUP BY {line}", p))
            .GroupBy(t => t.LineId).ToDictionary(g => g.Key, g => g.First());
        var valueField = S(b, "value")!;
        var codeField = S(b, "code");
        foreach (var l in list)
        {
            // Ids come back as whatever .NET type the column maps to (int, long, decimal): compare them as decimals.
            var hit = Num(l.GetValueOrDefault(lineKey)) is { } lid && tax.TryGetValue(lid, out var t) ? t : default;
            l[valueField] = hit.Value;
            if (codeField is not null) l[codeField] = hit.Code;
        }
    }

    private static decimal? Num(object? v) => v is null or DBNull or "" ? null : v is IConvertible c ? c.ToDecimal(System.Globalization.CultureInfo.InvariantCulture) : null;

    private static object? Get(IDictionary<string, object?> d, string key) => d.TryGetValue(key, out var v) ? v : null;

    private static string? Text(object? v) => v switch { null => null, string s => s, _ => Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture) };
}
