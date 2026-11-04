using System.Text.Json;
using System.Text.Json.Serialization;

namespace ERP.API.Metadata;

// The compiled, validated, server-side definition of one screen — what Publish stores in
// UI_PUBLISHED.PUB_JSON and what MetadataStore keeps in memory. It is self-contained (the
// lookups and menu links it uses are snapshotted in), so a published screen can never be
// broken by a later draft edit. It DOES carry table/column names: only UiResolver's client
// projection is ever sent to a browser.
//
// JSON-valued settings (rules, defaults, options) are JsonElement, not JsonNode: the store
// shares one instance across concurrent requests, and JsonElement is safe to read from
// many threads (JsonNode's lazy initialisation is not).

/// <summary>A label in the two UI languages.</summary>
public sealed record LocalText(string? En, string? Ar)
{
    public static LocalText? Of(string? en, string? ar) =>
        string.IsNullOrWhiteSpace(en) && string.IsNullOrWhiteSpace(ar) ? null : new(en, ar);
}

public sealed record UiScreenDef
{
    /// <summary>Format of this document, so a later engine can recognise old publishes.</summary>
    public int Schema { get; init; } = 1;
    public required string Id { get; init; }
    public required string Kind { get; init; }
    public required LocalText Title { get; init; }
    public LocalText? Subtitle { get; init; }
    public string? Icon { get; init; }
    public string? Component { get; init; }
    public string? Hook { get; init; }
    public required string DisplayField { get; init; }
    public int PageSize { get; init; }
    public required IReadOnlyList<UiSourceDef> Sources { get; init; }
    public required IReadOnlyList<UiSectionDef> Sections { get; init; }
    public required IReadOnlyList<UiFieldDef> Fields { get; init; }
    public required IReadOnlyList<UiActionDef> Actions { get; init; }
    public required IReadOnlyList<UiLookupDef> Lookups { get; init; }
    public required IReadOnlyList<UiOverrideDef> Overrides { get; init; }
    public required IReadOnlyList<UiMenuLink> Menus { get; init; }
    /// <summary>Configured behaviours (UI_SCREEN.SCR_BEHAVIOURS, validated) — server-only, see <see cref="UiBehaviours"/>.</summary>
    public IReadOnlyList<System.Text.Json.JsonElement> Behaviours { get; init; } = [];
}

/// <summary>Oracle data-dictionary facts about one column, captured at Publish.</summary>
public sealed record UiColumnInfo(string DataType, int? Length, int? Precision, int? Scale, bool Nullable, bool HasDefault)
{
    /// <summary>string | number | date | lob | other — what the client and engine care about.</summary>
    [JsonIgnore]
    public string Kind => DataType switch
    {
        "VARCHAR2" or "NVARCHAR2" or "CHAR" or "NCHAR" => "string",
        "NUMBER" or "FLOAT" or "BINARY_FLOAT" or "BINARY_DOUBLE" or "INTEGER" => "number",
        "DATE" => "date",
        _ when DataType.StartsWith("TIMESTAMP", StringComparison.Ordinal) => "date",
        "CLOB" or "NCLOB" or "BLOB" => "lob",
        _ => "other",
    };
}

/// <summary>One condition: the value comes from a constant, the user context, a lookup param, or the menu's params ({"txnCode":…}).</summary>
public sealed record UiFilterDef(string Column, string Op, string? Value, string? Ctx, string? Param, string? Menu = null);

public sealed record UiLinkDef(string Column, string ParentColumn);

/// <summary>A header field's line pull: the picked value is <see cref="Param"/> of <see cref="Lookup"/>, whose rows become
/// the rows of line source <see cref="Into"/> (line field id → lookup column).
/// With <see cref="Window"/>, picking the value only fills the header: the user opens a pull window (its
/// <see cref="Button"/>), ticks the reference's lines and edits their <see cref="Qty"/> — capped at what the
/// reference still has — and a pulled line whose <see cref="Match"/> value is already on the grid adds to
/// that row instead of repeating it (a Sales Invoice's "Item Pull" from its Sales Order).</summary>
public sealed record UiPullDef(string Into, string Lookup, string Param, IReadOnlyDictionary<string, string> Map,
    bool Window = false, string? Qty = null, string? Match = null, LocalText? Button = null, LocalText? Title = null);

public sealed record UiOrderDef(string Field, bool Desc);

public sealed record UiAuditCols(string? CreatedBy, string? CreatedAt, string? UpdatedBy, string? UpdatedAt);

