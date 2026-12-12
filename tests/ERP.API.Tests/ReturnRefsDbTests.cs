using System.Text.Json;
using ERP.API.Metadata;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ERP.API.Tests;

// The Sales Return pulling from several invoices (OT_CUST_SALE_RET_REF, FLD_PULL "refs") against the live ERPTIDS
// schema. Every save is a dry run: it runs — probes, triggers and all — then rolls back. Nothing is published; the
// draft 'sr' is compiled, so db/ui/seed/sr_multi_inv.sql must be applied (as drafts) first.
public sealed class ReturnRefsDbTests : IDisposable
{
    private readonly ServiceProvider _sp;
    private readonly IServiceScope _scope;
    private readonly ITestOutputHelper _out;

    public ReturnRefsDbTests(ITestOutputHelper output)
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

    private sealed class Invoice
    {
        public decimal InvhSysId { get; set; }
        public decimal InvhNo { get; set; }
        public string TxnCode { get; set; } = "";
        public string CompCode { get; set; } = "";
        public string CustCode { get; set; } = "";
        public string? CurrCode { get; set; }
        public decimal? ExgeRate { get; set; }
        public string? LocnCode { get; set; }
        public string? DivnCode { get; set; }
        public string? SmCode { get; set; }
        public string CrUid { get; set; } = "";
        // Its first returnable line.
        public decimal InviSysId { get; set; }
        public string ItemCode { get; set; } = "";
        public string UomCode { get; set; } = "";
        public decimal RemainingQty { get; set; }
        public decimal Rate { get; set; }
    }

    // The return's txn code: one whose earlier documents (OM_TXN_LINK) include the invoice's type, CRN or CSV.
    private const string ReturnTxn = "CRN";

    private const string InvoiceSql = """
        SELECT r.INVH_SYS_ID AS InvhSysId, r.INVH_NO AS InvhNo, r.TXN_CODE AS TxnCode, r.COMP_CODE AS CompCode, r.CUST_CODE AS CustCode,
               r.CURR_CODE AS CurrCode, r.EXGE_RATE AS ExgeRate, r.LOCN_CODE AS LocnCode, r.DIVN_CODE AS DivnCode,
               -- The invoice's salesman may be frozen since (SM02); the return's list offers active ones only.
               NVL((SELECT MIN(s.SM_CODE) FROM OM_SALESMAN s WHERE s.SM_CODE = r.SM_CODE AND s.SM_FRZ_FLAG = 'N'),
                   (SELECT MIN(s.SM_CODE) FROM OM_SALESMAN s WHERE s.SM_FRZ_FLAG = 'N')) AS SmCode,
               h.INVH_CR_UID AS CrUid, l.INVI_SYS_ID AS InviSysId, l.ITEM_CODE AS ItemCode, l.UOM_CODE AS UomCode,
               l.REMAINING_QTY AS RemainingQty, l.RATE AS Rate
          FROM UI_V_INV_RETURNABLE r
          JOIN OT_INVOICE_HEAD h ON h.INVH_SYS_ID = r.INVH_SYS_ID
          JOIN UI_V_INV_RETURN_LINES l ON l.INVH_SYS_ID = r.INVH_SYS_ID
         WHERE r.TXN_CODE IN (SELECT TXNL_PREV_TXN_CODE FROM OM_TXN_LINK WHERE TXNL_TXN_CODE = 'CRN')
         ORDER BY r.INVH_SYS_ID DESC, l.SL_NO
        """;

    private async Task<List<Invoice>> InvoicesAsync() => (await Get<ISqlQuery>().QueryAsync<Invoice>(InvoiceSql))
        .GroupBy(i => i.InvhSysId).Select(g => g.First()).ToList();

    private Task<string?> ReasonAsync() =>
        Get<ISqlQuery>().ExecuteScalarAsync<string?>("SELECT MIN(RES_CODE) FROM OM_REASON WHERE RES_FRZ_FLAG = 'N'");

    private static Dictionary<string, object?> Ref(Invoice i) => new()
    {
        ["csrrRefSysId"] = i.InvhSysId, ["csrrRefNo"] = i.InvhNo, ["csrrRefTxnCode"] = i.TxnCode,
    };

    private static Dictionary<string, object?> Line(Invoice i, decimal qty, string? reason) => new()
    {
        ["csriInviSysId"] = i.InviSysId, ["csriItemCode"] = i.ItemCode, ["csriUomCode"] = i.UomCode,
        ["csriQty"] = qty, ["csriRate"] = i.Rate, ["csriResCode"] = reason,
    };

