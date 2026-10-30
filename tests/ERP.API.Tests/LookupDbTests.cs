using System.Text.Json;
using ERP.API.Metadata;
using ERP.Application.Common.Interfaces;
using ERP.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace ERP.API.Tests;

/// <summary>Runs only with ERP_DB_TESTS=1: these read the real schema (ERP.API's user-secrets connection string).</summary>
/// <summary>The synthetic user the tests run as (so audit columns stay honest).</summary>
internal sealed class TestUser : ICurrentUserService
{
    public string? UserId => "CLAUDE";
    public Guid? CompanyId => null;
    public Guid? BranchId => null;
    public string? ClientId => null;
    public string? CompCode => "001";
}

/// <summary>The DbContext publishes domain events on save; the metadata engine raises none.</summary>
internal sealed class NoEvents : MediatR.IPublisher
{
    public Task Publish(object notification, CancellationToken cancellationToken = default) => Task.CompletedTask;
    public Task Publish<TNotification>(TNotification notification, CancellationToken cancellationToken = default)
        where TNotification : MediatR.INotification => Task.CompletedTask;
}

public sealed class DbFactAttribute : FactAttribute
{
    public DbFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("ERP_DB_TESTS") != "1") Skip = "Set ERP_DB_TESTS=1 to run against the database.";
    }
}

// Against the live ERPTIDS schema. Read-only, except that the save checks run with dryRun (rolled back),
// and every refusal tested here happens before the save opens its transaction.
public sealed class LookupDbTests : IDisposable
{
    private readonly ServiceProvider _sp;
    private readonly IServiceScope _scope;
    private readonly ITestOutputHelper _out;
    private static readonly UiRequestCtx Ctx = new("CLAUDE", "001", null, null);

    public LookupDbTests(ITestOutputHelper output)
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

    private async Task<UiScreenDef> Compile(string id)
    {
        var r = await Get<UiCompiler>().CompileAsync(id);
        Assert.True(r.Ok, string.Join("\n", r.Errors));
        return r.Definition!;
    }

    private async Task<List<string>> Values(UiScreenDef def, string field, Dictionary<string, string?> args, string? q = null)
    {
        var r = await Get<UiDataEngine>().LookupAsync(def, Ctx, "main", field, q, args, CancellationToken.None);
        Assert.Equal(200, r.Status);
        return ((IEnumerable<UiDataEngine.UiOption>)r.Body!).Select(o => o.Value).ToList();
    }

    [DbFact]
    public async Task Every_screen_passes_the_publish_checks()
    {
        var ids = await Get<ISqlQuery>().QueryAsync<string>("SELECT SCR_ID FROM UI_SCREEN WHERE SCR_FRZ_FLAG = 'N' ORDER BY SCR_ID");
        var failed = new List<string>();
        foreach (var id in ids)
        {
            var r = await Get<UiCompiler>().CompileAsync(id);
            foreach (var w in r.Warnings.Where(w => w.Contains("lookup") || w.Contains("field '"))) _out.WriteLine($"{id} warning: {w}");
            if (!r.Ok) failed.Add($"{id}: {string.Join(" | ", r.Errors)}");
        }
        Assert.True(failed.Count == 0, string.Join("\n", failed));
    }

    [DbFact]
    public async Task Cities_follow_the_country_and_areas_follow_city_and_country()
    {
        var customer = await Compile("customer");
        Assert.Equal(["MUS", "MUSDM"], (await Values(customer, "custCitCode", new() { ["citCouCode"] = "OMN" })).Order());
        Assert.Empty(await Values(customer, "custCitCode", new() { ["citCouCode"] = "OMAN" }));   // the duplicate Oman owns no city
        Assert.Empty(await Values(customer, "custCitCode", new()));                                // no country, no cities
        Assert.Equal(4, (await Values(customer, "custAreCode", new() { ["areCouCode"] = "OMN", ["areCitCode"] = "MUS" })).Count);
        Assert.Empty(await Values(customer, "custAreCode", new() { ["areCouCode"] = "UAE", ["areCitCode"] = "MUS" }));
    }

