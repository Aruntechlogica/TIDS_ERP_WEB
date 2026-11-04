using System.Text.Json;
using System.Text.RegularExpressions;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

/// <summary>Everything a hook may look at while a metadata screen loads or saves a row.</summary>
public sealed record UiHookContext(UiScreenDef Screen, ISqlQuery Sql, string? UserId, string? CompCode, bool IsNew)
{
    /// <summary>The raw request body of a save — for values a hook stores outside the screen's tables (null on load).</summary>
    public IReadOnlyDictionary<string, JsonElement>? Body { get; init; }
}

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

    /// <summary>
    /// Called once the header row is written (its key known) and before the lines are, when lines
    /// were sent: for line values the database derives from the stored header (an invoice's tax).
    /// <see cref="UiDocument.Current"/> holds the whole header as it now stands.
    /// </summary>
    Task<UiFieldError?> BeforeLinesAsync(UiHookContext ctx, UiDocument doc) => Task.FromResult<UiFieldError?>(null);

    /// <summary>Line fields the hook can work out while the user types (a line's value and tax): see <see cref="PreviewLinesAsync"/>.</summary>
    IReadOnlySet<string> PreviewFields => new HashSet<string>();

    /// <summary>
    /// Fill <see cref="PreviewFields"/> on the lines as typed — the hook's own line computation, run by the engine in a
    /// transaction it rolls back. <see cref="UiDocument.Current"/> is the header as stored, overlaid with the form.
    /// </summary>
    Task<UiFieldError?> PreviewLinesAsync(UiHookContext ctx, UiDocument doc) => Task.FromResult<UiFieldError?>(null);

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

    /// <summary>
    /// A line's tax from TIDS_TAX_CALCULATE, with the header context InvoiceController.CalcLineTaxAsync
    /// passed; stored in line field <see cref="Field"/>. The header row must already be written — the
    /// tax engine reads it by <see cref="DocSysId"/> (e.g. the delivery country, FUNC_WP_GINVCOU).
    /// </summary>
    public sealed record Tax(string Field, string CustCode, decimal DocSysId, string TxnType, string TxnCode, string RefFrom,
        string CompCode, DateTime Dt, string CurrCode, decimal ExgeRate, string UserId);

    /// <summary>
    /// The tax context TIDS_TAX_CALCULATE needs, from a sales document's header fields named &lt;prefix&gt;CustCode,
    /// TxnCode, RefFrom, CompCode, Dt, CurrCode, ExgeRate (invh…, soh…, csrh…). <paramref name="refFrom"/>: when the
    /// header has none. The engine reads the stored header by <paramref name="id"/>.
    /// </summary>
    public static Tax TaxOf(UiHookContext ctx, IReadOnlyDictionary<string, object?> h, decimal id, string field, string prefix,
        string txnType, string refFrom)
    {
        string S(string f) => h.GetValueOrDefault(prefix + f) as string ?? "";
        return new Tax(field, S("CustCode"), id, txnType, S("TxnCode"),
            S("RefFrom") is { Length: > 0 } rf ? rf : refFrom, S("CompCode") is { Length: > 0 } cc ? cc : ctx.CompCode ?? "",
            h.GetValueOrDefault(prefix + "Dt") as DateTime? ?? DateTime.Today,
            S("CurrCode"), h.GetValueOrDefault(prefix + "ExgeRate") as decimal? ?? 1m, ctx.UserId ?? "SYSTEM");
    }

    public static async Task ApplyAsync(UiHookContext ctx, IReadOnlyList<Dictionary<string, object?>> lines, Fields f, Tax? tax = null)
    {
        if (lines.Count == 0) return;
        static decimal D(object? v) => v is decimal d ? d : 0m;
        var block = new System.Text.StringBuilder("BEGIN\n");
        var p = new Dapper.DynamicParameters();
        if (tax is not null)
            p.AddDynamicParams(new
            {
                tc_cust = tax.CustCode, tc_doc = tax.DocSysId, tc_type = tax.TxnType, tc_txn = tax.TxnCode, tc_ref = tax.RefFrom,
                tc_comp = tax.CompCode, tc_dt = tax.Dt, tc_curr = tax.CurrCode, tc_rate = tax.ExgeRate, tc_uid = tax.UserId,
            });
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
            block.Append("  DECLARE bu NUMBER; g NUMBER; d NUMBER; BEGIN\n");
            block.Append($"    BEGIN bu := FN_GET_QTY_BU(:i{i}, :u{i}, :q{i}, :l{i}); EXCEPTION WHEN OTHERS THEN bu := NULL; END;\n");
            block.Append($"    BEGIN PROC_CALC_VALUE(:i{i}, :u{i}, :q{i}, :l{i}, :r{i}, g); EXCEPTION WHEN OTHERS THEN g := NULL; END;\n");
            block.Append($"    :bu{i} := bu; :g{i} := g;\n");
            if (tax is not null)
            {
                // Taxed on exactly the gross / discount / value settled below (Oracle ROUND is half away from zero too).
                p.Add($"dv{i}", l.GetValueOrDefault(f.DiscVal) as decimal?, System.Data.DbType.Decimal);
                p.Add($"dp{i}", D(l.GetValueOrDefault(f.DiscPerc)));
                p.Add($"t{i}", dbType: System.Data.DbType.Decimal, direction: System.Data.ParameterDirection.Output);
                block.Append($"    g := ROUND(NVL(g, :q{i} * :r{i}), 3);\n");
                block.Append($"    d := CASE WHEN :dv{i} > 0 THEN ROUND(:dv{i}, 3) ELSE ROUND(g * :dp{i} / 100, 3) END;\n");
                block.Append($"    BEGIN :t{i} := NVL(TIDS_TAX_CALCULATE(:tc_cust, NULL, :tc_doc, 'I', 'INSERT', :tc_type, :tc_txn, :i{i},\n");
                block.Append($"        NVL(bu, :q{i}), g, d, g - d, 0, 0, :tc_uid, :tc_ref, 0, 0, :tc_comp, :tc_dt, :tc_curr, :tc_rate), 0);\n");
                block.Append($"    EXCEPTION WHEN OTHERS THEN :t{i} := 0; END;\n");
            }
            block.Append("  END;\n");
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
            if (tax is not null) l[tax.Field] = Math.Round(p.Get<decimal?>($"t{i}") ?? 0m, 3, MidpointRounding.AwayFromZero);
        }
    }
}

