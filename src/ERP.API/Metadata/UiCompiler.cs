using System.Text.Json;
using System.Text.RegularExpressions;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

public sealed record UiCompileResult(UiScreenDef? Definition, IReadOnlyList<string> Errors, IReadOnlyList<string> Warnings)
{
    public bool Ok => Definition is not null && Errors.Count == 0;
}

/// <summary>
/// Turns one screen's draft rows (UI_SCREEN, UI_SOURCE, UI_SECTION, UI_FIELD, UI_ACTION,
/// UI_OVERRIDE, UI_MENU_SCREEN + the UI_LOOKUPs it uses) into a <see cref="UiScreenDef"/>.
///
/// This is the only gate between what an admin typed and what runs: every table, column,
/// sequence, procedure and menu is checked against the Oracle data dictionary, and every
/// widget / component / hook against <see cref="UiRegistry"/>. Errors block Publish;
/// warnings (e.g. an unindexed search column on a big table) are reported but allowed.
/// Admin-time only — the runtime never calls this.
/// </summary>
public sealed partial class UiCompiler
{
    private readonly ISqlQuery _sql;
    private readonly IReadOnlySet<string> _hooks;
    private readonly IReadOnlyDictionary<string, IReadOnlySet<string>> _hookFills;

    private readonly UiTableDictionary _dictionary;

    public UiCompiler(ISqlQuery sql, IEnumerable<IScreenHook> hooks, UiTableDictionary dictionary)
    {
        _sql = sql;
        _dictionary = dictionary;
        _hooks = hooks.Select(h => h.Name).ToHashSet(StringComparer.Ordinal);
        _hookFills = hooks.ToDictionary(h => h.Name, h => h.Fills, StringComparer.Ordinal);
    }

    // Unquoted Oracle identifiers — the only shape metadata may use for a table/column.
    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex IdentRx();

    // PROCEDURE or PACKAGE.PROCEDURE
    [GeneratedRegex(@"^[A-Z][A-Z0-9_$#]*(\.[A-Z][A-Z0-9_$#]*)?$")]
    private static partial Regex ProcRx();

    [GeneratedRegex("^[a-z][A-Za-z0-9]*$")]
    private static partial Regex CamelRx();

    // A procedure argument name, bound as ARG => :value.
    [GeneratedRegex("^[A-Z][A-Z0-9_]{0,29}$")]
    private static partial Regex ArgRx();

    // A REPORT target: an API path with {field} placeholders and nothing else.
    [GeneratedRegex(@"^/api/[A-Za-z0-9_\-/{}]+$")]
    private static partial Regex ReportRx();

    // A section icon: a lucide-react name such as Wallet (CK_UI_SECTION_ICON).
    [GeneratedRegex("^[A-Z][A-Za-z0-9]{0,39}$")]
    private static partial Regex IconRx();

    // A field above this many rows is "big": its searchable columns should be indexed.
    private const long BigTableRows = 10_000;

