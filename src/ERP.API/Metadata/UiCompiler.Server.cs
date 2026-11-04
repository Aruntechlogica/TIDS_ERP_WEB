using System.Text.Json;

namespace ERP.API.Metadata;

/// <summary>Publish-time checks for FLD_SERVER (<see cref="UiServerDef"/>): the function / procedure / view exists, argument
/// names are real, a procedure's "out" is one of its OUT parameters, and every argument is a valid default spec.</summary>
public sealed partial class UiCompiler
{
    private sealed class ServerArgRow
    {
        public string? Name { get; set; }
        public string InOut { get; set; } = "IN";
        public string? DataType { get; set; }
        public int Position { get; set; }
    }

    private const string ServerObjectSql = """
        SELECT OBJECT_TYPE FROM USER_OBJECTS WHERE OBJECT_NAME = :name AND OBJECT_TYPE IN ('FUNCTION', 'PROCEDURE') AND STATUS = 'VALID'
        """;

    private const string ServerArgsSql = """
        SELECT ARGUMENT_NAME AS Name, IN_OUT AS InOut, DATA_TYPE AS DataType, POSITION AS Position
          FROM USER_ARGUMENTS WHERE OBJECT_NAME = :name AND PACKAGE_NAME IS NULL AND DATA_LEVEL = 0 ORDER BY POSITION
        """;

    /// <summary>
    /// The field query, with FLD_SERVER (db/ui/31) and FLD_DETAIL (db/ui/32) once this schema has them: until it does,
    /// screens compile without them.
    /// </summary>
    private async Task<string> FieldsSqlAsync(CancellationToken ct)
    {
        var cols = (await _dictionary.FactsAsync(_sql, ["UI_FIELD"], ct)).TryGetValue("UI_FIELD", out var t) ? t.Columns : null;
        var extra = (cols?.ContainsKey("FLD_SERVER") == true ? ", FLD_SERVER AS Server" : "")
                  + (cols?.ContainsKey("FLD_DETAIL") == true ? ", FLD_DETAIL AS Detail" : "");
        return FieldsSql.Replace("FLD_LIST_LABEL_AR AS ListLabelAr", "FLD_LIST_LABEL_AR AS ListLabelAr" + extra);
    }

    private async Task<UiServerDef?> ServerAsync(Issues issues, string where, JsonElement? json, CancellationToken ct)
    {
        if (json is not { } j) return null;
        where = $"{where} server value";
        if (j.ValueKind != JsonValueKind.Object) { issues.Error(where, "FLD_SERVER must be an object with \"call\" or \"from\""); return null; }
        var when = Str(j, "when") ?? "always";
        if (when is not ("always" or "new")) issues.Error(where, "\"when\" is \"always\" or \"new\"");

        IReadOnlyList<UiServerArg> Specs(string prop, bool named)
        {
            if (!j.TryGetProperty(prop, out var a) || a.ValueKind == JsonValueKind.Null) return [];
            if (a.ValueKind == JsonValueKind.Object)
                return a.EnumerateObject().Select(p => new UiServerArg(Norm(p.Name), p.Value.Clone())).ToList();
            if (a.ValueKind == JsonValueKind.Array && !named)
                return a.EnumerateArray().Select(v => new UiServerArg(null, v.Clone())).ToList();
            issues.Error(where, $"\"{prop}\" must be {(named ? "an object" : "an object or an array")}");
            return [];
        }
        IReadOnlyList<string> DepsOf(IEnumerable<UiServerArg> args) =>
            args.Select(a => a.Value.ValueKind == JsonValueKind.Object && a.Value.TryGetProperty("field", out var f) && f.ValueKind == JsonValueKind.String ? f.GetString()! : null)
                .OfType<string>().Distinct().ToList();

        if (Str(j, "call") is { } rawCall)
        {
            var call = Norm(rawCall);
            if (!IdentRx().IsMatch(call)) { issues.Error(where, $"'{rawCall}' is not a function or procedure name"); return null; }
            var type = await _sql.ExecuteScalarAsync<string>(ServerObjectSql, new { name = call }, ct);
            if (type is null) { issues.Error(where, $"function or procedure {call} does not exist (or is invalid) in this schema"); return null; }
            var argsDef = await _sql.QueryAsync<ServerArgRow>(ServerArgsSql, new { name = call }, ct);
            var ins = argsDef.Where(a => a.Name is not null && a.InOut is "IN" or "IN/OUT").Select(a => a.Name!).ToHashSet(StringComparer.Ordinal);
            var args = Specs("args", named: false);
            foreach (var a in args.Where(a => a.Name is not null && !ins.Contains(a.Name)))
                issues.Error(where, $"{call} has no parameter '{a.Name}' (it takes {(ins.Count == 0 ? "none" : string.Join(", ", ins.Order(StringComparer.Ordinal)))})");
            if (args.Any(a => a.Name is null) && args.Count > ins.Count) issues.Error(where, $"{call} takes {ins.Count} argument(s), {args.Count} given");
            string? outName = null, outKind = null;
            if (type == "PROCEDURE")
            {
                if (args.Any(a => a.Name is null)) issues.Error(where, "a procedure's arguments are named: {\"ARG\": …}");
                outName = Str(j, "out") is { } o ? Norm(o) : null;
                var outArg = argsDef.FirstOrDefault(a => a.Name == outName && a.InOut is "OUT" or "IN/OUT");
                if (outArg is null) issues.Error(where, $"\"out\" must name an OUT parameter of {call}");
                else outKind = outArg.DataType switch { "NUMBER" or "FLOAT" or "BINARY_DOUBLE" or "INTEGER" => "number", "DATE" => "date", _ => "string" };
            }
            else if (j.TryGetProperty("out", out _)) issues.Error(where, $"{call} is a function: its return value is the value (no \"out\")");
            return new UiServerDef { Call = call, IsProcedure = type == "PROCEDURE", Args = args, Out = outName, OutKind = outKind, When = when, Deps = DepsOf(args) };
        }

        if (Str(j, "from") is { } rawFrom)
        {
            var from = Norm(rawFrom);
            var value = Norm(Str(j, "value"));
            var whereArgs = Specs("where", named: true);
            if (!IdentRx().IsMatch(from) || !IdentRx().IsMatch(value)) { issues.Error(where, "\"from\" and \"value\" are a table / view and one of its columns"); return null; }
            var facts = await _dictionary.FactsAsync(_sql, [from], ct);
            if (!facts.TryGetValue(from, out var t) || t.Columns.Count == 0) { issues.Error(where, $"table or view {from} does not exist"); return null; }
            foreach (var c in whereArgs.Select(w => w.Name!).Append(value).Where(c => !t.Columns.ContainsKey(c)))
                issues.Error(where, $"{from} has no column {c}");
            return new UiServerDef { From = from, Value = value, Where = whereArgs, When = when, Deps = DepsOf(whereArgs) };
        }

        issues.Error(where, "FLD_SERVER needs \"call\" (a function or procedure) or \"from\" (a table or view)");
        return null;
    }

    /// <summary>Every argument is a default spec, and every {"field":…} one of this source's fields.</summary>
    private static void CheckServerArgs(Issues issues, string where, UiServerDef s, IReadOnlySet<string> ownFields)
    {
        foreach (var a in s.Args.Concat(s.Where)) CheckDefault(issues, $"{where} server value {a.Name ?? "argument"}", a.Value, ownFields);
    }
}
