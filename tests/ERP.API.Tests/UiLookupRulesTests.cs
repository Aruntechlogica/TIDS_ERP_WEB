using System.Text.Json;
using ERP.API.Controllers;
using ERP.API.Metadata;

namespace ERP.API.Tests;

// The lookup rules behind dependent lists (Country → City → Area): what Publish refuses, how a
// cached list is keyed, what a save re-checks, and the SQL that check runs. No database needed.
public class UiLookupRulesTests
{
    private static readonly IReadOnlyDictionary<string, string> CityParams = new Dictionary<string, string> { ["citCouCode"] = "CIT_COU_CODE" };
    private static readonly IReadOnlyDictionary<string, string> AreaParams =
        new Dictionary<string, string> { ["areCouCode"] = "ARE_COU_CODE", ["areCitCode"] = "ARE_CIT_CODE" };

    private static IReadOnlyList<UiLookupRules.Dep> Deps(string json) => UiLookupRules.Deps(JsonDocument.Parse(json).RootElement);

    private static UiLookupDef City(string cache = "NONE", IReadOnlyList<UiFilterDef>? filter = null) => new()
    {
        Id = "city", Source = "OM_CITY", ValueColumn = "CIT_CODE", LabelColumn = "CIT_NAME", Cache = cache, MaxRows = 500,
        Filter = filter ?? [new UiFilterDef("CIT_COU_CODE", "=", null, null, "citCouCode")],
    };

    // ── Publish: dependencies ──

    [Fact]
    public void A_param_nothing_feeds_is_refused_because_the_list_would_always_be_empty()
    {
        var problems = UiLookupRules.DepProblems("custCitCode", [], CityParams, _ => true).ToList();
        Assert.Single(problems);
        Assert.Contains("citCouCode", problems[0]);
        Assert.Contains("always be empty", problems[0]);
    }

    [Fact]
    public void Area_fed_by_country_and_city_passes()
    {
        var deps = Deps("""[{"param":"areCouCode","field":"custCouCode"},{"param":"areCitCode","field":"custCitCode"}]""");
        Assert.Empty(UiLookupRules.DepProblems("custAreCode", deps, AreaParams, f => f is "custCouCode" or "custCitCode"));
    }

    [Fact]
    public void Unknown_params_missing_fields_self_and_duplicate_feeds_are_reported()
    {
        var deps = Deps("""[{"param":"nope","field":"custCouCode"},{"param":"citCouCode","field":"ghost"},{"param":"citCouCode","field":"custCitCode"}]""");
        var problems = UiLookupRules.DepProblems("custCitCode", deps, CityParams, f => f == "custCouCode").ToList();
        Assert.Contains(problems, p => p.Contains("no param 'nope'"));
        Assert.Contains(problems, p => p.Contains("'ghost' does not exist"));
        Assert.Contains(problems, p => p.Contains("fed twice"));
        Assert.Contains(problems, p => p.Contains("depend on itself"));
    }

    [Fact]
    public void Line_deps_may_come_from_the_header()
    {
        var deps = Deps("""[{"param":"citCouCode","field":"$parent.invhCouCode"}]""");
        Assert.Empty(UiLookupRules.DepProblems("lineCity", deps, CityParams, f => f == "$parent.invhCouCode"));
    }

    [Fact]
    public void Malformed_deps_entries_are_skipped_not_thrown()
    {
        Assert.Empty(Deps("""[{"param":1},{"field":"x"},"text"]"""));
        Assert.Empty(UiLookupRules.Deps(null));
    }

    [Fact]
    public void A_dependency_loop_is_found_and_a_plain_chain_is_not()
    {
        var chain = new Dictionary<string, IReadOnlyList<string>> { ["city"] = ["country"], ["area"] = ["city", "country"], ["country"] = [] };
        Assert.Empty(UiLookupRules.Cycles(chain));

        var loop = new Dictionary<string, IReadOnlyList<string>> { ["a"] = ["b"], ["b"] = ["c"], ["c"] = ["a"] };
        var cycles = UiLookupRules.Cycles(loop);
        Assert.Single(cycles);
        Assert.Equal(3, cycles[0].Count);
    }

    [Fact]
    public void Reserved_param_names_and_LIKE_on_a_param_are_refused()
    {
        var problems = UiLookupRules.FilterProblems([
            new UiFilterDef("A", "=", null, null, "q"),
            new UiFilterDef("B", "LIKE", null, null, "name"),
            new UiFilterDef("C", "LIKE", "X%", null, null),   // a constant LIKE is fine
        ]).ToList();
        Assert.Equal(2, problems.Count);
        Assert.Contains(problems, p => p.Contains("reserved"));
        Assert.Contains(problems, p => p.Contains("LIKE"));
    }

