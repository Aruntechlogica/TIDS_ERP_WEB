namespace ERP.API.Metadata;

/// <summary>
/// An item picker (widget <c>item</c>) that lists its items from a UI_LOOKUP instead of the fixed
/// GET /api/invoices/items query. The lookup's value column is the item code and its label the item
/// name; the picker's other columns come from the lookup's extra columns, found by name:
/// <c>UOM_CODE</c> (fills the row's UOM), <c>BAR_CODE</c> and <c>STOCK</c> — or any column ending in
/// <c>_UOM_CODE</c> / <c>_BAR_CODE</c> / <c>_STOCK</c>. Which items show (not frozen, not category 1,
/// stock &gt; 0 at the row's location…) is the lookup's filter, edited in the Screen Designer like any
/// other list's conditions. Pure: no database, no request state.
/// </summary>
public static class UiItemList
{
    /// <summary>Picker column → index into an option's extras (only the columns the list has).</summary>
    public static IReadOnlyDictionary<string, int> Columns(IReadOnlyList<string> extras)
    {
        var map = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var (key, name) in Names)
            if (Find(extras, name) is { } i) map[key] = i;
        return map;
    }

    private static readonly (string Key, string Column)[] Names = [("uom", "UOM_CODE"), ("barCode", "BAR_CODE"), ("stock", "STOCK")];

    private static int? Find(IReadOnlyList<string> extras, string name)
    {
        for (var i = 0; i < extras.Count; i++) if (extras[i] == name) return i;
        for (var i = 0; i < extras.Count; i++) if (extras[i].EndsWith("_" + name, StringComparison.Ordinal)) return i;
        return null;
    }

    /// <summary>What is wrong (errors) or worth knowing (warnings) about a lookup used by an item picker.</summary>
    public static (IReadOnlyList<string> Errors, IReadOnlyList<string> Warnings) Problems(UiLookupDef lookup)
    {
        var errors = new List<string>();
        var warnings = new List<string>();
        // A cached list is loaded whole and kept for minutes: the picker searches as you type and shows live stock.
        if (lookup.Cache != "NONE")
            errors.Add($"an item list must be searched as you type — set list '{lookup.Id}' to cache NONE (stock changes with every document)");
        var cols = Columns(lookup.ExtraColumns);
        if (!cols.ContainsKey("stock")) warnings.Add($"list '{lookup.Id}' has no STOCK extra column — the picker's Stock column stays empty");
        if (!cols.ContainsKey("uom")) warnings.Add($"list '{lookup.Id}' has no UOM_CODE extra column — picking an item won't fill the UOM");
        if (!cols.ContainsKey("barCode")) warnings.Add($"list '{lookup.Id}' has no BAR_CODE extra column — the picker's Barcode column stays empty");
        if (lookup.MinChars > 0)
            warnings.Add($"list '{lookup.Id}' waits for {lookup.MinChars} typed characters — the picker opens empty until then");
        return (errors, warnings);
    }
}
