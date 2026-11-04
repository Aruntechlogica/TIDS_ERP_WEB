using System.Globalization;

namespace ERP.API.Metadata;

/// <summary>
/// One part of a row id ("001~D01" for a composite key) — how a key value is written into the id and read
/// back into the type its column binds as. A date is written as yyyy-MM-dd (with THH:mm:ss when it has a
/// time) and read back as a date, so a key that holds one — a supplier item's effective-from date — binds to
/// its DATE column whatever the session's NLS date format is. Text keeps its CHAR padding, so it binds back to
/// exactly the stored row; numbers are invariant-culture decimals.
/// </summary>
public static class UiRowKeys
{
    private static readonly string[] DateFormats = ["yyyy-MM-dd", "yyyy-MM-ddTHH:mm:ss"];

    /// <summary>A key value as written into a row id.</summary>
    public static string Part(object? value) => value switch
    {
        null or DBNull => "",
        DateTime d => d.TimeOfDay == TimeSpan.Zero
            ? d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
            : d.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
        _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? "",
    };

    /// <summary>A row-id part as the value its column binds — <paramref name="kind"/> is <see cref="UiColumnInfo.Kind"/>.</summary>
    public static bool TryParse(string part, string kind, out object? value)
    {
        value = null;
        switch (kind)
        {
            case "number":
                if (!decimal.TryParse(part, NumberStyles.Number, CultureInfo.InvariantCulture, out var d)) return false;
                value = d;
                return true;
            case "date":
                if (!DateTime.TryParseExact(part, DateFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt)) return false;
                value = dt;
                return true;
            default:
                value = part;
                return true;
        }
    }
}
