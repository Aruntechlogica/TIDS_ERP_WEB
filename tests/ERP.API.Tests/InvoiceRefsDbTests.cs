using System.Text.Json;
using ERP.API.Metadata;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ERP.API.Tests;

// The Sales Invoice pulling from several Sales Orders (OT_INVOICE_REF, FLD_PULL "refs") against the live ERPTIDS
// schema. Every save is a dry run: it runs — probes, triggers and all — then rolls back. Nothing is published; the
// draft 'inv' is compiled, so db/ui/seed/inv_multi_so.sql must be applied (as drafts) first.
public sealed class InvoiceRefsDbTests : IDisposable
{
    private readonly ServiceProvider _sp;
    private readonly IServiceScope _scope;
    private readonly ITestOutputHelper _out;

    public InvoiceRefsDbTests(ITestOutputHelper output)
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

    private sealed class Order
    {
        public decimal SohSysId { get; set; }
        public decimal SohNo { get; set; }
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
        public string CrUid { get; set; } = "";
        // Its first open line.
        public decimal SoiSysId { get; set; }
        public string ItemCode { get; set; } = "";
        public string UomCode { get; set; } = "";
        public decimal Qty { get; set; }
        public decimal QtyLs { get; set; }
        public decimal Rate { get; set; }
    }

    // An order's payment term / salesman need not be one the customer has today (orders 2 and 3 of WC0325 carry CHQ and
    // CARD); the invoice header must, so the customer's own is taken then — as a user would pick it.
    private const string OrderSql = """
        SELECT o.SOH_SYS_ID AS SohSysId, o.SOH_NO AS SohNo, o.COMP_CODE AS CompCode, o.TXN_CODE AS TxnCode, o.CUST_CODE AS CustCode,
               o.CUST_NAME AS CustName, o.LOCN_CODE AS LocnCode, o.CURR_CODE AS CurrCode, o.EXGE_RATE AS ExgeRate, o.DIVN_CODE AS DivnCode,
               NVL((SELECT MIN(s.SM_CODE) FROM UI_V_CUST_SALESMAN s WHERE s.CUST_CODE = o.CUST_CODE AND s.DIVN_CODE = o.DIVN_CODE AND s.COMP_CODE = o.COMP_CODE AND s.SM_CODE = o.SM_CODE),
                   (SELECT MIN(s.SM_CODE) FROM UI_V_CUST_SALESMAN s WHERE s.CUST_CODE = o.CUST_CODE AND s.DIVN_CODE = o.DIVN_CODE AND s.COMP_CODE = o.COMP_CODE)) AS SmCode,
               NVL((SELECT MIN(t.TERM_CODE) FROM UI_V_CUST_TERM t WHERE t.CUST_CODE = o.CUST_CODE AND t.TERM_CODE = o.TERM_CODE),
                   (SELECT MIN(t.TERM_CODE) FROM UI_V_CUST_TERM t WHERE t.CUST_CODE = o.CUST_CODE)) AS TermCode,
               h.SOH_CR_UID AS CrUid,
               l.SOI_SYS_ID AS SoiSysId, l.ITEM_CODE AS ItemCode, l.UOM_CODE AS UomCode, l.QTY AS Qty, l.QTY_LS AS QtyLs, l.RATE AS Rate
          FROM UI_V_SO_INVOICEABLE o
          JOIN OT_SO_HEAD h ON h.SOH_SYS_ID = o.SOH_SYS_ID
          JOIN UI_V_SO_INVOICE_LINES l ON l.SOH_SYS_ID = o.SOH_SYS_ID
         WHERE o.SOH_SYS_ID = :id
         ORDER BY l.SL_NO, l.SOI_SYS_ID
         FETCH FIRST 1 ROWS ONLY
        """;

    /// <summary>Two open orders an invoice may pull from together: same company, order type, customer, currency,
    /// location and division.</summary>
    private async Task<(Order A, Order B)?> TwoOrdersAsync()
    {
        var pair = await Get<ISqlQuery>().QueryFirstOrDefaultAsync<Pair>("""
            SELECT a.SOH_SYS_ID AS A, b.SOH_SYS_ID AS B
              FROM UI_V_SO_INVOICEABLE a
              JOIN UI_V_SO_INVOICEABLE b ON b.COMP_CODE = a.COMP_CODE AND b.TXN_CODE = a.TXN_CODE AND b.CUST_CODE = a.CUST_CODE
                                        AND b.CURR_CODE = a.CURR_CODE AND b.LOCN_CODE = a.LOCN_CODE AND b.DIVN_CODE = a.DIVN_CODE
                                        AND b.SOH_SYS_ID < a.SOH_SYS_ID
             ORDER BY a.SOH_SYS_ID DESC
             FETCH FIRST 1 ROWS ONLY
            """);
        if (pair is null) return null;
        var sql = Get<ISqlQuery>();
        var a = await sql.QueryFirstOrDefaultAsync<Order>(OrderSql, new { id = pair.A });
        var b = await sql.QueryFirstOrDefaultAsync<Order>(OrderSql, new { id = pair.B });
        return a is null || b is null ? null : (a, b);
    }