/// <summary>
/// Material Receipt Voucher (OT_GR_HEAD / OT_GR_ITEM / OT_GR_REF / OT_GR_EXP) — the calculations of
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

        if (doc.Lines.TryGetValue("items", out var lines) && lines.Count > 0)
        {
            await LineValues.ApplyAsync(ctx, lines, Cols);
            foreach (var l in lines)
            {
                l["giShipQty"] = l.GetValueOrDefault("giShipQty") ?? l.GetValueOrDefault("giQty");
                l["giShipQtyLs"] = l.GetValueOrDefault("giShipQtyLs") ?? l.GetValueOrDefault("giQtyLs");
                l["giShipQtyBu"] = l["giQtyBu"];
                l["giSriQtyBu"] = 0m;
                if (l.GetValueOrDefault("giItemDesc1") is null or "") l["giItemDesc1"] = l.GetValueOrDefault("giItemCode");
            }
        }

        // Reference lines name a PO by txn code + number; GR_REF_H_SYS_ID is that PO's header key.
        if (doc.Lines.TryGetValue("refs", out var refs))
            for (var i = 0; i < refs.Count; i++)
            {
                var r = refs[i];
                var id = await ctx.Sql.ExecuteScalarAsync<decimal?>(
                    "SELECT MAX(PH_SYS_ID) FROM OT_PO_HEAD WHERE PH_COMP_CODE = :comp AND PH_TXN_CODE = :txn AND PH_NO = :no",
                    new { comp = ctx.CompCode, txn = r.GetValueOrDefault("grRefTxnCode") as string, no = r.GetValueOrDefault("grRefNo") as decimal? });
                if (id is null)
                    return new UiFieldError($"refs.{i}.grRefNo", $"No {r.GetValueOrDefault("grRefTxnCode")} {r.GetValueOrDefault("grRefNo")} in this company.");
                r["grRefHSysId"] = id;
            }

        // Expenses: the account and allocation default from OM_EXPENSE, the rate is the currency's buying rate.
        if (doc.Lines.TryGetValue("exps", out var exps) && exps.Count > 0)
        {
            var codes = exps.Select(e => e.GetValueOrDefault("geExpCode") as string).OfType<string>().Distinct().ToList();
            var master = (await ctx.Sql.QueryAsync<ExpenseRow>(
                "SELECT EXP_CODE AS CODE, EXP_MAIN_ACNT_CODE AS MAINACNT, EXP_SUB_ACNT_CODE AS SUBACNT, EXP_ALLOC_BY AS ALLOCBY FROM OM_EXPENSE")).ToDictionary(x => x.Code);
            var rates = (await ctx.Sql.QueryAsync<RateRow>("SELECT CURR_CODE AS CURR, EXGE_RATE AS RATE FROM UI_V_CURRENCY_BUY_RATE"))
                .ToDictionary(x => x.Curr, x => x.Rate);
            foreach (var e in exps)
            {
                var m = e.GetValueOrDefault("geExpCode") is string c ? master.GetValueOrDefault(c) : null;
                if (e.GetValueOrDefault("geMainAcntCode") is null or "") e["geMainAcntCode"] = m?.MainAcnt;
                if (e.GetValueOrDefault("geSubAcntCode") is null or "") e["geSubAcntCode"] = m?.SubAcnt;
                e["geAllocBy"] = m?.AllocBy is "W" or "V" or "R" ? m.AllocBy : "V";
                var rate = e.GetValueOrDefault("geCurrCode") is string cur ? rates.GetValueOrDefault(cur, 1m) : 1m;
                e["geExgeRate"] = rate;
                e["gePerc"] = 0m;
                e["geLcVal"] = Math.Round((e.GetValueOrDefault("geFcVal") as decimal? ?? 0m) * rate, 3, MidpointRounding.AwayFromZero);
                e["geDivnCode"] = doc.Header.GetValueOrDefault("ghDivnCode");
            }
        }
        return null;
    }

    /// <summary>The tax the triggers wrote (OT_GR_TAX): per item line, and the VAT accounts / taxable amount per expense.</summary>
    public async Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row)
    {
        if (!row.TryGetValue("ghSysId", out var key) || key is not decimal id) return;
        if (!row.TryGetValue(UiDataEngine.LinesKey, out var linesObj) || linesObj is not IDictionary<string, object?> all) return;
        var tax = (await ctx.Sql.QueryAsync<TaxRow>(
            """
            SELECT GRX_GI_SYS_ID AS LINEID, GRX_TYPE AS KIND, SUM(GRX_TAX_VAL) AS TAXVAL, SUM(GRX_TAXABLE_AMT) AS TAXABLE,
                   LISTAGG(DISTINCT GRX_TAX_CODE, ', ') WITHIN GROUP (ORDER BY GRX_TAX_CODE) AS TAXCODE,
                   MAX(GRX_MAIN_ACNT_CODE) AS MAINACNT, MAX(GRX_SUB_ACNT_CODE) AS SUBACNT
              FROM OT_GR_TAX WHERE GRX_GH_SYS_ID = :id AND GRX_GI_SYS_ID IS NOT NULL
             GROUP BY GRX_GI_SYS_ID, GRX_TYPE
            """, new { id })).ToList();
        if (all.TryGetValue("items", out var io) && io is IEnumerable<Dictionary<string, object?>> items)
            foreach (var l in items)
                if (l.GetValueOrDefault("giSysId") is decimal lid && tax.FirstOrDefault(t => t.LineId == lid && t.Kind != "E") is { } t)
                { l["mriTaxVal"] = t.TaxVal; l["mriTaxCode"] = t.TaxCode; }
        if (all.TryGetValue("exps", out var eo) && eo is IEnumerable<Dictionary<string, object?>> exps)
            foreach (var e in exps)
                if (e.GetValueOrDefault("geSysId") is decimal eid && tax.FirstOrDefault(t => t.LineId == eid && t.Kind == "E") is { } t)
                { e["mreVatMain"] = t.MainAcnt; e["mreVatSub"] = t.SubAcnt; e["mreTaxable"] = t.Taxable; }
    }

    private sealed class ExpenseRow { public string Code { get; set; } = ""; public string? MainAcnt { get; set; } public string? SubAcnt { get; set; } public string? AllocBy { get; set; } }
    private sealed class RateRow { public string Curr { get; set; } = ""; public decimal Rate { get; set; } }
    private sealed class TaxRow
    {
        public decimal LineId { get; set; } public string? Kind { get; set; } public decimal TaxVal { get; set; } public decimal? Taxable { get; set; }
        public string? TaxCode { get; set; } public string? MainAcnt { get; set; } public string? SubAcnt { get; set; }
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

    // Live line value and tax while typing, as the old order page showed them: TIDS_TAX_CALCULATE with the invoice's
    // context ('INV' — this database keys its tax rules on the invoice type; SalesOrderController.CalcSoLineTaxAsync).
    // The order keeps no tax per line (OT_WP_TAX_SO writes OT_SO_TAX on save), so "soiTaxVal" is shown, not stored; it
    // needs the stored header (the tax engine reads it by id), so a new order shows it from its first save, as before.
    public IReadOnlySet<string> PreviewFields { get; } = new HashSet<string>(StringComparer.Ordinal) { "soiFcVal", "soiTaxVal" };

    public async Task<UiFieldError?> PreviewLinesAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;
        var h = doc.Current ?? doc.Header;
        var id = h.GetValueOrDefault("sohSysId") as decimal? ?? 0m;
        await LineValues.ApplyAsync(ctx, lines, Cols, id > 0 ? LineValues.TaxOf(ctx, h, id, "soiTaxVal", "soh", "INV", "D") : null);
        return null;
    }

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

    // Live line value and tax while typing, as the old return page showed them (SalesReturnController.TaxCalc): the
    // tax type is the transaction's OM_TXN.TXN_TYPE, a direct return's reference "DIR". The return keeps its tax in
    // OT_CUST_SALE_RET_TAX (OT_WP_TAX_SARTN), so "csriTaxVal" is shown, not stored: worked out while typing on a
    // stored return, and read back from the tax rows when one opens.
    public IReadOnlySet<string> PreviewFields { get; } = new HashSet<string>(StringComparer.Ordinal) { "csriFcVal", "csriTaxVal" };

    public async Task<UiFieldError?> PreviewLinesAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;
        var h = doc.Current ?? doc.Header;
        var id = h.GetValueOrDefault("csrhSysId") as decimal? ?? 0m;
        foreach (var l in lines.Where(l => l.GetValueOrDefault("csriInviSysId") is not null)) l["csriQtyLs"] = 0m;
        LineValues.Tax? tax = null;
        if (id > 0)
        {
            var type = await ctx.Sql.QueryFirstOrDefaultAsync<string>("SELECT TXN_TYPE FROM OM_TXN WHERE TXN_CODE = :code",
                new { code = h.GetValueOrDefault("csrhTxnCode") as string ?? "" });
            tax = LineValues.TaxOf(ctx, h, id, "csriTaxVal", "csrh", type ?? "", "DIR");
        }
        await LineValues.ApplyAsync(ctx, lines, Cols, tax);
        return null;
    }

    /// <summary>Each line's tax as the database wrote it (OT_CUST_SALE_RET_TAX, item rows), as the old page loaded it.</summary>
    public async Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row)
    {
        if (!row.TryGetValue("csrhSysId", out var key) || key is not decimal id) return;
        if (!row.TryGetValue(UiDataEngine.LinesKey, out var linesObj) || linesObj is not IDictionary<string, object?> all
            || !all.TryGetValue("items", out var io) || io is not IEnumerable<Dictionary<string, object?>> items) return;
        var tax = (await ctx.Sql.QueryAsync<(decimal LineId, decimal TaxVal)>(
            """
            SELECT CSRX_CSRI_SYS_ID AS LINEID, SUM(CSRX_TAX_VAL) AS TAXVAL FROM OT_CUST_SALE_RET_TAX
             WHERE CSRX_CSRH_SYS_ID = :id AND CSRX_TYPE = 'I' AND CSRX_CSRI_SYS_ID IS NOT NULL GROUP BY CSRX_CSRI_SYS_ID
            """, new { id })).ToDictionary(t => t.LineId, t => t.TaxVal);
        foreach (var l in items)
            l["csriTaxVal"] = l.GetValueOrDefault("csriSysId") is decimal lid && tax.TryGetValue(lid, out var t) ? t : 0m;
    }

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
/// Sales Invoice (OT_INVOICE_HEAD / OT_INVOICE_ITEM) — InvoiceController.BuildLinesAsync behind the
/// metadata screen. Lines are priced once the header row exists, because the tax engine reads it:
/// value through the shared <see cref="LineValues"/> and tax through TIDS_TAX_CALCULATE, all lines in
/// one PL/SQL round trip; then the header's net / tax / inclusive totals, which no trigger keeps.
/// The tax rows themselves are written by OT_WP_TAX_INV, and a line pulled from a sales order moves
/// that order's invoiced quantity through OT_INVOICE_ITEM_TRG01 — both the database's.
/// </summary>
public sealed class InvoiceHook : IScreenHook
{
    public string Name => "inv";
    public IReadOnlySet<string> Fills { get; } = new HashSet<string>(StringComparer.Ordinal) { "inviItemDesc1" };

