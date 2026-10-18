namespace ERP.API.Metadata;

/// <summary>
/// Allowlists the compiler checks metadata against. Metadata can only ever NAME things
/// that exist in code — it can't introduce new code — so a typo fails Publish instead of
/// breaking a live screen.
/// </summary>
public static class UiRegistry
{
    /// <summary>Must match CK_UI_FIELD_WIDGET and the frontend widget registry.</summary>
    public static readonly IReadOnlySet<string> Widgets = new HashSet<string>(StringComparer.Ordinal)
    {
        "text", "number", "money", "qty", "date", "datetime", "toggle",
        "select", "lookup", "textarea", "color", "item", "uom", "display",
    };

    /// <summary>
    /// React components a screen (SCR_COMPONENT) or section (SEC_COMPONENT) may name. Keep in
    /// step with the frontend component registry: these are the existing hand-written panels
    /// under components/masters/ and the hand-written document screens.
    /// </summary>
    public static readonly IReadOnlySet<string> Components = new HashSet<string>(StringComparer.Ordinal)
    {
        "CompanyRevenue", "CustomerCompanies", "DivisionDepartments", "ItemChildren",
        "ItemGroupChildren", "ItemTypeChildren", "SalesmanScope", "SupplierChildren",
        "SalesInvoice", "SalesOrder", "SalesReturn", "MaterialReceipt",
    };

    /// <summary>
    /// Server hooks (SCR_HOOK, HOOK actions). Empty until Phase 1 registers the first
    /// IScreenHook implementations; until then naming a hook fails Publish.
    /// </summary>
    public static readonly IReadOnlySet<string> Hooks = new HashSet<string>(StringComparer.Ordinal);

    public static readonly IReadOnlySet<string> BuiltinActions = new HashSet<string>(StringComparer.Ordinal)
    {
        "new", "save", "delete", "print", "export", "refresh",
    };

    /// <summary>Request-context values metadata may refer to ({"ctx":"compCode"}, {"var":"$ctx.compCode"}).</summary>
    public static readonly IReadOnlySet<string> ContextVars = new HashSet<string>(StringComparer.Ordinal)
    {
        "compCode", "userId", "groupId", "clientId",
    };

    public static readonly IReadOnlySet<string> FilterOps = new HashSet<string>(StringComparer.Ordinal)
    {
        "=", "<>", "<", "<=", ">", ">=", "LIKE", "IS NULL", "IS NOT NULL",
    };

    /// <summary>What a UI_OVERRIDE may change, per target type, and the JSON kind each takes.</summary>
    public static readonly IReadOnlyDictionary<string, IReadOnlyDictionary<string, string>> OverrideProps =
        new Dictionary<string, IReadOnlyDictionary<string, string>>(StringComparer.Ordinal)
        {
            ["SCREEN"] = new Dictionary<string, string> { ["title"] = "text", ["subtitle"] = "text" },
            ["SECTION"] = new Dictionary<string, string>
            {
                ["title"] = "text", ["hidden"] = "bool", ["seq"] = "number", ["cols"] = "number", ["collapsed"] = "bool",
            },
            ["FIELD"] = new Dictionary<string, string>
            {
                ["label"] = "text", ["placeholder"] = "text", ["help"] = "text", ["hidden"] = "bool",
                ["readonly"] = "readonly", ["required"] = "bool", ["default"] = "any", ["seq"] = "number",
                ["section"] = "string", ["span"] = "number", ["maxLength"] = "number", ["inList"] = "bool",
            },
            ["ACTION"] = new Dictionary<string, string> { ["label"] = "text", ["hidden"] = "bool", ["confirm"] = "text" },
        };

    /// <summary>Override precedence, least to most specific: MENU / TXN &lt; COMPANY &lt; GROUP (higher wins).</summary>
    public static int ScopeRank(string scope) => scope switch
    {
        "MENU" => 0,
        "TXN" => 1,
        "COMPANY" => 2,
        "GROUP" => 3,
        _ => -1,
    };
}