    /// <summary>A new return against <paramref name="head"/>'s invoice, saved as a dry run.</summary>
    private async Task<UiDataResult> CreateAsync(Invoice head, object lines, string? headerReason = null)
    {
        var compiled = await Get<UiCompiler>().CompileAsync("sr");
        Assert.True(compiled.Ok, string.Join("\n", compiled.Errors));
        var pull = compiled.Definition!.Fields.Single(f => f.Source == "main" && f.Id == "csrhRefSysId").Pull;
        Assert.True(pull?.Refs is not null, "the draft 'sr' has no FLD_PULL.refs — apply db/ui/seed/sr_multi_inv.sql first");

        var ctx = new UiRequestCtx(head.CrUid, head.CompCode, null, null, new Dictionary<string, string?> { ["txnCode"] = ReturnTxn });
        return await Get<UiDataEngine>().CreateAsync(compiled.Definition!, ctx, Body(new Dictionary<string, object?>
        {
            ["csrhDt"] = DateTime.Today.ToString("yyyy-MM-dd"), ["csrhRefFrom"] = "INV", ["csrhRefTxnCode"] = head.TxnCode,
            ["csrhRefSysId"] = head.InvhSysId, ["csrhRefNo"] = head.InvhNo, ["csrhCustCode"] = head.CustCode,
            ["csrhLocnCode"] = head.LocnCode, ["csrhCurrCode"] = head.CurrCode, ["csrhExgeRate"] = head.ExgeRate,
            ["csrhDivnCode"] = head.DivnCode, ["csrhSmCode"] = head.SmCode, ["csrhResCode"] = headerReason,
            ["_lines"] = lines,
        }), dryRun: true, CancellationToken.None);
    }

    private async Task<Invoice> OneAsync()
    {
        var all = await InvoicesAsync();
        Assert.True(all.Count > 0, "no confirmed invoice has quantity left to return");
        return all[0];
    }

    [DbFact]
    public async Task The_draft_return_with_references_passes_the_publish_checks()
    {
        var compiled = await Get<UiCompiler>().CompileAsync("sr");
        foreach (var w in compiled.Warnings) _out.WriteLine($"warning: {w}");
        Assert.True(compiled.Ok, string.Join("\n", compiled.Errors));
        var pull = compiled.Definition!.Fields.Single(f => f.Source == "main" && f.Id == "csrhRefSysId").Pull!;
        Assert.True(pull.Window);
        Assert.True(pull.Save);
        Assert.Equal("refs", pull.Refs!.Into);
        Assert.Equal("csriCsrrSysId", pull.Refs.Link);
        Assert.Contains(compiled.Definition.Sources, s => s.Id == "refs" && s.Role == "CHILD");
    }

    [DbFact]
    public async Task A_new_return_saves_with_no_lines_and_its_invoice_as_the_first_reference()
    {
        var inv = await OneAsync();

        var r = await CreateAsync(inv, new { refs = new[] { Ref(inv) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task A_returned_line_goes_through_the_triggers_and_more_than_is_left_is_refused()
    {
        var inv = await OneAsync();
        var reason = await ReasonAsync();
        _out.WriteLine($"invoice {inv.InvhNo}: {inv.ItemCode} {inv.RemainingQty} {inv.UomCode} left, reason {reason}");

        var ok = await CreateAsync(inv, new { refs = new[] { Ref(inv) }, items = new[] { Line(inv, inv.RemainingQty, reason) } });
        _out.WriteLine($"full: {ok.Status} {JsonSerializer.Serialize(ok.Body)}");
        Assert.True(ok.Status == 200, JsonSerializer.Serialize(ok.Body));

        var over = await CreateAsync(inv, new { refs = new[] { Ref(inv) }, items = new[] { Line(inv, inv.RemainingQty + 1000, reason) } });
        _out.WriteLine($"over: {over.Status} {JsonSerializer.Serialize(over.Body)}");
        Assert.Equal(400, over.Status);
    }

    /// <summary>
    /// A pulled line takes the header's Reason (csriResCode default {"parent":"csrhResCode"}), as the old Sales Return
    /// page did: CSRI_RES_CODE is NOT NULL and an invoice line has no reason of its own.
    /// </summary>
    [DbFact]
    public async Task A_pulled_line_without_a_reason_takes_the_headers()
    {
        var inv = await OneAsync();
        var reason = await ReasonAsync();
        var line = Line(inv, inv.RemainingQty, null);
        line.Remove("csriResCode");

        var ok = await CreateAsync(inv, new { refs = new[] { Ref(inv) }, items = new[] { line } }, headerReason: reason);
        _out.WriteLine($"{ok.Status} {JsonSerializer.Serialize(ok.Body)}");
        Assert.True(ok.Status == 200, JsonSerializer.Serialize(ok.Body));
        Assert.Contains($"\"csriResCode\":\"{reason}\"", JsonSerializer.Serialize(ok.Body));
    }

    [DbFact]
    public async Task Another_customers_invoice_is_refused_as_a_reference()
    {
        var all = await InvoicesAsync();
        var inv = Assert.Single(all.Take(1));
        var other = all.FirstOrDefault(i => i.CustCode != inv.CustCode && i.CompCode == inv.CompCode);
        Assert.True(other is not null, "no returnable invoice of another customer");

        var r = await CreateAsync(inv, new { refs = new[] { Ref(inv), Ref(other!) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.Equal(400, r.Status);
        Assert.Contains("be added: it must still be open", JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task The_same_invoice_twice_is_refused()
    {
        var inv = await OneAsync();

        var r = await CreateAsync(inv, new { refs = new[] { Ref(inv), Ref(inv) } });

        _out.WriteLine($"{r.Status} {JsonSerializer.Serialize(r.Body)}");
        Assert.Equal(400, r.Status);
        Assert.Contains("already on this document", JsonSerializer.Serialize(r.Body));
    }
}