    private static readonly LineValues.Fields Cols = new("inviItemCode", "inviUomCode", "inviQty", "inviQtyLs", "inviRate", "inviDiscPerc",
        "inviFcDiscVal", "inviFcVal", "inviQtyBu");

    private static LineValues.Tax TaxOf(UiHookContext ctx, IReadOnlyDictionary<string, object?> h, decimal id) =>
        LineValues.TaxOf(ctx, h, id, "inviFcTaxVal", "invh", "INV", "D");

    // Live line value and tax while typing, as the old invoice page showed them. Tax needs the stored header (the tax
    // engine reads it by id — the delivery country), so a new invoice shows it from its first save on, as before.
    public IReadOnlySet<string> PreviewFields { get; } = new HashSet<string>(StringComparer.Ordinal) { "inviFcVal", "inviFcTaxVal" };

    public async Task<UiFieldError?> PreviewLinesAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;
        var h = doc.Current ?? doc.Header;
        var id = h.GetValueOrDefault("invhSysId") as decimal? ?? 0m;
        await LineValues.ApplyAsync(ctx, lines, Cols, id > 0 ? TaxOf(ctx, h, id) : null);
        return null;
    }

    public async Task<UiFieldError?> BeforeLinesAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines)) return null;
        var h = doc.Current ?? doc.Header;
        var id = h.GetValueOrDefault("invhSysId") as decimal? ?? 0m;
        await LineValues.ApplyAsync(ctx, lines, Cols, TaxOf(ctx, h, id));

        decimal net = 0, taxTotal = 0;
        for (var i = 0; i < lines.Count; i++)
        {
            var l = lines[i];
            var (value, lineTax) = ((decimal)l["inviFcVal"]!, (decimal)l["inviFcTaxVal"]!);
            l["inviLcTaxVal"] = lineTax;
            l["inviFcValIncTax"] = value + lineTax;
            l["inviSlNo"] = (decimal)(i + 1);
            // INVI_ITEM_DESC_1 is NOT NULL; InvoiceController saved '0' for a blank description.
            if (l.GetValueOrDefault("inviItemDesc1") is null or "") l["inviItemDesc1"] = "0";
            net += value;
            taxTotal += lineTax;
        }
        doc.Header["invhDocTotal"] = net;
        doc.Header["invhTotTax"] = taxTotal;
        doc.Header["invhTotIncTax"] = net + taxTotal;
        await ctx.Sql.ExecuteAsync(
            "UPDATE OT_INVOICE_HEAD SET INVH_DOC_TOTAL = :net, INVH_TOT_TAX = :tax, INVH_TOT_INC_TAX = :inc WHERE INVH_SYS_ID = :id",
            new { net, tax = taxTotal, inc = net + taxTotal, id });
        return null;
    }
}

