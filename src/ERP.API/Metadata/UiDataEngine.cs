using System.Globalization;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ERP.API.Metadata;

/// <summary>The signed-in user's context, from the JWT — what {"ctx":…} metadata refers to.</summary>
public sealed record UiRequestCtx(string? UserId, string? CompCode, string? GroupId, string? ClientId)
{
    public object? Get(string name) => name switch
    {
        "compCode" => CompCode,
        "userId" => UserId,
        "groupId" => GroupId,
        "clientId" => ClientId,
        _ => null,
    };
}

/// <summary>HTTP status + body, so the controller stays a thin mapping.</summary>
public sealed record UiDataResult(int Status, object? Body)
{
    public static UiDataResult Ok(object? body) => new(200, body);
    public static UiDataResult NotFound(string msg) => new(404, msg);
    public static UiDataResult Bad(UiFieldError e) => new(400, new { field = e.Field, message = e.Message });
}

/// <summary>
/// The generic data API behind every metadata screen: list/page, get, create, update,
/// delete and lookups, for any table a published definition names — no entity class, no
/// controller per screen. Response shapes match /api/master (camelCase field ids, Y/N flags as
/// booleans, dates as yyyy-MM-dd, {field, message} errors), so the existing list/form UI and
/// custom panels work against it unchanged.
///
/// Safety: every identifier in the SQL comes from a published definition, which UiCompiler
/// checked against the data dictionary, and is re-checked against <see cref="IdentRx"/> when
/// the plan is built; every value is a bind parameter. Speed: the SQL for a screen is built
/// once per published version (cached against the resolved definition) and a list page is a
/// single round trip — the exact total comes from COUNT(*) OVER () in the same query.
/// </summary>
public sealed partial class UiDataEngine
{
    private readonly ERPDbContext _db;
    private readonly ISqlQuery _sql;
    private readonly IMemoryCache _cache;
    private readonly IReadOnlyDictionary<string, IScreenHook> _hooks;

    // Tables up to this size get an exact total with their page; bigger ones use hasMore.
    private const long CountTotalUpTo = 50_000;
    // Cached lookups (STATIC / COMPANY) are loaded whole; searched ones (NONE) use LKP_MAX_ROWS.
    private const int CachedLookupRows = 5_000;
    private static readonly TimeSpan LookupTtl = TimeSpan.FromMinutes(5);

    private static readonly ConditionalWeakTable<UiScreenDef, UiSqlPlan> Plans = new();

    public UiDataEngine(ERPDbContext db, ISqlQuery sql, IMemoryCache cache, IEnumerable<IScreenHook> hooks)
    {
        _db = db;
        _sql = sql;
        _cache = cache;
        _hooks = hooks.ToDictionary(h => h.Name, StringComparer.Ordinal);
    }

    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex IdentRx();

    // ── Read ────────────────────────────────────────────────────────────────

    public async Task<UiDataResult> PageAsync(UiScreenDef def, UiRequestCtx ctx, string? search, int offset, int limit, CancellationToken ct)
    {
        var plan = Plan(def);
        offset = Math.Max(0, offset);
        limit = limit is <= 0 or > 500 ? def.PageSize : limit;

        var (where, p) = BaseWhere(plan.Main, ctx);
        var term = (search ?? "").Trim();
        if (term.Length > 0 && plan.SearchCols.Count > 0)
        {
            where.Add("(" + string.Join(" OR ", plan.SearchCols.Select(c => $"UPPER({c}) LIKE :q")) + ")");
            p.Add("q", "%" + term.ToUpperInvariant() + "%");
        }
        var count = plan.CountTotal ? ", COUNT(*) OVER () AS UI_TOTAL_ROWS" : "";
        var sql = $"SELECT {plan.ListCols}{count} FROM {plan.Table}{Where(where)} ORDER BY {plan.OrderBy} OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY";
        p.Add("off", offset);
        p.Add("lim", plan.CountTotal ? limit : limit + 1);   // one extra row answers "is there more?"

        var raw = await QueryRows(sql, p, ct);
        int? total = plan.CountTotal ? (raw.Count > 0 ? Convert.ToInt32(raw[0]["UI_TOTAL_ROWS"]) : offset == 0 ? 0 : null) : null;
        var hasMore = plan.CountTotal ? total is { } t && offset + raw.Count < t : raw.Count > limit;
        var rows = raw.Take(limit).Select(r => ToClientRow(plan, plan.ListFields, r)).ToList();
        return UiDataResult.Ok(new { rows, total, hasMore });
    }

