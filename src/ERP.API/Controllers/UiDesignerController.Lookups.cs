using System.Security.Claims;
using System.Text.Json;
using Dapper;
using ERP.API.Metadata;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;

namespace ERP.API.Controllers;

// The designer's lookup tools: try a list before saving it, see which screens use it, run the
// Preview's lists from the draft, and wire dependent lists (City needs Country) from the schema.
public sealed partial class UiDesignerController
{
    public sealed record LookupTestRequest(Dictionary<string, JsonElement> Row, Dictionary<string, string?>? Params, string? Q, string? Value,
        Dictionary<string, string?>? Menu);

    /// <summary>
    /// "Try it": compile one UI_LOOKUP row (saved or not) with the same checks as Publish and run it
    /// with sample param values — 25 rows, as the signed-in admin's company and user. Read-only; the
    /// SQL itself never leaves the server.
    /// </summary>
    [HttpPost("lookups/test")]
    public async Task<IActionResult> TestLookup([FromBody] LookupTestRequest req, [FromServices] UiCompiler compiler,
        [FromServices] UiDataEngine engine, CancellationToken ct)
    {
        string? S(string col) => req.Row.TryGetValue(col, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s
            : req.Row.TryGetValue(col, out var n) && n.ValueKind == JsonValueKind.Number ? n.GetRawText() : null;
        int I(string col, int dflt) => int.TryParse(S(col), out var i) ? i : dflt;
        var row = new UiCompiler.LookupRow
        {
            Id = S("LKP_ID") ?? "try_it", SourceName = S("LKP_SOURCE") ?? "", ValueCol = S("LKP_VALUE_COL") ?? "", LabelCol = S("LKP_LABEL_COL") ?? "",
            ExtraCols = S("LKP_EXTRA_COLS"), CompCol = S("LKP_COMP_COL"), FilterJson = S("LKP_FILTER"), OrderCol = S("LKP_ORDER_COL"),
            CacheMode = S("LKP_CACHE") ?? "NONE", MinChars = I("LKP_MIN_CHARS", 0), MaxRows = I("LKP_MAX_ROWS", 50),
            LabelArCol = S("LKP_LABEL_AR_COL"), Display = S("LKP_DISPLAY"),
        };
        var (lookup, errors, warnings) = await compiler.CompileLookupAsync(row, ct);
        if (lookup is null) return UnprocessableEntity(new { errors, warnings });

        // Run it uncached and unthrottled: what matters here is which rows the conditions select.
        var probe = lookup with { Cache = "NONE", MinChars = 0, MaxRows = Math.Min(lookup.MaxRows, 25) };
        var def = LookupOnlyScreen(probe);
        var args = new Dictionary<string, string?>(req.Params ?? [], StringComparer.Ordinal);
        if (req.Value is { Length: > 0 } v) args["value"] = v;
        var result = await engine.LookupAsync(def, Ctx(req.Menu), "main", "x", req.Q, args, ct);
        return result.Status == 200
            ? Ok(new { rows = result.Body, warnings, @params = UiLookupRules.ParamColumns(lookup.Filter) })
            : StatusCode(result.Status, result.Body);
    }

    /// <summary>Screens and fields that pick from a lookup — the ones to republish after changing it (each screen keeps its own copy).</summary>
    [HttpGet("lookups/{lookupId}/usage")]
    public async Task<IActionResult> LookupUsage(string lookupId, CancellationToken ct) =>
        Ok(await Rows("""
            SELECT f.FLD_SCR_ID AS SCR_ID, s.SCR_TITLE_EN AS SCR_TITLE, f.FLD_SRC AS SRC, f.FLD_ID AS FLD_ID, f.FLD_LABEL_EN AS FLD_LABEL,
                   CASE WHEN f.FLD_LOOKUP = :id THEN 'list' ELSE 'pull' END AS HOW,
                   (SELECT MAX(p.PUB_VERSION) FROM UI_PUBLISHED p WHERE p.PUB_SCR_ID = f.FLD_SCR_ID AND p.PUB_ACTIVE = 'Y') AS LIVE_VERSION
              FROM UI_FIELD f JOIN UI_SCREEN s ON s.SCR_ID = f.FLD_SCR_ID
             WHERE f.FLD_FRZ_FLAG = 'N' AND (f.FLD_LOOKUP = :id OR JSON_VALUE(f.FLD_PULL, '$.lookup') = :id OR JSON_VALUE(f.FLD_PULL, '$.refs.lookup') = :id)
             ORDER BY f.FLD_SCR_ID, f.FLD_SRC, f.FLD_SEQ
            """, new { id = lookupId }, ct));

    /// <summary>
    /// The Preview tab's lists, from the DRAFT the Preview just compiled (kept for this admin by
    /// <see cref="UiController.Preview"/>) — so a list changed in the designer shows its new rows
    /// before anything is published.
    /// </summary>
    [HttpGet("screens/{scrId}/draft-lookup/{fieldId}")]
    public async Task<IActionResult> DraftLookup(string scrId, string fieldId, [FromQuery] string? q, [FromQuery] string? src,
        [FromQuery] string? pull, [FromQuery] string? menu, [FromServices] IMemoryCache cache, [FromServices] UiDataEngine engine, CancellationToken ct)
    {
        if (!cache.TryGetValue(UiController.DraftKey(scrId, User), out UiScreenDef? def) || def is null)
            return Conflict(new { message = "Refresh the preview first — the draft isn't compiled." });
        var link = menu is null ? null : def.Menus.FirstOrDefault(m => m.MenuId == menu);
        var menuParams = link?.Params is { ValueKind: JsonValueKind.Object } mp
            ? mp.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString() : p.Value.GetRawText(), StringComparer.Ordinal)
            : null;
        var args = Request.Query.ToDictionary(kv => kv.Key, kv => (string?)kv.Value.ToString(), StringComparer.Ordinal);
        var result = await engine.LookupAsync(def, Ctx(menuParams), string.IsNullOrEmpty(src) ? "main" : src, fieldId, q, args, ct, pull);
        return StatusCode(result.Status, result.Body);
    }

