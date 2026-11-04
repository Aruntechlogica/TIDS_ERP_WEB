using ERP.API.Metadata;

namespace ERP.API.Tests;

// Row ids ("001~D01") as the engine writes and reads them. A key part holding a date — a supplier item's
// effective-from date, part of OM_SUPP_ITEM's key — must come back as a date, or the row can't be found again.
public class UiRowKeysTests
{
    [Fact]
    public void A_date_is_written_as_iso_and_read_back_as_the_same_date()
    {
        var day = new DateTime(2026, 11, 4);
        Assert.Equal("2026-11-04", UiRowKeys.Part(day));
        Assert.True(UiRowKeys.TryParse("2026-11-04", "date", out var back));
        Assert.Equal(day, back);
    }

    [Fact]
    public void A_date_with_a_time_keeps_the_time()
    {
        var at = new DateTime(2026, 11, 4, 13, 5, 9);
        Assert.Equal("2026-11-04T13:05:09", UiRowKeys.Part(at));
        Assert.True(UiRowKeys.TryParse(UiRowKeys.Part(at), "date", out var back));
        Assert.Equal(at, back);
    }

    [Theory]
    [InlineData("11/04/2026 00:00:00")]
    [InlineData("04-NOV-26")]
    [InlineData("")]
    public void Anything_but_an_iso_date_is_refused_for_a_date_key(string part) =>
        Assert.False(UiRowKeys.TryParse(part, "date", out _));

    [Fact]
    public void Numbers_and_text_are_as_before()
    {
        Assert.Equal("12.5", UiRowKeys.Part(12.5m));
        Assert.True(UiRowKeys.TryParse("12.5", "number", out var n));
        Assert.Equal(12.5m, n);
        Assert.False(UiRowKeys.TryParse("12a", "number", out _));

        // CHAR padding is kept, so the id binds back to exactly the stored row.
        Assert.Equal("D01   ", UiRowKeys.Part("D01   "));
        Assert.True(UiRowKeys.TryParse("D01   ", "string", out var s));
        Assert.Equal("D01   ", s);
    }

    [Fact]
    public void A_missing_value_is_an_empty_part()
    {
        Assert.Equal("", UiRowKeys.Part(null));
        Assert.Equal("", UiRowKeys.Part(DBNull.Value));
    }
}