    public async Task<UiCompileResult> CompileAsync(string scrId, CancellationToken ct = default)
    {
        var issues = new Issues();
        var id = new { id = scrId };

        var scr = await _sql.QueryFirstOrDefaultAsync<ScreenRow>(ScreenSql, id, ct);
        if (scr is null) return issues.Fail($"screen '{scrId}'", "does not exist in UI_SCREEN");
        if (scr.Frz == "Y") return issues.Fail($"screen '{scrId}'", "is frozen (SCR_FRZ_FLAG = 'Y')");

        var srcRows = await _sql.QueryAsync<SourceRow>(SourcesSql, id, ct);
        var secRows = await _sql.QueryAsync<SectionRow>(SectionsSql, id, ct);
        var fldRows = await _sql.QueryAsync<FieldRow>(await FieldsSqlAsync(ct), id, ct);
        var actRows = await _sql.QueryAsync<ActionRow>(ActionsSql, id, ct);
        var ovrRows = await _sql.QueryAsync<OverrideRow>(OverridesSql, id, ct);
        var menuRows = await _sql.QueryAsync<MenuRow>(MenusSql, id, ct);

        // Lookups the fields pick from, plus those their line pulls read (FLD_PULL.lookup).
        static string? PullLookup(string? json)
        {
            if (string.IsNullOrWhiteSpace(json)) return null;
            try { using var d = JsonDocument.Parse(json); return Str(d.RootElement, "lookup"); }
            catch (JsonException) { return null; }   // reported with the field below
        }
        var lookupIds = fldRows.Select(f => f.Lookup).Concat(fldRows.Select(f => PullLookup(f.Pull)))
            .Where(l => !string.IsNullOrWhiteSpace(l)).Select(l => l!).Distinct().ToList();
        var lkpRows = lookupIds.Count == 0 ? [] : await _sql.QueryAsync<LookupRow>(LookupsSql, new { ids = lookupIds }, ct);

        // ── Data dictionary for every table/view this screen names ──────────────
        // Behaviours (db/ui/25): the tables they read are checked like the screen's own; the fields they set need no other value.
        var behaviourJson = Json(issues, "screen behaviours", scr.Behaviours);
        var behaviourFills = UiBehaviours.Filled(behaviourJson);
        var tableNames = srcRows.Select(s => Norm(s.TableName)).Concat(lkpRows.Select(l => Norm(l.SourceName))).Concat(UiBehaviours.Tables(behaviourJson))
            .Where(t => IdentRx().IsMatch(t)).Distinct().ToList();
        var dict = new Dictionary<string, Dictionary<string, UiColumnInfo>>(StringComparer.Ordinal);
        var rowEstimates = new Dictionary<string, long?>(StringComparer.Ordinal);
        var indexed = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        var triggerFilled = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        if (tableNames.Count > 0)
            foreach (var (table, facts) in await _dictionary.FactsAsync(_sql, tableNames, ct))
            {
                if (facts.Columns.Count > 0) dict[table] = facts.Columns;
                rowEstimates[table] = facts.Rows;
                indexed[table] = facts.IndexLeads;
                triggerFilled[table] = facts.TriggerFilled;
            }

        // ── Sources (pass 1: structure) ─────────────────────────────────────────
        var srcs = new Dictionary<string, SrcBuild>(StringComparer.Ordinal);
        foreach (var r in srcRows)
        {
            var where = $"source '{r.Id}'";
            var table = Norm(r.TableName);
            var sb = new SrcBuild(r, table, where);
            srcs[r.Id] = sb;
            if (!IdentRx().IsMatch(table)) { issues.Error(where, $"'{r.TableName}' is not a valid table name"); continue; }
            if (!dict.TryGetValue(table, out var cols)) { issues.Error(where, $"table or view {table} does not exist in this schema"); continue; }
            sb.TableCols = cols;
            sb.Rows = rowEstimates.GetValueOrDefault(table);
            sb.Indexed = indexed.GetValueOrDefault(table) ?? [];
            sb.TriggerFilled = triggerFilled.GetValueOrDefault(table) ?? [];
        }

        var mains = srcRows.Where(s => s.Role == "MAIN").ToList();
        if (mains.Count != 1) issues.Error("screen", $"needs exactly one MAIN source (found {mains.Count})");
        else if (mains[0].Id != "main") issues.Error($"source '{mains[0].Id}'", "the MAIN source must be named 'main' (fields default to it)");

        var seqNames = new List<string>();
        foreach (var sb in srcs.Values.Where(s => s.TableCols is not null))
        {
            var r = sb.Row;
            foreach (var k in SplitIdents(r.KeyCols))
                if (sb.Use(k, issues, "key column")) sb.Keys.Add(k);
            if (sb.Keys.Count == 0) issues.Error(sb.Where, "SRC_KEY_COLS names no key column");

            if (r.Role != "MAIN")
            {
                if (r.ParentSrc is null || !srcs.TryGetValue(r.ParentSrc, out var parent)) issues.Error(sb.Where, $"parent source '{r.ParentSrc}' not found");
                else
                {
                    if (r.Role == "CHILD" && parent.Row.Role != "MAIN")
                        issues.Error(sb.Where, "a CHILD source belongs to the screen's MAIN source (one level deep)");
                    foreach (var pair in (r.LinkCols ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                    {
                        var parts = pair.Split('=', StringSplitOptions.TrimEntries);
                        if (parts.Length != 2) { issues.Error(sb.Where, $"link '{pair}' must look like CHILD_COL=PARENT_COL"); continue; }
                        var (child, par) = (Norm(parts[0]), Norm(parts[1]));
                        var ok = sb.Use(child, issues, "link column");
                        if (parent.TableCols is not null) ok &= parent.Use(par, issues, $"link column (from '{r.Id}')");
                        if (ok) sb.Links.Add(new UiLinkDef(child, par));
                    }
                    if (sb.Links.Count == 0) issues.Error(sb.Where, "SRC_LINK_COLS links no columns to the parent");
                }
            }

            var keyGen = (r.KeyGen ?? "NONE").Trim().ToUpperInvariant();
            sb.KeyGen = keyGen;
            if (keyGen == "MAX+1")
            {
                if (sb.Keys.Count != 1 || sb.TableCols![sb.Keys[0]].Kind != "number")
                    issues.Error(sb.Where, "MAX+1 key generation needs a single numeric key column");
            }
            else if (keyGen.StartsWith("SEQ:", StringComparison.Ordinal) && sb.Keys.Count != 1)
            {
                issues.Error(sb.Where, "sequence key generation needs a single key column");
            }
            else if (keyGen.StartsWith("SEQ:", StringComparison.Ordinal))
            {
                var seq = keyGen[4..];
                if (!IdentRx().IsMatch(seq)) issues.Error(sb.Where, $"'{seq}' is not a valid sequence name");
                else seqNames.Add(seq);
            }
            else if (keyGen == "DOCNO")
                issues.Error(sb.Where, "number documents with a {\"docNo\":\"<txn code field>\"} default on the number field; keys use SEQ:<name> or MAX+1");
            else if (keyGen != "NONE") issues.Error(sb.Where, $"unknown SRC_KEY_GEN '{r.KeyGen}' (NONE | MAX+1 | SEQ:<name> | DOCNO)");

            if (!string.IsNullOrWhiteSpace(r.CompCol))
            {
                var comp = Norm(r.CompCol);
                if (sb.Use(comp, issues, "company column")) sb.Comp = comp;
            }

            sb.Audit = new UiAuditCols(
                AuditCol(sb, r.CrUidCol, "_CR_UID", issues), AuditCol(sb, r.CrDtCol, "_CR_DT", issues),
                AuditCol(sb, r.UpdUidCol, "_UPD_UID", issues), AuditCol(sb, r.UpdDtCol, "_UPD_DT", issues));

            sb.Filter = ParseFilter(issues, $"{sb.Where} filter", Json(issues, $"{sb.Where} filter", r.FilterJson),
                allowParams: false, col => sb.Use(col, issues, "filter column"));
            sb.LockRule = Json(issues, $"{sb.Where} lock rule", r.LockRule);
            if (r.MinRows is not null && r.Role == "MAIN") issues.Warn(sb.Where, "SRC_MIN_ROWS only applies to LINE sources");
            // A CHILD row is saved on its own (insert / update / delete only what the user changed), so a
            // save never holds the whole set and can't count it.
            if (r.MinRows is not null && r.Role == "CHILD") issues.Error(sb.Where, "SRC_MIN_ROWS only applies to LINE sources — CHILD rows are saved one by one");
            if (r.Role == "LINE" && keyGen == "NONE")
                issues.Warn(sb.Where, "lines are saved as a set — give them generated keys (SEQ:<name> or MAX+1)");
        }

        if (seqNames.Count > 0)
        {
            var found = (await _sql.QueryAsync<string>(SequencesSql, new { seqs = seqNames.Distinct().ToList() }, ct)).ToHashSet();
            foreach (var s in seqNames.Where(s => !found.Contains(s))) issues.Error("screen", $"sequence {s} does not exist");
        }

        // ── Lookups ────────────────────────────────────────────────────────────
        var lookups = new Dictionary<string, UiLookupDef>(StringComparer.Ordinal);
        var lookupParams = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        foreach (var l in lkpRows)
        {
            if (CompileLookup(l, dict, rowEstimates, issues) is not { } compiled) continue;
            lookupParams[l.Id] = compiled.Filter.Where(f => f.Param is not null).Select(f => f.Param!).ToHashSet(StringComparer.Ordinal);
            lookups[l.Id] = compiled;
        }

        // ── Sections ───────────────────────────────────────────────────────────
        var liveSecRows = secRows.Where(s => s.Frz != "Y").ToList();
        var secKinds = liveSecRows.ToDictionary(s => s.Id, s => s.Kind, StringComparer.Ordinal);
        var pending = new List<Action<IReadOnlyDictionary<string, HashSet<string>>>>();   // checks that need every field id
        var sections = new List<UiSectionDef>();
        foreach (var s in liveSecRows)
        {
            var where = $"section '{s.Id}'";
            if (s.Kind == "TAB")
            {
                if (s.ParentId is not null) issues.Error(where, "a TAB can't sit inside another section");
                if (s.Src is not null || s.Component is not null) issues.Error(where, "a TAB is a container — put the grid/panel in a SECTION on it");
            }
            else if (s.ParentId is not null && secKinds.GetValueOrDefault(s.ParentId) != "TAB")
                issues.Error(where, $"parent '{s.ParentId}' is not a live TAB");
            if (s.Src is not null && (!srcs.TryGetValue(s.Src, out var gs) || gs.Row.Role == "MAIN"))
                issues.Error(where, $"SEC_SRC '{s.Src}' must name a LINE or CHILD source of this screen");
            if (s.Component is not null && !UiRegistry.Components.Contains(s.Component))
                issues.Error(where, $"component '{s.Component}' is not registered");
            if (s.Icon is not null && !IconRx().IsMatch(s.Icon))
                issues.Error(where, $"icon '{s.Icon}' must be an icon name like Wallet or CreditCard");
            var rule = Json(issues, $"{where} visible rule", s.VisibleRule);
            pending.Add(ids => CheckLogic(issues, $"{where} visible rule", rule, "main", srcs, ids));
            sections.Add(new UiSectionDef
            {
                Id = s.Id, Kind = s.Kind, Parent = s.ParentId, Title = LocalText.Of(s.TitleEn, s.TitleAr), Seq = s.Seq, Cols = s.Cols,
                Source = s.Src, Component = s.Component, Icon = s.Icon, OnCreate = s.OnCreateYn == "Y", Collapsed = s.CollapsedYn == "Y", VisibleRule = rule,
            });
        }

        // ── Fields ─────────────────────────────────────────────────────────────
        var fields = new List<UiFieldDef>();
        foreach (var f in fldRows)
        {
            var where = f.Src == "main" ? $"field '{f.Id}'" : $"field '{f.Src}.{f.Id}'";
            if (!srcs.TryGetValue(f.Src, out var sb)) { issues.Error(where, $"source '{f.Src}' not found"); continue; }

            string? column = null;
            UiColumnInfo? col = null;
            if (!string.IsNullOrWhiteSpace(f.ColumnName))
            {
                column = Norm(f.ColumnName);
                if (sb.TableCols is null) continue;   // the source's own error already explains it
                if (!sb.Use(column, issues, $"column of {where}")) continue;
                col = sb.TableCols[column];
            }
            // A virtual input (no column, no formula) is stored by the screen's hook, which reads it from the save body.
            else if (f.Calc is null && f.Server is null && f.Widget != "display" && scr.Hook is null && !behaviourFills.Contains($"{f.Src}.{f.Id}"))
                issues.Error(where, "needs FLD_COLUMN, FLD_CALC for a virtual field, or a screen hook that stores it");

            if (!UiRegistry.Widgets.Contains(f.Widget)) issues.Error(where, $"widget '{f.Widget}' is not registered");
            if (f.Sec is not null)
            {
                if (!secKinds.TryGetValue(f.Sec, out var kind)) issues.Error(where, $"section '{f.Sec}' does not exist or is frozen");
                else if (kind == "TAB") issues.Error(where, $"'{f.Sec}' is a TAB — fields go in a SECTION on it");
            }

            int? maxLen = f.MaxLen;
            if (col?.Kind == "string")
            {
                if (maxLen is null) maxLen = col.Length;
                else if (col.Length is { } len && maxLen > len) issues.Error(where, $"max length {maxLen} exceeds the column's {len}");
            }
            if (f.UpperYn == "Y" && col is not null && col.Kind != "string") issues.Warn(where, "upper-case only applies to text columns");

            IReadOnlyList<string>? flagValues = null;
            switch (f.Widget)
            {
                case "date" or "datetime" when col is not null && col.Kind != "date":
                    issues.Error(where, $"{f.Widget} widget on a {col.DataType} column"); break;
                case "number" or "money" or "qty" when col is not null && col.Kind != "number":
                    issues.Warn(where, $"{f.Widget} widget on a {col.DataType} column — values are sent as text"); break;
                case "toggle":
                    var fv = (f.FlagValues ?? "Y,N").Split(',', StringSplitOptions.TrimEntries);
                    if (fv.Length != 2 || fv[0].Length == 0 || fv[1].Length == 0 || fv[0] == fv[1])
                        issues.Error(where, $"FLD_FLAG_VALUES '{f.FlagValues}' must be two different values, e.g. 'Y,N'");
                    else if (col is not null && (col.Kind != "string" || fv.Any(v => v.Length > (col.Length ?? 0))))
                        issues.Error(where, $"toggle values '{f.FlagValues ?? "Y,N"}' don't fit the {col.DataType}({col.Length}) column");
                    flagValues = fv;
                    break;
                case "select" when f.Options is null && f.Lookup is null:
                    issues.Error(where, "a select needs FLD_OPTIONS or FLD_LOOKUP"); break;
                case "lookup" when f.Lookup is null:
                    issues.Error(where, "a lookup widget needs FLD_LOOKUP"); break;
            }
            if (col?.Kind == "lob" && f.Widget is not ("textarea" or "display"))
                issues.Error(where, $"{col.DataType} columns can only use the textarea or display widget");
            if (col?.Kind == "lob" && (f.InListYn == "Y" || f.SearchableYn == "Y"))
                issues.Error(where, $"{col.DataType} columns can't be list columns or searched");
            if (f.SearchableYn == "Y" && col is not null && col.Kind != "string")
                issues.Error(where, "only text columns can be searchable (a number search would bypass every index)");
            if (f.Total is not null && col is not null && col.Kind != "number")
                issues.Error(where, "FLD_TOTAL needs a numeric column");

            if (f.Lookup is not null && !lookups.ContainsKey(f.Lookup) && lkpRows.All(l => l.Id != f.Lookup))
                issues.Error(where, $"lookup '{f.Lookup}' does not exist");

            var options = Json(issues, $"{where} options", f.Options);
            if (options is { } o) CheckOptions(issues, where, o);
            var deps = Json(issues, $"{where} lookup deps", f.LookupDeps);
            var fill = Json(issues, $"{where} lookup fill", f.LookupFill);
            Dictionary<string, string>? fillMap = null;
            if (fill is { } fj)
            {
                if (f.Lookup is null) issues.Error(where, "FLD_LOOKUP_FILL without FLD_LOOKUP");
                else if (fj.ValueKind != JsonValueKind.Object) issues.Error(where, "FLD_LOOKUP_FILL must be an object {\"<field id>\": \"<lookup column>\"}");
                else
                {
                    fillMap = new(StringComparer.Ordinal);
                    IReadOnlyList<string> extraCols = lookups.TryGetValue(f.Lookup, out var fl) ? fl.ExtraColumns : [];
                    foreach (var p in fj.EnumerateObject())
                    {
                        var c = p.Value.ValueKind == JsonValueKind.String ? Norm(p.Value.GetString()) : "";
                        if (!extraCols.Contains(c))
                            issues.Error(where, $"lookup fill column {c} must be one of lookup '{f.Lookup}' LKP_EXTRA_COLS");
                        else fillMap[p.Name] = c;
                    }
                }
            }
            var dflt = Json(issues, $"{where} default", f.DefaultJson);
            var server = await ServerAsync(issues, where, Json(issues, $"{where} server value", f.Server), ct);
            var detail = await DetailAsync(issues, where, Json(issues, $"{where} detail", f.Detail), ct);
            var pullJson = Json(issues, $"{where} pull", f.Pull);
            UiPullDef? pull = null;
            if (pullJson is { } pj)
            {
                var (into, plk, prm) = (Str(pj, "into"), Str(pj, "lookup"), Str(pj, "param"));
                if (pj.ValueKind != JsonValueKind.Object || into is null || plk is null || prm is null
                    || !pj.TryGetProperty("map", out var pm) || pm.ValueKind != JsonValueKind.Object)
                    issues.Error(where, "FLD_PULL must be {\"into\":…, \"lookup\":…, \"param\":…, \"map\":{\"<line field>\":\"<column>\"}}");
                else if (!lookups.TryGetValue(plk, out var pl))
                    issues.Error(where, $"pull lookup '{plk}' does not exist");
                else
                {
                    if (pl.Cache != "NONE") issues.Error(where, $"pull lookup '{plk}' must not be cached (LKP_CACHE = NONE): its rows are live quantities");
                    if (!lookupParams.GetValueOrDefault(plk, []).Contains(prm)) issues.Error(where, $"pull lookup '{plk}' has no param '{prm}'");
                    var map = new Dictionary<string, string>(StringComparer.Ordinal);
                    foreach (var p in pm.EnumerateObject())
                    {
                        var c = p.Value.ValueKind == JsonValueKind.String ? Norm(p.Value.GetString()) : "";
                        if (!pl.ExtraColumns.Contains(c)) issues.Error(where, $"pull column {c} must be one of lookup '{plk}' LKP_EXTRA_COLS");
                        else map[p.Name] = c;
                    }
                    // The pull window: lines are ticked in a popup, their quantity capped at what the reference has left.
                    var window = pj.TryGetProperty("window", out var wv) && wv.ValueKind == JsonValueKind.True;
                    var (qtyFld, matchFld) = (Str(pj, "qty"), Str(pj, "match"));
                    var (button, title) = (PullText(issues, where, pj, "button"), PullText(issues, where, pj, "title"));
                    if (!window && (qtyFld is not null || matchFld is not null || button is not null || title is not null))
                        issues.Warn(where, "pull qty, match, button and title only apply with \"window\": true");
                    if (qtyFld is not null && !map.ContainsKey(qtyFld)) issues.Error(where, $"pull qty '{qtyFld}' must be one of the line fields the pull maps");
                    if (matchFld is not null && !map.ContainsKey(matchFld)) issues.Error(where, $"pull match '{matchFld}' must be one of the line fields the pull maps");
                    pull = new UiPullDef(into, plk, prm, map, window, qtyFld, matchFld, button, title);
                }
            }
            var visible = Json(issues, $"{where} visible rule", f.VisibleRule);
            var ro = Json(issues, $"{where} readonly rule", f.ReadOnlyRule);
            var req = Json(issues, $"{where} required rule", f.RequiredRule);
            var calc = Json(issues, $"{where} calc", f.Calc);
            var src = f.Src;
            pending.Add(ids =>
            {
                var own = ids.GetValueOrDefault(src) ?? [];
                if (f.MirrorFrom is not null && !own.Contains(f.MirrorFrom)) issues.Error(where, $"mirrors unknown field '{f.MirrorFrom}'");
                var parentFields = srcs.TryGetValue(src, out var fs) && fs.Row.ParentSrc is { } ps ? ids.GetValueOrDefault(ps) : null;
                if (dflt is { } d) CheckDefault(issues, $"{where} default", d, own, parentFields);
                if (server is not null) CheckServerArgs(issues, where, server, own);
                if (detail is not null) CheckDetail(issues, where, detail, src, srcs.TryGetValue(src, out var dsb) ? dsb.Row.Role : null, own, parentFields);
                if (pull is not null)
                {
                    var intoSrc = srcs.TryGetValue(pull.Into, out var isrc) ? isrc.Row : null;
                    if (intoSrc is null || intoSrc.Role != "LINE" || intoSrc.ParentSrc != src)
                        issues.Error(where, $"pull into '{pull.Into}', which is not a line source of '{src}'");
                    else
                    {
                        foreach (var t in pull.Map.Keys.Where(t => !(ids.GetValueOrDefault(pull.Into) ?? []).Contains(t)))
                            issues.Error(where, $"pull maps '{t}', which is not a field of '{pull.Into}'");
                        if (pull.Qty is { } q && fldRows.FirstOrDefault(x => x.Src == pull.Into && x.Id == q) is { } qf
                            && qf.Widget is not ("number" or "money" or "qty"))
                            issues.Error(where, $"pull qty '{q}' must be a number field (it is a {qf.Widget})");
                    }
                }
                if (fill is { ValueKind: JsonValueKind.Object } fo)
                    foreach (var p in fo.EnumerateObject().Where(p => !own.Contains(p.Name) || p.Name == f.Id))
                        issues.Error(where, $"lookup fill targets '{p.Name}', which is not another field of this source");
                if (f.Lookup is not null)
                {
                    // Every param of the list must be fed by a field, or the list is always empty.
                    if (lookups.TryGetValue(f.Lookup, out var fl))
                        CheckLookupDeps(issues, where, f.Id, deps, fl, d => own.Contains(d)
                            || (d.StartsWith("$parent.", StringComparison.Ordinal) && parentFields?.Contains(d[8..]) == true));
                }
                else if (deps is { } dp)
                {
                    // The item / UOM pickers take their dependencies by fixed names (itemCode, locn); a
                    // text field may take the picked item's name ({"param":"itemName","field":"<item field>"}).
                    var allowed = f.Widget is "item" or "uom" ? new HashSet<string>(StringComparer.Ordinal) { "itemCode", "locn" }
                        : f.Widget is "text" or "textarea" ? new HashSet<string>(StringComparer.Ordinal) { "itemName" }
                        : null;
                    CheckDeps(issues, where, dp, own, allowed, parentFields);
                }
                CheckLogic(issues, $"{where} visible rule", visible, src, srcs, ids);
                CheckLogic(issues, $"{where} readonly rule", ro, src, srcs, ids);
                CheckLogic(issues, $"{where} required rule", req, src, srcs, ids);
                CheckLogic(issues, $"{where} calc", calc, src, srcs, ids);
            });

            var required = f.ReqYn == "Y";
            // A mirror copies another field's value; a toggle always saves on or off.
            var hasValueSource = dflt is not null || f.MirrorFrom is not null || f.Widget == "toggle" || calc is not null
                || (scr.Hook is not null && f.HiddenYn == "Y")   // a hidden field on a hooked screen is the hook's to fill
                || (scr.Hook is not null && _hookFills.GetValueOrDefault(scr.Hook)?.Contains(f.Id) == true)   // …as is one it says it fills
                || behaviourFills.Contains($"{f.Src}.{f.Id}");   // …or one a behaviour sets
            if (col is { Nullable: false, HasDefault: false } && !required && column is not null && !sb.IsSystemColumn(column) && !hasValueSource)
                issues.Warn(where, $"{column} is NOT NULL with no default — mark it required or give it a default");
            if (f.HiddenYn == "Y" && required && !hasValueSource)
                issues.Warn(where, "hidden + required with no default: users can never fill it");

            fields.Add(new UiFieldDef
            {
                Id = f.Id, Source = f.Src, Column = column,
                Label = LocalText.Of(f.LabelEn, f.LabelAr) ?? new LocalText(GuessLabel(column, f.Id, sb.TableCols), null),
                Widget = f.Widget, Section = f.Sec, Seq = f.Seq, Span = f.Span, Required = required, ReadOnly = f.RoFlag,
                Hidden = f.HiddenYn == "Y", Upper = f.UpperYn == "Y" && col?.Kind != "number", MaxLength = maxLen,
                Min = f.MinVal, Max = f.MaxVal, Pattern = f.Pattern, Format = f.Format,
                Placeholder = LocalText.Of(f.PlaceholderEn, f.PlaceholderAr), Help = LocalText.Of(f.HelpEn, f.HelpAr),
                Default = dflt, MirrorFrom = f.MirrorFrom, Lookup = f.Lookup, LookupDeps = deps, LookupFill = fillMap, Pull = pull, Server = server, Detail = detail, Options = options,
                VisibleRule = visible, ReadOnlyRule = ro, RequiredRule = req, Calc = calc, FlagValues = flagValues,
                InList = f.InListYn == "Y", ListSeq = f.InListYn == "Y" ? f.ListSeq ?? f.Seq : null, ListWidth = f.ListWidth,
                ListKind = f.ListKind, ListLabel = LocalText.Of(f.ListLabelEn, f.ListLabelAr), Secondary = f.SecondaryYn == "Y", Searchable = f.SearchableYn == "Y", Total = f.Total,
            });
        }

        var fieldIds = fields.GroupBy(f => f.Source)
            .ToDictionary(g => g.Key, g => g.Select(f => f.Id).ToHashSet(StringComparer.Ordinal), StringComparer.Ordinal);
        foreach (var check in pending) check(fieldIds);
        CheckLookupChains(issues, fields, lookups, dict, srcs);

        // ── Sources (pass 2: what needs the fields) ────────────────────────────
        foreach (var sb in srcs.Values.Where(s => s.TableCols is not null))
        {
            CheckLogic(issues, $"{sb.Where} lock rule", sb.LockRule, sb.Row.Id, srcs, fieldIds);
            if (sb.Row.ParentSrc is { } parentId)
                foreach (var link in sb.Links.Where(l => !fields.Any(f => f.Source == parentId && f.Column == l.ParentColumn)))
                    issues.Error(sb.Where, $"link column {link.ParentColumn} must be a field of '{parentId}' so its value is known when lines are saved");
            var own = fields.Where(f => f.Source == sb.Row.Id).ToList();
            var byColumn = own.Where(f => f.Column is not null).GroupBy(f => f.Column!).ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
            foreach (var k in sb.Keys.Where(k => !byColumn.ContainsKey(k)))
                issues.Error(sb.Where, $"key column {k} must be a field so rows can be addressed");

            foreach (var term in (sb.Row.OrderBy ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                var parts = term.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                var desc = parts.Length == 2 && parts[1].Equals("desc", StringComparison.OrdinalIgnoreCase);
                if (parts.Length > 2 || (parts.Length == 2 && !desc && !parts[1].Equals("asc", StringComparison.OrdinalIgnoreCase)))
                    issues.Error(sb.Where, $"order term '{term}' must be '<fieldId> [asc|desc]'");
                else if (own.All(f => f.Id != parts[0] || f.Column is null))
                    issues.Error(sb.Where, $"orders by '{parts[0]}', which is not a column field of this source");
                else sb.Order.Add(new UiOrderDef(parts[0], desc));
            }

            if (!(sb.Row.ReadOnlyYn == "Y"))
                foreach (var (name, info) in sb.TableCols!)
                    if (info is { Nullable: false, HasDefault: false } && !byColumn.ContainsKey(name) && !sb.IsSystemColumn(name)
                        && !sb.TriggerFilled.Contains(name) && scr.Hook is null)
                        issues.Warn(sb.Where, $"inserts will fail: {name} is NOT NULL with no default and isn't on the screen (add a field with a default, or a hook)");

            if (sb.Rows > BigTableRows)
                foreach (var f in own.Where(f => f.Searchable && f.Column is not null && !sb.Indexed.Contains(f.Column)))
                    issues.Warn($"field '{f.Id}'", $"{sb.Table} has ~{sb.Rows:N0} rows and {f.Column} is not the leading column of any index — searches will scan the table");
        }

        // ── Display field ──────────────────────────────────────────────────────
        // Default: the first text list column that isn't a key (e.g. the name, not the code).
        var mainFields = fields.Where(f => f.Source == "main").ToList();
        srcs.TryGetValue("main", out var mainSb);
        var display = scr.DisplayFld
            ?? mainFields.FirstOrDefault(f => f.InList && f.Column is not null && mainSb is not null
                && mainSb.TableCols?.GetValueOrDefault(f.Column)?.Kind == "string" && !mainSb.Keys.Contains(f.Column))?.Id
            ?? mainFields.FirstOrDefault()?.Id;
        if (display is null || mainFields.All(f => f.Id != display)) issues.Error("screen", $"display field '{display}' is not a main field");

        // ── Actions ────────────────────────────────────────────────────────────
        var procTargets = actRows.Where(a => a.ActType == "PROC").Select(a => Norm(a.Target)).ToList();
        var procs = procTargets.Count == 0 ? new HashSet<string>() :
            (await _sql.QueryAsync<string>(ProceduresSql, new { objs = procTargets.Select(p => p.Split('.')[0]).Distinct().ToList() }, ct)).ToHashSet();
        // The IN parameters of each procedure a button runs, so a mistyped parameter is caught here, not at run time.
        var procArgs = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        if (procTargets.Count > 0)
            foreach (var g in (await _sql.QueryAsync<ProcArgRow>(ProcedureArgsSql,
                         new { objs = procTargets.Select(p => p.Split('.')[^1]).Distinct().ToList() }, ct))
                     .GroupBy(a => a.PackageName is null ? a.ObjectName : $"{a.PackageName}.{a.ObjectName}", StringComparer.Ordinal))
                procArgs[g.Key] = g.Select(a => a.ArgumentName).ToHashSet(StringComparer.Ordinal);

        var navTargets = actRows.Where(a => a.ActType == "NAVIGATE").Select(a => a.Target).Distinct().ToList();
        var screens = navTargets.Count == 0 ? new HashSet<string>() :
            (await _sql.QueryAsync<string>(ScreenIdsSql, new { ids = navTargets }, ct)).ToHashSet();
        var actions = new List<UiActionDef>();
        foreach (var a in actRows)
        {
            var where = $"action '{a.Id}'";
            var target = a.Target.Trim();
            switch (a.ActType)
            {
                case "BUILTIN" when !UiRegistry.BuiltinActions.Contains(target):
                    issues.Error(where, $"'{target}' is not a built-in action ({string.Join(", ", UiRegistry.BuiltinActions)})"); break;
                case "PROC":
                    target = Norm(target);
                    if (!ProcRx().IsMatch(target) || !procs.Contains(target)) issues.Error(where, $"procedure {target} does not exist in this schema");
                    break;
                // A field action ("+ Attach …" under a dropdown) names a handler in code (UiFieldActions); any other HOOK a screen hook.
                case "HOOK" when a.Place == "FIELD" ? !UiFieldActions.All.ContainsKey(target) : !_hooks.Contains(target):
                    issues.Error(where, a.Place == "FIELD"
                        ? $"'{target}' is not a field action ({string.Join(", ", UiFieldActions.All.Keys)})"
                        : $"hook '{target}' is not registered"); break;
                case "NAVIGATE" when !screens.Contains(target):
                    issues.Error(where, $"screen '{target}' does not exist"); break;
                // An API path that returns the document (e.g. a PDF); {field} placeholders take the row's values.
                case "REPORT":
                    if (!ReportRx().IsMatch(target)) issues.Error(where, "a REPORT target is an API path like /api/invoices/{invhSysId}/print");
                    else foreach (var ph in Regex.Matches(target, @"\{([A-Za-z0-9]+)\}").Select(m => m.Groups[1].Value)
                                     .Where(ph => !(fieldIds.GetValueOrDefault("main") ?? []).Contains(ph)))
                        issues.Error(where, $"REPORT target names '{ph}', which is not a field of main");
                    break;
            }
            var prm = Json(issues, $"{where} params", a.ParamsJson);
            if (a.Place == "FIELD")
            {
                if (a.ActType != "HOOK") issues.Error(where, "a FIELD action runs a field action: ACT_TYPE = 'HOOK'");
                else CheckFieldActionParams(issues, where, prm, target, fields);
            }
            else if (prm is { } pj) CheckActionParams(issues, where, pj, fieldIds.GetValueOrDefault("main") ?? []);
            // PROC params are bound by name (ARG => :value), so each key must be a plain argument name.
            if (prm is { ValueKind: JsonValueKind.Object } pl && pl.TryGetProperty(LabelRuleKey, out var labelRule))
                CheckLogic(issues, $"{where} label rule", labelRule, "main", srcs, fieldIds);
            if (a.ActType == "PROC" && prm is { ValueKind: JsonValueKind.Object } pn)
                foreach (var p in pn.EnumerateObject().Where(p => p.Name != LabelRuleKey))
                {
                    if (!ArgRx().IsMatch(p.Name)) { issues.Error(where, $"'{p.Name}' is not a procedure argument name"); continue; }
                    // Known procedure: the name must be one of its IN parameters, or the call fails at run time.
                    if (procArgs.TryGetValue(target, out var known) && !known.Contains(p.Name))
                        issues.Error(where, $"{target} has no parameter '{p.Name}' (it takes {(known.Count == 0 ? "none" : string.Join(", ", known.Order(StringComparer.Ordinal)))})");
                }
            var enable = Json(issues, $"{where} enable rule", a.EnableRule);
            CheckLogic(issues, $"{where} enable rule", enable, "main", srcs, fieldIds);
            actions.Add(new UiActionDef
            {
                Id = a.Id, Label = LocalText.Of(a.LabelEn, a.LabelAr), Icon = a.Icon, Place = a.Place, Type = a.ActType, Target = target,
                Params = prm, Confirm = LocalText.Of(a.ConfirmEn, a.ConfirmAr), EnableRule = enable, Perm = a.Perm, Seq = a.Seq,
            });
        }

        // ── Menu links ─────────────────────────────────────────────────────────
        var menus = new List<UiMenuLink>();
        if (menuRows.Count > 0)
        {
            var known = (await _sql.QueryAsync<string>(MenuIdsSql, new { ids = menuRows.Select(m => m.MenuId).ToList() }, ct)).ToHashSet();
            foreach (var m in menuRows)
            {
                var where = $"menu '{m.MenuId}'";
                if (!known.Contains(m.MenuId)) issues.Error(where, "is not in ADM_MENU");
                var prm = Json(issues, $"{where} params", m.ParamsJson);
                if (prm is { } p && (p.ValueKind != JsonValueKind.Object
                    || (p.TryGetProperty("txnCode", out var t) && t.ValueKind != JsonValueKind.String)))
                    issues.Error(where, "MS_PARAMS must be a JSON object; txnCode must be a string");
                menus.Add(new UiMenuLink(m.MenuId, prm));
            }
        }

        // ── Overrides ──────────────────────────────────────────────────────────
        var overrides = new List<UiOverrideDef>();
        var menuIds = menus.Select(m => m.MenuId).ToHashSet(StringComparer.Ordinal);
        foreach (var o in ovrRows)
        {
            var where = $"override #{o.SysId} ({o.TargetType} {o.TargetId} @ {o.Scope}={o.ScopeVal})";
            var targetOk = o.TargetType switch
            {
                "SCREEN" => o.TargetId is null,
                "SECTION" => o.TargetId is not null && secKinds.ContainsKey(o.TargetId),
                "ACTION" => o.TargetId is not null && actions.Any(a => a.Id == o.TargetId),
                "FIELD" => o.TargetId is not null && FieldTarget(o.TargetId) is var (s, fid) && fieldIds.GetValueOrDefault(s)?.Contains(fid) == true,
                _ => false,
            };
            if (!targetOk) { issues.Error(where, "target does not exist"); continue; }
            if (o.Scope == "MENU" && !menuIds.Contains(o.ScopeVal))
                issues.Warn(where, $"menu {o.ScopeVal} is not linked to this screen, so this never applies");
            var props = Json(issues, $"{where} props", o.PropsJson);
            if (props is not { ValueKind: JsonValueKind.Object } pr) { issues.Error(where, "OVR_PROPS must be a JSON object"); continue; }
            CheckOverrideProps(issues, where, o.TargetType, pr, secKinds, fieldIds.GetValueOrDefault("main") ?? []);
            overrides.Add(new UiOverrideDef(o.TargetType, o.TargetId, o.Scope, o.ScopeVal, pr));
        }

        if (scr.Component is not null && !UiRegistry.Components.Contains(scr.Component))
            issues.Error("screen", $"component '{scr.Component}' is not registered");
        if (scr.Hook is not null && !_hooks.Contains(scr.Hook))
            issues.Error("screen", $"hook '{scr.Hook}' is not registered");
        var behaviours = UiBehaviours.Validate(behaviourJson, issues.Error, s => fieldIds.GetValueOrDefault(s), s => srcs.GetValueOrDefault(s)?.Row.Role,
            t => dict.GetValueOrDefault(t));

        if (issues.Errors.Count > 0) return new UiCompileResult(null, issues.Errors, issues.Warnings);

        var def = new UiScreenDef
        {
            Id = scr.Id, Kind = scr.Kind, Title = new LocalText(scr.TitleEn, scr.TitleAr),
            Subtitle = LocalText.Of(scr.SubtitleEn, scr.SubtitleAr), Icon = scr.Icon, Component = scr.Component, Hook = scr.Hook,
            DisplayField = display!, PageSize = scr.PageSize,
            Sources = srcs.Values.OrderBy(s => s.Row.Seq).ThenBy(s => s.Row.Id, StringComparer.Ordinal).Select(s => s.Build()).ToList(),
            Sections = sections, Fields = fields, Actions = actions,
            Lookups = lookups.Values.OrderBy(l => l.Id, StringComparer.Ordinal).ToList(),
            Overrides = overrides, Menus = menus, Behaviours = behaviours,
        };
        return new UiCompileResult(def, issues.Errors, issues.Warnings);
    }

    /// <summary>
    /// One UI_LOOKUP row on its own — the designer's "Try it" on a list that isn't saved yet. The same
    /// checks a screen's compile runs on it; the row's params need no fields here.
    /// </summary>
    public async Task<(UiLookupDef? Lookup, IReadOnlyList<string> Errors, IReadOnlyList<string> Warnings)> CompileLookupAsync(LookupRow row, CancellationToken ct)
    {
        var issues = new Issues();
        var table = Norm(row.SourceName);
        var dict = new Dictionary<string, Dictionary<string, UiColumnInfo>>(StringComparer.Ordinal);
        var rows = new Dictionary<string, long?>(StringComparer.Ordinal);
        if (!IdentRx().IsMatch(table)) issues.Error($"lookup '{row.Id}'", $"'{row.SourceName}' is not a valid table name");
        else
            foreach (var (t, facts) in await _dictionary.FactsAsync(_sql, [table], ct))
            {
                if (facts.Columns.Count > 0) dict[t] = facts.Columns;
                rows[t] = facts.Rows;
            }
        var def = issues.Errors.Count == 0 ? CompileLookup(row, dict, rows, issues) : null;
        return (issues.Errors.Count == 0 ? def : null, issues.Errors, issues.Warnings);
    }

    /// <summary>A lookup row checked against the data dictionary: its table, every column it names, its filter and cache mode.</summary>
    private static UiLookupDef? CompileLookup(LookupRow l, IReadOnlyDictionary<string, Dictionary<string, UiColumnInfo>> dict,
        IReadOnlyDictionary<string, long?> rowEstimates, Issues issues)
    {
        var where = $"lookup '{l.Id}'";
        if (l.Frz == "Y") { issues.Error(where, "is frozen"); return null; }
        var table = Norm(l.SourceName);
        if (!dict.TryGetValue(table, out var cols)) { issues.Error(where, $"table or view {table} does not exist in this schema"); return null; }
        bool Col(string? c, string what)
        {
            if (cols.ContainsKey(Norm(c))) return true;
            issues.Error(where, $"{what} {Norm(c)} is not a column of {table}");
            return false;
        }
        Col(l.ValueCol, "value column");
        Col(l.LabelCol, "label column");
        var extras = SplitIdents(l.ExtraCols).Where(c => Col(c, "extra column")).ToList();
        string? comp = null;
        if (!string.IsNullOrWhiteSpace(l.CompCol) && Col(l.CompCol, "company column")) comp = Norm(l.CompCol);
        string? order = null;
        if (!string.IsNullOrWhiteSpace(l.OrderCol) && Col(l.OrderCol, "order column")) order = Norm(l.OrderCol);
        string? labelAr = null;
        if (!string.IsNullOrWhiteSpace(l.LabelArCol) && Col(l.LabelArCol, "Arabic label column")) labelAr = Norm(l.LabelArCol);
        var display = string.IsNullOrWhiteSpace(l.Display) ? "CODE_NAME" : Norm(l.Display);
        if (!UiLookupRules.DisplayModes.Contains(display))
            issues.Error(where, $"display '{l.Display}' must be one of {string.Join(", ", UiLookupRules.DisplayModes)}");
        if (l.CacheMode is not ("STATIC" or "COMPANY" or "NONE")) issues.Error(where, $"cache '{l.CacheMode}' must be STATIC, COMPANY or NONE");
        if (l.MaxRows is < 1 or > 500) issues.Error(where, "max rows must be between 1 and 500");
        var filter = ParseFilter(issues, $"{where} filter", Json(issues, $"{where} filter", l.FilterJson), allowParams: true,
            c => Col(c, "filter column"));
        foreach (var problem in UiLookupRules.FilterProblems(filter)) issues.Error(where, problem);
        if (l.CacheMode == "STATIC" && (comp is not null || filter.Any(f => f.Ctx is not null)))
            issues.Error(where, "a company/context-filtered lookup can't be cached STATIC (every company would share one list) — use COMPANY or NONE");
        if (l.CacheMode == "COMPANY" && filter.Any(f => f.Ctx is not null && f.Ctx != "compCode"))
            issues.Error(where, "a lookup filtered per user can't be cached per company (one user's list would be shown to another) — use NONE");
        if (l.CacheMode == "NONE" && l.MinChars == 0 && rowEstimates.GetValueOrDefault(table) > 5_000)
            issues.Warn(where, $"{table} has ~{rowEstimates[table]:N0} rows; set LKP_MIN_CHARS so typing narrows the search");

        return new UiLookupDef
        {
            Id = l.Id, Source = table, ValueColumn = Norm(l.ValueCol), LabelColumn = Norm(l.LabelCol), ExtraColumns = extras,
            CompanyColumn = comp, Filter = filter, OrderColumn = order, Cache = l.CacheMode, MinChars = l.MinChars, MaxRows = l.MaxRows,
            LabelArColumn = labelAr, Display = display,
        };
    }

    /// <summary>A lookup field's FLD_LOOKUP_DEPS: well-formed, every dep real, every param of the list fed (<see cref="UiLookupRules.DepProblems"/>).</summary>
    private static void CheckLookupDeps(Issues issues, string where, string fieldId, JsonElement? deps, UiLookupDef lookup, Func<string, bool> fieldExists)
    {
        if (deps is { } dj && (dj.ValueKind != JsonValueKind.Array || dj.GetArrayLength() != UiLookupRules.Deps(dj).Count))
        {
            issues.Error(where, "FLD_LOOKUP_DEPS must be an array of {\"param\":…, \"field\":…}");
            return;
        }
        foreach (var problem in UiLookupRules.DepProblems(fieldId, UiLookupRules.Deps(deps), UiLookupRules.ParamColumns(lookup.Filter), fieldExists))
            issues.Error(where, problem);
    }

    /// <summary>
    /// Across a screen's lookup fields: no dependency cycles (Country → City → Country can never be
    /// filled in), and values that can be compared — the list's code column with the field's column,
    /// each parent field's column with the filter column it feeds.
    /// </summary>
    private static void CheckLookupChains(Issues issues, IReadOnlyList<UiFieldDef> fields, IReadOnlyDictionary<string, UiLookupDef> lookups,
        IReadOnlyDictionary<string, Dictionary<string, UiColumnInfo>> dict, IReadOnlyDictionary<string, SrcBuild> srcs)
    {
        foreach (var group in fields.GroupBy(f => f.Source))
        {
            var parents = group.Where(f => f.Lookup is not null).ToDictionary(f => f.Id,
                f => (IReadOnlyList<string>)UiLookupRules.Deps(f.LookupDeps).Select(d => d.Field).Where(d => !d.StartsWith('$')).ToList(),
                StringComparer.Ordinal);
            foreach (var cycle in UiLookupRules.Cycles(parents))
                issues.Error(group.Key == "main" ? $"field '{cycle[0]}'" : $"field '{group.Key}.{cycle[0]}'",
                    $"its list depends on itself: {string.Join(" → ", cycle.Append(cycle[0]))}");
        }

        UiColumnInfo? ColumnOf(string? src, string fieldId)
        {
            var f = fields.FirstOrDefault(x => x.Source == src && x.Id == fieldId);
            return f?.Column is { } c && src is not null && srcs.TryGetValue(src, out var sb) ? sb.TableCols?.GetValueOrDefault(c) : null;
        }
        foreach (var f in fields.Where(f => f.Lookup is not null && f.Column is not null))
        {
            if (!lookups.TryGetValue(f.Lookup!, out var lk) || !dict.TryGetValue(lk.Source, out var lcols)) continue;
            var where = f.Source == "main" ? $"field '{f.Id}'" : $"field '{f.Source}.{f.Id}'";
            if (ColumnOf(f.Source, f.Id) is { } own && lcols.GetValueOrDefault(lk.ValueColumn) is { } vcol
                && UiLookupRules.Mismatch(vcol, own, $"{lk.Source}.{lk.ValueColumn}", f.Column!, checkLength: true) is { } m)
                issues.Warn(where, m);
            var paramCols = UiLookupRules.ParamColumns(lk.Filter);
            var parentSrc = srcs.GetValueOrDefault(f.Source)?.Row.ParentSrc;
            foreach (var d in UiLookupRules.Deps(f.LookupDeps))
            {
                if (!paramCols.TryGetValue(d.Param, out var fc) || lcols.GetValueOrDefault(fc) is not { } fcol) continue;
                var (ps, pid) = d.Field.StartsWith("$parent.", StringComparison.Ordinal) ? (parentSrc, d.Field[8..]) : (f.Source, d.Field);
                if (ColumnOf(ps, pid) is { } pcol
                    && UiLookupRules.Mismatch(pcol, fcol, $"field '{pid}'", $"{lk.Source}.{fc}", checkLength: false) is { } pm)
                    issues.Warn(where, pm);
            }
        }
    }

    // ── Validation helpers ──────────────────────────────────────────────────────

    private static (string Source, string Field) FieldTarget(string targetId)
    {
        var dot = targetId.IndexOf('.');
        return dot < 0 ? ("main", targetId) : (targetId[..dot], targetId[(dot + 1)..]);
    }

    private static string? AuditCol(SrcBuild sb, string? named, string suffix, Issues issues)
    {
        if (!string.IsNullOrWhiteSpace(named))
        {
            var c = Norm(named);
            return sb.Use(c, issues, "audit column") ? c : null;
        }
        // House convention: <PREFIX>_CR_UID etc. Only auto-pick an unambiguous match.
        var matches = sb.TableCols!.Keys.Where(k => k.EndsWith(suffix, StringComparison.Ordinal)).ToList();
        if (matches.Count != 1) return null;
        sb.Use(matches[0], issues, "audit column");
        return matches[0];
    }

    private static List<UiFilterDef> ParseFilter(Issues issues, string where, JsonElement? json, bool allowParams, Func<string, bool> columnOk)
    {
        var list = new List<UiFilterDef>();
        if (json is not { } j) return list;
        if (j.ValueKind != JsonValueKind.Array) { issues.Error(where, "must be a JSON array of {col, op, value|ctx|param}"); return list; }
        foreach (var e in j.EnumerateArray())
        {
            if (e.ValueKind != JsonValueKind.Object) { issues.Error(where, "each entry must be an object"); continue; }
            var col = Norm(Str(e, "col"));
            var op = (Str(e, "op") ?? "=").Trim().ToUpperInvariant();
            string? value = null;
            if (e.TryGetProperty("value", out var v))
            {
                if (v.ValueKind == JsonValueKind.String) value = v.GetString();
                else if (v.ValueKind == JsonValueKind.Number) value = v.GetRawText();
                else { issues.Error(where, $"value for {col} must be a string or number"); continue; }
            }
            var ctxVar = Str(e, "ctx");
            var param = Str(e, "param");
            var menu = Str(e, "menu");
            if (!IdentRx().IsMatch(col)) { issues.Error(where, $"'{col}' is not a valid column name"); continue; }
            if (!columnOk(col)) continue;
            if (!UiRegistry.FilterOps.Contains(op)) { issues.Error(where, $"operator '{op}' is not allowed"); continue; }
            var given = (value is null ? 0 : 1) + (ctxVar is null ? 0 : 1) + (param is null ? 0 : 1) + (menu is null ? 0 : 1);
            var nullTest = op is "IS NULL" or "IS NOT NULL";
            if (nullTest ? given != 0 : given != 1) { issues.Error(where, $"{col} {op} needs {(nullTest ? "no" : "exactly one")} value / ctx / param / menu"); continue; }
            if (menu is not null && !CamelRx().IsMatch(menu)) { issues.Error(where, $"menu param '{menu}' must be camelCase (e.g. txnCode)"); continue; }
            if (ctxVar is not null && !UiRegistry.ContextVars.Contains(ctxVar)) { issues.Error(where, $"unknown ctx '{ctxVar}'"); continue; }
            if (param is not null && (!allowParams || !CamelRx().IsMatch(param)))
            { issues.Error(where, allowParams ? $"param '{param}' must be camelCase" : "params are only allowed on lookups"); continue; }
            list.Add(new UiFilterDef(col, op, value, ctxVar, param, menu));
        }
        return list;
    }

    private static void CheckOptions(Issues issues, string where, JsonElement options)
    {
        if (options.ValueKind != JsonValueKind.Array || options.GetArrayLength() == 0)
        { issues.Error(where, "FLD_OPTIONS must be a non-empty array of {value, en, ar}"); return; }
        foreach (var o in options.EnumerateArray())
            if (o.ValueKind != JsonValueKind.Object || !o.TryGetProperty("value", out var v)
                || v.ValueKind is not (JsonValueKind.String or JsonValueKind.Number))
            { issues.Error(where, "every option needs a string or number \"value\""); return; }
    }

    /// <summary>
    /// {"const":…} {"ctx":"compCode"} {"field":"x"} {"today":true} {"now":true}
    /// {"menu":"txnCode"} — a param of the menu the screen was opened from
    /// {"parent":"x"}     — a field of the header (line sources only)
    /// {"docNo":"x"}      — the next document number (O_GEN_DOC_NO) for the txn code in field x
    /// </summary>
    private static void CheckDefault(Issues issues, string where, JsonElement d, IReadOnlySet<string> ownFields, IReadOnlySet<string>? parentFields = null)
    {
        if (d.ValueKind != JsonValueKind.Object || d.EnumerateObject().Count() != 1)
        { issues.Error(where, "must be one of {\"const\":…} {\"ctx\":…} {\"field\":…} {\"today\":true} {\"now\":true} {\"menu\":…} {\"parent\":…} {\"docNo\":…} {\"docNoOrMax\":…}"); return; }
        var p = d.EnumerateObject().First();
        var text = p.Value.ValueKind == JsonValueKind.String ? p.Value.GetString()! : null;
        var ok = p.Name switch
        {
            "const" => p.Value.ValueKind is JsonValueKind.String or JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False,
            "ctx" => text is not null && UiRegistry.ContextVars.Contains(text),
            "field" => text is not null && ownFields.Contains(text),
            "today" or "now" => p.Value.ValueKind == JsonValueKind.True,
            "menu" => text is not null && CamelRx().IsMatch(text),
            "parent" => text is not null && parentFields?.Contains(text) == true,
            // docNoOrMax: O_GEN_DOC_NO, or the next number after the highest one used when the txn has no range.
            "docNo" or "docNoOrMax" => text is not null && ownFields.Contains(text),
            _ => false,
        };
        if (!ok) issues.Error(where, $"invalid default {d.GetRawText()}");
    }

    private static void CheckDeps(Issues issues, string where, JsonElement deps, IReadOnlySet<string> ownFields, IReadOnlySet<string>? lookupParams,
        IReadOnlySet<string>? parentFields = null)
    {
        if (lookupParams is null) { issues.Error(where, "FLD_LOOKUP_DEPS without FLD_LOOKUP"); return; }
        if (deps.ValueKind != JsonValueKind.Array) { issues.Error(where, "FLD_LOOKUP_DEPS must be an array of {param, field}"); return; }
        foreach (var d in deps.EnumerateArray())
        {
            var param = Str(d, "param");
            var field = Str(d, "field");
            if (param is null || !lookupParams.Contains(param)) issues.Error(where, $"lookup has no param '{param}'");
            // A line's dependency may come from its header: "$parent.ghLocnCode".
            var exists = field is not null && (ownFields.Contains(field)
                || (field.StartsWith("$parent.", StringComparison.Ordinal) && parentFields?.Contains(field[8..]) == true));
            if (!exists) issues.Error(where, $"lookup dep field '{field}' does not exist");
        }
    }

    private static void CheckActionParams(Issues issues, string where, JsonElement prm, IReadOnlySet<string> mainFields)
    {
        if (prm.ValueKind != JsonValueKind.Object) { issues.Error(where, "ACT_PARAMS must be an object"); return; }
        // "$label" is the button's text as a rule (Print → Printed), checked as JSON-Logic by the caller; never an argument.
        foreach (var p in prm.EnumerateObject().Where(p => p.Name != LabelRuleKey)) CheckDefault(issues, $"{where} param {p.Name}", p.Value, mainFields);
    }

    /// <summary>
    /// A field action's ACT_PARAMS: {"field": a main dropdown, "inputs": [main fields the small form asks for], "pick": the
    /// input the field takes afterwards, "args": {handler argument: default spec}} — every argument the handler needs.
    /// </summary>
    private static void CheckFieldActionParams(Issues issues, string where, JsonElement? prm, string target, IReadOnlyList<UiFieldDef> fields)
    {
        if (prm is not { ValueKind: JsonValueKind.Object } p) { issues.Error(where, "ACT_PARAMS of a FIELD action: {\"field\":…, \"inputs\":[…], \"pick\":…, \"args\":{…}}"); return; }
        var main = fields.Where(f => f.Source == "main").ToDictionary(f => f.Id, StringComparer.Ordinal);
        var own = main.Keys.ToHashSet(StringComparer.Ordinal);
        if (Str(p, "field") is not { } field || !main.TryGetValue(field, out var fd) || fd.Lookup is null)
            issues.Error(where, "\"field\" must be a dropdown (a field with a lookup) of main");
        var inputs = p.TryGetProperty("inputs", out var ij) && ij.ValueKind == JsonValueKind.Array
            ? ij.EnumerateArray().Select(e => e.ValueKind == JsonValueKind.String ? e.GetString()! : "").ToList() : [];
        foreach (var i in inputs.Where(i => !own.Contains(i))) issues.Error(where, $"input '{i}' is not a field of main");
        if (Str(p, "pick") is not { } pick || !inputs.Contains(pick)) issues.Error(where, "\"pick\" must be one of \"inputs\"");
        if (!p.TryGetProperty("args", out var aj) || aj.ValueKind != JsonValueKind.Object) { issues.Error(where, "\"args\" must be an object"); return; }
        if (!UiFieldActions.All.TryGetValue(target, out var h)) return;
        foreach (var arg in aj.EnumerateObject())
        {
            if (!h.Required.Contains(arg.Name) && !h.Optional.Contains(arg.Name))
                issues.Error(where, $"{target} takes no argument '{arg.Name}' (it takes {string.Join(", ", h.Required.Concat(h.Optional))})");
            CheckDefault(issues, $"{where} arg {arg.Name}", arg.Value, own);
        }
        foreach (var r in h.Required.Where(r => !aj.TryGetProperty(r, out _))) issues.Error(where, $"{target} needs argument '{r}'");
    }

    /// <summary>ACT_PARAMS key holding the button's label as JSON-Logic over the record ("Printed" once printed).</summary>
    public const string LabelRuleKey = "$label";

    /// <summary>
    /// JSON-Logic: every object must be a single known operator, and every {"var":…} must name a
    /// field of the same source, "$parent.&lt;field&gt;" (child/line sources) or "$ctx.&lt;name&gt;".
    /// </summary>
    private static void CheckLogic(Issues issues, string where, JsonElement? rule, string source,
        IReadOnlyDictionary<string, SrcBuild> srcs, IReadOnlyDictionary<string, HashSet<string>> fieldIds)
    {
        if (rule is not { } r) return;
        var own = fieldIds.GetValueOrDefault(source) ?? [];
        var parent = srcs.TryGetValue(source, out var sb) ? sb.Row.ParentSrc : null;
        Walk(r);

        void Walk(JsonElement e)
        {
            if (e.ValueKind == JsonValueKind.Array) { foreach (var x in e.EnumerateArray()) Walk(x); return; }
            if (e.ValueKind != JsonValueKind.Object) return;
            var props = e.EnumerateObject().ToList();
            if (props.Count != 1 || !UiLogic.Ops.Contains(props[0].Name))
            { issues.Error(where, $"not a JSON-Logic operator: {Trim(e.GetRawText())}"); return; }
            var (op, arg) = (props[0].Name, props[0].Value);
            if (op == "sumOf")
            {
                // Its two arguments are plain strings, a line source and one of its columns — not
                // {"var":…}, so they would otherwise go unchecked and silently total nothing.
                var sumSrc = arg.ValueKind == JsonValueKind.Array && arg.GetArrayLength() == 2
                    && arg[0].ValueKind == JsonValueKind.String && arg[1].ValueKind == JsonValueKind.String ? arg[0].GetString() : null;
                if (sumSrc is null) issues.Error(where, $"total: name the grid and the column to add up, as [\"items\", \"amount\"] — got {Trim(arg.GetRawText())}");
                else if (!srcs.ContainsKey(sumSrc)) issues.Error(where, $"totals '{sumSrc}', which is not a grid on this screen");
                else if (srcs[sumSrc].Row.Role == "CHILD")
                    issues.Error(where, $"can't total '{sumSrc}': its rows are saved one by one, so a save never sees them all");
                else if (fieldIds.GetValueOrDefault(sumSrc)?.Contains(arg[1].GetString()!) != true)
                    issues.Error(where, $"totals '{arg[1].GetString()}', which is not a column of {sumSrc}");
                return;
            }
            if (op == "var")
            {
                var name = arg.ValueKind == JsonValueKind.String ? arg.GetString()
                    : arg.ValueKind == JsonValueKind.Array && arg.GetArrayLength() > 0 && arg[0].ValueKind == JsonValueKind.String ? arg[0].GetString() : null;
                if (!VarOk(name)) issues.Error(where, $"refers to unknown '{name}'");
                if (arg.ValueKind == JsonValueKind.Array) foreach (var x in arg.EnumerateArray().Skip(1)) Walk(x);
                return;
            }
            Walk(arg);
        }

        bool VarOk(string? name) => name switch
        {
            null or "" => false,
            _ when name.StartsWith("$ctx.", StringComparison.Ordinal) => UiRegistry.ContextVars.Contains(name[5..]),
            _ when name.StartsWith("$parent.", StringComparison.Ordinal) =>
                parent is not null && fieldIds.GetValueOrDefault(parent)?.Contains(name[8..]) == true,
            _ => own.Contains(name),
        };
    }

    private static void CheckOverrideProps(Issues issues, string where, string targetType, JsonElement props,
        IReadOnlyDictionary<string, string> secKinds, IReadOnlySet<string> mainFields)
    {
        var allowed = UiRegistry.OverrideProps[targetType];
        foreach (var p in props.EnumerateObject())
        {
            if (!allowed.TryGetValue(p.Name, out var kind)) { issues.Error(where, $"'{p.Name}' can't be overridden on a {targetType}"); continue; }
            var v = p.Value;
            var ok = kind switch
            {
                "text" => v.ValueKind == JsonValueKind.Object && v.EnumerateObject().All(t => t.Name is "en" or "ar" && t.Value.ValueKind == JsonValueKind.String),
                "bool" => v.ValueKind is JsonValueKind.True or JsonValueKind.False,
                "number" => v.ValueKind == JsonValueKind.Number,
                "string" => v.ValueKind == JsonValueKind.String && (p.Name != "section" || secKinds.GetValueOrDefault(v.GetString()!) == "SECTION"),
                "readonly" => v.ValueKind is JsonValueKind.True or JsonValueKind.False || (v.ValueKind == JsonValueKind.String && v.GetString() == "NEW_ONLY"),
                _ => true,
            };
            if (!ok) issues.Error(where, $"bad value for '{p.Name}': {Trim(v.GetRawText())}");
            if (p.Name == "default" && ok) CheckDefault(issues, $"{where} default", v, mainFields);
        }
    }

    // ── Small helpers ──────────────────────────────────────────────────────────

    private static JsonElement? Json(Issues issues, string where, string? text)
    {
        try { return UiJson.Parse(text); }
        catch (JsonException e) { issues.Error(where, $"invalid JSON ({e.Message})"); return null; }
    }

    private static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>A label in a pull's JSON: "Item Pull", or {"en":"Item Pull","ar":"…"}.</summary>
    private static LocalText? PullText(Issues issues, string where, JsonElement pull, string name)
    {
        if (!pull.TryGetProperty(name, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        if (v.ValueKind == JsonValueKind.String) return LocalText.Of(v.GetString(), null);
        if (v.ValueKind == JsonValueKind.Object) return LocalText.Of(Str(v, "en"), Str(v, "ar"));
        issues.Error(where, $"pull {name} must be text or {{\"en\":…, \"ar\":…}}");
        return null;
    }

    private static string Norm(string? s) => (s ?? string.Empty).Trim().ToUpperInvariant();

    private static List<string> SplitIdents(string? list) =>
        (list ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(Norm).ToList();

    private static string Trim(string s) => s.Length <= 80 ? s : s[..77] + "...";

    /// <summary>
    /// A readable fallback label: COMP_SHORT_NAME on a table whose columns mostly start
    /// with COMP_ becomes "Short Name"; a virtual field id lineTotal becomes "Line Total".
    /// </summary>
    internal static string GuessLabel(string? column, string fieldId, IReadOnlyDictionary<string, UiColumnInfo>? tableCols)
    {
        if (column is null)
            return string.Concat(fieldId.Select((ch, i) => i == 0 ? char.ToUpperInvariant(ch).ToString() : char.IsUpper(ch) ? " " + ch : ch.ToString()));
        var parts = column.Split('_', StringSplitOptions.RemoveEmptyEntries).ToList();
        if (parts.Count > 1 && tableCols is { Count: > 0 })
        {
            var prefix = tableCols.Keys.Select(k => k.Split('_')[0]).GroupBy(p => p).OrderByDescending(g => g.Count()).First();
            if (prefix.Key == parts[0] && prefix.Count() * 2 >= tableCols.Count) parts.RemoveAt(0);
        }
        return string.Join(' ', parts.Select(p => p.Length <= 1 ? p : p[0] + p[1..].ToLowerInvariant()));
    }

    private sealed class Issues
    {
        public List<string> Errors { get; } = [];
        public List<string> Warnings { get; } = [];
        public void Error(string where, string msg) => Errors.Add($"{where}: {msg}");
        public void Warn(string where, string msg) => Warnings.Add($"{where}: {msg}");

        public UiCompileResult Fail(string where, string msg)
        {
            Error(where, msg);
            return new UiCompileResult(null, Errors, Warnings);
        }
    }

    /// <summary>A source being compiled; <see cref="Use"/> records every column it touches.</summary>
    private sealed class SrcBuild(SourceRow row, string table, string where)
    {
        public SourceRow Row { get; } = row;
        public string Table { get; } = table;
        public string Where { get; } = where;
        public Dictionary<string, UiColumnInfo>? TableCols { get; set; }
        public long? Rows { get; set; }
        public HashSet<string> Indexed { get; set; } = [];
        /// <summary>Columns a BEFORE INSERT trigger fills (CPT_SYS_ID from its sequence) — an insert needn't.</summary>
        public HashSet<string> TriggerFilled { get; set; } = [];
        public Dictionary<string, UiColumnInfo> Used { get; } = new(StringComparer.Ordinal);
        public List<string> Keys { get; } = [];
        public List<UiLinkDef> Links { get; } = [];
        public List<UiFilterDef> Filter { get; set; } = [];
        public List<UiOrderDef> Order { get; } = [];
        public string KeyGen { get; set; } = "NONE";
        public string? Comp { get; set; }
        public UiAuditCols Audit { get; set; } = new(null, null, null, null);
        public JsonElement? LockRule { get; set; }

        public bool Use(string column, Issues issues, string what)
        {
            if (TableCols is not null && TableCols.TryGetValue(column, out var info))
            {
                Used[column] = info;
                return true;
            }
            issues.Error(Where, $"{what} {column} is not a column of {Table}");
            return false;
        }

        /// <summary>Columns the engine fills itself, so they needn't be on the form.</summary>
        public bool IsSystemColumn(string column) =>
            column == Comp || Links.Any(l => l.Column == column)
            || column == Audit.CreatedBy || column == Audit.CreatedAt || column == Audit.UpdatedBy || column == Audit.UpdatedAt
            || (KeyGen != "NONE" && Keys.Contains(column));

        public UiSourceDef Build() => new()
        {
            Id = Row.Id, Role = Row.Role, Table = Table, KeyColumns = Keys, ParentSource = Row.ParentSrc, Links = Links, KeyGen = KeyGen,
            CompanyColumn = Comp, Filter = Filter, OrderBy = Order, ReadOnly = Row.ReadOnlyYn == "Y", Audit = Audit,
            Columns = Used.OrderBy(c => c.Key, StringComparer.Ordinal).ToDictionary(c => c.Key, c => c.Value), RowEstimate = Rows,
            LockRule = LockRule, LockMessage = LocalText.Of(Row.LockMsgEn, Row.LockMsgAr), MinRows = Row.MinRows,
        };
    }

    // ── Draft rows (Dapper maps the upper-case aliases case-insensitively) ─────

    private sealed class ProcArgRow
    {
        public string ObjectName { get; set; } = "";
        public string? PackageName { get; set; }
        public string ArgumentName { get; set; } = "";
    }

    private sealed class ScreenRow
    {
        public string Id { get; set; } = "";
        public string Kind { get; set; } = "";
        public string TitleEn { get; set; } = "";
        public string? TitleAr { get; set; }
        public string? SubtitleEn { get; set; }
        public string? SubtitleAr { get; set; }
        public string? Icon { get; set; }
        public string? Component { get; set; }
        public string? Hook { get; set; }
        public string? DisplayFld { get; set; }
        public int PageSize { get; set; }
        public string Frz { get; set; } = "N";
        public string? Behaviours { get; set; }
    }

    private sealed class SourceRow
    {
        public string Id { get; set; } = "";
        public string Role { get; set; } = "";
        public int Seq { get; set; }
        public string TableName { get; set; } = "";
        public string KeyCols { get; set; } = "";
        public string? ParentSrc { get; set; }
        public string? LinkCols { get; set; }
        public string? KeyGen { get; set; }
        public string? CompCol { get; set; }
        public string? FilterJson { get; set; }
        public string? OrderBy { get; set; }
        public string ReadOnlyYn { get; set; } = "N";
        public string? CrUidCol { get; set; }
        public string? CrDtCol { get; set; }
        public string? UpdUidCol { get; set; }
        public string? UpdDtCol { get; set; }
        public string? LockRule { get; set; }
        public string? LockMsgEn { get; set; }
        public string? LockMsgAr { get; set; }
        public int? MinRows { get; set; }
    }

    private sealed class SectionRow
    {
        public string Id { get; set; } = "";
        public string Kind { get; set; } = "";
        public string? ParentId { get; set; }
        public string? TitleEn { get; set; }
        public string? TitleAr { get; set; }
        public int Seq { get; set; }
        public int Cols { get; set; }
        public string? Src { get; set; }
        public string? Component { get; set; }
        public string? Icon { get; set; }
        public string OnCreateYn { get; set; } = "Y";
        public string CollapsedYn { get; set; } = "N";
        public string? VisibleRule { get; set; }
        public string Frz { get; set; } = "N";
    }

    private sealed class FieldRow
    {
        public string Src { get; set; } = "";
        public string Id { get; set; } = "";
        public string? ColumnName { get; set; }
        public string? LabelEn { get; set; }
        public string? LabelAr { get; set; }
        public string Widget { get; set; } = "text";
        public string? Sec { get; set; }
        public int Seq { get; set; }
        public int Span { get; set; }
        public string ReqYn { get; set; } = "N";
        public string RoFlag { get; set; } = "N";
        public string HiddenYn { get; set; } = "N";
        public string UpperYn { get; set; } = "N";
        public int? MaxLen { get; set; }
        public decimal? MinVal { get; set; }
        public decimal? MaxVal { get; set; }
        public string? Pattern { get; set; }
        public string? Format { get; set; }
        public string? PlaceholderEn { get; set; }
        public string? PlaceholderAr { get; set; }
        public string? HelpEn { get; set; }
        public string? HelpAr { get; set; }
        public string? DefaultJson { get; set; }
        public string? MirrorFrom { get; set; }
        public string? Lookup { get; set; }
        public string? LookupDeps { get; set; }
        public string? LookupFill { get; set; }
        public string? Pull { get; set; }
        public string? Server { get; set; }
        public string? Detail { get; set; }
        public string? Options { get; set; }
        public string? VisibleRule { get; set; }
        public string? ReadOnlyRule { get; set; }
        public string? RequiredRule { get; set; }
        public string? Calc { get; set; }
        public string? FlagValues { get; set; }
        public string InListYn { get; set; } = "N";
        public int? ListSeq { get; set; }
        public int? ListWidth { get; set; }
        public string? ListKind { get; set; }
        public string SecondaryYn { get; set; } = "N";
        public string SearchableYn { get; set; } = "N";
        public string? Total { get; set; }
        public string? ListLabelEn { get; set; }
        public string? ListLabelAr { get; set; }
    }

    private sealed class ActionRow
    {
        public string Id { get; set; } = "";
        public string? LabelEn { get; set; }
        public string? LabelAr { get; set; }
        public string? Icon { get; set; }
        public string Place { get; set; } = "";
        public string ActType { get; set; } = "";
        public string Target { get; set; } = "";
        public string? ParamsJson { get; set; }
        public string? ConfirmEn { get; set; }
        public string? ConfirmAr { get; set; }
        public string? EnableRule { get; set; }
        public string Perm { get; set; } = "";
        public int Seq { get; set; }
    }

    private sealed class OverrideRow
    {
        public long SysId { get; set; }
        public string TargetType { get; set; } = "";
        public string? TargetId { get; set; }
        public string Scope { get; set; } = "";
        public string ScopeVal { get; set; } = "";
        public string PropsJson { get; set; } = "";
    }

    private sealed class MenuRow
    {
        public string MenuId { get; set; } = "";
        public string? ParamsJson { get; set; }
    }

    /// <summary>A UI_LOOKUP row, as stored (the designer's "Try it" builds one from its form).</summary>
    public sealed class LookupRow
    {
        public string Id { get; set; } = "";
        public string SourceName { get; set; } = "";
        public string ValueCol { get; set; } = "";
        public string LabelCol { get; set; } = "";
        public string? ExtraCols { get; set; }
        public string? CompCol { get; set; }
        public string? FilterJson { get; set; }
        public string? OrderCol { get; set; }
        public string CacheMode { get; set; } = "";
        public int MinChars { get; set; }
        public int MaxRows { get; set; }
        public string Frz { get; set; } = "N";
        public string? LabelArCol { get; set; }
        public string? Display { get; set; }
    }

    private sealed class ColumnRow
    {
        public string TableName { get; set; } = "";
        public string ColumnName { get; set; } = "";
        public string DataType { get; set; } = "";
        public int? CharLength { get; set; }
        public int? DataPrecision { get; set; }
        public int? DataScale { get; set; }
        public string Nullable { get; set; } = "Y";
        public int? DefaultLength { get; set; }
    }

    private sealed class TableStatRow
    {
        public string TableName { get; set; } = "";
        public long? NumRows { get; set; }
    }

    private sealed class IndexLeadRow
    {
        public string TableName { get; set; } = "";
        public string ColumnName { get; set; } = "";
    }

    // ── SQL (all bind-parameterised; identifiers here are the UI_* schema itself) ─

    private const string ScreenSql = """
        SELECT SCR_ID AS Id, SCR_KIND AS Kind, SCR_TITLE_EN AS TitleEn, SCR_TITLE_AR AS TitleAr,
               SCR_SUBTITLE_EN AS SubtitleEn, SCR_SUBTITLE_AR AS SubtitleAr, SCR_ICON AS Icon,
               SCR_COMPONENT AS Component, SCR_HOOK AS Hook, SCR_DISPLAY_FLD AS DisplayFld,
               SCR_PAGE_SIZE AS PageSize, SCR_FRZ_FLAG AS Frz, SCR_BEHAVIOURS AS Behaviours
          FROM UI_SCREEN WHERE SCR_ID = :id
        """;

    private const string SourcesSql = """
        SELECT SRC_ID AS Id, SRC_ROLE AS Role, SRC_SEQ AS Seq, SRC_TABLE AS TableName, SRC_KEY_COLS AS KeyCols,
               SRC_PARENT_SRC AS ParentSrc, SRC_LINK_COLS AS LinkCols, SRC_KEY_GEN AS KeyGen, SRC_COMP_COL AS CompCol,
               SRC_FILTER AS FilterJson, SRC_ORDER_BY AS OrderBy, SRC_READONLY AS ReadOnlyYn,
               SRC_CR_UID_COL AS CrUidCol, SRC_CR_DT_COL AS CrDtCol, SRC_UPD_UID_COL AS UpdUidCol, SRC_UPD_DT_COL AS UpdDtCol,
               SRC_LOCK_RULE AS LockRule, SRC_LOCK_MSG_EN AS LockMsgEn, SRC_LOCK_MSG_AR AS LockMsgAr, SRC_MIN_ROWS AS MinRows
          FROM UI_SOURCE WHERE SRC_SCR_ID = :id ORDER BY SRC_SEQ, SRC_ID
        """;

    private const string SectionsSql = """
        SELECT SEC_ID AS Id, SEC_KIND AS Kind, SEC_PARENT_ID AS ParentId, SEC_TITLE_EN AS TitleEn, SEC_TITLE_AR AS TitleAr,
               SEC_SEQ AS Seq, SEC_COLS AS Cols, SEC_SRC AS Src, SEC_COMPONENT AS Component, SEC_ICON AS Icon, SEC_ON_CREATE AS OnCreateYn,
               SEC_COLLAPSED AS CollapsedYn, SEC_VISIBLE_RULE AS VisibleRule, SEC_FRZ_FLAG AS Frz
          FROM UI_SECTION WHERE SEC_SCR_ID = :id ORDER BY SEC_SEQ, SEC_ID
        """;

    private const string FieldsSql = """
        SELECT FLD_SRC AS Src, FLD_ID AS Id, FLD_COLUMN AS ColumnName, FLD_LABEL_EN AS LabelEn, FLD_LABEL_AR AS LabelAr,
               FLD_WIDGET AS Widget, FLD_SEC AS Sec, FLD_SEQ AS Seq, FLD_SPAN AS Span, FLD_REQUIRED AS ReqYn,
               FLD_READONLY AS RoFlag, FLD_HIDDEN AS HiddenYn, FLD_UPPER AS UpperYn, FLD_MAX_LEN AS MaxLen,
               FLD_MIN AS MinVal, FLD_MAX AS MaxVal, FLD_PATTERN AS Pattern, FLD_FORMAT AS Format,
               FLD_PLACEHOLDER_EN AS PlaceholderEn, FLD_PLACEHOLDER_AR AS PlaceholderAr, FLD_HELP_EN AS HelpEn, FLD_HELP_AR AS HelpAr,
               FLD_DEFAULT AS DefaultJson, FLD_MIRROR_FROM AS MirrorFrom, FLD_LOOKUP AS Lookup, FLD_LOOKUP_DEPS AS LookupDeps, FLD_LOOKUP_FILL AS LookupFill, FLD_PULL AS Pull,
               FLD_OPTIONS AS Options, FLD_VISIBLE_RULE AS VisibleRule, FLD_READONLY_RULE AS ReadOnlyRule,
               FLD_REQUIRED_RULE AS RequiredRule, FLD_CALC AS Calc, FLD_FLAG_VALUES AS FlagValues, FLD_IN_LIST AS InListYn,
               FLD_LIST_SEQ AS ListSeq, FLD_LIST_WIDTH AS ListWidth, FLD_LIST_KIND AS ListKind, FLD_SECONDARY AS SecondaryYn,
               FLD_SEARCHABLE AS SearchableYn, FLD_TOTAL AS Total,
               FLD_LIST_LABEL_EN AS ListLabelEn, FLD_LIST_LABEL_AR AS ListLabelAr
          FROM UI_FIELD WHERE FLD_SCR_ID = :id AND FLD_FRZ_FLAG = 'N' ORDER BY FLD_SRC, FLD_SEQ, FLD_ID
        """;

    private const string ActionsSql = """
        SELECT ACT_ID AS Id, ACT_LABEL_EN AS LabelEn, ACT_LABEL_AR AS LabelAr, ACT_ICON AS Icon, ACT_PLACE AS Place,
               ACT_TYPE AS ActType, ACT_TARGET AS Target, ACT_PARAMS AS ParamsJson, ACT_CONFIRM_EN AS ConfirmEn,
               ACT_CONFIRM_AR AS ConfirmAr, ACT_ENABLE_RULE AS EnableRule, ACT_PERM AS Perm, ACT_SEQ AS Seq
          FROM UI_ACTION WHERE ACT_SCR_ID = :id AND ACT_FRZ_FLAG = 'N' ORDER BY ACT_SEQ, ACT_ID
        """;

    private const string OverridesSql = """
        SELECT OVR_SYS_ID AS SysId, OVR_TARGET_TYPE AS TargetType, OVR_TARGET_ID AS TargetId, OVR_SCOPE AS Scope,
               OVR_SCOPE_VAL AS ScopeVal, OVR_PROPS AS PropsJson
          FROM UI_OVERRIDE WHERE OVR_SCR_ID = :id AND OVR_FRZ_FLAG = 'N' ORDER BY OVR_SYS_ID
        """;

    private const string MenusSql = """
        SELECT MS_MENU_ID AS MenuId, MS_PARAMS AS ParamsJson
          FROM UI_MENU_SCREEN WHERE MS_SCR_ID = :id AND MS_ACTIVE = 'Y' ORDER BY MS_MENU_ID
        """;

    private const string LookupsSql = """
        SELECT LKP_ID AS Id, LKP_SOURCE AS SourceName, LKP_VALUE_COL AS ValueCol, LKP_LABEL_COL AS LabelCol,
               LKP_EXTRA_COLS AS ExtraCols, LKP_COMP_COL AS CompCol, LKP_FILTER AS FilterJson, LKP_ORDER_COL AS OrderCol,
               LKP_CACHE AS CacheMode, LKP_MIN_CHARS AS MinChars, LKP_MAX_ROWS AS MaxRows, LKP_FRZ_FLAG AS Frz,
               LKP_LABEL_AR_COL AS LabelArCol, LKP_DISPLAY AS Display
          FROM UI_LOOKUP WHERE LKP_ID IN :ids ORDER BY LKP_ID
        """;

    // DEFAULT_LENGTH > 0 means the column has a default (DATA_DEFAULT itself is a LONG — not selected).
    private const string ColumnsSql = """
        SELECT TABLE_NAME AS TableName, COLUMN_NAME AS ColumnName, DATA_TYPE AS DataType, CHAR_LENGTH AS CharLength,
               DATA_PRECISION AS DataPrecision, DATA_SCALE AS DataScale, NULLABLE AS Nullable, DEFAULT_LENGTH AS DefaultLength
          FROM USER_TAB_COLUMNS WHERE TABLE_NAME IN :tables
        """;

    private const string TableStatsSql = "SELECT TABLE_NAME AS TableName, NUM_ROWS AS NumRows FROM USER_TABLES WHERE TABLE_NAME IN :tables";

    private const string IndexLeadsSql = """
        SELECT TABLE_NAME AS TableName, COLUMN_NAME AS ColumnName
          FROM USER_IND_COLUMNS WHERE TABLE_NAME IN :tables AND COLUMN_POSITION = 1
        """;

    private const string SequencesSql = "SELECT SEQUENCE_NAME FROM USER_SEQUENCES WHERE SEQUENCE_NAME IN :seqs";

    private const string ProceduresSql = """
        SELECT OBJECT_NAME || NVL2(PROCEDURE_NAME, '.' || PROCEDURE_NAME, '')
          FROM USER_PROCEDURES WHERE OBJECT_TYPE IN ('PROCEDURE', 'PACKAGE') AND OBJECT_NAME IN :objs
        """;

    private const string ProcedureArgsSql = """
        SELECT OBJECT_NAME AS ObjectName, PACKAGE_NAME AS PackageName, ARGUMENT_NAME AS ArgumentName
          FROM USER_ARGUMENTS WHERE OBJECT_NAME IN :objs AND ARGUMENT_NAME IS NOT NULL AND IN_OUT = 'IN'
        """;

    private const string ScreenIdsSql = "SELECT SCR_ID FROM UI_SCREEN WHERE SCR_ID IN :ids";

    private const string MenuIdsSql = "SELECT MENU_ID FROM ADM_MENU WHERE MENU_ID IN :ids";
}