    private UiRequestCtx Ctx(IReadOnlyDictionary<string, string?>? menu) =>
        new(User.FindFirstValue(ClaimTypes.NameIdentifier), User.FindFirstValue("CompCode"), User.FindFirstValue("GroupId"),
            User.FindFirstValue("ClientId"), menu);

    /// <summary>The smallest screen that can run one lookup through the engine: one field "x" bound to it.</summary>
    private static UiScreenDef LookupOnlyScreen(UiLookupDef lookup) => new()
    {
        Id = "_lookup", Kind = "MASTER", Title = new LocalText("Lookup", null), DisplayField = "x",
        Sources = [], Sections = [], Actions = [], Overrides = [], Menus = [], Lookups = [lookup],
        Fields = [new UiFieldDef { Id = "x", Source = "main", Label = new LocalText(lookup.Id, null), Widget = "select", ReadOnly = "N", Lookup = lookup.Id }],
    };

    // ── Dependent lists from the schema ──────────────────────────────────────────

    /// <summary>
    /// For a field picking from a lookup with params, the sibling fields that feed them — by column
    /// name: the param's filter column without its table prefix (ARE_CIT_CODE → CIT_CODE) is matched
    /// to a sibling column ending in it, preferring the one that shares the longest prefix with the
    /// field's own column, so the delivery Area (CUST_DEL_ARE_CODE) takes the delivery City
    /// (CUST_DEL_CIT_CODE), not the invoice one. Params with no match are left out (Publish says so).
    /// </summary>
    internal static List<UiLookupRules.Dep>? SuggestDeps(string column, IReadOnlyDictionary<string, string> paramColumns,
        IReadOnlyList<(string Id, string Column)> siblings)
    {
        var deps = new List<UiLookupRules.Dep>();
        foreach (var (param, filterCol) in paramColumns)
        {
            var cut = filterCol.IndexOf('_');
            var suffix = cut < 0 ? filterCol : filterCol[(cut + 1)..];
            var match = siblings
                .Where(s => s.Column != column && (s.Column == suffix || s.Column.EndsWith("_" + suffix, StringComparison.Ordinal)))
                .OrderByDescending(s => SharedPrefix(s.Column, column)).ThenBy(s => s.Column.Length).FirstOrDefault();
            if (match.Id is not null) deps.Add(new UiLookupRules.Dep(param, match.Id));
        }
        return deps.Count == 0 ? null : deps;
    }

    private static int SharedPrefix(string a, string b)
    {
        var n = 0;
        while (n < a.Length && n < b.Length && a[n] == b[n]) n++;
        return n;
    }

