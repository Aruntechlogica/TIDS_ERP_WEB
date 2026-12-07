using ERP.API.Metadata;

namespace ERP.API.Tests;

// An item picker over a Screen Designer list (UiItemList): which extras are the picker's columns, and
// what Publish refuses or warns about. No database needed.
public class UiItemListTests
{
    private static UiLookupDef List(string cache = "NONE", IReadOnlyList<string>? extras = null, int minChars = 0) => new()
    {
        Id = "item_stock", Source = "UI_V_ITEM_STOCK", ValueColumn = "ITEM_CODE", LabelColumn = "ITEM_NAME", Cache = cache, MaxRows = 50,
        MinChars = minChars, ExtraColumns = extras ?? ["UOM_CODE", "BAR_CODE", "STOCK"],
        Filter = [new UiFilterDef("LOCN_CODE", "=", null, null, "locn"), new UiFilterDef("STOCK", ">", "0", null, null)],
    };

    [Fact]
    public void The_picker_columns_are_found_by_name_exact_first_then_by_suffix()
    {
        Assert.Equal(new Dictionary<string, int> { ["uom"] = 0, ["barCode"] = 1, ["stock"] = 2 }, UiItemList.Columns(["UOM_CODE", "BAR_CODE", "STOCK"]));
        Assert.Equal(new Dictionary<string, int> { ["uom"] = 1, ["stock"] = 0 }, UiItemList.Columns(["LCS_STOCK", "ITEM_UOM_CODE"]));
        Assert.Equal(new Dictionary<string, int> { ["uom"] = 1 }, UiItemList.Columns(["ITEM_UOM_CODE", "UOM_CODE"]));
        Assert.Empty(UiItemList.Columns([]));
    }

    [Fact]
    public void The_seeded_items_list_passes_quietly()
    {
        var (errors, warnings) = UiItemList.Problems(List());
        Assert.Empty(errors);
        Assert.Empty(warnings);
    }

    [Theory]
    [InlineData("STATIC")]
    [InlineData("COMPANY")]
    public void A_cached_items_list_is_refused_because_stock_changes_with_every_document(string cache)
    {
        var (errors, _) = UiItemList.Problems(List(cache));
        Assert.Single(errors);
        Assert.Contains("cache NONE", errors[0]);
    }

    [Fact]
    public void Missing_picker_columns_and_a_typing_threshold_are_warnings_not_errors()
    {
        var (errors, warnings) = UiItemList.Problems(List(extras: ["UOM_CODE"], minChars: 2));
        Assert.Empty(errors);
        Assert.Equal(3, warnings.Count);
        Assert.Contains(warnings, w => w.Contains("STOCK"));
        Assert.Contains(warnings, w => w.Contains("BAR_CODE"));
        Assert.Contains(warnings, w => w.Contains("2 typed characters"));
    }
}
