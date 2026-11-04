using System.Text.Json;
using ERP.API.Metadata;
using ERP.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ERP.API.Tests;

/// <summary>
/// Sees the CHILD rows inside a dry-run save — after the engine wrote them, before the rollback — by
/// running as the screen's hook (AfterSaveAsync runs in the save's transaction).
/// </summary>
internal sealed class ChildRowsProbe : IScreenHook
{
    public string Name => "childProbe";
    public List<Dictionary<string, object?>> Rows { get; private set; } = [];

    public async Task<UiFieldError?> AfterSaveAsync(UiHookContext ctx, IReadOnlyDictionary<string, object?> saved)
    {
        Rows = (await ctx.Sql.QueryAsync<dynamic>(
                "SELECT CPT_CUST_CODE, CPT_COMP_CODE, CPT_DIVN_CODE, CPT_TERM_CODE, CPT_FRZ_FLAG, CPT_SYS_ID, CPT_UPD_UID FROM OM_CUST_PAYMENT_TERM WHERE CPT_CUST_CODE IN ('ACM', 'CUST12', :cust)",
                new { cust = saved.GetValueOrDefault("custCode") as string }))
            .Select(r => ((IDictionary<string, object?>)r).ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal))
            .ToList();
        return null;
    }
}

// Customer → Payment Details as a CHILD grid, against the live ERPTIDS schema through the DRAFT pilot screen
// 'customer_pt' (db/ui/seed/customer_payment_terms.sql applied to it; never published). Every save is a dry
// run: it runs — triggers included — and rolls back. Customer ACM has one payment term, 001 / CS01 / CASH
// (CPT_SYS_ID 484); CUST12 has 002 / WS01 / CASH. A new row's insert takes a seq_cpt_sys_id value, which a
// rollback doesn't return — a harmless gap in that sequence.
public sealed class ChildRowsDbTests : IDisposable
{
    private readonly ServiceProvider _sp;
    private readonly IServiceScope _scope;
    private readonly ITestOutputHelper _out;
    private readonly ChildRowsProbe _probe = new();
    private static readonly UiRequestCtx Ctx = new("CLAUDE", "001", null, null);
    private const string AcmCash = "ACM~001~CS01~CASH";

