using System.Text.Json;

namespace ERP.API.Metadata;

/// <summary>Publish-time checks for FLD_DETAIL (<see cref="UiDetailDef"/>): a line cell's breakdown — the table and its
/// columns exist, every "where" value is a default spec of the stored line or its header; or a breakdown the browser
/// derives from two fields of the line.</summary>
public sealed partial class UiCompiler
{
    private static readonly HashSet<string> DetailKinds = new(StringComparer.Ordinal) { "text", "code", "number", "money", "percent" };

    private async Task<UiDetailDef?> DetailAsync(Issues issues, string where, JsonElement? json, CancellationToken ct)
    {
        if (json is not { } j) return null;
        where = $"{where} detail";
        if (j.ValueKind != JsonValueKind.Object) { issues.Error(where, "FLD_DETAIL must be an object with \"from\" or \"derive\""); return null; }
        var (title, empty) = (PullText(issues, where, j, "title"), PullText(issues, where, j, "empty"));

        if (j.TryGetProperty("derive", out var dv))
        {
            if (dv.ValueKind != JsonValueKind.Object || Str(dv, "base") is not { } b || Str(dv, "part") is not { } pt)
            { issues.Error(where, "\"derive\" is {\"base\":<line field>, \"part\":<line field>}"); return null; }
            return new UiDetailDef { DeriveBase = b, DerivePart = pt, Title = title, Empty = empty };
        }

        if (Str(j, "from") is not { } rawFrom) { issues.Error(where, "FLD_DETAIL needs \"from\" (a table or view) or \"derive\""); return null; }
        var from = Norm(rawFrom);
        if (!IdentRx().IsMatch(from)) { issues.Error(where, $"'{rawFrom}' is not a table or view name"); return null; }
        var facts = await _dictionary.FactsAsync(_sql, [from], ct);
        if (!facts.TryGetValue(from, out var t) || t.Columns.Count == 0) { issues.Error(where, $"table or view {from} does not exist"); return null; }
        bool Has(string c, string what)
        {
            if (t.Columns.ContainsKey(c)) return true;
            issues.Error(where, $"{what}: {from} has no column {c}");
            return false;
        }

        var whereArgs = new List<UiServerArg>();
        if (j.TryGetProperty("where", out var w) && w.ValueKind == JsonValueKind.Object)
            foreach (var p in w.EnumerateObject())
                if (Has(Norm(p.Name), "where")) whereArgs.Add(new UiServerArg(Norm(p.Name), p.Value.Clone()));
        // Without a condition on the line, a detail would list the whole table under every line.
        if (whereArgs.Count == 0) issues.Error(where, "\"where\" must tie the rows to the line: {\"<column>\":{\"field\":<line field>}, …}");

        var cols = new List<UiDetailCol>();
        if (!j.TryGetProperty("cols", out var cj) || cj.ValueKind != JsonValueKind.Array || cj.GetArrayLength() == 0)
            issues.Error(where, "\"cols\" is a list of {\"col\":…, \"label\":…, \"kind\":…, \"total\":true}");
        else
            foreach (var c in cj.EnumerateArray())
            {
                var col = Norm(Str(c, "col"));
                if (c.ValueKind != JsonValueKind.Object || !IdentRx().IsMatch(col)) { issues.Error(where, "each column is {\"col\":<column>, …}"); continue; }
                if (!Has(col, "cols")) continue;
                var kind = Str(c, "kind") ?? (t.Columns[col].Kind == "number" ? "number" : "text");
                if (!DetailKinds.Contains(kind)) issues.Error(where, $"column {col}: kind is one of {string.Join(", ", DetailKinds)}");
                var total = c.TryGetProperty("total", out var tv) && tv.ValueKind == JsonValueKind.True;
                if (total && t.Columns[col].Kind != "number") issues.Error(where, $"column {col} is not a number, so it can't be totalled");
                cols.Add(new UiDetailCol(col, PullText(issues, where, c, "label") ?? new LocalText(col, null), kind, total));
            }

        var order = Str(j, "order") is { } o ? Norm(o) : null;
        if (order is not null && !Has(order, "order")) order = null;
        return new UiDetailDef { From = from, Where = whereArgs, Cols = cols, Order = order, Title = title, Empty = empty };
    }

    /// <summary>A detail sits on a line field; its "where" reads the stored line ({"field"}) and its header ({"parent"}).</summary>
    private static void CheckDetail(Issues issues, string where, UiDetailDef d, string src, string? role,
        IReadOnlySet<string> ownFields, IReadOnlySet<string>? parentFields)
    {
        where = $"{where} detail";
        if (role is not ("LINE" or "CHILD")) issues.Error(where, "a detail opens under a line: put it on a field of a LINE or CHILD source");
        foreach (var f in new[] { d.DeriveBase, d.DerivePart }.OfType<string>().Where(f => !ownFields.Contains(f)))
            issues.Error(where, $"derive field '{f}' is not a field of '{src}'");
        foreach (var a in d.Where)
        {
            CheckDefault(issues, $"{where} {a.Name}", a.Value, ownFields, parentFields);
            // Only values of the stored rows (and constants / the user's context): nothing a browser could pick.
            if (a.Value.ValueKind == JsonValueKind.Object && a.Value.EnumerateObject().FirstOrDefault().Name is "today" or "now" or "docNo" or "docNoOrMax")
                issues.Error(where, $"{a.Name}: a detail's condition is a field, a header field, a constant, the context or the menu");
        }
    }
}
