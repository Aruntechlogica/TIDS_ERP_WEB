using System.Collections.Concurrent;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ERP.API.Metadata;

/// <summary>
/// The rules that make a lookup (UI_LOOKUP) and the fields that depend on it (UI_FIELD.FLD_LOOKUP_DEPS)
/// safe and predictable, shared by the compiler (checks at Publish), the engine (cache keys, the
/// save-time check) and the tests. Pure: no database, no request state.
///
/// Where things live: a lookup says WHAT rows it lists and which params can narrow them
/// ({"col":"CIT_COU_CODE","op":"=","param":"citCouCode"}); each field that uses it says WHERE those
/// params come from on its screen ([{"param":"citCouCode","field":"custCouCode"}]). So one City list
/// serves the invoice address, the delivery address, the supplier and the document headers.
/// </summary>
public static partial class UiLookupRules
{
    /// <summary>Query-string names the lookup endpoint uses itself — a lookup param may not take one.</summary>
    public static readonly IReadOnlySet<string> ReservedParams = new HashSet<string>(StringComparer.Ordinal)
    {
        "q", "src", "menu", "pull", "value",
    };

    /// <summary>How an option reads: "DXB - DUBAI" (CODE_NAME, the default), "DUBAI", "DUBAI (DXB)", "DXB".</summary>
    public static readonly IReadOnlySet<string> DisplayModes = new HashSet<string>(StringComparer.Ordinal)
    {
        "CODE_NAME", "NAME", "NAME_CODE", "CODE",
    };

    public sealed record Dep(string Param, string Field);

    /// <summary>FLD_LOOKUP_DEPS as a list; entries that aren't {param, field} strings are skipped (the compiler reports them).</summary>
    public static IReadOnlyList<Dep> Deps(JsonElement? deps)
    {
        if (deps is not { ValueKind: JsonValueKind.Array } arr) return [];
        var list = new List<Dep>();
        foreach (var d in arr.EnumerateArray())
            if (d.ValueKind == JsonValueKind.Object
                && d.TryGetProperty("param", out var p) && p.ValueKind == JsonValueKind.String
                && d.TryGetProperty("field", out var f) && f.ValueKind == JsonValueKind.String)
                list.Add(new Dep(p.GetString()!, f.GetString()!));
        return list;
    }

    /// <summary>Each param of a lookup filter → the column it narrows.</summary>
    public static IReadOnlyDictionary<string, string> ParamColumns(IEnumerable<UiFilterDef> filter) =>
        filter.Where(f => f.Param is not null).GroupBy(f => f.Param!).ToDictionary(g => g.Key, g => g.First().Column, StringComparer.Ordinal);

    /// <summary>Problems in a lookup's own filter that concern params (checked once per lookup at Publish).</summary>
    public static IEnumerable<string> FilterProblems(IEnumerable<UiFilterDef> filter)
    {
        foreach (var f in filter.Where(f => f.Param is not null))
        {
            if (ReservedParams.Contains(f.Param!))
                yield return $"param '{f.Param}' is a reserved name ({string.Join(", ", ReservedParams)}) — rename it";
            // A LIKE on a value the browser sends would let anyone list everything with '%'.
            if (f.Op == "LIKE")
                yield return $"{f.Column} LIKE can't take a param — use '=' (or a constant LIKE value)";
        }
    }

