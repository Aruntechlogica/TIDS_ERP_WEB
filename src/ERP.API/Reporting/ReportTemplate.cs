using System.Collections.Concurrent;
using System.Xml.Linq;

namespace ERP.API.Reporting;

/// <summary>
/// FastReport templates (.frx) designed against the database carry their own data connection — RptInvoice.frx
/// embeds an <c>OracleDataConnection</c> (with an encrypted connection string) around its "Invoice" and
/// "Currency" tables. This build of FastReport has no Oracle connector, so loading such a template fails, and
/// the API supplies the data itself anyway (Report.RegisterData with its own queries).
///
/// <see cref="WithoutEmbeddedConnections"/> removes every <c>*DataConnection</c> and points the bands that used
/// one of its tables (DataSource="Table") at the table's alias ("Invoice") — the name RegisterData gives the
/// API's data, and the name every text expression already uses ([Invoice.INVH_NO]).
/// </summary>
public static class ReportTemplate
{
    public static string WithoutEmbeddedConnections(string frxXml)
    {
        var doc = XDocument.Parse(frxXml);
        var connections = doc.Descendants().Where(e => e.Name.LocalName.EndsWith("DataConnection", StringComparison.Ordinal)).ToList();
        if (connections.Count == 0) return frxXml;

        var aliasOf = connections
            .SelectMany(c => c.Descendants().Where(d => d.Name.LocalName == "TableDataSource"))
            .Select(t => (Name: t.Attribute("Name")?.Value, Alias: t.Attribute("Alias")?.Value))
            .Where(t => !string.IsNullOrEmpty(t.Name) && !string.IsNullOrEmpty(t.Alias))
            .GroupBy(t => t.Name!, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.First().Alias!, StringComparer.Ordinal);
        foreach (var c in connections) c.Remove();
        foreach (var a in doc.Descendants().Attributes("DataSource").Where(a => aliasOf.ContainsKey(a.Value)).ToList())
            a.Value = aliasOf[a.Value];

        return (doc.Declaration is null ? "" : doc.Declaration + Environment.NewLine) + doc.ToString(SaveOptions.DisableFormatting);
    }

    private static readonly ConcurrentDictionary<string, (DateTime Stamp, string Path)> Clean = new(StringComparer.Ordinal);

    /// <summary>A cleaned copy of a template file, for <c>Report.Load(path)</c>; made again when the template changes.</summary>
    public static string CleanCopy(string frxPath)
    {
        var stamp = File.GetLastWriteTimeUtc(frxPath);
        if (Clean.TryGetValue(frxPath, out var hit) && hit.Stamp == stamp && File.Exists(hit.Path)) return hit.Path;
        var path = Path.Combine(Path.GetTempPath(), $"tids-{Path.GetFileNameWithoutExtension(frxPath)}-{stamp.Ticks}.frx");
        File.WriteAllText(path, WithoutEmbeddedConnections(File.ReadAllText(frxPath)));
        Clean[frxPath] = (stamp, path);
        return path;
    }
}