    public async Task<UiDataResult> GetAsync(UiScreenDef def, UiRequestCtx ctx, string id, CancellationToken ct)
    {
        var plan = Plan(def);
        if (!TryKeys(plan, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var (where, p) = BaseWhere(plan.Main, ctx);
        AddKeyWhere(plan, keys, where, p);
        var raw = await QueryRows($"SELECT {plan.SelectCols} FROM {plan.Table}{Where(where)}", p, ct);
        if (raw.Count == 0) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");

        var row = ToClientRow(plan, plan.Fields, raw[0]);
        if (Hook(def) is { } hook) await hook.OnLoadAsync(new UiHookContext(def, _sql, ctx.UserId, ctx.CompCode, IsNew: false), row);
        return UiDataResult.Ok(row);
    }

    // ── Write ───────────────────────────────────────────────────────────────

    public async Task<UiDataResult> CreateAsync(UiScreenDef def, UiRequestCtx ctx, Dictionary<string, JsonElement> body, CancellationToken ct)
    {
        var plan = Plan(def);
        if (plan.Main.ReadOnly) return new UiDataResult(405, $"{def.Title.En} is read-only.");
        var hook = Hook(def);
        var hctx = new UiHookContext(def, _sql, ctx.UserId, ctx.CompCode, IsNew: true);
        if (hook is not null && await hook.ValidateAsync(hctx, body) is { } hookErr) return UiDataResult.Bad(hookErr);

        var (values, convErr) = ReadBody(plan, body, ctx, isNew: true);
        if (convErr is not null) return UiDataResult.Bad(convErr);

        var generated = plan.Main.KeyGen != "NONE" ? plan.KeyFields[0] : null;
        if (Validate(plan, values, ctx, isNew: true, generated) is { } valErr) return UiDataResult.Bad(valErr);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        if (generated is not null)
            values[generated.Id] = plan.Main.KeyGen switch
            {
                "MAX+1" => await _sql.ExecuteScalarAsync<decimal>($"SELECT NVL(MAX({generated.Column}), 0) + 1 FROM {plan.Table}", ct: ct),
                var g when g.StartsWith("SEQ:", StringComparison.Ordinal) => await _sql.ExecuteScalarAsync<decimal>($"SELECT {Ident(g[4..])}.NEXTVAL FROM DUAL", ct: ct),
                _ => values[generated.Id],   // DOCNO: the document engine (Phase 3)
            };
        else
        {
            // Null-checked COUNT rather than EXISTS/AnyAsync (Oracle has no bare boolean).
            var (kw, kp) = (new List<string>(), new DynamicParameters());
            AddKeyWhere(plan, plan.KeyFields.Select(f => values[f.Id]).ToList(), kw, kp);
            if (await _sql.ExecuteScalarAsync<decimal>($"SELECT COUNT(*) FROM {plan.Table}{Where(kw)}", kp, ct) > 0)
                return new UiDataResult(409, $"A record with key '{RowId(plan, values)}' already exists.");
        }

        var cols = new List<string>();
        var vals = new List<string>();
        var p = new DynamicParameters();
        var i = 0;
        foreach (var f in plan.Fields)
        {
            // Omit nulls so a column's DB default (e.g. a freeze flag's 'N') applies.
            if (values[f.Id] is null || f.Column == plan.Main.CompanyColumn) continue;
            cols.Add(f.Column!); vals.Add($":v{i}"); p.Add($"v{i++}", values[f.Id]);
        }
        if (plan.Main.CompanyColumn is { } cc) { cols.Add(cc); vals.Add(":ctx_comp"); p.Add("ctx_comp", ctx.CompCode); }
        if (plan.Main.Audit.CreatedBy is { } cb && !cols.Contains(cb)) { cols.Add(cb); vals.Add(":p_uid"); p.Add("p_uid", Uid(ctx)); }
        if (plan.Main.Audit.CreatedAt is { } ca && !cols.Contains(ca)) { cols.Add(ca); vals.Add("SYSDATE"); }

        try
        {
            await _sql.ExecuteAsync($"INSERT INTO {plan.Table} ({string.Join(", ", cols)}) VALUES ({string.Join(", ", vals)})", p, ct);
            var saved = ToClientValues(plan, values);
            if (plan.Main.CompanyColumn is { } comp && plan.ByColumn.TryGetValue(comp, out var compField)) saved[compField.Id] = ctx.CompCode;
            if (hook is not null && await hook.AfterSaveAsync(hctx, saved) is { } afterErr) return UiDataResult.Bad(afterErr);
            await tx.CommitAsync(ct);
            return UiDataResult.Ok(saved);
        }
        catch (Exception ex) when (OracleError(plan, ex) is { } err) { return UiDataResult.Bad(err); }
    }

    public async Task<UiDataResult> UpdateAsync(UiScreenDef def, UiRequestCtx ctx, string id, Dictionary<string, JsonElement> body, CancellationToken ct)
    {
        var plan = Plan(def);
        if (plan.Main.ReadOnly) return new UiDataResult(405, $"{def.Title.En} is read-only.");
        if (!TryKeys(plan, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var hook = Hook(def);
        var hctx = new UiHookContext(def, _sql, ctx.UserId, ctx.CompCode, IsNew: false);
        if (hook is not null && await hook.ValidateAsync(hctx, body) is { } hookErr) return UiDataResult.Bad(hookErr);

        var (values, convErr) = ReadBody(plan, body, ctx, isNew: false);
        if (convErr is not null) return UiDataResult.Bad(convErr);
        if (Validate(plan, values, ctx, isNew: false, generated: null) is { } valErr) return UiDataResult.Bad(valErr);

        var sets = new List<string>();
        var p = new DynamicParameters();
        var i = 0;
        foreach (var f in plan.Fields)
        {
            // Only what the client sent, and only what may change after create.
            if (!values.ContainsKey(f.Id) || plan.KeyFields.Contains(f) || f.ReadOnly is "Y" or "NEW_ONLY" || f.Column == plan.Main.CompanyColumn) continue;
            sets.Add($"{f.Column} = :v{i}"); p.Add($"v{i++}", values[f.Id]);
        }
        if (plan.Main.Audit.UpdatedBy is { } ub) { sets.Add($"{ub} = :p_uid"); p.Add("p_uid", Uid(ctx)); }
        if (plan.Main.Audit.UpdatedAt is { } ua) sets.Add($"{ua} = SYSDATE");
        if (sets.Count == 0) return await GetAsync(def, ctx, id, ct);

        var (where, wp) = BaseWhere(plan.Main, ctx);
        p.AddDynamicParams(wp);
        AddKeyWhere(plan, keys, where, p);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var n = await _sql.ExecuteAsync($"UPDATE {plan.Table} SET {string.Join(", ", sets)}{Where(where)}", p, ct);
            if (n == 0) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
            var saved = ToClientValues(plan, values);
            for (var k = 0; k < plan.KeyFields.Count; k++) saved[plan.KeyFields[k].Id] = keys[k];
            if (hook is not null && await hook.AfterSaveAsync(hctx, saved) is { } afterErr) return UiDataResult.Bad(afterErr);
            await tx.CommitAsync(ct);
            return UiDataResult.Ok(saved);
        }
        catch (Exception ex) when (OracleError(plan, ex) is { } err) { return UiDataResult.Bad(err); }
    }

    /// <summary>Physical delete, like MasterController. Referenced rows are refused by Oracle (ORA-02292).</summary>
    public async Task<UiDataResult> DeleteAsync(UiScreenDef def, UiRequestCtx ctx, string id, CancellationToken ct)
    {
        var plan = Plan(def);
        if (plan.Main.ReadOnly) return new UiDataResult(405, $"{def.Title.En} is read-only.");
        if (!TryKeys(plan, id, out var keys)) return UiDataResult.NotFound($"No {def.Title.En} '{id}'.");
        var (where, p) = BaseWhere(plan.Main, ctx);
        AddKeyWhere(plan, keys, where, p);
        try
        {
            var n = await _sql.ExecuteAsync($"DELETE FROM {plan.Table}{Where(where)}", p, ct);
            return n == 0 ? UiDataResult.NotFound($"No {def.Title.En} '{id}'.") : new UiDataResult(204, null);
        }
        catch (Exception ex) when (OracleError(plan, ex) is { } err) { return UiDataResult.Bad(err); }
    }

    // ── Lookups ─────────────────────────────────────────────────────────────

    /// <param name="args">Query-string values; the lookup's params are read from here by name.</param>
    public async Task<UiDataResult> LookupAsync(UiScreenDef def, string etag, UiRequestCtx ctx, string source, string fieldId,
        string? q, IReadOnlyDictionary<string, string?> args, CancellationToken ct)
    {
        var field = def.Fields.FirstOrDefault(f => f.Source == source && f.Id == fieldId && f.Lookup is not null);
        var lkp = field is null ? null : def.Lookups.FirstOrDefault(l => l.Id == field.Lookup);
        if (lkp is null) return UiDataResult.NotFound($"'{fieldId}' has no lookup.");

        var cached = lkp.Cache != "NONE";
        var term = cached ? "" : (q ?? "").Trim();   // cached lists are loaded whole and filtered in the browser
        var key = cached ? ("ui-lookup", etag, lkp.Id, lkp.Cache == "COMPANY" ? ctx.CompCode : null) : default;
        if (cached && _cache.TryGetValue(key, out List<UiOption>? hit)) return UiDataResult.Ok(hit);

        var where = new List<string>();
        var p = new DynamicParameters();
        var i = 0;
        foreach (var f in lkp.Filter)
        {
            var col = Ident(f.Column);
            if (f.Op is "IS NULL" or "IS NOT NULL") { where.Add($"{col} {f.Op}"); continue; }
            var name = $"f{i++}";
            where.Add($"{col} {f.Op} :{name}");
            p.Add(name, f.Value ?? (f.Ctx is not null ? ctx.Get(f.Ctx) : args.GetValueOrDefault(f.Param!)));
        }
        if (lkp.CompanyColumn is { } cc) { where.Add($"{Ident(cc)} = :ctx_comp"); p.Add("ctx_comp", ctx.CompCode); }
        var (v, l) = (Ident(lkp.ValueColumn), Ident(lkp.LabelColumn));
        if (term.Length > 0)
        {
            where.Add($"(UPPER({v}) LIKE :q OR UPPER({l}) LIKE :q)");
            p.Add("q", "%" + term.ToUpperInvariant() + "%");
        }
        var extras = lkp.ExtraColumns.Select(Ident).ToList();
        var select = string.Join(", ", new[] { v, l }.Concat(extras));
        p.Add("lim", cached ? CachedLookupRows : lkp.MaxRows);
        var sql = $"SELECT {select} FROM {Ident(lkp.Source)}{Where(where)} ORDER BY {Ident(lkp.OrderColumn ?? lkp.LabelColumn)} FETCH FIRST :lim ROWS ONLY";

        var options = (await QueryRows(sql, p, ct)).Select(r => new UiOption(
            Text(r[lkp.ValueColumn]), Text(r[lkp.LabelColumn]),
            extras.Count == 0 ? null : extras.Select(e => Text(r[e])).ToList())).ToList();
        if (cached) _cache.Set(key, options, LookupTtl);
        return UiDataResult.Ok(options);
    }

    public sealed record UiOption(string Value, string Label, IReadOnlyList<string>? Extras);

    // ── Body → DB values, validation ────────────────────────────────────────

    /// <summary>
    /// Converts the fields the client sent into DB values, then fills defaults and mirrors.
    /// On update only sent fields are kept, so other API callers can send a partial row.
    /// </summary>
    private (Dictionary<string, object?> Values, UiFieldError? Error) ReadBody(UiSqlPlan plan, Dictionary<string, JsonElement> body,
        UiRequestCtx ctx, bool isNew)
    {
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var f in plan.Fields)
        {
            if (!body.TryGetValue(f.Id, out var je) || je.ValueKind == JsonValueKind.Undefined)
            {
                // A toggle the caller didn't send is off — the same as the form's unticked box.
                if (isNew) values[f.Id] = f.FlagValues is { Count: 2 } fv && f.Default is null ? fv[1] : null;
                continue;
            }
            if (f.ReadOnly == "Y" && !plan.KeyFields.Contains(f)) { if (isNew) values[f.Id] = null; continue; }
            var (v, err) = ToDb(f, plan.Main.Columns[f.Column!], je);
            if (err is not null) return (values, err);
            values[f.Id] = v;
        }

        // Readonly-by-rule fields keep whatever the row already has: drop what was sent.
        foreach (var f in plan.Fields.Where(f => f.ReadOnlyRule is not null && values.ContainsKey(f.Id)))
            if (UiLogic.Truthy(UiLogic.Eval(f.ReadOnlyRule!.Value, Vars(plan, values, ctx)))) values[f.Id] = null;

        // Defaults (create only) and mirrors — the same as the browser seeds them, so a
        // client that skips the form (API, import) still writes legal rows.
        foreach (var f in plan.Fields)
        {
            if (!values.TryGetValue(f.Id, out var cur) || cur is not (null or "")) continue;
            if (f.MirrorFrom is not null && values.TryGetValue(f.MirrorFrom, out var src) && src is not (null or ""))
                values[f.Id] = Fit(f, plan, src);
            else if (isNew && f.Default is { } d)
                values[f.Id] = DefaultValue(f, plan, d, ctx, values);
        }
        return (values, null);
    }

    private UiFieldError? Validate(UiSqlPlan plan, Dictionary<string, object?> values, UiRequestCtx ctx, bool isNew, UiFieldDef? generated)
    {
        var vars = Vars(plan, values, ctx);
        foreach (var f in plan.Fields)
        {
            if (!values.TryGetValue(f.Id, out var v)) continue;
            // Same as the form: a field its visible rule hides can't be filled in, so it isn't required.
            if (f.VisibleRule is { } vis && !UiLogic.Truthy(UiLogic.Eval(vis, vars))) continue;
            var label = f.Label.En ?? f.Id;
            var required = f.Required || plan.KeyFields.Contains(f) && f != generated
                           || (f.RequiredRule is { } rr && UiLogic.Truthy(UiLogic.Eval(rr, vars)));
            if (required && f != generated && v is null or "" && (isNew || values.ContainsKey(f.Id)))
                return new UiFieldError(f.Id, $"{label} is required.");
            if (v is string s)
            {
                if (f.MaxLength is { } max && s.Length > max) return new UiFieldError(f.Id, $"{label}: maximum {max} characters.");
                if (f.Pattern is { } pat && !Regex.IsMatch(s, pat)) return new UiFieldError(f.Id, $"{label} has an invalid format.");
            }
            if (v is decimal n)
            {
                if (f.Min is { } min && n < min) return new UiFieldError(f.Id, $"{label} must be at least {min}.");
                if (f.Max is { } mx && n > mx) return new UiFieldError(f.Id, $"{label} must be at most {mx}.");
            }
        }
        return null;
    }

    private static (object? Value, UiFieldError? Error) ToDb(UiFieldDef f, UiColumnInfo col, JsonElement v)
    {
        var label = f.Label.En ?? f.Id;
        if (v.ValueKind == JsonValueKind.Null) return (null, null);
        if (f.FlagValues is { Count: 2 } flags)
            return v.ValueKind switch
            {
                JsonValueKind.True => (flags[0], null),
                JsonValueKind.False => (flags[1], null),
                JsonValueKind.String when flags.Contains(v.GetString()!) => (v.GetString(), null),
                _ => (null, new UiFieldError(f.Id, $"{label} must be on or off.")),
            };
        switch (col.Kind)
        {
            case "number":
                if (v.ValueKind == JsonValueKind.Number) return (v.GetDecimal(), null);
                var ns = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : v.GetRawText();
                if (ns.Length == 0) return (null, null);
                return decimal.TryParse(ns, NumberStyles.Number, CultureInfo.InvariantCulture, out var d)
                    ? (d, null) : (null, new UiFieldError(f.Id, $"{label} must be a number."));
            case "date":
                var ds = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
                if (ds.Length == 0) return (null, null);
                return DateTime.TryParseExact(ds, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt)
                       || DateTime.TryParse(ds, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out dt)
                    ? (dt, null) : (null, new UiFieldError(f.Id, $"{label} must be a date (yyyy-mm-dd)."));
            default:
                var s = v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim()
                    : v.ValueKind is JsonValueKind.True or JsonValueKind.False or JsonValueKind.Number ? v.GetRawText() : null;
                if (string.IsNullOrEmpty(s)) return (null, null);
                return (f.Upper ? s.ToUpperInvariant() : s, null);
        }
    }

    /// <summary>A value copied from another field, converted to this field's column type.</summary>
    private static object? Fit(UiFieldDef f, UiSqlPlan plan, object? src)
    {
        var kind = plan.Main.Columns[f.Column!].Kind;
        if (kind == "string") return src is string s ? (f.Upper ? s.ToUpperInvariant() : s) : Convert.ToString(src, CultureInfo.InvariantCulture);
        return src;
    }

    private static object? DefaultValue(UiFieldDef f, UiSqlPlan plan, JsonElement d, UiRequestCtx ctx, Dictionary<string, object?> values)
    {
        var p = d.EnumerateObject().First();
        return p.Name switch
        {
            "const" => ToDb(f, plan.Main.Columns[f.Column!], p.Value).Value,
            "ctx" => Fit(f, plan, ctx.Get(p.Value.GetString()!)),
            "field" => values.GetValueOrDefault(p.Value.GetString()!),
            "today" => DateTime.Today,
            _ => null,
        };
    }

    /// <summary>Rule variables, in the same shape the browser sees them (toggles as booleans).</summary>
    private static Func<string, object?> Vars(UiSqlPlan plan, Dictionary<string, object?> values, UiRequestCtx ctx) => name =>
    {
        if (name.StartsWith("$ctx.", StringComparison.Ordinal)) return ctx.Get(name[5..]);
        if (!values.TryGetValue(name, out var v) || !plan.ById.TryGetValue(name, out var f)) return null;
        return FromDb(f, plan.Main.Columns[f.Column!], v);
    };

    // ── DB → client ─────────────────────────────────────────────────────────

    private static Dictionary<string, object?> ToClientRow(UiSqlPlan plan, IEnumerable<UiFieldDef> fields, IDictionary<string, object?> raw)
    {
        var row = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var f in fields)
            row[f.Id] = FromDb(f, plan.Main.Columns[f.Column!], raw.TryGetValue(f.Column!, out var v) ? v : null);
        return row;
    }

    private static Dictionary<string, object?> ToClientValues(UiSqlPlan plan, Dictionary<string, object?> values) =>
        values.Where(kv => plan.ById.ContainsKey(kv.Key))
              .ToDictionary(kv => kv.Key, kv => FromDb(plan.ById[kv.Key], plan.Main.Columns[plan.ById[kv.Key].Column!], kv.Value), StringComparer.Ordinal);

    private static object? FromDb(UiFieldDef f, UiColumnInfo col, object? v)
    {
        if (v is DBNull) v = null;
        if (f.FlagValues is { Count: 2 } flags) return v is not null && string.Equals(v.ToString()?.Trim(), flags[0], StringComparison.Ordinal);
        return v switch
        {
            null => null,
            DateTime dt => f.Widget == "datetime" ? dt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture) : dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            string s when col.DataType is "CHAR" or "NCHAR" => s.TrimEnd(),
            _ => v,
        };
    }