    public ChildRowsDbTests(ITestOutputHelper output)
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
        services.AddSingleton<ERP.Application.Common.Interfaces.ICurrentUserService, TestUser>();
        services.AddSingleton<MediatR.IPublisher, NoEvents>();
        services.AddPersistence(config);
        services.AddUiMetadata(config);
        services.AddSingleton<IScreenHook>(_probe);
        _sp = services.BuildServiceProvider();
        _scope = _sp.CreateScope();
    }

    public void Dispose() { _scope.Dispose(); _sp.Dispose(); }

    private T Get<T>() where T : notnull => _scope.ServiceProvider.GetRequiredService<T>();

    /// <summary>The pilot, compiled from its draft, with the probe as its hook (in memory only).</summary>
    private async Task<UiScreenDef> Pilot()
    {
        var r = await Get<UiCompiler>().CompileAsync("customer_pt");
        Assert.True(r.Ok, string.Join("\n", r.Errors));
        foreach (var w in r.Warnings) _out.WriteLine($"warning: {w}");
        return r.Definition! with { Hook = _probe.Name };
    }

    /// <summary>The real Customer screen with the pilot's grid added, in memory: what applying the seed and publishing gives.</summary>
    private async Task<UiScreenDef> CustomerWithGrid()
    {
        var compiler = Get<UiCompiler>();
        var customer = (await compiler.CompileAsync("customer")).Definition!;
        var pilot = (await compiler.CompileAsync("customer_pt")).Definition!;
        return customer with
        {
            Hook = _probe.Name,
            Sources = [.. customer.Sources, .. pilot.Sources.Where(s => s.Role == "CHILD")],
            Sections = [.. customer.Sections, .. pilot.Sections.Where(s => s.Source is not null)],
            Fields = [.. customer.Fields, .. pilot.Fields.Where(f => f.Source == "paymentTerms")],
            Lookups = [.. customer.Lookups, .. pilot.Lookups.Where(l => customer.Lookups.All(x => x.Id != l.Id))],
        };
    }

    private static Dictionary<string, JsonElement> Body(object o) =>
        JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(o))!;

    private static object Row(string comp, string divn, string term, string? key = null, bool changed = false) => key is null
        ? new { cptCompCode = comp, cptDivnCode = divn, cptTermCode = term, cptFrzFlag = false }
        : new { _key = key, _changed = changed, cptCompCode = comp, cptDivnCode = divn, cptTermCode = term, cptFrzFlag = false };

    private async Task<UiDataResult> Save(object body, string customer = "ACM") =>
        await Get<UiDataEngine>().UpdateAsync(await Pilot(), Ctx, customer, Body(body), dryRun: true, CancellationToken.None);

    private Dictionary<string, object?>? Stored(string cust, string term) =>
        _probe.Rows.SingleOrDefault(r => (string?)r["CPT_CUST_CODE"] == cust && (string?)r["CPT_TERM_CODE"] == term);

    [DbFact]
    public async Task The_pilot_compiles_with_a_child_grid_on_the_side_rail()
    {
        var def = await Pilot();
        Assert.Equal("CHILD", def.Sources.Single(s => s.Id == "paymentTerms").Role);
        Assert.Equal("Wallet", def.Sections.Single(s => s.Id == "paymentDetails").Icon);
    }

    [DbFact]
    public async Task Each_loaded_child_row_carries_its_stored_key()
    {
        var r = await Get<UiDataEngine>().GetAsync(await Pilot(), Ctx, "ACM", CancellationToken.None);
        Assert.Equal(200, r.Status);
        var lines = (Dictionary<string, object?>)((Dictionary<string, object?>)r.Body!)[UiDataEngine.LinesKey]!;
        var rows = (List<Dictionary<string, object?>>)lines["paymentTerms"]!;
        Assert.Equal(AcmCash, rows.Single()[UiDataEngine.RowKeyKey]);
    }

    [DbFact]
    public async Task An_untouched_row_is_neither_checked_nor_written()
    {
        // Stale, even invalid values on a row the user didn't change: nothing is checked or written.
        var before = await Get<ERP.Application.Common.Interfaces.ISqlQuery>().QueryFirstOrDefaultAsync<(string? UpdUid, DateTime? UpdDt)>(
            "SELECT CPT_UPD_UID, CPT_UPD_DT FROM OM_CUST_PAYMENT_TERM WHERE CPT_CUST_CODE = 'ACM' AND CPT_TERM_CODE = 'CASH'");
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("001", "CS01", "NO_SUCH", AcmCash) } } });
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        var row = Stored("ACM", "CASH");
        Assert.NotNull(row);
        Assert.Equal(484m, row!["CPT_SYS_ID"]);
        Assert.Equal(before.UpdUid, row["CPT_UPD_UID"]);   // not stamped: nothing was written
        Assert.NotEqual("CLAUDE", row["CPT_UPD_UID"]);
    }

    [DbFact]
    public async Task An_edited_row_is_updated_in_place_and_keeps_its_system_id()
    {
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("001", "CS01", "CARD", AcmCash, changed: true) } } });
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        Assert.Null(Stored("ACM", "CASH"));
        var row = Stored("ACM", "CARD");
        Assert.NotNull(row);
        Assert.Equal(484m, row!["CPT_SYS_ID"]);
        Assert.Equal("CLAUDE", row["CPT_UPD_UID"]);
    }

    [DbFact]
    public async Task An_edited_value_is_checked_against_its_list()
    {
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("001", "CS01", "NO_SUCH", AcmCash, changed: true) } } });
        Assert.Equal(400, r.Status);
        Assert.Contains("paymentTerms.0.cptTermCode", JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task A_division_of_another_company_is_refused()
    {
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("001", "WS01", "CASH") } } });   // WS01 belongs to 002
        Assert.Equal(400, r.Status);
        Assert.Contains("paymentTerms.0.cptDivnCode", JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task An_edit_keeps_a_stored_division_the_list_no_longer_offers()
    {
        // CUST12's term sits on 002 / WS01, which FM_DIVISION doesn't have. The user changed the term, not the
        // division, so the old division must not block the save.
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("002", "WS01", "CARD", "CUST12~002~WS01~CASH", changed: true) } } }, "CUST12");
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        Assert.Equal("WS01", Stored("CUST12", "CARD")!["CPT_DIVN_CODE"]);
    }

    [DbFact]
    public async Task A_new_row_is_inserted_under_this_customer_and_the_trigger_gives_it_an_id()
    {
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("001", "CS01", "CASH", AcmCash), Row("001", "01", "CARD") } } });
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        var row = Stored("ACM", "CARD");
        Assert.NotNull(row);
        Assert.Equal("01", row!["CPT_DIVN_CODE"]);
        Assert.NotNull(row["CPT_SYS_ID"]);
        Assert.NotNull(Stored("ACM", "CASH"));   // the untouched row is still there
    }

    [DbFact]
    public async Task A_new_row_needs_its_required_cells()
    {
        var r = await Save(new { _lines = new { paymentTerms = new[] { new { cptCompCode = "001", cptTermCode = "CASH" } } } });
        Assert.Equal(400, r.Status);
        Assert.Contains("paymentTerms.0.cptDivnCode", JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task A_removed_row_is_deleted_but_only_under_this_customer()
    {
        // CUST12's row named in ACM's save: the delete is scoped to ACM, so it stays.
        var r = await Save(new { _lines = new { paymentTerms = Array.Empty<object>() },
            _removed = new { paymentTerms = new[] { AcmCash, "CUST12~002~WS01~CASH" } } });
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        Assert.Null(Stored("ACM", "CASH"));
        Assert.NotNull(Stored("CUST12", "CASH"));
    }

    [DbFact]
    public async Task An_edit_to_a_row_that_no_longer_exists_is_refused()
    {
        var r = await Save(new { _lines = new { paymentTerms = new[] { Row("001", "CS01", "CARD", "ACM~001~CS01~GONE", changed: true) } } });
        Assert.Equal(400, r.Status);
        Assert.Contains("removed meanwhile", JsonSerializer.Serialize(r.Body));
    }

    // With a salesman, TRG_DEVICE_CUST_UPD adds the payment term 002 / WS01 / CASH to a new customer. FM_DIVISION
    // has no WS01, so the screen can't offer it today; the Division list comes off in memory to reach that collision.
    [DbFact]
    public async Task A_new_customer_with_a_salesman_doesnt_repeat_the_row_its_trigger_made()
    {
        var def = await CustomerWithGrid();
        def = def with { Fields = def.Fields.Select(f => f.Id == "cptDivnCode" ? f with { Lookup = null, LookupDeps = null } : f).ToList() };
        var engine = Get<UiDataEngine>();
        var acm = (Dictionary<string, object?>)(await engine.GetAsync(def, Ctx, "ACM", CancellationToken.None)).Body!;
        var salesmen = await engine.LookupAsync(def, Ctx, "main", "custSmCode", null, new Dictionary<string, string?>(), CancellationToken.None);
        var body = acm.Where(kv => !kv.Key.StartsWith('_')).ToDictionary(kv => kv.Key, kv => kv.Value);
        body["custCode"] = "ZZTEST";
        body["custName"] = "Dry run customer";
        body["custSubAcntCode"] = "ZZTEST";
        body["custSmCode"] = ((IEnumerable<UiDataEngine.UiOption>)salesmen.Body!).First().Value;
        body["_lines"] = new { paymentTerms = new[] { Row("002", "WS01", "CASH"), Row("001", "CS01", "CARD") } };

        var r = await engine.CreateAsync(def, Ctx, Body(body), dryRun: true, CancellationToken.None);

        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        var rows = _probe.Rows.Where(x => (string?)x["CPT_CUST_CODE"] == "ZZTEST").ToList();
        Assert.Single(rows, x => (string?)x["CPT_TERM_CODE"] == "CASH");   // the trigger's row, not inserted twice
        Assert.Single(rows, x => (string?)x["CPT_TERM_CODE"] == "CARD");
    }

    [DbFact]
    public async Task A_header_only_save_leaves_the_child_rows_alone()
    {
        var r = await Save(new { custName = "ACME" });
        Assert.True(r.Status == 200, JsonSerializer.Serialize(r.Body));
        Assert.Equal(484m, Stored("ACM", "CASH")!["CPT_SYS_ID"]);
    }
}
