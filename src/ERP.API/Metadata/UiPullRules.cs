using System.Text.Json;

namespace ERP.API.Metadata;

/// <summary>
/// A header field's line pull (FLD_PULL, db/ui/18): reading it, and the checks Publish runs on it. Kept apart
/// from <see cref="UiCompiler"/> so the rules are tested without a database (UiPullDefTests).
/// <para>
/// <see cref="Parse"/> needs only the screen's lookups; <see cref="CheckTargets"/> runs once every field id is
/// known (the grid, the reference list and the header fields the pull names).
/// </para>
/// </summary>
internal static class UiPullRules
{
    /// <summary>The pull in <paramref name="pj"/>, or null when it can't be used at all.</summary>
    public static UiPullDef? Parse(JsonElement pj, IReadOnlyDictionary<string, UiLookupDef> lookups, Action<string> error, Action<string> warn)
    {
        var (into, plk, prm) = (Str(pj, "into"), Str(pj, "lookup"), Str(pj, "param"));
        if (pj.ValueKind != JsonValueKind.Object || into is null || plk is null || prm is null
            || !pj.TryGetProperty("map", out var pm) || pm.ValueKind != JsonValueKind.Object)
        {
            error("FLD_PULL must be {\"into\":…, \"lookup\":…, \"param\":…, \"map\":{\"<line field>\":\"<column>\"}}");
            return null;
        }
        if (!lookups.TryGetValue(plk, out var pl))
        {
            error($"pull lookup '{plk}' does not exist");
            return null;
        }
        if (pl.Cache != "NONE") error($"pull lookup '{plk}' must not be cached (LKP_CACHE = NONE): its rows are live quantities");
        if (!Params(pl).Contains(prm)) error($"pull lookup '{plk}' has no param '{prm}'");
        var map = Columns(pm, pl, plk, "pull column", error);

        // The pull window: lines are ticked in a popup, their quantity capped at what the reference has left.
        var window = pj.TryGetProperty("window", out var wv) && wv.ValueKind == JsonValueKind.True;
        var (qtyFld, qtyLsFld, matchFld) = (Str(pj, "qty"), Str(pj, "qtyLs"), Str(pj, "match"));
        var (button, title) = (Text(pj, "button", error), Text(pj, "title", error));
        var save = pj.TryGetProperty("save", out var sv) && sv.ValueKind == JsonValueKind.True;
        var hasRefs = pj.TryGetProperty("refs", out var rj) && rj.ValueKind != JsonValueKind.Null;
        if (!window && (qtyFld is not null || qtyLsFld is not null || matchFld is not null || button is not null || title is not null || save))
            warn("pull qty, qtyLs, match, button, title and save only apply with \"window\": true");
        if (qtyFld is not null && !map.ContainsKey(qtyFld)) error($"pull qty '{qtyFld}' must be one of the line fields the pull maps");
        if (qtyLsFld is not null && (qtyFld is null || !map.ContainsKey(qtyLsFld))) error($"pull qtyLs '{qtyLsFld}' needs a qty, and must be one of the line fields the pull maps");
        if (matchFld is not null && !map.ContainsKey(matchFld)) error($"pull match '{matchFld}' must be one of the line fields the pull maps");

        UiPullRefsDef? refs = null;
        if (hasRefs)
        {
            if (!window) error("pull refs need \"window\": true — the references are picked in the pull window");
            refs = ParseRefs(rj, lookups, error);
        }
        // References are rows of the saved document, so a pull with references always saves first.
        return new UiPullDef(into, plk, prm, map, window, qtyFld, matchFld, button, title, qtyLsFld, save || refs is not null, refs);
    }

    private static UiPullRefsDef? ParseRefs(JsonElement rj, IReadOnlyDictionary<string, UiLookupDef> lookups, Action<string> error)
    {
        var (into, lk, key) = (Str(rj, "into"), Str(rj, "lookup"), Str(rj, "key"));
        if (rj.ValueKind != JsonValueKind.Object || into is null || lk is null || key is null
            || !rj.TryGetProperty("map", out var mj) || mj.ValueKind != JsonValueKind.Object)
        {
            error("pull refs must be {\"into\":…, \"lookup\":…, \"params\":{\"<param>\":\"<header field>\"}, \"map\":{\"<reference field>\":\"<column>\"}, \"key\":…}");
            return null;
        }
        if (!lookups.TryGetValue(lk, out var l))
        {
            error($"pull refs lookup '{lk}' does not exist");
            return null;
        }
        if (l.Cache != "NONE") error($"pull refs lookup '{lk}' must not be cached (LKP_CACHE = NONE): what is still open changes with every save");

        var prms = new Dictionary<string, string>(StringComparer.Ordinal);
        if (rj.TryGetProperty("params", out var pj) && pj.ValueKind != JsonValueKind.Null)
        {
            if (pj.ValueKind != JsonValueKind.Object) error("pull refs params must be {\"<param>\":\"<header field>\"}");
            else
                foreach (var p in pj.EnumerateObject())
                {
                    if (p.Value.ValueKind == JsonValueKind.String && p.Value.GetString() is { Length: > 0 } fld) prms[p.Name] = fld;
                    else error($"pull refs param '{p.Name}' must name a header field");
                }
        }
        var lp = Params(l);
        foreach (var p in prms.Keys.Where(p => !lp.Contains(p))) error($"pull refs lookup '{lk}' has no param '{p}'");
        foreach (var p in lp.Where(p => !prms.ContainsKey(p)))
            error($"pull refs lookup '{lk}' param '{p}' is fed by no header field (refs.params), so its list would always be empty");

        var map = Columns(mj, l, lk, "pull refs column", error);
        if (!map.ContainsKey(key)) error($"pull refs key '{key}' must be one of the reference fields the refs map fills");
        var link = Str(rj, "link") is { Length: > 0 } lnk ? lnk : null;
        return new UiPullRefsDef(into, lk, prms, map, key, link, Text(rj, "add", error), Text(rj, "title", error));
    }