    /// <summary>Every live lookup's params → the columns they narrow (for wiring dependent lists).</summary>
    private async Task<Dictionary<string, IReadOnlyDictionary<string, string>>> LookupParamColumnsAsync(CancellationToken ct)
    {
        var map = new Dictionary<string, IReadOnlyDictionary<string, string>>(StringComparer.Ordinal);
        foreach (var (id, filter) in await _sql.QueryAsync<(string Id, string? Filter)>(
                     "SELECT LKP_ID, LKP_FILTER FROM UI_LOOKUP WHERE LKP_FRZ_FLAG = 'N' AND LKP_FILTER IS NOT NULL", ct: ct))
            map[id] = ParamColumnsOf(filter);
        return map;
    }

    private static IReadOnlyDictionary<string, string> ParamColumnsOf(string? filterJson)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        try
        {
            if (UiJson.Parse(filterJson) is { ValueKind: JsonValueKind.Array } arr)
                foreach (var e in arr.EnumerateArray())
                    if (e.TryGetProperty("param", out var p) && p.ValueKind == JsonValueKind.String && e.TryGetProperty("col", out var c) && c.ValueKind == JsonValueKind.String)
                        map.TryAdd(p.GetString()!, c.GetString()!.Trim().ToUpperInvariant());
        }
        catch (JsonException) { /* a broken filter feeds nothing; Publish reports it */ }
        return map;
    }

    private sealed record FkInfo(string Name, List<string> Columns, string RefTable, List<string> RefColumns);

    /// <summary>Foreign keys of a table, whole (composite keys keep their column order).</summary>
    private async Task<List<FkInfo>> ForeignKeysAsync(string table, CancellationToken ct) =>
        (await _sql.QueryAsync<(string Cons, string Col, string RefTable, string RefCol, decimal Pos)>("""
            SELECT c.CONSTRAINT_NAME, cc.COLUMN_NAME, rc.TABLE_NAME, rcc.COLUMN_NAME, cc.POSITION
              FROM USER_CONSTRAINTS c
              JOIN USER_CONS_COLUMNS cc ON cc.CONSTRAINT_NAME = c.CONSTRAINT_NAME
              JOIN USER_CONSTRAINTS rc ON rc.CONSTRAINT_NAME = c.R_CONSTRAINT_NAME
              JOIN USER_CONS_COLUMNS rcc ON rcc.CONSTRAINT_NAME = rc.CONSTRAINT_NAME AND rcc.POSITION = cc.POSITION
             WHERE c.TABLE_NAME = :tbl AND c.CONSTRAINT_TYPE = 'R'
             ORDER BY c.CONSTRAINT_NAME, cc.POSITION
            """, new { tbl = table }, ct))
        .GroupBy(r => r.Cons)
        .Select(g => new FkInfo(g.Key, g.Select(r => r.Col).ToList(), g.First().RefTable, g.Select(r => r.RefCol).ToList()))
        .ToList();

    /// <summary>
    /// Composite foreign keys as a chain of dependent lists. OM_CUSTOMER's (CUST_ARE_CODE, CUST_CIT_CODE,
    /// CUST_COU_CODE) → OM_AREA gives: Area = a list of OM_AREA narrowed by City and Country; and since
    /// OM_AREA's own (ARE_CIT_CODE, ARE_COU_CODE) → OM_CITY, City = a list of OM_CITY narrowed by
    /// Country; and OM_CITY's CIT_COU_CODE → OM_COUNTRY makes Country a plain list. A list that already
    /// exists for the same table, code and params is reused (with its param names).
    /// Result: column → (lookup id, [(param, column that feeds it)]).
    /// </summary>
    private async Task<Dictionary<string, (string Lookup, List<(string Param, string Column)> Deps)>> FkChainAsync(string table, string uid, CancellationToken ct)
    {
        var result = new Dictionary<string, (string, List<(string, string)>)>(StringComparer.Ordinal);
        var fkCache = new Dictionary<string, List<FkInfo>>(StringComparer.Ordinal);
        async Task<List<FkInfo>> Fks(string t) => fkCache.TryGetValue(t, out var f) ? f : fkCache[t] = await ForeignKeysAsync(t, ct);

        async Task Resolve(List<string> childCols, string refTable, List<string> refCols, int depth)
        {
            if (depth > 4) return;
            // The referenced key's own code: the one column no foreign key of the referenced table covers.
            var subFks = (await Fks(refTable)).Where(f => f.Columns.All(refCols.Contains)).ToList();
            var own = refCols.Where(c => subFks.All(f => !f.Columns.Contains(c))).ToList();
            if (own.Count != 1) return;
            var valueChild = childCols[refCols.IndexOf(own[0])];
            if (!result.ContainsKey(valueChild))
            {
                var others = refCols.Where(c => c != own[0]).ToList();
                var lookupId = await EnsureParamLookupAsync(refTable, own[0], others, uid, ct);
                if (lookupId is not null)
                {
                    var paramCols = await LookupParamsOfAsync(lookupId, ct);
                    result[valueChild] = (lookupId, paramCols.Select(pc => (pc.Key, childCols[refCols.IndexOf(pc.Value)])).ToList());
                }
            }
            foreach (var sub in subFks)
                await Resolve(sub.Columns.Select(c => childCols[refCols.IndexOf(c)]).ToList(), sub.RefTable, sub.RefColumns, depth + 1);
        }

        foreach (var fk in (await Fks(table)).Where(f => f.Columns.Count > 1))
            await Resolve(fk.Columns, fk.RefTable, fk.RefColumns, 0);
        return result;
    }

    private async Task<IReadOnlyDictionary<string, string>> LookupParamsOfAsync(string lookupId, CancellationToken ct) =>
        ParamColumnsOf(await _sql.ExecuteScalarAsync<string?>("SELECT LKP_FILTER FROM UI_LOOKUP WHERE LKP_ID = :id", new { id = lookupId }, ct));

    /// <summary>
    /// A list of <paramref name="table"/> by <paramref name="valueCol"/>, narrowed by a param on each of
    /// <paramref name="paramCols"/>: an existing live one with exactly those params, or a new one
    /// (searched, not cached whole — it changes with its parents). No params: the plain FK list.
    /// </summary>
    private async Task<string?> EnsureParamLookupAsync(string table, string valueCol, List<string> paramCols, string uid, CancellationToken ct)
    {
        // Plain lists without conditions first, so Country reuses the Country list, not a filtered variant of it.
        foreach (var (id, filter) in await _sql.QueryAsync<(string Id, string? Filter)>(
                     "SELECT LKP_ID, LKP_FILTER FROM UI_LOOKUP WHERE LKP_SOURCE = :t AND LKP_VALUE_COL = :v AND LKP_FRZ_FLAG = 'N' ORDER BY LKP_FILTER NULLS FIRST, LKP_ID",
                     new { t = table, v = valueCol }, ct))
            if (ParamColumnsOf(filter).Values.ToHashSet(StringComparer.Ordinal).SetEquals(paramCols)) return id;
        if (paramCols.Count == 0) return await EnsureLookupAsync(new GenFk { ColumnName = valueCol, RefTable = table, RefColumn = valueCol }, uid, ct);

        var baseId = $"fk_{table}_{valueCol}".ToLowerInvariant();
        if (baseId.Length > 36) baseId = baseId[..36];
        var newId = baseId;
        for (var i = 2; await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_LOOKUP WHERE LKP_ID = :id", new { id = newId }, ct) > 0; i++)
            newId = $"{baseId}_{i}";
        var refCols = (await _sql.QueryAsync<GenColumn>("""
            SELECT COLUMN_NAME AS Name, DATA_TYPE AS DataType, CHAR_LENGTH AS CharLength, NULLABLE AS NullableYn, DEFAULT_LENGTH AS DefaultLength
              FROM USER_TAB_COLUMNS WHERE TABLE_NAME = :t ORDER BY COLUMN_ID
            """, new { t = table }, ct)).ToList();
        var label = refCols.FirstOrDefault(c => c.Name.EndsWith("_NAME") && !c.Name.EndsWith("SHORT_NAME"))?.Name
                    ?? refCols.FirstOrDefault(c => c.Name != valueCol && c.DataType is "VARCHAR2" or "NVARCHAR2")?.Name ?? valueCol;
        string Camel(string col)
        {
            var parts = col.ToLowerInvariant().Split('_', StringSplitOptions.RemoveEmptyEntries);
            return parts[0] + string.Concat(parts.Skip(1).Select(w => char.ToUpperInvariant(w[0]) + w[1..]));
        }
        var filterJson = JsonSerializer.Serialize(paramCols.Select(c => new { col = c, op = "=", param = Camel(c) }));
        await _sql.ExecuteAsync("""
            INSERT INTO UI_LOOKUP (LKP_ID, LKP_SOURCE, LKP_VALUE_COL, LKP_LABEL_COL, LKP_FILTER, LKP_ORDER_COL, LKP_CACHE, LKP_MAX_ROWS, LKP_CR_UID)
            VALUES (:id, :src, :val, :lbl, :flt, :lbl, 'NONE', 500, :p_uid)
            """, new { id = newId, src = table, val = valueCol, lbl = label, flt = filterJson, p_uid = uid }, ct);
        return newId;
    }
}
