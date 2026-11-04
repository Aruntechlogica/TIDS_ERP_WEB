using System.Text.Json;
using System.Text.Json.Nodes;
using ERP.Application.Common.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace ERP.API.Metadata;

/// <summary>
/// Menus that let the user pick the document type, as the old pages did:
///   {"txnCodes":["VSI","V01","V02","V03"]}   Van Sale Invoice — one of these codes
///   {"txnType":"INV"}                        Sales Invoice [ALL] — any code of that type (OM_TXN)
/// A menu with {"txnCode":"ISV"} fixes the code and offers no choice.
///
/// The browser sends the picked code (?txn=…); it is used only when the menu offers it — checked here,
/// on the server, for every request — and then stands in for the menu's txnCode: list filter, defaults,
/// numbering and TXN variants all see it. Codes and names come from UI_V_TXN_OF_TYPE (frozen codes left
/// out), kept for five minutes.
/// </summary>
public static class UiMenuTxn
{
    public sealed class Choice
    {
        public string Code { get; set; } = "";
        public string? Name { get; set; }
    }

    /// <summary>The codes a menu offers, or null when it offers no choice (it fixes one, or has no txn params).</summary>
    public static async Task<IReadOnlyList<Choice>?> ChoicesAsync(UiMenuLink? link, ISqlQuery sql, IMemoryCache cache, CancellationToken ct)
    {
        if (link?.Params is not { ValueKind: JsonValueKind.Object } p || link.TxnCode is not null) return null;
        var codes = p.TryGetProperty("txnCodes", out var c) && c.ValueKind == JsonValueKind.Array
            ? c.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!.Trim().ToUpperInvariant())
                .Where(x => x.Length > 0).Distinct().ToList()
            : null;
        var type = p.TryGetProperty("txnType", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString()!.Trim().ToUpperInvariant() : null;
        if (codes is not { Count: > 0 } && string.IsNullOrEmpty(type)) return null;

        var key = ("ui-menu-txn", type ?? "", string.Join(",", codes ?? []));
        return await cache.GetOrCreateAsync(key, async e =>
        {
            e.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5);
            if (codes is { Count: > 0 })
            {
                // Bind names are generated here; the codes are bound values.
                var binds = codes.Select((code, i) => (Name: $"c{i}", Code: code)).ToList();
                var rows = await sql.QueryAsync<Choice>(
                    $"SELECT TXN_CODE AS Code, TXN_NAME AS Name FROM UI_V_TXN_OF_TYPE WHERE TXN_CODE IN ({string.Join(", ", binds.Select(b => ":" + b.Name))})",
                    new Dapper.DynamicParameters(binds.ToDictionary(b => b.Name, b => (object)b.Code)), ct);
                var byCode = rows.GroupBy(r => r.Code).ToDictionary(g => g.Key, g => g.First());
                return (IReadOnlyList<Choice>)codes.Where(byCode.ContainsKey).Select(x => byCode[x]).ToList();   // in the menu's order
            }
            return (await sql.QueryAsync<Choice>(
                "SELECT TXN_CODE AS Code, TXN_NAME AS Name FROM UI_V_TXN_OF_TYPE WHERE TXN_TYPE = :t ORDER BY TXN_CODE", new { t = type }, ct)).ToList();
        });
    }

    /// <summary>
    /// The link a request runs under: the menu's own, or — when the menu offers a choice and the request
    /// picked one of its codes — the same link with that code as its txnCode. An error message when the
    /// picked code isn't offered; null error and the link unchanged when nothing was picked.
    /// </summary>
    public static async Task<(UiMenuLink? Link, string? Error)> ApplyAsync(UiMenuLink? link, string? picked, ISqlQuery sql, IMemoryCache cache, CancellationToken ct)
    {
        picked = picked?.Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(picked) || link is null || link.TxnCode is not null) return (link, null);
        var choices = await ChoicesAsync(link, sql, cache, ct);
        if (choices is null || !choices.Any(x => x.Code == picked))
            return (link, $"Menu '{link.MenuId}' does not offer document type '{picked}'.");
        var o = (link.Params is { } p ? JsonNode.Parse(p.GetRawText()) as JsonObject : null) ?? [];
        o["txnCode"] = picked;
        return (link with { Params = JsonDocument.Parse(o.ToJsonString()).RootElement.Clone() }, null);
    }
}
