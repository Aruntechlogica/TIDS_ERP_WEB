using System.Text.Json;
using ERP.API.Metadata;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ERP.API.Tests;

// The Sales Invoice's Item Pull against the live ERPTIDS schema (db/ui/31). Saves are dry runs: they run,
// triggers included, and roll back. Nothing here publishes or changes a screen: the draft 'inv' is compiled
// and a pulled line is saved through it, with the quantities the view gives. Needs db/ui/31 applied.
public sealed class InvoicePullDbTests : IDisposable
{
    private readonly ServiceProvider _sp;
    private readonly IServiceScope _scope;
    private readonly ITestOutputHelper _out;

    public InvoicePullDbTests(ITestOutputHelper output)
    {
        _out = output;
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Metadata:Enabled"] = "false" })
            .AddUserSecrets("17093619-798f-4774-89b3-a699eaa6308e")
            .AddEnvironmentVariables()
            .Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<IConfiguration>(config);
        services.AddSingleton<ICurrentUserService, TestUser>();
        services.AddSingleton<MediatR.IPublisher, NoEvents>();
        services.AddPersistence(config);
        services.AddUiMetadata(config);
        _sp = services.BuildServiceProvider();
        _scope = _sp.CreateScope();
    }

    public void Dispose() { _scope.Dispose(); _sp.Dispose(); }

    private T Get<T>() where T : notnull => _scope.ServiceProvider.GetRequiredService<T>();

    private static Dictionary<string, JsonElement> Body(object o) =>
        JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(o))!;

    [DbFact]
    public async Task Whole_and_loose_units_convert_back_to_exactly_what_is_left()
    {
        var off = await Get<ISqlQuery>().ExecuteScalarAsync<decimal>("""
            SELECT COUNT(*) FROM UI_V_SO_INVOICE_LINES
             WHERE NVL(FN_GET_QTY_BU(ITEM_CODE, UOM_CODE, QTY, QTY_LS), QTY + QTY_LS) <> REMAINING_BU
            """);
        Assert.Equal(0m, off);
    }

    [DbFact]
    public async Task A_line_view_row_carries_its_company_and_a_positive_quantity()
    {
        var bad = await Get<ISqlQuery>().ExecuteScalarAsync<decimal>(
            "SELECT COUNT(*) FROM UI_V_SO_INVOICE_LINES WHERE COMP_CODE IS NULL OR QTY + QTY_LS <= 0");
        Assert.Equal(0m, bad);
    }

    private sealed class OpenLine
    {
        public decimal SohSysId { get; set; }
        public decimal SoiSysId { get; set; }
        public string CompCode { get; set; } = "";
        public string TxnCode { get; set; } = "";
        public string CustCode { get; set; } = "";
        public string CustName { get; set; } = "";
        public string? LocnCode { get; set; }
        public string? CurrCode { get; set; }
        public decimal? ExgeRate { get; set; }
        public string? DivnCode { get; set; }
        public string? SmCode { get; set; }
        public string? TermCode { get; set; }
        public string ItemCode { get; set; } = "";
        public string UomCode { get; set; } = "";
        public decimal Qty { get; set; }
        public decimal QtyLs { get; set; }
        public decimal Rate { get; set; }
        public string CrUid { get; set; } = "";
    }

    /// <summary>An open order line of a real order, and the user who raised it (who has its location).</summary>
    private Task<OpenLine?> OpenLineAsync() => Get<ISqlQuery>().QueryFirstOrDefaultAsync<OpenLine>("""
        SELECT l.SOH_SYS_ID AS SohSysId, l.SOI_SYS_ID AS SoiSysId, l.COMP_CODE AS CompCode, o.TXN_CODE AS TxnCode, o.CUST_CODE AS CustCode,
               o.CUST_NAME AS CustName, o.LOCN_CODE AS LocnCode, o.CURR_CODE AS CurrCode, o.EXGE_RATE AS ExgeRate, o.DIVN_CODE AS DivnCode,
               o.SM_CODE AS SmCode, o.TERM_CODE AS TermCode, l.ITEM_CODE AS ItemCode, l.UOM_CODE AS UomCode, l.QTY AS Qty, l.QTY_LS AS QtyLs,
               l.RATE AS Rate, h.SOH_CR_UID AS CrUid
          FROM UI_V_SO_INVOICE_LINES l
          JOIN UI_V_SO_INVOICEABLE o ON o.SOH_SYS_ID = l.SOH_SYS_ID
          JOIN OT_SO_HEAD h ON h.SOH_SYS_ID = l.SOH_SYS_ID
         WHERE l.QTY_LS > 0 OR l.QTY > 0
         ORDER BY l.QTY_LS DESC, l.SOI_SYS_ID DESC
         FETCH FIRST 1 ROWS ONLY
        """);

    private async Task<UiDataResult> PullAsync(OpenLine so, decimal qty, decimal qtyLs)
    {
        var compiled = await Get<UiCompiler>().CompileAsync("inv");
        Assert.True(compiled.Ok, string.Join("\n", compiled.Errors));
        var ctx = new UiRequestCtx(so.CrUid, so.CompCode, null, null, new Dictionary<string, string?> { ["txnCode"] = "ISV" });
        return await Get<UiDataEngine>().CreateAsync(compiled.Definition!, ctx, Body(new Dictionary<string, object?>
        {
            ["invhDt"] = DateTime.Today.ToString("yyyy-MM-dd"), ["invhType"] = "CR", ["invhRefFrom"] = "SO", ["invhRefTxnCode"] = so.TxnCode,
            ["invhRefSysId"] = so.SohSysId, ["invhCustCode"] = so.CustCode, ["invhCustName"] = so.CustName, ["invhLocnCode"] = so.LocnCode,
            ["invhCurrCode"] = so.CurrCode, ["invhExgeRate"] = so.ExgeRate, ["invhDivnCode"] = so.DivnCode, ["invhSmCode"] = so.SmCode,
            ["invhTermCode"] = so.TermCode,
            ["_lines"] = new
            {
                items = new[]
                {
                    new Dictionary<string, object?>
                    {
                        ["inviSoiSysId"] = so.SoiSysId, ["inviItemCode"] = so.ItemCode, ["inviUomCode"] = so.UomCode, ["inviQty"] = qty,
                        ["inviQtyLs"] = qtyLs, ["inviRate"] = so.Rate,
                    },
                },
            },
        }), dryRun: true, CancellationToken.None);
    }

    [DbFact]
    public async Task A_pulled_quantity_goes_through_the_triggers_and_more_than_is_left_is_refused()
    {
        var so = await OpenLineAsync();
        Assert.NotNull(so);
        _out.WriteLine($"order line {so!.SoiSysId}: {so.ItemCode} {so.Qty} {so.UomCode} + {so.QtyLs} loose at {so.Rate}, as {so.CrUid}");

        var ok = await PullAsync(so, so.Qty, so.QtyLs);
        _out.WriteLine($"full pull: {ok.Status} {JsonSerializer.Serialize(ok.Body)}");
        Assert.True(ok.Status == 200, JsonSerializer.Serialize(ok.Body));

        var over = await PullAsync(so, so.Qty + 1000, so.QtyLs);
        _out.WriteLine($"over-pull: {over.Status} {JsonSerializer.Serialize(over.Body)}");
        Assert.Equal(400, over.Status);
    }
}