    /// <summary>An open order of another customer in the same company.</summary>
    private async Task<Order?> OtherCustomersOrderAsync(Order of)
    {
        var id = await Get<ISqlQuery>().ExecuteScalarAsync<decimal?>("""
            SELECT MAX(SOH_SYS_ID) FROM UI_V_SO_INVOICEABLE WHERE COMP_CODE = :comp AND CUST_CODE <> :cust
            """, new { comp = of.CompCode, cust = of.CustCode });
        return id is null ? null : await Get<ISqlQuery>().QueryFirstOrDefaultAsync<Order>(OrderSql, new { id });
    }

    private sealed class Pair { public decimal A { get; set; } public decimal B { get; set; } }

    private static Dictionary<string, object?> Ref(Order o) => new()
    {
        ["invrRefSysId"] = o.SohSysId, ["invrRefNo"] = o.SohNo, ["invrRefTxnCode"] = o.TxnCode,
    };

    private static Dictionary<string, object?> Line(Order o) => new()
    {
        ["inviSoiSysId"] = o.SoiSysId, ["inviItemCode"] = o.ItemCode, ["inviUomCode"] = o.UomCode,
        ["inviQty"] = o.Qty, ["inviQtyLs"] = o.QtyLs, ["inviRate"] = o.Rate,
    };

    /// <summary>A new invoice raised from <paramref name="head"/>'s order, saved as a dry run.</summary>
    private async Task<UiDataResult> CreateAsync(Order head, object lines)
    {
        var compiled = await Get<UiCompiler>().CompileAsync("inv");
        Assert.True(compiled.Ok, string.Join("\n", compiled.Errors));
        var pull = compiled.Definition!.Fields.Single(f => f.Source == "main" && f.Id == "invhRefSysId").Pull;
        Assert.True(pull?.Refs is not null, "the draft 'inv' has no FLD_PULL.refs — apply db/ui/seed/inv_multi_so.sql first");

        var ctx = new UiRequestCtx(head.CrUid, head.CompCode, null, null, new Dictionary<string, string?> { ["txnCode"] = "ISV" });
        return await Get<UiDataEngine>().CreateAsync(compiled.Definition!, ctx, Body(new Dictionary<string, object?>
        {
            ["invhDt"] = DateTime.Today.ToString("yyyy-MM-dd"), ["invhType"] = "CR", ["invhRefFrom"] = "SO", ["invhRefTxnCode"] = head.TxnCode,
            ["invhRefSysId"] = head.SohSysId, ["invhCustCode"] = head.CustCode, ["invhCustName"] = head.CustName, ["invhLocnCode"] = head.LocnCode,
            ["invhCurrCode"] = head.CurrCode, ["invhExgeRate"] = head.ExgeRate, ["invhDivnCode"] = head.DivnCode, ["invhSmCode"] = head.SmCode,
            ["invhTermCode"] = head.TermCode,
            ["_lines"] = lines,
        }), dryRun: true, CancellationToken.None);
    }

    [DbFact]
    public async Task The_draft_invoice_with_references_passes_the_publish_checks()
    {
        var compiled = await Get<UiCompiler>().CompileAsync("inv");
        foreach (var w in compiled.Warnings) _out.WriteLine($"warning: {w}");
        Assert.True(compiled.Ok, string.Join("\n", compiled.Errors));
        var pull = compiled.Definition!.Fields.Single(f => f.Source == "main" && f.Id == "invhRefSysId").Pull!;
        Assert.True(pull.Save);
        Assert.Equal("refs", pull.Refs!.Into);
        Assert.Contains(compiled.Definition.Lookups, l => l.Id == "doc_so_for_invoice");
        Assert.Contains(compiled.Definition.Sources, s => s.Id == "refs" && s.Role == "CHILD");
    }

    [DbFact]
    public async Task A_new_invoice_saves_with_no_lines_and_its_order_as_the_first_reference()
    {
        var orders = await TwoOrdersAsync();
        Assert.True(orders is not null, "no customer has two open orders alike");
        var (a, _) = orders!.Value;

        var r = await CreateAsync(a, new { refs = new[] { Ref(a) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task Two_orders_of_one_customer_are_references_of_one_invoice_and_both_lines_go_through_the_triggers()
    {
        var orders = await TwoOrdersAsync();
        Assert.True(orders is not null, "no customer has two open orders alike");
        var (a, b) = orders!.Value;
        _out.WriteLine($"orders {a.SohNo} and {b.SohNo} of {a.CustCode}: {a.ItemCode} {a.Qty}+{a.QtyLs}, {b.ItemCode} {b.Qty}+{b.QtyLs}");

        var r = await CreateAsync(a, new { refs = new[] { Ref(a), Ref(b) }, items = new[] { Line(a), Line(b) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task Another_customers_order_is_refused_as_a_reference()
    {
        var orders = await TwoOrdersAsync();
        Assert.True(orders is not null, "no customer has two open orders alike");
        var (a, _) = orders!.Value;
        var other = await OtherCustomersOrderAsync(a);
        Assert.True(other is not null, "no open order of another customer");

        var r = await CreateAsync(a, new { refs = new[] { Ref(a), Ref(other!) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.Equal(400, r.Status);
        Assert.Contains("be added: it must still be open", JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task The_same_order_twice_is_refused()
    {
        var orders = await TwoOrdersAsync();
        Assert.True(orders is not null, "no customer has two open orders alike");
        var (a, _) = orders!.Value;

        var r = await CreateAsync(a, new { refs = new[] { Ref(a), Ref(a) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.Equal(400, r.Status);
        Assert.Contains("already on this document", JsonSerializer.Serialize(r.Body));
    }
}
