using System.Text;
using System.Text.Json;
using Dapper;
using Microsoft.Extensions.Caching.Memory;

namespace ERP.API.Metadata;

// The save-time half of a lookup. The browser only offers legal choices, but a request can send
// anything — so before a save opens its transaction, every lookup / fixed-option value it writes is
// checked against the same list the browser would show: the lookup's table and filter (active rows,
// the user's locations, the company…) under the parent values of THIS save (a City of the chosen
// Country). "Changed values only": on update, a value already stored with the same parents is
// accepted even if the list no longer offers it, so editing an unrelated field never trips over
// legacy data. Cost: nothing when no value changed or a cached list answers; otherwise ONE round
// trip for the whole document (UiLookupRules.ProbeSql), never one per field or line.
public sealed partial class UiDataEngine
{
    // Probes per statement — a few binds each, far inside Oracle's limits.
    private const int ProbeChunk = 100;

    private sealed record PendingProbe(UiLookupRules.ProbeSpec Spec, UiFieldError Error);

    private async Task<UiFieldError?> CheckLookupsAsync(UiScreenDef def, ScreenPlan screen, UiRequestCtx ctx, bool isNew, IReadOnlyList<object?> keys,
        Dictionary<string, object?> header, Dictionary<string, object?>? stored, Dictionary<string, object?> full,
        Dictionary<string, List<Dictionary<string, object?>>> lines, IReadOnlyDictionary<string, HashSet<int>> untouched, CancellationToken ct)
    {
        var probes = new List<PendingProbe>();
        var main = screen.Main;

        foreach (var f in main.Fields.Where(f => Checkable(f, main, isNew)))
        {
            if (!header.TryGetValue(f.Id, out var value) || value is null or "") continue;
            if (f.VisibleRule is { } vis && !UiLogic.Truthy(UiLogic.Eval(vis, Vars(main, full, ctx)))) continue;
            var deps = UiLookupRules.Deps(f.LookupDeps);
            var ownDeps = deps.Where(d => !d.Field.StartsWith('$')).Select(d => d.Field).ToList();
            if (!UiLookupRules.NeedsCheck(isNew, f.Id, ownDeps, header, stored)) continue;
            // The stored row is unknown (a master's update): let the probe accept the value it already holds.
            List<UiLookupRules.ProbeCond>? unchanged = null;
            if (!isNew && stored is null)
            {
                unchanged = main.KeyFields.Select((k, i) => new UiLookupRules.ProbeCond(k.Column!, "=", keys[i])).ToList();
                unchanged.Add(new(f.Column!, "=", value));
                foreach (var d in ownDeps.Where(d => main.ById.ContainsKey(d)))
                    unchanged.Add(new(main.ById[d].Column!, "=", full.GetValueOrDefault(d)));
            }
            if (Probe(def, f, value, d => full.GetValueOrDefault(d), null, ctx, unchanged, main.Table, e => e, probes) is { } err) return err;
        }

        foreach (var lp in screen.Lines.Where(l => lines.ContainsKey(l.Source.Id)))
        {
            var rows = lines[lp.Source.Id];
            var skip = untouched.GetValueOrDefault(lp.Source.Id);
            for (var i = 0; i < rows.Count; i++)
            {
                // A CHILD row the user didn't touch is not written, so there is nothing to check.
                if (skip?.Contains(i) == true) continue;
                var row = rows[i];
                var index = i;
                foreach (var f in lp.Fields.Where(f => Checkable(f, lp, isNew: true)))
                {
                    if (!row.TryGetValue(f.Id, out var value) || value is null or "") continue;
                    if (f.VisibleRule is { } vis && !UiLogic.Truthy(UiLogic.Eval(vis, Vars(lp, row, ctx, main, full)))) continue;
                    // Lines are replaced as a set, so "unchanged" means: a stored line of this document holds it.
                    List<UiLookupRules.ProbeCond>? unchanged = null;
                    if (!isNew)
                    {
                        unchanged = lp.Links.Select(l => new UiLookupRules.ProbeCond(l.Column, "=", full.GetValueOrDefault(l.ParentField.Id))).ToList();
                        unchanged.Add(new(f.Column!, "=", value));
                        foreach (var d in UiLookupRules.Deps(f.LookupDeps).Where(d => !d.Field.StartsWith('$') && lp.ById.ContainsKey(d.Field)))
                            unchanged.Add(new(lp.ById[d.Field].Column!, "=", row.GetValueOrDefault(d.Field)));
                    }
                    if (Probe(def, f, value, d => row.GetValueOrDefault(d), full, ctx, unchanged, lp.Table, e => LineError(lp, index, e), probes) is { } err)
                        return err;
                }
            }
        }

        // A pull window's references (FLD_PULL.refs — a Sales Invoice's Sales Orders): each one added must be a document its
        // list offers under THIS save's header (same customer, currency …) and company. Stored rows the user didn't touch
        // aren't written, so they aren't checked.
        foreach (var f in main.Fields)
        {
            if (f.Pull?.Refs is not { } rs || !lines.TryGetValue(rs.Into, out var refRows) || refRows.Count == 0) continue;
            var lkp = def.Lookups.FirstOrDefault(l => l.Id == rs.Lookup);
            var refPlan = screen.Lines.FirstOrDefault(l => l.Source.Id == rs.Into);
            if (lkp is null || refPlan is null) continue;
            var conds = LookupFilterValues(lkp, ctx, name => rs.Params.TryGetValue(name, out var hf) ? full.GetValueOrDefault(hf) : null)
                .Select(x => new UiLookupRules.ProbeCond(x.Filter.Column, x.Filter.Op, x.Value)).ToList();
            if (lkp.CompanyColumn is { } cc) conds.Add(new(cc, "=", ctx.CompCode));
            var same = string.Join(", ", rs.Params.Values.Select(id => main.ById.TryGetValue(id, out var pf) ? Label(pf) : id));
            var skip = untouched.GetValueOrDefault(rs.Into);
            for (var i = 0; i < refRows.Count; i++)
            {
                if (skip?.Contains(i) == true || refRows[i].GetValueOrDefault(rs.Key) is not { } value || value is "") continue;
                var error = new UiFieldError(null, same.Length > 0
                    ? $"This {Label(f)} can't be added: it must still be open, with the same {same} as this {def.Title.En}."
                    : $"This {Label(f)} can't be added: it isn't open any more.");
                probes.Add(new(new UiLookupRules.ProbeSpec(lkp.Source, lkp.ValueColumn, value, conds, null, refPlan.Table), error));
            }
        }

        if (probes.Count == 0) return null;
        var distinct = probes.GroupBy(p => ProbeKey(p.Spec)).Select(g => g.First()).ToList();
        foreach (var chunk in distinct.Chunk(ProbeChunk))
        {
            var (sql, binds) = UiLookupRules.ProbeSql(chunk.Select(c => c.Spec).ToList());
            var p = new DynamicParameters();
            foreach (var (name, v) in binds) p.Add(name, v);
            HashSet<int> passed;
            try { passed = (await _sql.QueryAsync<decimal>(sql, p, ct)).Select(n => (int)n).ToHashSet(); }
            catch (Exception ex) when (ex.GetType().FullName == "Oracle.ManagedDataAccess.Client.OracleException")
            {
                // Fail closed: a list that can't be read can't vouch for the value.
                return chunk[0].Error with { Message = $"{chunk[0].Error.Message.Split(':')[0]}: could not be checked against its list." };
            }
            for (var n = 0; n < chunk.Length; n++)
                if (!passed.Contains(n)) return chunk[n].Error;
        }
        return null;
    }

