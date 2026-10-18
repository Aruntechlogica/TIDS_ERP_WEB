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

    /// <summary>Visible fields the hook fills when the user leaves them blank (so a NOT NULL column there is fine).</summary>
    IReadOnlySet<string> Fills => new HashSet<string>();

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
/// The line arithmetic the hand-built document controllers share (MaterialReceiptController,
/// SalesOrderController.SaveItems, InvoiceController.BuildLinesAsync): base-unit qty from
/// FN_GET_QTY_BU, gross from PROC_CALC_VALUE (it knows each item's UOM conversion and loose
/// quantity; rounded to 3), discount by value — which wins — or percent, value = gross − discount.
/// The controllers made two calls per line; here every line is computed in ONE PL/SQL block, and
/// a line whose procedure fails falls back exactly as before (qty, qty × rate).
/// </summary>
public static class LineValues
{
    /// <summary>The line field ids a screen keeps these values in. <see cref="QtyBu"/> null = not stored.</summary>
    public sealed record Fields(string Item, string Uom, string Qty, string QtyLs, string Rate, string DiscPerc, string DiscVal,
        string Value, string? QtyBu);

    public static async Task ApplyAsync(UiHookContext ctx, IReadOnlyList<Dictionary<string, object?>> lines, Fields f)
    {
        if (lines.Count == 0) return;
        static decimal D(object? v) => v is decimal d ? d : 0m;
        var block = new System.Text.StringBuilder("BEGIN\n");
        var p = new Dapper.DynamicParameters();
        for (var i = 0; i < lines.Count; i++)
        {
            var l = lines[i];
            p.Add($"i{i}", l.GetValueOrDefault(f.Item) as string ?? "");
            p.Add($"u{i}", l.GetValueOrDefault(f.Uom) as string ?? "");
            p.Add($"q{i}", D(l.GetValueOrDefault(f.Qty)));
            p.Add($"l{i}", D(l.GetValueOrDefault(f.QtyLs)));
            p.Add($"r{i}", D(l.GetValueOrDefault(f.Rate)));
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
            var (qty, rate, discPerc) = (D(l.GetValueOrDefault(f.Qty)), D(l.GetValueOrDefault(f.Rate)), D(l.GetValueOrDefault(f.DiscPerc)));
            var gross = Math.Round(p.Get<decimal?>($"g{i}") ?? qty * rate, 3, MidpointRounding.AwayFromZero);
            var discVal = l.GetValueOrDefault(f.DiscVal) is decimal dv && dv > 0
                ? Math.Round(dv, 3, MidpointRounding.AwayFromZero)
                : Math.Round(gross * discPerc / 100m, 3, MidpointRounding.AwayFromZero);
            l[f.QtyLs] = D(l.GetValueOrDefault(f.QtyLs));
            if (f.QtyBu is not null) l[f.QtyBu] = p.Get<decimal?>($"bu{i}") ?? qty;
            l[f.DiscVal] = discVal;
            l[f.Value] = gross - discVal;
        }
    }
}

/// <summary>
/// Material Receipt Voucher (OT_GR_HEAD / OT_GR_ITEM) — the calculations of
/// MaterialReceiptController.BuildLinesAsync, moved behind the metadata screen: the shared
/// <see cref="LineValues"/>, ship quantities defaulting to the received ones, and the header's
/// accounting month from its date. The document total is a header formula (sumOf over the
/// lines) that runs after this.
/// </summary>
public sealed class MrvHook : IScreenHook
{
    public string Name => "mrv";

    private static readonly LineValues.Fields Cols = new("giItemCode", "giUomCode", "giQty", "giQtyLs", "giRate", "giDiscPerc",
        "giFcDiscVal", "giFcVal", "giQtyBu");

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        if (doc.Header.GetValueOrDefault("ghDt") is DateTime dt) doc.Header["ghAcntYearMth"] = new DateTime(dt.Year, dt.Month, 1);
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;

        await LineValues.ApplyAsync(ctx, lines, Cols);
        foreach (var l in lines)
        {
            l["giShipQty"] = l.GetValueOrDefault("giShipQty") ?? l.GetValueOrDefault("giQty");
            l["giShipQtyLs"] = l.GetValueOrDefault("giShipQtyLs") ?? l.GetValueOrDefault("giQtyLs");
            l["giShipQtyBu"] = l["giQtyBu"];
            l["giSriQtyBu"] = 0m;
            if (l.GetValueOrDefault("giItemDesc1") is null or "") l["giItemDesc1"] = l.GetValueOrDefault("giItemCode");
        }
        return null;
    }
}

/// <summary>
/// Sales Order (OT_SO_HEAD / OT_SO_ITEM) — SalesOrderController.SaveItems' line values through the
/// shared <see cref="LineValues"/>, and line numbers in grid order. Everything else is the
/// database's: TRG_OT_SO_ITEM_BU_01 sets SOI_QTY_BU, OT_WP_TAX_SO writes OT_SO_TAX, and
/// TRG_UPD_OT_SO_HEAD_TOT recomputes the header totals (tax included) after the lines are written.
/// </summary>
public sealed class SalesOrderHook : IScreenHook
{
    public string Name => "so";

    private static readonly LineValues.Fields Cols = new("soiItemCode", "soiUomCode", "soiQty", "soiQtyLs", "soiRate", "soiDiscPerc",
        "soiFcDiscVal", "soiFcVal", "soiQtyBu");

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;

        await LineValues.ApplyAsync(ctx, lines, Cols);
        for (var i = 0; i < lines.Count; i++)
        {
            var l = lines[i];
            l["soiSlNo"] = (decimal)(i + 1);
            // SOI_ITEM_DESC_1 is NOT NULL with DEFAULT '0' — what SalesOrderController saved for a blank description.
            if (l.GetValueOrDefault("soiItemDesc1") is null or "") l["soiItemDesc1"] = "0";
        }
        return null;
    }
}

/// <summary>
/// Sales Return (OT_CUST_SALE_RET_HEAD / OT_CUST_SALE_RET_ITEM) — SalesReturnController.BuildLinesAsync
/// through the shared <see cref="LineValues"/>. A line pulled from an invoice carries base-unit
/// quantity already (the invoice's remaining INVI_QTY_BU), so its loose qty is forced to 0 —
/// otherwise FN_GET_QTY_BU would fold a stale loose qty in and the return trigger would reject
/// the line (ORA-20351 "Returning quantity exceeds…"). The returned-qty bookkeeping on the invoice
/// line and the tax rows are the database's (OT_CUST_SALE_RET_ITEM_TRG01, OT_WP_TAX_SARTN).
/// </summary>
public sealed class SalesReturnHook : IScreenHook
{
    public string Name => "sr";
    public IReadOnlySet<string> Fills { get; } = new HashSet<string>(StringComparer.Ordinal) { "csriItemDesc1" };

    private static readonly LineValues.Fields Cols = new("csriItemCode", "csriUomCode", "csriQty", "csriQtyLs", "csriRate", "csriDiscPerc",
        "csriFcDiscVal", "csriFcVal", "csriQtyBu");

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;

        foreach (var l in lines.Where(l => l.GetValueOrDefault("csriInviSysId") is not null)) l["csriQtyLs"] = 0m;
        await LineValues.ApplyAsync(ctx, lines, Cols);
        foreach (var l in lines)
            if (l.GetValueOrDefault("csriItemDesc1") is null or "") l["csriItemDesc1"] = l.GetValueOrDefault("csriItemCode");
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