/// <summary>
/// Purchase Order (OT_PO_HEAD / OT_PO_ITEM) — line values through the shared <see cref="LineValues"/>,
/// the receipt / shipment counters a new line starts at, and each item's last purchase rate (its
/// latest MRV line in the company). Three values the form shows have no column on the PO tables and
/// are kept where the ERP keeps them: the payment term ("Term") and the ship term as OT_PO_TERM rows
/// (top = payment, bottom = ship; both OM_TERM codes, OT_PO_TERM_FK_TERM), and one OT_PO_ITEM_DEL
/// delivery-schedule row per line at the header's delivery date and ship location. The tax rows are
/// the database's: OT_WP_TAX_PO calls PAK_TAX for every line written into OT_PO_TAX.
/// </summary>
public sealed class PurchaseOrderHook : IScreenHook
{
    public string Name => "po";

    private static readonly LineValues.Fields Cols = new("piItemCode", "piUomCode", "piQty", "piQtyLs", "piRate", "piDiscPerc",
        "piFcDiscVal", "piFcVal", "piQtyBu");

    public Task<UiFieldError?> ValidateAsync(UiHookContext ctx, IReadOnlyDictionary<string, JsonElement> body) =>
        Task.FromResult(Str(body, "poTermCode") is null ? new UiFieldError("poTermCode", "Term is required.") : null);

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;

