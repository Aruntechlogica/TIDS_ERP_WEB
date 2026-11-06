using System.Text.Json;
using ERP.API.Metadata;

namespace ERP.API.Tests;

// A field's line pull as published (UI_PUBLISHED.PUB_JSON): the pull window's settings are optional, so a
// screen published before them still loads — as an immediate pull — and a window pull keeps every setting.
public class UiPullDefTests
{
    [Fact]
    public void A_pull_published_before_the_window_still_loads_as_an_immediate_pull()
    {
        const string old = """{"into":"items","lookup":"doc_so_invoice_lines","param":"soh","map":{"inviQty":"REMAINING_QTY"}}""";
        var pull = JsonSerializer.Deserialize<UiPullDef>(old, UiJson.Stored)!;

        Assert.Equal("items", pull.Into);
        Assert.Equal("REMAINING_QTY", pull.Map["inviQty"]);
        Assert.False(pull.Window);
        Assert.Null(pull.Qty);
        Assert.Null(pull.QtyLs);
        Assert.Null(pull.Match);
        Assert.Null(pull.Button);
    }

    [Fact]
    public void A_window_pull_round_trips_through_the_stored_json()
    {
        var pull = new UiPullDef("items", "doc_so_invoice_lines", "soh",
            new Dictionary<string, string> { ["inviQty"] = "REMAINING_QTY", ["inviSoiSysId"] = "SOI_SYS_ID" },
            Window: true, Qty: "inviQty", Match: "inviSoiSysId", Button: new LocalText("Item Pull", "سحب الأصناف"), Title: new LocalText("Sales Order lines", null), QtyLs: "inviQtyLs");

        var back = JsonSerializer.Deserialize<UiPullDef>(JsonSerializer.Serialize(pull, UiJson.Stored), UiJson.Stored)!;

        Assert.True(back.Window);
        Assert.Equal("inviQty", back.Qty);
        Assert.Equal("inviQtyLs", back.QtyLs);
        Assert.Equal("inviSoiSysId", back.Match);
        Assert.Equal(pull.Button, back.Button);
        Assert.Equal(pull.Title, back.Title);
        Assert.Equal(pull.Map, back.Map);
    }
}