    /// <summary>Fields whose value this save writes and that pick from a list (a lookup or fixed options).</summary>
    private static bool Checkable(UiFieldDef f, SrcPlan plan, bool isNew) =>
        (f.Lookup is not null || f.Options is { ValueKind: JsonValueKind.Array })
        && f.ReadOnly != "Y" && f.Calc is null && f.Column != plan.Source.CompanyColumn
        && (isNew || (f.ReadOnly != "NEW_ONLY" && !plan.KeyFields.Contains(f)));

    /// <summary>
    /// Queues (or answers at once) the check of one value. Returns an error when the answer is already
    /// known: a value outside fixed options, or a child whose parent is empty — unless the stored row
    /// may vouch for it (<paramref name="unchanged"/>), in which case that becomes the probe.
    /// </summary>
    private UiFieldError? Probe(UiScreenDef def, UiFieldDef f, object value, Func<string, object?> own, IReadOnlyDictionary<string, object?>? parent,
        UiRequestCtx ctx, List<UiLookupRules.ProbeCond>? unchanged, string table, Func<UiFieldError, UiFieldError> wrap, List<PendingProbe> probes)
    {
        var label = Label(f);
        var shown = UiLookupRules.ValueText(value);
        UiFieldError? Fail(string message)
        {
            var e = wrap(new UiFieldError(f.Id, message));
            if (unchanged is null) return e;
            probes.Add(new(new UiLookupRules.ProbeSpec(table, f.Column!, value, [], unchanged, table, ListOnly: false), e));
            return null;
        }

        if (f.Lookup is null)
        {
            var allowed = f.Options!.Value.EnumerateArray()
                .Select(o => o.TryGetProperty("value", out var v) ? v.ValueKind == JsonValueKind.String ? v.GetString() : v.GetRawText() : null);
            return allowed.Contains(shown) ? null : Fail($"{label}: '{shown}' is not one of the choices.");
        }
        var lkp = def.Lookups.FirstOrDefault(l => l.Id == f.Lookup);
        if (lkp is null) return null;   // a published screen always carries its lookups

        var deps = UiLookupRules.Deps(f.LookupDeps);
        var depValues = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var d in deps)
        {
            var v = d.Field.StartsWith("$parent.", StringComparison.Ordinal) ? parent?.GetValueOrDefault(d.Field[8..]) : own(d.Field);
            if (v is null or "") return Fail($"Choose {FieldLabel(def, f, d.Field)} before {label}.");
            depValues[d.Param] = v;
        }