        await LineValues.ApplyAsync(ctx, lines, Cols);
        var items = lines.Select(l => l.GetValueOrDefault("piItemCode") as string).OfType<string>().Distinct().ToList();
        var p = new Dapper.DynamicParameters(new { comp = ctx.CompCode });
        for (var i = 0; i < items.Count; i++) p.Add($"i{i}", items[i]);
        var last = items.Count == 0 ? [] : (await ctx.Sql.QueryAsync<LastRate>(
            $"""
            SELECT ITEMCODE, RATE FROM (
              SELECT GI_ITEM_CODE AS ITEMCODE, GI_RATE AS RATE,
                     ROW_NUMBER() OVER (PARTITION BY GI_ITEM_CODE ORDER BY GI_DT DESC, GI_SYS_ID DESC) AS RN
                FROM OT_GR_ITEM
               WHERE GI_COMP_CODE = :comp AND GI_ITEM_CODE IN ({string.Join(", ", items.Select((_, i) => $":i{i}"))}))
             WHERE RN = 1
            """, p)).ToDictionary(r => r.ItemCode, r => r.Rate, StringComparer.Ordinal);
        foreach (var l in lines)
        {
            l["piSiQtyBu"] = 0m;
            l["piSiPendQtyBu"] = 0m;
            l["piGiQtyBu"] = 0m;
            l["piPrevRate"] = l.GetValueOrDefault("piItemCode") is string code ? last.GetValueOrDefault(code) : null;
        }
        return null;
    }

    /// <summary>The schedule rows hang off the lines the engine is about to replace, so they go first.</summary>
    public async Task<UiFieldError?> BeforeLinesAsync(UiHookContext ctx, UiDocument doc)
    {
        if (!ctx.IsNew && (doc.Current ?? doc.Header).GetValueOrDefault("phSysId") is decimal id)
            await ctx.Sql.ExecuteAsync(
                "DELETE FROM OT_PO_ITEM_DEL WHERE PID_PI_SYS_ID IN (SELECT PI_SYS_ID FROM OT_PO_ITEM WHERE PI_PH_SYS_ID = :id)", new { id });
        return null;
    }

    public async Task<UiFieldError?> AfterSaveAsync(UiHookContext ctx, IReadOnlyDictionary<string, object?> saved)
    {
        if (saved.GetValueOrDefault("phSysId") is not decimal id) return null;
        var body = ctx.Body ?? new Dictionary<string, JsonElement>();
        await ctx.Sql.ExecuteAsync(
            """
            BEGIN
              DELETE FROM OT_PO_TERM WHERE PT_PH_SYS_ID = :id;
              INSERT INTO OT_PO_TERM (PT_SYS_ID, PT_PH_SYS_ID, PT_TOP_BOT, PT_SEQ_NO, PT_TERM_CODE, PT_NAME, PT_CR_DT, PT_CR_UID)
              SELECT SEQ_OT_PO_TERM.NEXTVAL, :id, x.POS, 1, t.TERM_CODE, NVL(t.TERM_NAME, t.TERM_CODE), SYSDATE, :p_uid
                FROM (SELECT 'T' AS POS, :term AS CODE FROM DUAL UNION ALL SELECT 'B', :ship FROM DUAL) x
                JOIN OM_TERM t ON t.TERM_CODE = x.CODE;
              DELETE FROM OT_PO_ITEM_DEL WHERE PID_PI_SYS_ID IN (SELECT PI_SYS_ID FROM OT_PO_ITEM WHERE PI_PH_SYS_ID = :id);
              INSERT INTO OT_PO_ITEM_DEL (PID_SYS_ID, PID_PI_SYS_ID, PID_UOM_CODE, PID_DEL_DT, PID_DEL_LOCN, PID_DEL_QTY, PID_DEL_QTY_LS,
                                          PID_DEL_QTY_BU, PID_CR_DT, PID_CR_UID)
              SELECT SEQ_OT_PO_ITEM_DEL.NEXTVAL, i.PI_SYS_ID, i.PI_UOM_CODE, h.PH_DEL_DT, SUBSTR(h.PH_DEL_LOCN_DESC, 1, 4),
                     i.PI_QTY, i.PI_QTY_LS, i.PI_QTY_BU, SYSDATE, :p_uid
                FROM OT_PO_ITEM i JOIN OT_PO_HEAD h ON h.PH_SYS_ID = i.PI_PH_SYS_ID
               WHERE i.PI_PH_SYS_ID = :id;
            END;
            """,
            new { id, term = Str(body, "poTermCode"), ship = Str(body, "poShipTerm"), p_uid = ctx.UserId ?? "SYSTEM" });
        return null;
    }

    /// <summary>The values the form shows from outside the PO head / item rows: terms, the supplier's TRN, each line's tax and schedule.</summary>
    public async Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row)
    {
        if (!row.TryGetValue("phSysId", out var key) || key is not decimal id) return;
        var head = await ctx.Sql.QueryFirstOrDefaultAsync<PoExtras>(
            """
            SELECT (SELECT MAX(PT_TERM_CODE) KEEP (DENSE_RANK FIRST ORDER BY PT_SEQ_NO) FROM OT_PO_TERM WHERE PT_PH_SYS_ID = h.PH_SYS_ID AND PT_TOP_BOT = 'T') AS TERMCODE,
                   (SELECT MAX(PT_TERM_CODE) KEEP (DENSE_RANK FIRST ORDER BY PT_SEQ_NO) FROM OT_PO_TERM WHERE PT_PH_SYS_ID = h.PH_SYS_ID AND PT_TOP_BOT = 'B') AS SHIPTERM,
                   s.SUPP_VAT_NO AS SUPPVATNO
              FROM OT_PO_HEAD h LEFT JOIN OM_SUPPLIER s ON s.SUPP_CODE = h.PH_SUPP_CODE
             WHERE h.PH_SYS_ID = :id
            """, new { id });
        row["poTermCode"] = head?.TermCode;
        row["poShipTerm"] = head?.ShipTerm;
        row["poSuppVatNo"] = head?.SuppVatNo;

        if (!row.TryGetValue(UiDataEngine.LinesKey, out var linesObj) || linesObj is not IDictionary<string, object?> all
            || !all.TryGetValue("items", out var itemsObj) || itemsObj is not IEnumerable<Dictionary<string, object?>> lines) return;
        var extras = (await ctx.Sql.QueryAsync<PoLineExtras>(
            """
            SELECT i.PI_SYS_ID AS SYSID,
                   (SELECT NVL(SUM(x.POX_TAX_VAL), 0) FROM OT_PO_TAX x WHERE x.POX_PI_SYS_ID = i.PI_SYS_ID) AS TAXVAL,
                   (SELECT LISTAGG(DISTINCT x.POX_TAX_CODE, ', ') WITHIN GROUP (ORDER BY x.POX_TAX_CODE) FROM OT_PO_TAX x WHERE x.POX_PI_SYS_ID = i.PI_SYS_ID) AS TAXCODE,
                   (SELECT TO_CHAR(MIN(d.PID_DEL_DT), 'YYYY-MM-DD') FROM OT_PO_ITEM_DEL d WHERE d.PID_PI_SYS_ID = i.PI_SYS_ID) AS DELDT
              FROM OT_PO_ITEM i
             WHERE i.PI_PH_SYS_ID = :id
            """, new { id })).ToDictionary(r => r.SysId);
        foreach (var l in lines)
        {
            if (l.GetValueOrDefault("piSysId") is not decimal lid || !extras.TryGetValue(lid, out var x)) continue;
            l["poiTaxVal"] = x.TaxVal;
            l["poiTaxCode"] = x.TaxCode;
            l["poiDelSched"] = x.DelDt;
        }
    }

    private static string? Str(IReadOnlyDictionary<string, JsonElement> body, string id) =>
        body.TryGetValue(id, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;

    private sealed class LastRate { public string ItemCode { get; set; } = ""; public decimal? Rate { get; set; } }
    private sealed class PoExtras { public string? TermCode { get; set; } public string? ShipTerm { get; set; } public string? SuppVatNo { get; set; } }
    private sealed class PoLineExtras { public decimal SysId { get; set; } public decimal TaxVal { get; set; } public string? TaxCode { get; set; } public string? DelDt { get; set; } }
}