    // ── SQL plan ────────────────────────────────────────────────────────────

    private sealed class UiSqlPlan
    {
        public required UiSourceDef Main { get; init; }
        public required string Table { get; init; }
        /// <summary>Main-source fields backed by a column.</summary>
        public required IReadOnlyList<UiFieldDef> Fields { get; init; }
        public required IReadOnlyDictionary<string, UiFieldDef> ById { get; init; }
        public required IReadOnlyDictionary<string, UiFieldDef> ByColumn { get; init; }
        public required IReadOnlyList<UiFieldDef> KeyFields { get; init; }
        public required IReadOnlyList<UiFieldDef> ListFields { get; init; }
        public required string SelectCols { get; init; }
        public required string ListCols { get; init; }
        public required string OrderBy { get; init; }
        public required IReadOnlyList<string> SearchCols { get; init; }
        public bool CountTotal { get; init; }
    }

    private static UiSqlPlan Plan(UiScreenDef def) => Plans.GetValue(def, BuildPlan);

    private static UiSqlPlan BuildPlan(UiScreenDef def)
    {
        var main = def.Sources.Single(s => s.Role == "MAIN");
        var fields = def.Fields.Where(f => f.Source == main.Id && f.Column is not null).ToList();
        foreach (var c in fields.Select(f => f.Column!).Append(main.Table)) Ident(c);
        var byColumn = fields.GroupBy(f => f.Column!).ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
        var keyFields = main.KeyColumns.Select(k => byColumn[k]).ToList();

        // The list needs its columns plus what addresses and labels a row (and compCode,
        // which MasterPage uses to scope company masters to the active company).
        var list = fields.Where(f => f.InList || keyFields.Contains(f) || f.Id == def.DisplayField || f.Id == "compCode")
                         .OrderBy(f => f.ListSeq ?? int.MaxValue).ToList();
        var display = fields.FirstOrDefault(f => f.Id == def.DisplayField);
        var order = main.OrderBy.Count > 0
            ? main.OrderBy.Select(o => $"{fields.First(f => f.Id == o.Field).Column}{(o.Desc ? " DESC" : "")}")
            : display is not null && main.Columns[display.Column!].Kind == "string" ? [$"UPPER({display.Column})"] : [];
        var orderBy = string.Join(", ", order.Concat(keyFields.Select(k => k.Column!)).Distinct());

        var searchable = fields.Where(f => f.Searchable).ToList();
        if (searchable.Count == 0) searchable = list.Where(f => main.Columns[f.Column!].Kind == "string").ToList();

        return new UiSqlPlan
        {
            Main = main, Table = main.Table, Fields = fields, ById = fields.ToDictionary(f => f.Id, StringComparer.Ordinal),
            ByColumn = byColumn, KeyFields = keyFields, ListFields = list,
            SelectCols = string.Join(", ", fields.Select(f => f.Column).Distinct()),
            ListCols = string.Join(", ", list.Select(f => f.Column).Distinct()),
            OrderBy = orderBy, SearchCols = searchable.Select(f => f.Column!).Distinct().ToList(),
            CountTotal = (main.RowEstimate ?? 0) <= CountTotalUpTo,
        };
    }