    [Fact]
    public void Type_and_length_mismatches_are_described()
    {
        var code5 = new UiColumnInfo("VARCHAR2", 5, null, null, false, false);
        var code10 = new UiColumnInfo("VARCHAR2", 10, null, null, false, false);
        var number = new UiColumnInfo("NUMBER", null, 10, 0, false, false);
        Assert.Null(UiLookupRules.Mismatch(code5, code10, "a", "b", checkLength: true));
        Assert.Contains("only 5", UiLookupRules.Mismatch(code10, code5, "a", "b", checkLength: true));
        Assert.Null(UiLookupRules.Mismatch(code10, code5, "a", "b", checkLength: false));
        Assert.Contains("NUMBER", UiLookupRules.Mismatch(number, code5, "a", "b", checkLength: false));
    }

    // ── Cache isolation ──

    [Fact]
    public void A_company_list_is_never_served_to_another_company()
    {
        var lkp = City("COMPANY");
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, "001", ["UAE"], 0), UiLookupRules.CacheKey(lkp, "002", ["UAE"], 0));
    }

    [Fact]
    public void A_static_list_is_shared_across_companies_but_not_across_parent_values()
    {
        var lkp = City("STATIC");
        Assert.Equal(UiLookupRules.CacheKey(lkp, "001", ["UAE"], 0), UiLookupRules.CacheKey(lkp, "002", ["UAE"], 0));
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, "001", ["UAE"], 0), UiLookupRules.CacheKey(lkp, "001", ["OMN"], 0));
    }

    [Fact]
    public void Per_user_filter_values_are_part_of_the_key()
    {
        var lkp = City("COMPANY", [new UiFilterDef("USER_ID", "=", null, "userId", null)]);
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, "001", ["ALICE"], 0), UiLookupRules.CacheKey(lkp, "001", ["BOB"], 0));
    }

    [Fact]
    public void Value_lists_that_join_alike_still_get_different_keys()
    {
        var lkp = City("STATIC");
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, null, ["ab", ""], 0), UiLookupRules.CacheKey(lkp, null, ["a", "b"], 0));
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, null, [null], 0), UiLookupRules.CacheKey(lkp, null, [""], 0));
    }

    [Fact]
    public void A_write_to_the_source_table_or_a_republish_moves_the_key()
    {
        var lkp = City("STATIC");
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, null, ["UAE"], 0), UiLookupRules.CacheKey(lkp, null, ["UAE"], 1));
        // A republished screen deserialises its own copy of the definition: a new list.
        Assert.NotEqual(UiLookupRules.CacheKey(lkp, null, ["UAE"], 0), UiLookupRules.CacheKey(City("STATIC"), null, ["UAE"], 0));
    }

    [Fact]
    public void Generations_count_per_table()
    {
        var before = UiDataGenerations.Of("T_TEST_GEN");
        UiDataGenerations.Bump("T_TEST_GEN");
        Assert.Equal(before + 1, UiDataGenerations.Of("T_TEST_GEN"));
        Assert.Equal(0, UiDataGenerations.Of("T_TEST_OTHER"));
    }

    // ── Save: changed values only ──

    [Fact]
    public void Create_and_unknown_stored_rows_always_check()
    {
        var values = new Dictionary<string, object?> { ["custCitCode"] = "DXB" };
        Assert.True(UiLookupRules.NeedsCheck(isNew: true, "custCitCode", ["custCouCode"], values, null));
        Assert.True(UiLookupRules.NeedsCheck(isNew: false, "custCitCode", ["custCouCode"], values, null));
    }

    [Fact]
    public void An_unchanged_value_with_unchanged_parents_is_not_rechecked()
    {
        var stored = new Dictionary<string, object?> { ["custCouCode"] = "UAE", ["custCitCode"] = "DXB" };
        var sent = new Dictionary<string, object?> { ["custCouCode"] = "UAE", ["custCitCode"] = "DXB", ["custName"] = "Renamed" };
        Assert.False(UiLookupRules.NeedsCheck(false, "custCitCode", ["custCouCode"], sent, stored));
    }

    [Fact]
    public void A_parent_change_rechecks_the_child_even_if_the_child_did_not_change()
    {
        var stored = new Dictionary<string, object?> { ["custCouCode"] = "UAE", ["custCitCode"] = "DXB" };
        var sent = new Dictionary<string, object?> { ["custCouCode"] = "OMN", ["custCitCode"] = "DXB" };
        Assert.True(UiLookupRules.NeedsCheck(false, "custCitCode", ["custCouCode"], sent, stored));
    }

    [Fact]
    public void Numbers_compare_by_value_text()
    {
        Assert.True(UiLookupRules.Same(5m, "5"));
        Assert.True(UiLookupRules.Same("DXB  ", "DXB"));
        Assert.False(UiLookupRules.Same("DXB", "ABD"));
    }

    // ── The probe SQL ──

    [Fact]
    public void Probe_sql_binds_every_value_and_names_only_checked_identifiers()
    {
        var probes = new List<UiLookupRules.ProbeSpec>
        {
            new("OM_CITY", "CIT_CODE", "MUS'; DROP TABLE X--", [new("CIT_COU_CODE", "=", "OMN"), new("CIT_FRZ_FLAG", "IS NULL", null)], null, null),
            new("OM_AREA", "ARE_CODE", "WKT", [new("ARE_CIT_CODE", "=", "DH")],
                [new("CUST_CODE", "=", "ACM"), new("CUST_ARE_CODE", "=", "WKT")], "OM_CUSTOMER"),
        };
        var (sql, binds) = UiLookupRules.ProbeSql(probes);

        Assert.DoesNotContain("DROP", sql);
        Assert.DoesNotContain("OMN", sql);
        Assert.Contains(binds, b => (string?)b.Value == "MUS'; DROP TABLE X--");
        Assert.Contains("CIT_FRZ_FLAG IS NULL", sql);
        Assert.Contains("SELECT 0 AS UI_N", sql);
        Assert.Contains("SELECT 1 AS UI_N", sql);
        Assert.Contains("EXISTS (SELECT 1 FROM OM_CUSTOMER", sql);   // the stored row may vouch for an unchanged value
        Assert.Equal(binds.Count, binds.Select(b => b.Key).Distinct().Count());
    }

    [Fact]
    public void A_stored_only_probe_never_asks_the_list()
    {
        var (sql, _) = UiLookupRules.ProbeSql([new("OM_CUSTOMER", "CUST_TYPE", "Z", [], [new("CUST_CODE", "=", "ACM")], "OM_CUSTOMER", ListOnly: false)]);
        Assert.DoesNotContain("CUST_TYPE =", sql.Split("OR")[0].Replace("FROM OM_CUSTOMER WHERE 1 = 1", ""));
        Assert.Single(System.Text.RegularExpressions.Regex.Matches(sql, "EXISTS"));
    }

    [Fact]
    public void Probe_sql_refuses_bad_identifiers_and_operators()
    {
        Assert.Throws<InvalidOperationException>(() => UiLookupRules.ProbeSql([new("OM_CITY; --", "CIT_CODE", "X", [], null, null)]));
        Assert.Throws<InvalidOperationException>(() => UiLookupRules.ProbeSql([new("OM_CITY", "CIT_CODE", "X", [new("A", "OR 1=1", "x")], null, null)]));
    }

    // ── Wiring dependent lists from column names ──

    [Fact]
    public void The_delivery_area_is_wired_to_the_delivery_city_and_country()
    {
        var siblings = new List<(string, string)>
        {
            ("custCouCode", "CUST_COU_CODE"), ("custCitCode", "CUST_CIT_CODE"),
            ("custDelCouCode", "CUST_DEL_COU_CODE"), ("custDelCitCode", "CUST_DEL_CIT_CODE"),
        };
        var deps = UiDesignerController.SuggestDeps("CUST_DEL_ARE_CODE", AreaParams, siblings)!;
        Assert.Contains(deps, d => d.Param == "areCitCode" && d.Field == "custDelCitCode");
        Assert.Contains(deps, d => d.Param == "areCouCode" && d.Field == "custDelCouCode");

        var invoice = UiDesignerController.SuggestDeps("CUST_ARE_CODE", AreaParams, siblings)!;
        Assert.Contains(invoice, d => d.Param == "areCitCode" && d.Field == "custCitCode");
    }

    [Fact]
    public void Nothing_to_wire_gives_null()
    {
        Assert.Null(UiDesignerController.SuggestDeps("SUPP_CIT_CODE", CityParams, [("suppName", "SUPP_NAME")]));
    }
}