public sealed record UiSourceDef
{
    public required string Id { get; init; }
    public required string Role { get; init; }
    public required string Table { get; init; }
    public required IReadOnlyList<string> KeyColumns { get; init; }
    public string? ParentSource { get; init; }
    public IReadOnlyList<UiLinkDef> Links { get; init; } = [];
    /// <summary>NONE | MAX+1 | SEQ:&lt;name&gt; | DOCNO</summary>
    public required string KeyGen { get; init; }
    public string? CompanyColumn { get; init; }
    public IReadOnlyList<UiFilterDef> Filter { get; init; } = [];
    public IReadOnlyList<UiOrderDef> OrderBy { get; init; } = [];
    public bool ReadOnly { get; init; }
    public required UiAuditCols Audit { get; init; }
    /// <summary>Every column this source touches (keys, fields, links, audit, filter), by name.</summary>
    public required IReadOnlyDictionary<string, UiColumnInfo> Columns { get; init; }
    /// <summary>Approximate row count (USER_TABLES.NUM_ROWS) — picks paging/search strategy.</summary>
    public long? RowEstimate { get; init; }
    /// <summary>JSON-Logic on the stored row: true = the row can no longer be changed or deleted.</summary>
    public JsonElement? LockRule { get; init; }
    public LocalText? LockMessage { get; init; }
    /// <summary>LINE sources: how many lines a save needs.</summary>
    public int? MinRows { get; init; }
}

public sealed record UiSectionDef
{
    public required string Id { get; init; }
    public required string Kind { get; init; }
    public string? Parent { get; init; }
    public LocalText? Title { get; init; }
    public int Seq { get; init; }
    public int Cols { get; init; }
    public string? Source { get; init; }
    public string? Component { get; init; }
    /// <summary>lucide-react icon name for the side-rail button of a CHILD grid.</summary>
    public string? Icon { get; init; }
    public bool OnCreate { get; init; }
    public bool Collapsed { get; init; }
    public JsonElement? VisibleRule { get; init; }
    public bool Hidden { get; init; }
}

public sealed record UiFieldDef
{
    public required string Id { get; init; }
    public required string Source { get; init; }
    public string? Column { get; init; }
    public required LocalText Label { get; init; }
    public required string Widget { get; init; }
    public string? Section { get; init; }
    public int Seq { get; init; }
    public int Span { get; init; }
    public bool Required { get; init; }
    /// <summary>N | Y | NEW_ONLY</summary>
    public required string ReadOnly { get; init; }
    public bool Hidden { get; init; }
    public bool Upper { get; init; }
    public int? MaxLength { get; init; }
    public decimal? Min { get; init; }
    public decimal? Max { get; init; }
    public string? Pattern { get; init; }
    public string? Format { get; init; }
    public LocalText? Placeholder { get; init; }
    public LocalText? Help { get; init; }
    public JsonElement? Default { get; init; }
    public string? MirrorFrom { get; init; }
    public string? Lookup { get; init; }
    public JsonElement? LookupDeps { get; init; }
    /// <summary>Picking an option copies these lookup columns into fields of the same row: target field id → column.</summary>
    public IReadOnlyDictionary<string, string>? LookupFill { get; init; }
    /// <summary>Picking a value loads a line grid from a reference (a return's invoice lines).</summary>
    public UiPullDef? Pull { get; init; }
    /// <summary>A value the database works out from the form (FLD_SERVER): credit limit, base-currency factor, open-period date.</summary>
    public UiServerDef? Server { get; init; }
    /// <summary>A line cell's breakdown, opened under the line (FLD_DETAIL): an invoice line's tax components.</summary>
    public UiDetailDef? Detail { get; init; }
    public JsonElement? Options { get; init; }
    public JsonElement? VisibleRule { get; init; }
    public JsonElement? ReadOnlyRule { get; init; }
    public JsonElement? RequiredRule { get; init; }
    public JsonElement? Calc { get; init; }
    /// <summary>Stored values for a toggle's on / off state (default Y / N).</summary>
    public IReadOnlyList<string>? FlagValues { get; init; }
    public bool InList { get; init; }
    public int? ListSeq { get; init; }
    public int? ListWidth { get; init; }
    public string? ListKind { get; init; }
    /// <summary>List-column header when it differs from the form label ("Code" vs "Company Code").</summary>
    public LocalText? ListLabel { get; init; }
    public bool Secondary { get; init; }
    public bool Searchable { get; init; }
    public string? Total { get; init; }
}

public sealed record UiActionDef
{
    public required string Id { get; init; }
    public LocalText? Label { get; init; }
    public string? Icon { get; init; }
    public required string Place { get; init; }
    public required string Type { get; init; }
    public required string Target { get; init; }
    public JsonElement? Params { get; init; }
    public LocalText? Confirm { get; init; }
    public JsonElement? EnableRule { get; init; }
    public required string Perm { get; init; }
    public int Seq { get; init; }
    public bool Hidden { get; init; }
}