/// <summary>
/// Purchase Return (OT_SUP_RET_HEAD / OT_SUP_RET_ITEM) — line values through the shared <see cref="LineValues"/>
/// (SRI_LC_VAL is the value after discount, what OT_WP_TAX_SURTN taxes), the header Reason on every line
/// (SRI_RES_CODE is per line and NOT NULL), and, for a return against an MRV, that MRV's key and each line's
/// MRV line of the same item (SRI_GI_SYS_ID) so OT_SUP_RET_ITEM_TRG01 books the returned quantity.
/// </summary>
public sealed class PurchaseReturnHook : IScreenHook
{
    public string Name => "prt";

    private static readonly LineValues.Fields Cols = new("sriItemCode", "sriUomCode", "sriQty", "sriQtyLs", "sriRate", "sriDiscPer",
        "sriFcDiscVal", "sriLcVal", "sriQtyBu");

    public Task<UiFieldError?> ValidateAsync(UiHookContext ctx, IReadOnlyDictionary<string, JsonElement> body) =>
        Task.FromResult(body.TryGetValue("prtResCode", out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 }
            ? null : new UiFieldError("prtResCode", "Reason is required."));

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        var h = doc.Header;
        if (h.GetValueOrDefault("srhDt") is DateTime dt) h["srhAcntYearMth"] = new DateTime(dt.Year, dt.Month, 1);