    private static (List<string> Where, DynamicParameters P) BaseWhere(UiSourceDef src, UiRequestCtx ctx)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        var i = 0;
        foreach (var f in src.Filter)
        {
            var col = Ident(f.Column);
            if (f.Op is "IS NULL" or "IS NOT NULL") { where.Add($"{col} {f.Op}"); continue; }
            var name = $"s{i++}";
            where.Add($"{col} {f.Op} :{name}");
            p.Add(name, f.Value ?? ctx.Get(f.Ctx!));
        }
        if (src.CompanyColumn is { } cc) { where.Add($"{Ident(cc)} = :ctx_comp"); p.Add("ctx_comp", ctx.CompCode); }
        return (where, p);
    }

    private static void AddKeyWhere(UiSqlPlan plan, IReadOnlyList<object?> keys, List<string> where, DynamicParameters p)
    {
        for (var i = 0; i < plan.KeyFields.Count; i++)
        {
            where.Add($"{plan.KeyFields[i].Column} = :k{i}");
            p.Add($"k{i}", keys[i]);
        }
    }

    /// <summary>Splits a row id ("001~D01" for a composite key) into typed key values.</summary>
    private static bool TryKeys(UiSqlPlan plan, string id, out List<object?> keys)
    {
        keys = [];
        var parts = id.Split('~');
        if (parts.Length != plan.KeyFields.Count) return false;
        for (var i = 0; i < parts.Length; i++)
        {
            var kind = plan.Main.Columns[plan.KeyFields[i].Column!].Kind;
            if (kind == "number")
            {
                if (!decimal.TryParse(parts[i], NumberStyles.Number, CultureInfo.InvariantCulture, out var d)) return false;
                keys.Add(d);
            }
            else keys.Add(parts[i]);
        }
        return true;
    }

    private static string RowId(UiSqlPlan plan, Dictionary<string, object?> values) =>
        string.Join("~", plan.KeyFields.Select(f => Convert.ToString(values.GetValueOrDefault(f.Id), CultureInfo.InvariantCulture)));

    private static string Ident(string name) =>
        IdentRx().IsMatch(name) ? name : throw new InvalidOperationException($"'{name}' is not a valid Oracle identifier.");

    private static string Where(List<string> where) => where.Count == 0 ? "" : " WHERE " + string.Join(" AND ", where);

    private static string Text(object? v) => v switch
    {
        null or DBNull => "",
        decimal d => d.ToString(CultureInfo.InvariantCulture),
        DateTime dt => dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        _ => v.ToString()!.TrimEnd(),
    };

    private static string Uid(UiRequestCtx ctx) => string.IsNullOrWhiteSpace(ctx.UserId) ? "SYSTEM" : ctx.UserId.Length <= 10 ? ctx.UserId : ctx.UserId[..10];

    private IScreenHook? Hook(UiScreenDef def) => def.Hook is null ? null : _hooks.GetValueOrDefault(def.Hook);

    private async Task<List<IDictionary<string, object?>>> QueryRows(string sql, DynamicParameters p, CancellationToken ct) =>
        (await _sql.QueryAsync<dynamic>(sql, p, ct)).Select(r => (IDictionary<string, object?>)r).ToList();

    // ── Oracle errors → a message under the right field (same rules as MasterController) ─

    private static UiFieldError? OracleError(UiSqlPlan plan, Exception ex)
    {
        if (ex.GetType().FullName != "Oracle.ManagedDataAccess.Client.OracleException") return null;
        var msg = ex.Message;
        const string Qualified = "\"[^\"]+\"\\.\"[^\"]+\"\\.\"([^\"]+)\"";
        (string? Field, string Label) Describe(string column) =>
            plan.ByColumn.TryGetValue(column, out var f) ? (f.Id, f.Label.En ?? f.Id) : (null, column);

        var tooLong = Regex.Match(msg, $"ORA-12899.*?{Qualified}.*?actual: (\\d+), maximum: (\\d+)");
        if (tooLong.Success)
        {
            var (field, label) = Describe(tooLong.Groups[1].Value);
            return new UiFieldError(field, $"{label} is too long — {tooLong.Groups[2].Value} characters given, maximum {tooLong.Groups[3].Value}.");
        }
        var notNull = Regex.Match(msg, $"ORA-01400.*?{Qualified}");
        if (notNull.Success)
        {
            var (field, label) = Describe(notNull.Groups[1].Value);
            return new UiFieldError(field, $"{label} is required.");
        }
        var cons = Regex.Match(msg, @"ORA-0(?:0001|229[12]):[^(]*\(([^)]*)\)");
        var name = cons.Success ? $" (constraint {cons.Groups[1].Value})" : "";
        if (msg.Contains("ORA-00001")) return new UiFieldError(null, $"That record already exists{name}.");
        if (msg.Contains("ORA-02291")) return new UiFieldError(null, $"A referenced record does not exist{name}.");
        if (msg.Contains("ORA-02292")) return new UiFieldError(null, $"This record is still referenced elsewhere{name}.");
        // Anything else raised by a legacy trigger (RAISE_APPLICATION_ERROR) is meant for the user.
        var app = Regex.Match(msg, @"ORA-20\d{3}: (.+?)(?:\r?\nORA-|$)", RegexOptions.Singleline);
        return app.Success ? new UiFieldError(null, app.Groups[1].Value.Trim()) : null;
    }
}
