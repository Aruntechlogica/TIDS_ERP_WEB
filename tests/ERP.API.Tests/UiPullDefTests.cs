using System.Text.Json;
using ERP.API.Metadata;

namespace ERP.API.Tests;

// A field's line pull as published (UI_PUBLISHED.PUB_JSON): the pull window's settings are optional, so a
// screen published before them still loads — as an immediate pull — and a window pull keeps every setting.
// Also the Publish checks of a pull (UiPullRules), including the references of a pull from several documents.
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
        Assert.False(pull.Save);
        Assert.Null(pull.Refs);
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

    [Fact]
    public void A_pull_with_references_round_trips_through_the_stored_json()
    {
        var parsed = Parse(InvoicePull);
        Assert.Empty(parsed.Errors);

        var back = JsonSerializer.Deserialize<UiPullDef>(JsonSerializer.Serialize(parsed.Pull, UiJson.Stored), UiJson.Stored)!;

        Assert.True(back.Save);
        Assert.NotNull(back.Refs);
        Assert.Equal("refs", back.Refs!.Into);
        Assert.Equal("doc_so_for_invoice", back.Refs.Lookup);
        Assert.Equal("invhCustCode", back.Refs.Params["cust"]);
        Assert.Equal("SOH_SYS_ID", back.Refs.Map["invrRefSysId"]);
        Assert.Equal("invrRefSysId", back.Refs.Key);
        Assert.Equal("inviInvrSysId", back.Refs.Link);
        Assert.Equal("Add sales order", back.Refs.Add!.En);
    }

    // ── Publish checks ──────────────────────────────────────────────────────

    // The invoice's setting (db/ui/seed/inv_multi_so.sql), with the lookups it names.
    private const string InvoicePull = """
        {"into":"items","lookup":"doc_so_invoice_lines","param":"soh",
         "map":{"inviSoiSysId":"SOI_SYS_ID","inviItemCode":"ITEM_CODE","inviQty":"QTY","inviQtyLs":"QTY_LS"},
         "window":true,"qty":"inviQty","qtyLs":"inviQtyLs","match":"inviSoiSysId","save":true,
         "refs":{"into":"refs","lookup":"doc_so_for_invoice",
                 "params":{"refTxn":"invhRefTxnCode","cust":"invhCustCode","curr":"invhCurrCode","locn":"invhLocnCode","divn":"invhDivnCode"},
                 "map":{"invrRefSysId":"SOH_SYS_ID","invrRefNo":"SOH_NO","invrRefTxnCode":"TXN_CODE"},
                 "key":"invrRefSysId","link":"inviInvrSysId","add":{"en":"Add sales order","ar":"إضافة أمر بيع"}}}
        """;

    private static UiLookupDef Lookup(string id, string extras, string cache, params string[] prms) => new()
    {
        Id = id, Source = "V", ValueColumn = "ID", LabelColumn = "LABEL", Cache = cache,
        ExtraColumns = extras.Split(','),
        Filter = prms.Select(p => new UiFilterDef(p.ToUpperInvariant(), "=", null, null, p)).ToList(),
    };

    private static readonly Dictionary<string, UiLookupDef> Lookups = new()
    {
        ["doc_so_invoice_lines"] = Lookup("doc_so_invoice_lines", "SOI_SYS_ID,ITEM_CODE,QTY,QTY_LS", "NONE", "soh"),
        ["doc_so_for_invoice"] = Lookup("doc_so_for_invoice", "SOH_SYS_ID,SOH_NO,TXN_CODE", "NONE", "refTxn", "cust", "curr", "locn", "divn"),
        ["cached_orders"] = Lookup("cached_orders", "SOH_SYS_ID,SOH_NO,TXN_CODE", "COMPANY", "cust"),
    };

    private sealed record Result(UiPullDef? Pull, List<string> Errors, List<string> Warnings);

    private static Result Parse(string json, Func<string, string>? edit = null)
    {
        var (errors, warnings) = (new List<string>(), new List<string>());
        using var doc = JsonDocument.Parse(edit is null ? json : edit(json));
        var pull = UiPullRules.Parse(doc.RootElement.Clone(), Lookups, errors.Add, warnings.Add);
        return new(pull, errors, warnings);
    }

    // The invoice: a header 'main', its lines 'items' and its references 'refs'.
    private static readonly Dictionary<string, HashSet<string>> Ids = new()
    {
        ["main"] = ["invhRefSysId", "invhRefTxnCode", "invhCustCode", "invhCurrCode", "invhLocnCode", "invhDivnCode"],
        ["items"] = ["inviSoiSysId", "inviItemCode", "inviQty", "inviQtyLs", "inviInvrSysId"],
        ["refs"] = ["invrSysId", "invrRefSysId", "invrRefNo", "invrRefTxnCode"],
    };

    private static List<string> Targets(UiPullDef pull, string refsRole = "CHILD", Dictionary<string, HashSet<string>>? ids = null)
    {
        var errors = new List<string>();
        (string Role, string? Parent)? Source(string s) => s switch
        {
            "items" => ("LINE", "main"),
            "refs" => (refsRole, "main"),
            _ => null,
        };
        UiPullRules.CheckTargets(pull, "main", Source, ids ?? Ids, (_, id) => id == "inviQty" ? "qty" : "text", errors.Add);
        return errors;
    }

    [Fact]
    public void The_invoice_pull_from_several_orders_publishes()
    {
        var r = Parse(InvoicePull);

        Assert.Empty(r.Errors);
        Assert.Empty(r.Warnings);
        Assert.Empty(Targets(r.Pull!));
    }

    [Fact]
    public void References_make_the_pull_save_first_even_without_the_save_key()
    {
        var r = Parse(InvoicePull, j => j.Replace("\"save\":true,", ""));

        Assert.Empty(r.Errors);
        Assert.True(r.Pull!.Save);
    }

    [Fact]
    public void References_need_the_window()
    {
        var r = Parse(InvoicePull, j => j.Replace("\"window\":true,", ""));

        Assert.Contains(r.Errors, e => e.Contains("pull refs need \"window\": true"));
    }

    [Fact]
    public void A_cached_reference_list_is_refused()
    {
        var r = Parse(InvoicePull, j => j.Replace("\"lookup\":\"doc_so_for_invoice\"", "\"lookup\":\"cached_orders\"")
            .Replace("\"refTxn\":\"invhRefTxnCode\",", "").Replace(",\"curr\":\"invhCurrCode\",\"locn\":\"invhLocnCode\",\"divn\":\"invhDivnCode\"", ""));

        Assert.Contains(r.Errors, e => e.Contains("must not be cached"));
    }

    [Fact]
    public void A_missing_reference_list_is_refused()
    {
        var r = Parse(InvoicePull, j => j.Replace("doc_so_for_invoice", "no_such_list"));

        Assert.Contains(r.Errors, e => e.Contains("pull refs lookup 'no_such_list' does not exist"));
        Assert.Null(r.Pull!.Refs);
    }

    [Fact]
    public void Every_param_of_the_reference_list_must_be_fed_by_a_header_field()
    {
        var r = Parse(InvoicePull, j => j.Replace(",\"divn\":\"invhDivnCode\"", ""));

        Assert.Contains(r.Errors, e => e.Contains("param 'divn' is fed by no header field"));
    }

    [Fact]
    public void A_param_the_reference_list_does_not_have_is_refused()
    {
        var r = Parse(InvoicePull, j => j.Replace("\"divn\":\"invhDivnCode\"", "\"divn\":\"invhDivnCode\",\"zone\":\"invhLocnCode\""));

        Assert.Contains(r.Errors, e => e.Contains("has no param 'zone'"));
    }

    [Fact]
    public void A_reference_column_the_list_does_not_send_is_refused()
    {
        var r = Parse(InvoicePull, j => j.Replace("\"invrRefNo\":\"SOH_NO\"", "\"invrRefNo\":\"SOH_DT\""));

        Assert.Contains(r.Errors, e => e.Contains("pull refs column SOH_DT must be one of lookup 'doc_so_for_invoice' LKP_EXTRA_COLS"));
    }

    [Fact]
    public void The_reference_key_must_be_a_field_the_map_fills()
    {
        var r = Parse(InvoicePull, j => j.Replace("\"key\":\"invrRefSysId\"", "\"key\":\"invrSysId\""));

        Assert.Contains(r.Errors, e => e.Contains("pull refs key 'invrSysId' must be one of the reference fields"));
    }

    [Fact]
    public void References_must_be_kept_in_a_child_source()
    {
        var errors = Targets(Parse(InvoicePull).Pull!, refsRole: "LINE");

        Assert.Contains(errors, e => e.Contains("pull refs into 'refs', which is not a CHILD source of 'main'"));
    }

    [Fact]
    public void Reference_fields_params_and_the_link_must_exist()
    {
        var ids = new Dictionary<string, HashSet<string>>
        {
            ["main"] = ["invhRefSysId", "invhRefTxnCode", "invhCustCode", "invhCurrCode", "invhLocnCode"],   // no division
            ["items"] = ["inviSoiSysId", "inviItemCode", "inviQty", "inviQtyLs"],                            // no link field
            ["refs"] = ["invrSysId", "invrRefSysId", "invrRefTxnCode"],                                       // no ref no.
        };

        var errors = Targets(Parse(InvoicePull).Pull!, ids: ids);

        Assert.Contains(errors, e => e.Contains("pull refs maps 'invrRefNo', which is not a field of 'refs'"));
        Assert.Contains(errors, e => e.Contains("pull refs param 'divn' is fed by 'invhDivnCode', which is not a field of 'main'"));
        Assert.Contains(errors, e => e.Contains("pull refs link 'inviInvrSysId' must be a field of 'items'"));
    }

    [Fact]
    public void The_lookups_a_pull_reads_include_its_reference_list()
    {
        Assert.Equal(new[] { "doc_so_invoice_lines", "doc_so_for_invoice" }, UiPullRules.LookupIds(InvoicePull));
        Assert.Equal(new[] { "doc_so_invoice_lines" }, UiPullRules.LookupIds("""{"lookup":"doc_so_invoice_lines"}"""));
        Assert.Empty(UiPullRules.LookupIds("not json"));
        Assert.Empty(UiPullRules.LookupIds(null));
    }
}
