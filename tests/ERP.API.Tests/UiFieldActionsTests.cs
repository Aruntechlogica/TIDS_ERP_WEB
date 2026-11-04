using System.Text.Json;
using ERP.API.Metadata;

namespace ERP.API.Tests;

// Field actions ("+ Attach …" under a dropdown) read their arguments from the form as posted.
public class UiFieldActionsTests
{
    private static JsonElement J(string json) => JsonDocument.Parse(json).RootElement.Clone();

    [Fact]
    public void Posted_values_arrive_trimmed_numeric_or_empty()
    {
        Assert.Equal("C001", UiFieldActions.Value(J("\"  C001 \"")));
        Assert.Equal(1500.5m, UiFieldActions.Value(J("1500.5")));
        Assert.Null(UiFieldActions.Value(J("\"\"")));
        Assert.Null(UiFieldActions.Value(J("null")));
        Assert.Equal("Y", UiFieldActions.Value(J("true")));
    }

    [Fact]
    public void The_sales_attach_handlers_are_registered_with_what_they_need()
    {
        Assert.Equal(["cust", "divn", "sm"], UiFieldActions.All["sales.attachCustomer"].Required);
        Assert.Equal(["credit"], UiFieldActions.All["sales.attachCustomer"].Optional);
        Assert.Equal(["cust", "term"], UiFieldActions.All["sales.attachTerm"].Required);
        Assert.Equal(["cust", "curr"], UiFieldActions.All["sales.attachCurrency"].Required);
        Assert.Equal(["cust", "divn", "sm"], UiFieldActions.All["sales.attachSalesman"].Required);
    }
}
