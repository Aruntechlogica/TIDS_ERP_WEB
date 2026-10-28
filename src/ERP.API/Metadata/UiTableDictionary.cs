using System.Collections.Concurrent;
using ERP.Application.Common.Interfaces;

namespace ERP.API.Metadata;

/// <summary>
/// Screen Builder, Phase 6 — the Oracle data dictionary, cached for a short while.
///
/// Every designer action (open a screen, Validate, Publish, the New Screen wizard) checks the
/// screen's tables against USER_TAB_COLUMNS / USER_TABLES / USER_IND_COLUMNS. Those views are slow
/// (200 ms+ each on a database ~85 ms away) and the answers barely ever change: a table's columns
/// only move when somebody alters the table. Keeping them for <see cref="Ttl"/> takes the repeat
/// cost out of the designer without touching what users see — the runtime never comes here, it
/// serves screens compiled at Publish.
///
/// Cost of the staleness: a column added or dropped in the last minute may not be seen yet.
/// Publish would then still be checked against the older picture, and the engine reports the real
/// error on the next save; one minute later the designer sees the change by itself.
///
/// Registered as a singleton so every request shares the cache; each caller passes its own
/// <see cref="ISqlQuery"/> (which is per-request, over EF's connection and its transaction).
/// </summary>
public sealed class UiTableDictionary
{
    public static readonly TimeSpan Ttl = TimeSpan.FromMinutes(1);

    private readonly ConcurrentDictionary<string, Entry> _tables = new(StringComparer.Ordinal);

    private sealed record Entry(Dictionary<string, UiColumnInfo> Columns, long? Rows, HashSet<string> IndexLeads, DateTime At);

    /// <summary>Columns, row estimate and first-column indexes of each table — one query for whatever isn't cached.</summary>
    public async Task<Dictionary<string, TableFacts>> FactsAsync(ISqlQuery sql, IReadOnlyCollection<string> tables, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var missing = tables.Where(t => !_tables.TryGetValue(t, out var e) || now - e.At > Ttl).Distinct().ToList();
        if (missing.Count > 0)
        {
            var p = new { tables = missing };
            var columns = new Dictionary<string, Dictionary<string, UiColumnInfo>>(StringComparer.Ordinal);
            foreach (var c in await sql.QueryAsync<ColumnRow>(ColumnsSql, p, ct))
            {
                if (!columns.TryGetValue(c.TableName, out var cols)) columns[c.TableName] = cols = new(StringComparer.Ordinal);
                cols[c.ColumnName] = new UiColumnInfo(c.DataType, c.CharLength is > 0 ? c.CharLength : null,
                    c.DataPrecision, c.DataScale, c.Nullable == "Y", c.DefaultLength is > 0);
            }
            var stats = (await sql.QueryAsync<TableStatRow>(TableStatsSql, p, ct)).ToDictionary(t => t.TableName, t => t.NumRows, StringComparer.Ordinal);
            var leads = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
            foreach (var ix in await sql.QueryAsync<IndexLeadRow>(IndexLeadsSql, p, ct))
            {
                if (!leads.TryGetValue(ix.TableName, out var set)) leads[ix.TableName] = set = new(StringComparer.Ordinal);
                set.Add(ix.ColumnName);
            }
            // A table that doesn't exist is cached as empty too, so a typo isn't re-queried on every keystroke.
            foreach (var t in missing)
                _tables[t] = new Entry(columns.GetValueOrDefault(t) ?? new(StringComparer.Ordinal), stats.GetValueOrDefault(t),
                    leads.GetValueOrDefault(t) ?? new(StringComparer.Ordinal), now);
        }
        return tables.Distinct(StringComparer.Ordinal).ToDictionary(t => t, t =>
        {
            var e = _tables[t];
            return new TableFacts(e.Columns, e.Rows, e.IndexLeads);
        }, StringComparer.Ordinal);
    }

    /// <summary>Forget what is cached — after the designer has been told a table changed.</summary>
    public void Forget(string? table = null)
    {
        if (table is null) _tables.Clear();
        else _tables.TryRemove(table, out _);
    }

    public sealed record TableFacts(Dictionary<string, UiColumnInfo> Columns, long? Rows, HashSet<string> IndexLeads);

    private sealed class ColumnRow
    {
        public string TableName { get; set; } = "";
        public string ColumnName { get; set; } = "";
        public string DataType { get; set; } = "";
        public int? CharLength { get; set; }
        public int? DataPrecision { get; set; }
        public int? DataScale { get; set; }
        public string Nullable { get; set; } = "Y";
        public int? DefaultLength { get; set; }
    }

    private sealed class TableStatRow
    {
        public string TableName { get; set; } = "";
        public long? NumRows { get; set; }
    }

    private sealed class IndexLeadRow
    {
        public string TableName { get; set; } = "";
        public string ColumnName { get; set; } = "";
    }

    private const string ColumnsSql = """
        SELECT TABLE_NAME AS TableName, COLUMN_NAME AS ColumnName, DATA_TYPE AS DataType, CHAR_LENGTH AS CharLength,
               DATA_PRECISION AS DataPrecision, DATA_SCALE AS DataScale, NULLABLE AS Nullable, DEFAULT_LENGTH AS DefaultLength
          FROM USER_TAB_COLUMNS WHERE TABLE_NAME IN :tables
        """;

    private const string TableStatsSql = "SELECT TABLE_NAME AS TableName, NUM_ROWS AS NumRows FROM USER_TABLES WHERE TABLE_NAME IN :tables";

    private const string IndexLeadsSql = """
        SELECT TABLE_NAME AS TableName, COLUMN_NAME AS ColumnName
          FROM USER_IND_COLUMNS WHERE TABLE_NAME IN :tables AND COLUMN_POSITION = 1
        """;
}