    [DbFact]
    public async Task A_stored_value_resolves_to_its_one_option_but_only_under_its_own_parent()
    {
        var customer = await Compile("customer");
        Assert.Equal(["DXB"], await Values(customer, "custCitCode", new() { ["citCouCode"] = "UAE", ["value"] = "DXB" }));
        Assert.Empty(await Values(customer, "custCitCode", new() { ["citCouCode"] = "OMN", ["value"] = "DXB" }));
    }

    [DbFact]
    public async Task Search_narrows_a_searched_list()
    {
        var customer = await Compile("customer");
        Assert.Equal(["DXB"], await Values(customer, "custCitCode", new() { ["citCouCode"] = "UAE" }, q: "dub"));
    }

    /// <summary>The definition users are served: the active UI_PUBLISHED row.</summary>
    private async Task<UiScreenDef> Live(string id)
    {
        var json = (await Get<ISqlQuery>().QueryWithLobsAsync<string>("SELECT PUB_JSON FROM UI_PUBLISHED WHERE PUB_SCR_ID = :s AND PUB_ACTIVE = 'Y'",
            new Dictionary<string, object?> { ["s"] = id })).Single();
        return JsonSerializer.Deserialize<UiScreenDef>(json, UiJson.Stored)!;
    }

    [DbFact]
    public async Task The_MRV_and_purchase_return_reference_code_lists_offer_transaction_codes()
    {
        foreach (var (scr, src, field) in new[] { ("mrv", "main", "ghRefTxnCode"), ("mrv", "refs", "grRefTxnCode"), ("prt", "main", "srhRefTxnCode") })
        {
            var r = await Get<UiDataEngine>().LookupAsync(await Live(scr), Ctx, src, field, null, new Dictionary<string, string?>(), CancellationToken.None);
            Assert.Equal(200, r.Status);
            var codes = ((IEnumerable<UiDataEngine.UiOption>)r.Body!).Select(o => o.Value).ToList();
            _out.WriteLine($"{scr}.{src}.{field}: {codes.Count} codes, e.g. {string.Join(", ", codes.Take(5))}");
            Assert.NotEmpty(codes);
        }
    }

    private static Dictionary<string, JsonElement> Body(object o) =>
        JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(o))!;

    [DbFact]
    public async Task A_city_of_another_country_is_refused_before_anything_is_written()
    {
        var customer = await Compile("customer");
        var r = await Get<UiDataEngine>().UpdateAsync(customer, Ctx, "ACM",
            Body(new { custCouCode = "QTR", custCitCode = "MUS", custAreCode = "WKT" }), dryRun: true, CancellationToken.None);
        Assert.Equal(400, r.Status);
        Assert.Contains("custCitCode", JsonSerializer.Serialize(r.Body));
        _out.WriteLine(JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task The_delivery_address_which_has_no_foreign_key_is_checked_too()
    {
        var customer = await Compile("customer");
        var r = await Get<UiDataEngine>().UpdateAsync(customer, Ctx, "ACM",
            Body(new { custDelCouCode = "QTR", custDelCitCode = "DH", custDelAreCode = "DIP" }), dryRun: true, CancellationToken.None);
        Assert.Equal(400, r.Status);
        Assert.Contains("custDelAreCode", JsonSerializer.Serialize(r.Body));
    }

    [DbFact]
    public async Task An_unchanged_address_saves_and_a_valid_change_saves_as_a_dry_run()
    {
        var customer = await Compile("customer");
        var same = await Get<UiDataEngine>().UpdateAsync(customer, Ctx, "ACM",
            Body(new { custCouCode = "QTR", custCitCode = "DH", custAreCode = "WKT" }), dryRun: true, CancellationToken.None);
        Assert.True(same.Status == 200, JsonSerializer.Serialize(same.Body));
        var area = (await Values(customer, "custAreCode", new() { ["areCouCode"] = "OMN", ["areCitCode"] = "MUS" }))[0];
        var moved = await Get<UiDataEngine>().UpdateAsync(customer, Ctx, "ACM",
            Body(new { custCouCode = "OMN", custCitCode = "MUS", custAreCode = area }), dryRun: true, CancellationToken.None);
        Assert.True(moved.Status == 200, JsonSerializer.Serialize(moved.Body));
    }
}
