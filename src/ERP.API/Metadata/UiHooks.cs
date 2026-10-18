using System.Text.Json;
using System.Text.RegularExpressions;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

/// <summary>Everything a hook may look at while a metadata screen loads or saves a row.</summary>
public sealed record UiHookContext(UiScreenDef Screen, ISqlQuery Sql, string? UserId, string? CompCode, bool IsNew);

/// <summary>
/// The escape hatch for logic metadata can't express. A screen names its hook in
/// UI_SCREEN.SCR_HOOK; the name must match a registered implementation's <see cref="Name"/>
/// (UiCompiler checks it), so the database can only ever choose among code that exists.
/// Hooks run inside the save transaction and see the raw request body.
/// </summary>
public interface IScreenHook
{
    string Name { get; }

    /// <summary>Reject the save before anything is written. Return null to allow it.</summary>
    Task<UiFieldError?> ValidateAsync(UiHookContext ctx, IReadOnlyDictionary<string, JsonElement> body) => Task.FromResult<UiFieldError?>(null);

    /// <summary>
    /// Last say over a save, inside its transaction, after the line formulas and before the header
    /// formulas (so totals see what the hook computed): set values the database must calculate
    /// (e.g. through a stored procedure). Values are by field id, in database types.
    /// </summary>
    Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc) => Task.FromResult<UiFieldError?>(null);

    /// <summary>Add values the form shows that don't live in the screen's table.</summary>
    Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row) => Task.CompletedTask;

    /// <summary>Write anything beyond the main row (same transaction). Return an error to roll back.</summary>
    Task<UiFieldError?> AfterSaveAsync(UiHookContext ctx, IReadOnlyDictionary<string, object?> saved) => Task.FromResult<UiFieldError?>(null);
}

/// <summary>A save problem, tied to a field id when it can be (shown under that input).</summary>
public sealed record UiFieldError(string? Field, string Message);

/// <summary>
/// Material Receipt Voucher (OT_GR_HEAD / OT_GR_ITEM) — the calculations of
/// MaterialReceiptController.BuildLinesAsync, moved behind the metadata screen:
/// base-unit qty from FN_GET_QTY_BU, gross from PROC_CALC_VALUE (rounded to 3), discount by value
/// or percent, line value = gross − discount, ship quantities default to the received ones, and
/// the header's accounting month from its date. The document total is a header formula
/// (sumOf over the lines) that runs after this. Unlike the controller (two calls per line), all
/// lines are computed in ONE PL/SQL block; a line whose procedure fails falls back exactly as
/// before (qty, qty × rate).
/// </summary>
public sealed class MrvHook : IScreenHook
{
    public string Name => "mrv";

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        if (doc.Header.GetValueOrDefault("ghDt") is DateTime dt) doc.Header["ghAcntYearMth"] = new DateTime(dt.Year, dt.Month, 1);
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;

        static decimal D(object? v) => v is decimal d ? d : 0m;
        var block = new System.Text.StringBuilder("BEGIN\n");
        var p = new Dapper.DynamicParameters();
        for (var i = 0; i < lines.Count; i++)
        {
            var l = lines[i];
            p.Add($"i{i}", l.GetValueOrDefault("giItemCode") as string ?? "");
            p.Add($"u{i}", l.GetValueOrDefault("giUomCode") as string ?? "");
            p.Add($"q{i}", D(l.GetValueOrDefault("giQty")));
            p.Add($"l{i}", D(l.GetValueOrDefault("giQtyLs")));
            p.Add($"r{i}", D(l.GetValueOrDefault("giRate")));
            p.Add($"bu{i}", dbType: System.Data.DbType.Decimal, direction: System.Data.ParameterDirection.Output);
            p.Add($"g{i}", dbType: System.Data.DbType.Decimal, direction: System.Data.ParameterDirection.Output);
            block.Append($"  BEGIN :bu{i} := FN_GET_QTY_BU(:i{i}, :u{i}, :q{i}, :l{i}); EXCEPTION WHEN OTHERS THEN :bu{i} := NULL; END;\n");
            block.Append($"  BEGIN PROC_CALC_VALUE(:i{i}, :u{i}, :q{i}, :l{i}, :r{i}, :g{i}); EXCEPTION WHEN OTHERS THEN :g{i} := NULL; END;\n");
        }
        block.Append("END;");
        await ctx.Sql.ExecuteAsync(block.ToString(), p);

        for (var i = 0; i < lines.Count; i++)
        {
            var l = lines[i];
            var (qty, qtyLs, rate, discPerc) = (D(l.GetValueOrDefault("giQty")), D(l.GetValueOrDefault("giQtyLs")),
                D(l.GetValueOrDefault("giRate")), D(l.GetValueOrDefault("giDiscPerc")));
            var qtyBu = p.Get<decimal?>($"bu{i}") ?? qty;
            var gross = Math.Round(p.Get<decimal?>($"g{i}") ?? qty * rate, 3, MidpointRounding.AwayFromZero);
            var discVal = l.GetValueOrDefault("giFcDiscVal") is decimal dv && dv > 0
                ? Math.Round(dv, 3, MidpointRounding.AwayFromZero)
                : Math.Round(gross * discPerc / 100m, 3, MidpointRounding.AwayFromZero);

            l["giQtyBu"] = qtyBu;
            l["giShipQty"] = l.GetValueOrDefault("giShipQty") ?? qty;
            l["giShipQtyLs"] = l.GetValueOrDefault("giShipQtyLs") ?? qtyLs;
            l["giShipQtyBu"] = qtyBu;
            l["giQtyLs"] = qtyLs;
            l["giSriQtyBu"] = 0m;
            l["giFcDiscVal"] = discVal;
            l["giFcVal"] = gross - discVal;
            if (l.GetValueOrDefault("giItemDesc1") is null or "") l["giItemDesc1"] = l.GetValueOrDefault("giItemCode");
        }
        return null;
    }
}

/// <summary>
/// Item master: OM_ITEM.ITEM_CODE must not contain any whitespace — the web port of
/// TRG_ITEM_CODE_SPACE_CHECK, same message as MasterController. Checked on the raw value,
/// before trimming would silently change the code the user typed.
/// </summary>
public sealed partial class ItemCodeHook : IScreenHook
{
    public string Name => "item";

    [GeneratedRegex(@"\s")]
    private static partial Regex Whitespace();

    public Task<UiFieldError?> ValidateAsync(UiHookContext ctx, IReadOnlyDictionary<string, JsonElement> body)
    {
        if (ctx.IsNew && body.TryGetValue("itemCode", out var v) && v.ValueKind == JsonValueKind.String
            && Whitespace().IsMatch(v.GetString() ?? ""))
            return Task.FromResult<UiFieldError?>(new UiFieldError("itemCode", "Space is not allowed for item code"));
        return Task.FromResult<UiFieldError?>(null);
    }
}