    /// <summary>
    /// Problems with one field's FLD_LOOKUP_DEPS against its lookup: every dep names a real param and a
    /// real field, no param is fed twice, and — the one that bites silently — every param of the lookup
    /// IS fed, because an unfed param binds NULL and the list is always empty.
    /// </summary>
    /// <param name="paramColumns">The lookup's params → the column each narrows (see <see cref="ParamColumns"/>).</param>
    /// <param name="fieldExists">Whether a dep's field exists: an own field, or "$parent.&lt;field&gt;" on a line.</param>
    public static IEnumerable<string> DepProblems(string fieldId, IReadOnlyList<Dep> deps, IReadOnlyDictionary<string, string> paramColumns,
        Func<string, bool> fieldExists)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var d in deps)
        {
            if (!paramColumns.ContainsKey(d.Param)) yield return $"lookup has no param '{d.Param}'";
            else if (!seen.Add(d.Param)) yield return $"param '{d.Param}' is fed twice";
            if (d.Field == fieldId) yield return "a field can't depend on itself";
            else if (!fieldExists(d.Field)) yield return $"lookup dep field '{d.Field}' does not exist";
        }
        foreach (var (param, column) in paramColumns.Where(p => deps.All(d => d.Param != p.Key)))
            yield return $"the list needs param '{param}' ({column}) — choose the field it depends on, or it will always be empty";
    }

    /// <summary>
    /// Dependency cycles among the fields of one source (Country → City → Country can never be filled
    /// in). <paramref name="parents"/>: field → the fields it depends on. Each cycle is reported once,
    /// as the fields in order.
    /// </summary>
    public static IReadOnlyList<IReadOnlyList<string>> Cycles(IReadOnlyDictionary<string, IReadOnlyList<string>> parents)
    {
        var cycles = new List<IReadOnlyList<string>>();
        var state = new Dictionary<string, int>(StringComparer.Ordinal);   // 1 = on the path, 2 = done
        var path = new List<string>();
        void Visit(string node)
        {
            state[node] = 1;
            path.Add(node);
            foreach (var p in parents.GetValueOrDefault(node) ?? [])
            {
                var s = state.GetValueOrDefault(p);
                if (s == 1) cycles.Add(path.Skip(path.IndexOf(p)).ToList());
                else if (s == 0) Visit(p);
            }
            path.RemoveAt(path.Count - 1);
            state[node] = 2;
        }
        foreach (var node in parents.Keys.Order(StringComparer.Ordinal))
            if (state.GetValueOrDefault(node) == 0) Visit(node);
        return cycles;
    }

    /// <summary>
    /// Why a value of column <paramref name="from"/> can't safely be compared with / stored in column
    /// <paramref name="to"/>, or null. Text vs number vs date mismatches make Oracle convert implicitly
    /// (ORA-01722 on the first non-numeric code); a longer code than the target holds can't be saved.
    /// </summary>
    public static string? Mismatch(UiColumnInfo from, UiColumnInfo to, string fromName, string toName, bool checkLength)
    {
        if (from.Kind != to.Kind && from.Kind is "string" or "number" or "date" && to.Kind is "string" or "number" or "date")
            return $"{fromName} is {from.DataType} but {toName} is {to.DataType}";
        if (checkLength && from.Kind == "string" && to.Kind == "string" && from.Length is { } fl && to.Length is { } tl && fl > tl)
            return $"{fromName} holds up to {fl} characters but {toName} only {tl}";
        return null;
    }

    // ── Cache keys ──────────────────────────────────────────────────────────────

    /// <summary>
    /// Key of one cached lookup list. The lookup DEFINITION itself is part of the key (a record: equal
    /// definitions share a list, a republished one gets a new list), plus the company for COMPANY
    /// lookups, every per-request filter value (ctx / menu / param — so a user-filtered list can only
    /// ever be served for the same user value), and the source table's data generation on this node
    /// (a row saved through the engine shows at once). The search text is never part of it: cached
    /// lists are loaded whole.
    /// </summary>
    public static UiLookupCacheKey CacheKey(UiLookupDef lookup, string? compCode, IEnumerable<string?> varying, long generation) =>
        new(lookup, lookup.Cache == "COMPANY" ? compCode : null, Encode(varying), generation);

    /// <summary>Length-prefixed, so no choice of values can make two different value lists look alike.</summary>
    private static string Encode(IEnumerable<string?> values)
    {
        var sb = new StringBuilder();
        foreach (var v in values)
        {
            if (v is null) { sb.Append("-;"); continue; }
            sb.Append(v.Length.ToString(CultureInfo.InvariantCulture)).Append(':').Append(v).Append(';');
        }
        return sb.ToString();
    }

    // ── The save-time check ─────────────────────────────────────────────────────

    /// <summary>
    /// Whether a lookup field must be checked on this save — "changed values only": everything on create;
    /// on update, a value that differs from the stored one or whose parents differ. When the stored row
    /// isn't known (<paramref name="stored"/> null), the check runs and the probe itself accepts an
    /// unchanged value (<see cref="ProbeSpec.Unchanged"/>).
    /// </summary>
    public static bool NeedsCheck(bool isNew, string fieldId, IReadOnlyList<string> depFields,
        IReadOnlyDictionary<string, object?> values, IReadOnlyDictionary<string, object?>? stored)
    {
        if (isNew || stored is null) return true;
        return !Same(values.GetValueOrDefault(fieldId), stored.GetValueOrDefault(fieldId))
            || depFields.Any(d => values.ContainsKey(d) && !Same(values[d], stored.GetValueOrDefault(d)));
    }

    public static bool Same(object? a, object? b) => string.Equals(ValueText(a), ValueText(b), StringComparison.Ordinal);

    /// <summary>How a value is compared and bound for a lookup: text (Oracle converts a numeric string for a NUMBER column), dates as dates.</summary>
    public static string ValueText(object? v) => v switch
    {
        null or DBNull => "",
        decimal d => d.ToString(CultureInfo.InvariantCulture),
        double d => d.ToString(CultureInfo.InvariantCulture),
        DateTime dt => dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        _ => v.ToString()!.TrimEnd(),
    };

    /// <summary>One condition of a probe: column, operator and (unless IS [NOT] NULL) a bound value.</summary>
    public sealed record ProbeCond(string Column, string Op, object? Value);

    /// <summary>
    /// "Is <see cref="Value"/> a legal pick of this list?" — the lookup's table, value column and full
    /// filter (constants, ctx, menu, params from the parent fields, company). <see cref="Unchanged"/>,
    /// when set, is the row being updated: the probe also passes when that row already holds this value
    /// (and these parents), so editing an unrelated field never trips over legacy data.
    /// <see cref="ListOnly"/> false = only the stored-row test applies (a value outside fixed options,
    /// or a child whose parent is empty).
    /// </summary>
    public sealed record ProbeSpec(string Table, string ValueColumn, object? Value, IReadOnlyList<ProbeCond> Conds,
        IReadOnlyList<ProbeCond>? Unchanged, string? UnchangedTable, bool ListOnly = true);

    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex IdentRx();

    private static string Ident(string name) =>
        IdentRx().IsMatch(name) ? name : throw new InvalidOperationException($"'{name}' is not a valid Oracle identifier.");

    /// <summary>
    /// All probes in ONE statement: a UNION ALL of "SELECT n FROM DUAL WHERE EXISTS (…) OR EXISTS (…)";
    /// the n that come back passed. Every identifier is re-checked; every value is a bind.
    /// </summary>
    public static (string Sql, IReadOnlyList<KeyValuePair<string, object?>> Binds) ProbeSql(IReadOnlyList<ProbeSpec> probes)
    {
        var binds = new List<KeyValuePair<string, object?>>();
        var parts = new List<string>();
        for (var n = 0; n < probes.Count; n++)
        {
            var pr = probes[n];
            var b = 0;
            string Bind(object? v)
            {
                var name = $"p{n}_{b++}";
                binds.Add(new(name, v is DateTime ? v : v is null ? null : ValueText(v)));
                return ":" + name;
            }
            string Conds(IEnumerable<ProbeCond> conds) => string.Concat(conds.Select(c =>
                c.Op is "IS NULL" or "IS NOT NULL" ? $" AND {Ident(c.Column)} {c.Op}" : $" AND {Ident(c.Column)} {Op(c.Op)} {Bind(c.Value)}"));

            var tests = new List<string>();
            if (pr.ListOnly)
                tests.Add($"EXISTS (SELECT 1 FROM {Ident(pr.Table)} WHERE {Ident(pr.ValueColumn)} = {Bind(pr.Value)}{Conds(pr.Conds)})");
            if (pr.Unchanged is { Count: > 0 } u && pr.UnchangedTable is { } ut)
                tests.Add($"EXISTS (SELECT 1 FROM {Ident(ut)} WHERE 1 = 1{Conds(u)})");
            if (tests.Count == 0) tests.Add("1 = 0");
            parts.Add($"SELECT {n} AS UI_N FROM DUAL WHERE {string.Join(" OR ", tests)}");
        }
        return (string.Join("\nUNION ALL ", parts), binds);
    }

    private static string Op(string op) => UiRegistry.FilterOps.Contains(op) && op is not ("IS NULL" or "IS NOT NULL")
        ? op : throw new InvalidOperationException($"'{op}' is not an allowed operator.");
}

/// <summary>See <see cref="UiLookupRules.CacheKey"/>.</summary>
public readonly record struct UiLookupCacheKey(UiLookupDef Lookup, string? Company, string Varying, long Generation);

/// <summary>
/// Per-table write counters on this API node. The engine bumps a table after every committed save,
/// delete or action on it, and lookup cache keys include the counter of their source — so a City
/// added through the City screen is in the Customer screen's City list at once (other nodes catch
/// up within the cache's 5 minutes).
/// </summary>
public static class UiDataGenerations
{
    private static readonly ConcurrentDictionary<string, long> Gens = new(StringComparer.Ordinal);

    public static long Of(string table) => Gens.GetValueOrDefault(table);

    public static void Bump(string table) => Gens.AddOrUpdate(table, 1, (_, g) => g + 1);
}