        // Against an MRV: find it (company + reference txn + number).
        decimal? grId = null;
        if (h.GetValueOrDefault("srhRefFrom") as string == "GRN")
        {
            grId = await ctx.Sql.ExecuteScalarAsync<decimal?>(
                "SELECT MAX(GH_SYS_ID) FROM OT_GR_HEAD WHERE GH_COMP_CODE = :comp AND GH_TXN_CODE = :txn AND GH_NO = :no",
                new { comp = ctx.CompCode, txn = h.GetValueOrDefault("srhRefTxnCode") as string, no = h.GetValueOrDefault("srhRefNo") as decimal? });
            if (grId is null) return new UiFieldError("srhRefNo", $"No {h.GetValueOrDefault("srhRefTxnCode")} {h.GetValueOrDefault("srhRefNo")} in this company.");
            h["srhRefSysId"] = grId;
        }
        else h["srhRefSysId"] = null;

        if (!doc.Lines.TryGetValue("items", out var lines) || lines.Count == 0) return null;
        await LineValues.ApplyAsync(ctx, lines, Cols);

        var reason = ctx.Body is { } b && b.TryGetValue("prtResCode", out var r) && r.ValueKind == JsonValueKind.String ? r.GetString() : null;
        var grLines = grId is null ? [] : (await ctx.Sql.QueryAsync<GrLine>(
            "SELECT GI_SYS_ID AS SYSID, GI_ITEM_CODE AS ITEMCODE FROM OT_GR_ITEM WHERE GI_GH_SYS_ID = :id ORDER BY GI_SYS_ID", new { id = grId })).ToList();
        for (var i = 0; i < lines.Count; i++)
        {
            var l = lines[i];
            l["sriResCode"] = reason;
            l["sriRelPoYn"] = "N";
            if (grId is null) { l["sriGiSysId"] = null; continue; }
            var code = l.GetValueOrDefault("sriItemCode") as string;
            var match = grLines.FirstOrDefault(g => g.ItemCode == code);
            if (match is null) return new UiFieldError($"items.{i}.sriItemCode", $"Item {code} is not on the referenced MRV.");
            l["sriGiSysId"] = match.SysId;
        }
        return null;
    }

    /// <summary>The reference MRV's date and the reason (from the lines), and each line's tax from OT_SUP_RET_TAX.</summary>
    public async Task OnLoadAsync(UiHookContext ctx, IDictionary<string, object?> row)
    {
        if (!row.TryGetValue("srhSysId", out var key) || key is not decimal id) return;
        if (row.TryGetValue("srhRefSysId", out var rid) && rid is decimal refId)
            row["prtRefDt"] = (await ctx.Sql.ExecuteScalarAsync<DateTime?>("SELECT GH_DT FROM OT_GR_HEAD WHERE GH_SYS_ID = :refId", new { refId }))?.ToString("yyyy-MM-dd");
        row["prtResCode"] = await ctx.Sql.ExecuteScalarAsync<string?>("SELECT MAX(SRI_RES_CODE) FROM OT_SUP_RET_ITEM WHERE SRI_SRH_SYS_ID = :id", new { id });

        if (!row.TryGetValue(UiDataEngine.LinesKey, out var lo) || lo is not IDictionary<string, object?> all
            || !all.TryGetValue("items", out var io) || io is not IEnumerable<Dictionary<string, object?>> lines) return;
        var tax = (await ctx.Sql.QueryAsync<TaxRow>(
            """
            SELECT SRX_SRI_SYS_ID AS LINEID, SUM(SRX_TAX_VAL) AS TAXVAL,
                   LISTAGG(DISTINCT SRX_TAX_CODE, ', ') WITHIN GROUP (ORDER BY SRX_TAX_CODE) AS TAXCODE
              FROM OT_SUP_RET_TAX WHERE SRX_SRH_SYS_ID = :id AND SRX_SRI_SYS_ID IS NOT NULL GROUP BY SRX_SRI_SYS_ID
            """, new { id })).ToDictionary(t => t.LineId);
        foreach (var l in lines)
            if (l.GetValueOrDefault("sriSysId") is decimal lid && tax.TryGetValue(lid, out var t)) { l["prtTaxVal"] = t.TaxVal; l["prtTaxCode"] = t.TaxCode; }
    }

    private sealed class GrLine { public decimal SysId { get; set; } public string ItemCode { get; set; } = ""; }
    private sealed class TaxRow { public decimal LineId { get; set; } public decimal TaxVal { get; set; } public string? TaxCode { get; set; } }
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