    /// <summary>
    /// The checks that need every field: the grid is a line source of the field's own source, the
    /// reference list is a CHILD source of it, and every field the pull names exists where it should.
    /// </summary>
    /// <param name="source">A source's role and parent, or null when there is no such source.</param>
    /// <param name="widget">A field's widget, by source and field id.</param>
    public static void CheckTargets(UiPullDef pull, string src, Func<string, (string Role, string? Parent)?> source,
        IReadOnlyDictionary<string, HashSet<string>> ids, Func<string, string, string?> widget, Action<string> error)
    {
        bool Has(string s, string id) => ids.GetValueOrDefault(s)?.Contains(id) == true;

        if (source(pull.Into) is not { Role: "LINE" } into || into.Parent != src)
            error($"pull into '{pull.Into}', which is not a line source of '{src}'");
        else
        {
            foreach (var t in pull.Map.Keys.Where(t => !Has(pull.Into, t)))
                error($"pull maps '{t}', which is not a field of '{pull.Into}'");
            if (pull.Qty is { } q && widget(pull.Into, q) is { } w && w is not ("number" or "money" or "qty"))
                error($"pull qty '{q}' must be a number field (it is a {w})");
        }

        if (pull.Refs is not { } r) return;
        if (source(r.Into) is not { Role: "CHILD" } refs || refs.Parent != src)
            error($"pull refs into '{r.Into}', which is not a CHILD source of '{src}' (references are saved row by row)");
        else
            foreach (var t in r.Map.Keys.Where(t => !Has(r.Into, t)))
                error($"pull refs maps '{t}', which is not a field of '{r.Into}'");
        foreach (var (param, fld) in r.Params.Where(kv => !Has(src, kv.Value)))
            error($"pull refs param '{param}' is fed by '{fld}', which is not a field of '{src}'");
        if (r.Link is { } link && !Has(pull.Into, link))
            error($"pull refs link '{link}' must be a field of '{pull.Into}'");
    }

    /// <summary>The lookup ids a pull reads (its lines, and its references), for loading them with the screen.</summary>
    public static IEnumerable<string> LookupIds(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) yield break;
        string? lines = null, refs = null;
        try
        {
            using var d = JsonDocument.Parse(json);
            lines = Str(d.RootElement, "lookup");
            if (d.RootElement.ValueKind == JsonValueKind.Object && d.RootElement.TryGetProperty("refs", out var r)) refs = Str(r, "lookup");
        }
        catch (JsonException) { }   // reported with the field
        if (lines is not null) yield return lines;
        if (refs is not null) yield return refs;
    }

    private static HashSet<string> Params(UiLookupDef l) =>
        l.Filter.Where(f => f.Param is not null).Select(f => f.Param!).ToHashSet(StringComparer.Ordinal);

    /// <summary>field → lookup column, keeping only columns the lookup sends back (LKP_EXTRA_COLS).</summary>
    private static Dictionary<string, string> Columns(JsonElement map, UiLookupDef l, string lk, string what, Action<string> error)
    {
        var outMap = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var p in map.EnumerateObject())
        {
            var c = p.Value.ValueKind == JsonValueKind.String ? (p.Value.GetString() ?? "").Trim().ToUpperInvariant() : "";
            if (!l.ExtraColumns.Contains(c)) error($"{what} {c} must be one of lookup '{lk}' LKP_EXTRA_COLS");
            else outMap[p.Name] = c;
        }
        return outMap;
    }

    /// <summary>A label in a pull's JSON: "Item Pull", or {"en":"Item Pull","ar":"…"}.</summary>
    private static LocalText? Text(JsonElement pull, string name, Action<string> error)
    {
        if (!pull.TryGetProperty(name, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        if (v.ValueKind == JsonValueKind.String) return LocalText.Of(v.GetString(), null);
        if (v.ValueKind == JsonValueKind.Object) return LocalText.Of(Str(v, "en"), Str(v, "ar"));
        error($"pull {name} must be text or {{\"en\":…, \"ar\":…}}");
        return null;
    }

    private static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