        var conds = LookupFilterValues(lkp, ctx, name => depValues.GetValueOrDefault(name))
            .Select(x => new UiLookupRules.ProbeCond(x.Filter.Column, x.Filter.Op, x.Value)).ToList();
        // A list already in memory answers "yes" for free (a "no" is re-asked of the database — the cached copy may be minutes old).
        if (lkp.Cache != "NONE")
        {
            var varying = LookupFilterValues(lkp, ctx, name => depValues.GetValueOrDefault(name))
                .Where(x => x.Filter.Value is null && x.Filter.Op is not ("IS NULL" or "IS NOT NULL"))
                .Select(x => x.Value is null ? null : UiLookupRules.ValueText(x.Value));
            if (_cache.TryGetValue(UiLookupRules.CacheKey(lkp, ctx.CompCode, varying, UiDataGenerations.Of(lkp.Source)), out List<UiOption>? list)
                && list!.Any(o => o.Value == shown))
                return null;
        }
        if (lkp.CompanyColumn is { } cc) conds.Add(new(cc, "=", ctx.CompCode));

        var parents = string.Join(" and ", deps.Select(d => FieldLabel(def, f, d.Field)));
        var error = wrap(new UiFieldError(f.Id, deps.Count > 0
            ? $"{label}: '{shown}' is not valid for the selected {parents}."
            : $"{label}: '{shown}' is not in the list."));
        probes.Add(new(new UiLookupRules.ProbeSpec(lkp.Source, lkp.ValueColumn, value, conds, unchanged, table), error));
        return null;
    }

    /// <summary>The label of a dep field: own source, or the header's for "$parent.x".</summary>
    private static string FieldLabel(UiScreenDef def, UiFieldDef of, string dep)
    {
        var (src, id) = dep.StartsWith("$parent.", StringComparison.Ordinal)
            ? (def.Sources.FirstOrDefault(s => s.Id == of.Source)?.ParentSource ?? "main", dep[8..])
            : (of.Source, dep);
        return def.Fields.FirstOrDefault(x => x.Source == src && x.Id == id) is { } f ? Label(f) : id;
    }

    private static string ProbeKey(UiLookupRules.ProbeSpec s)
    {
        var sb = new StringBuilder().Append(s.Table).Append('|').Append(s.ValueColumn).Append('|').Append(UiLookupRules.ValueText(s.Value)).Append('|').Append(s.ListOnly);
        foreach (var c in s.Conds) sb.Append('|').Append(c.Column).Append(c.Op).Append(UiLookupRules.ValueText(c.Value).Length).Append(':').Append(UiLookupRules.ValueText(c.Value));
        sb.Append("||").Append(s.UnchangedTable);
        foreach (var c in s.Unchanged ?? []) sb.Append('|').Append(c.Column).Append(UiLookupRules.ValueText(c.Value).Length).Append(':').Append(UiLookupRules.ValueText(c.Value));
        return sb.ToString();
    }
}