public sealed record UiLookupDef
{
    public required string Id { get; init; }
    public required string Source { get; init; }
    public required string ValueColumn { get; init; }
    public required string LabelColumn { get; init; }
    public IReadOnlyList<string> ExtraColumns { get; init; } = [];
    public string? CompanyColumn { get; init; }
    public IReadOnlyList<UiFilterDef> Filter { get; init; } = [];
    public string? OrderColumn { get; init; }
    public required string Cache { get; init; }
    public int MinChars { get; init; }
    public int MaxRows { get; init; }
    /// <summary>Column with the option's Arabic text (LKP_LABEL_AR_COL), sent as labelAr.</summary>
    public string? LabelArColumn { get; init; }
    /// <summary>How the browser words an option: CODE_NAME | NAME | NAME_CODE | CODE (LKP_DISPLAY).</summary>
    public string Display { get; init; } = "CODE_NAME";
}

public sealed record UiOverrideDef(string TargetType, string? TargetId, string Scope, string ScopeValue, JsonElement Props);

public sealed record UiMenuLink(string MenuId, JsonElement? Params)
{
    /// <summary>The transaction code this menu runs the screen for, if any ({"txnCode":"CDI"}).</summary>
    [JsonIgnore]
    public string? TxnCode =>
        Params is { ValueKind: JsonValueKind.Object } p && p.TryGetProperty("txnCode", out var t) && t.ValueKind == JsonValueKind.String
            ? t.GetString()
            : null;
}

/// <summary>One argument of a server value: bound by name (procedures, named calls) or by position; Value is a default spec.</summary>
public sealed record UiServerArg(string? Name, JsonElement Value);

/// <summary>
/// FLD_SERVER — a field whose value the database works out from the form, checked at Publish:
///   {"call":"GET_LC_AMT","args":[{"field":"invhTxnCode"},{"field":"invhCurrCode"},{"const":1}]}           a function
///   {"call":"PROC_GLMINUSCUR_VAL","args":{"P_SUB_ACNT_CODE":{"field":"invhCustCode"},…},"out":"P_CREDIT_LIMIT"}  a procedure's OUT
///   {"from":"UI_V_OPEN_PERIOD","value":"DOC_DT","where":{"COMP_CODE":{"ctx":"compCode"}}}                    a view's first row
/// "when": "always" (recomputed when the fields it reads change; the default) or "new" (a new record's starting value).
/// Argument values are default specs ({"field":…}, {"ctx":…}, {"const":…}, {"menu":…}, {"today":true}, {"now":true}).
/// </summary>
public sealed record UiServerDef
{
    public string? Call { get; init; }
    public bool IsProcedure { get; init; }
    public IReadOnlyList<UiServerArg> Args { get; init; } = [];
    public string? Out { get; init; }
    /// <summary>number | string | date — how the OUT parameter is bound.</summary>
    public string? OutKind { get; init; }
    public string? From { get; init; }
    public string? Value { get; init; }
    public IReadOnlyList<UiServerArg> Where { get; init; } = [];
    public string When { get; init; } = "always";
    /// <summary>The fields it reads — the browser recomputes it when one of them changes.</summary>
    public IReadOnlyList<string> Deps { get; init; } = [];
}

/// <summary>One column of a line detail: the table column, its heading, how it is shown (text | code | number | money | percent), totalled or not.</summary>
public sealed record UiDetailCol(string Column, LocalText Label, string Kind, bool Total);

/// <summary>
/// FLD_DETAIL — a line cell's breakdown, opened under the line, checked at Publish:
///   {"from":"OT_INVOICE_TAX","where":{"INVX_INVH_SYS_ID":{"parent":"invhSysId"},"INVX_INVI_SYS_ID":{"field":"inviSysId"}},
///    "cols":[{"col":"INVX_TAX_CODE","label":"Tax","kind":"code"},…,{"col":"INVX_TAX_VAL","label":"Value","kind":"money","total":true}],
///    "order":"INVX_SYS_ID","empty":{"en":"No tax components yet."}}     rows of a table, for the STORED line and document
///   {"derive":{"base":"soiFcVal","part":"soiTaxVal"},"title":…}           worked out in the browser from the line itself
///                                                                           (rate = part ÷ base), as the old order page did
/// Where values are default specs read from the stored rows ({"field": line field}, {"parent": header field}, {"const"},
/// {"ctx"}, {"menu"}) — never from the browser, so a detail can only show rows of a line the user can open.
/// </summary>
public sealed record UiDetailDef
{
    public string? From { get; init; }
    public IReadOnlyList<UiServerArg> Where { get; init; } = [];
    public IReadOnlyList<UiDetailCol> Cols { get; init; } = [];
    public string? Order { get; init; }
    public LocalText? Title { get; init; }
    public LocalText? Empty { get; init; }
    /// <summary>A breakdown worked out from the line: its base field and the part of it shown as a rate.</summary>
    public string? DeriveBase { get; init; }
    public string? DerivePart { get; init; }
}
