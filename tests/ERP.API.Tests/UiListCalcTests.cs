using System.Text.Json;
using ERP.API.Metadata;

namespace ERP.API.Tests;

// The Sales lists' Status column, as the old pages showed it: Posted (status 2), Confirmed (1), Approved
// (approval 'A'), otherwise Draft — a list column worked out per row by a formula (db/ui/seed/sales_parity.sql).
public class UiListCalcTests
{
    private const string Status = """
        {"if":[{"==":[{"var":"invhStatus"},2]},"Posted",{"==":[{"var":"invhStatus"},1]},"Confirmed",{"==":[{"var":"invhAprStatus"},"A"]},"Approved","Draft"]}
        """;

    private static object? Eval(string rule, Dictionary<string, object?> row) =>
        UiLogic.Eval(JsonDocument.Parse(rule).RootElement, n => row.GetValueOrDefault(n));

    [Theory]
    [InlineData(2, "A", "Posted")]
    [InlineData(1, null, "Confirmed")]
    [InlineData(0, "A", "Approved")]
    [InlineData(null, "A", "Approved")]
    [InlineData(0, "N", "Draft")]
    [InlineData(null, null, "Draft")]
    public void The_status_reads_as_on_the_old_pages(int? status, string? approval, string expected)
    {
        // Numbers come from the database as decimals.
        var row = new Dictionary<string, object?> { ["invhStatus"] = status is null ? null : (decimal)status.Value, ["invhAprStatus"] = approval };
        Assert.Equal(expected, Eval(Status, row));
    }

    [Fact]
    public void The_list_reads_the_fields_the_formula_uses()
    {
        var vars = UiDataEngine.LogicVars(JsonDocument.Parse(Status).RootElement).ToHashSet();
        Assert.Equal(new HashSet<string> { "invhStatus", "invhAprStatus" }, vars);
        Assert.Empty(UiDataEngine.LogicVars(JsonDocument.Parse("""{"==":[{"var":"$ctx.compCode"},"001"]}""").RootElement));
        Assert.Equal(["a"], UiDataEngine.LogicVars(JsonDocument.Parse("""{"var":["a", 0]}""").RootElement));
    }
}