/// <summary>
/// The hook of screens built from the Transaction template (Screen Builder): every grid whose columns
/// look like item / UOM / quantity / rate gets <see cref="LineValues"/> — the base-unit quantity from
/// FN_GET_QTY_BU and the value from PROC_CALC_VALUE, the same numbers the hand-made PO / MRV screens
/// store. Columns are recognised by the template's naming patterns; a grid without them is left alone.
/// </summary>
public sealed class TemplateLinesHook : IScreenHook
{
    public string Name => "lines";

    public async Task<UiFieldError?> BeforeSaveAsync(UiHookContext ctx, UiDocument doc)
    {
        foreach (var src in ctx.Screen.Sources.Where(s => s.Role == "LINE"))
        {
            if (!doc.Lines.TryGetValue(src.Id, out var lines) || lines.Count == 0) continue;
            string? Find(string pattern) =>
                ctx.Screen.Fields.FirstOrDefault(f => f.Source == src.Id && f.Column is { } c && Regex.IsMatch(c, pattern))?.Id;
            if (Find("_ITEM_CODE$") is not { } item || Find("_UOM_CODE$") is not { } uom
                || Find("^[A-Z0-9]+_QTY$") is not { } qty || Find("^[A-Z0-9]+_RATE$") is not { } rate) continue;
            // Roles the grid doesn't have get a scratch key: LineValues sets it and the engine ignores it.
            await LineValues.ApplyAsync(ctx, lines, new LineValues.Fields(item, uom, qty, Find("_QTY_LS$") ?? "~qtyLs", rate,
                Find("_DISC_PERC?$") ?? "~discPerc", Find("_(FC_)?DISC_(VAL|AMT)$") ?? "~discVal", Find("_FC_VAL$|_NET_(VAL|AMT)$") ?? "~value",
                Find("_QTY_BU$")));
        }
        return null;
    }
}
