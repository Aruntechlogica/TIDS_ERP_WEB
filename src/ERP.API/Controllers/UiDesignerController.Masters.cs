using System.Text.Json;
using System.Text.RegularExpressions;
using ERP.API.Metadata;
using Microsoft.AspNetCore.Mvc;

namespace ERP.API.Controllers;

/// <summary>
/// Masters from tables, many at a time: the Screen Designer's "Masters from tables" dialog calls this once
/// per table, so an admin can bring every remaining master menu onto metadata in one sitting.
///
/// It is the New screen wizard's Master path without the clicks: lookups for the table's foreign keys
/// first (so the plan turns those columns into dropdowns), then the built-in "master" template's plan
/// and create — the same draft rows the wizard writes — then the menu links, then (optionally) Publish,
/// which compiles the draft against the data dictionary like any other publish.
///
/// Safe to run again: a screen id that already exists is left as it is (only its missing menu links
/// are added), and a menu that already opens another screen is never taken over.
/// </summary>
public sealed partial class UiDesignerController
{
    public sealed record MasterFromTableRequest(string Table, string? ScreenId, string? Title, List<string>? Menus, bool Publish, string? Note);

    [GeneratedRegex("^[A-Z][A-Z0-9_$#]{0,127}$")]
    private static partial Regex TableNameRx();

    [GeneratedRegex("^[A-Za-z0-9_-]{1,10}$")]
    private static partial Regex MenuIdRx();

    /// <summary>
    /// One master screen from one table. Always 200 with a <c>status</c> for the dialog to show:
    /// published | created (a draft — publish was off, or the compiler had errors) | exists | failed.
    /// </summary>
    [HttpPost("masters/from-table")]
    public async Task<IActionResult> MasterFromTable([FromBody] MasterFromTableRequest req, [FromServices] UiPublisher publisher, CancellationToken ct)
    {
        var table = (req.Table ?? "").Trim().ToUpperInvariant();
        if (!TableNameRx().IsMatch(table)) return BadRequest(new { message = $"'{req.Table}' is not a table name." });
        var menus = (req.Menus ?? []).Select(m => m.Trim()).Where(m => m.Length > 0).Distinct(StringComparer.Ordinal).ToList();
        if (menus.FirstOrDefault(m => !MenuIdRx().IsMatch(m)) is { } badMenu) return BadRequest(new { message = $"'{badMenu}' is not a menu id." });
        var asked = (req.ScreenId ?? "").Trim();
        if (asked.Length > 0 && (!ScreenIdRx().IsMatch(asked) || asked.Length > 40))
            return BadRequest(new { message = "Screen id: lower-case letters, digits and _ (e.g. price_list)." });

        var uid = Uid();
        object Result(string status, string? scr, string message, IReadOnlyList<string>? errors = null, IReadOnlyList<string>? warnings = null,
            int? version = null, List<string>? linked = null, List<string>? skipped = null, int lookups = 0) =>
            new { status, table, screenId = scr, message, errors, warnings, version, menusLinked = linked, menusSkipped = skipped, lookupsCreated = lookups };

        // An existing screen is never rebuilt: only the menu links it lacks are added.
        if (asked.Length > 0 && await ScreenExistsAsync(asked, ct))
        {
            var (l, s) = await LinkMenusAsync(asked, menus, uid, ct);
            return Ok(Result("exists", asked, $"Screen '{asked}' already exists — left as it is.", linked: l, skipped: s));
        }

        var meta = await TableMetaAsync(table, ct);
        if (meta is null) return Ok(Result("failed", null, $"There is no table or view {table} in this schema."));

        // Lookups for single-column foreign keys, so the template plan offers those columns as dropdowns.
        var before = await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_LOOKUP", ct: ct);
        foreach (var fk in meta.Fks.GroupBy(f => f.ConstraintName).Where(g => g.Count() == 1).Select(g => g.First()))
            await EnsureLookupAsync(fk, uid, ct);
        var lookupsMade = (int)(await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_LOOKUP", ct: ct) - before);

        var tables = new Dictionary<string, string> { ["main"] = table };
        var plan = await BuildPlanAsync(new TemplateRequest("master", tables, null, null, null, null, null, null, null, null, null), ct);
        if (plan.Fatal is not null) return Ok(Result("failed", null, plan.Fatal, lookups: lookupsMade));
        if (plan.Errors.Count > 0) return Ok(Result("failed", null, plan.Errors[0], plan.Errors, plan.Warnings, lookups: lookupsMade));

        var scr = asked.Length > 0 ? asked : plan.SuggestedId ?? "";
        if (!ScreenIdRx().IsMatch(scr) || scr.Length > 40)
            return Ok(Result("failed", null, $"No usable screen id could be made from {table}: give one.", lookups: lookupsMade));
        if (await ScreenExistsAsync(scr, ct))
        {
            var (l, s) = await LinkMenusAsync(scr, menus, uid, ct);
            return Ok(Result("exists", scr, $"Screen '{scr}' already exists — left as it is.", linked: l, skipped: s, lookups: lookupsMade));
        }

        // The wizard's own create (menus are linked below, without taking a menu from another screen).
        var title = string.IsNullOrWhiteSpace(req.Title) ? null : req.Title.Trim();
        var created = await TemplateCreate(new TemplateRequest("master", tables, null, null, null, null, null, scr, title, null, null), ct);
        if (created is not OkObjectResult)
            return Ok(Result("failed", scr, MessageOf(created) ?? $"Screen '{scr}' could not be created.", lookups: lookupsMade));

        var (linked, skipped) = await LinkMenusAsync(scr, menus, uid, ct);
        if (!req.Publish)
            return Ok(Result("created", scr, "Created as a draft — review it, then publish.", warnings: plan.Warnings, linked: linked, skipped: skipped, lookups: lookupsMade));

        var pub = await publisher.PublishAsync(scr, string.IsNullOrWhiteSpace(req.Note) ? $"Master from {table}" : req.Note.Trim(), uid, ct);
        return pub.Status == "invalid"
            ? Ok(Result("created", scr, "Created as a draft, but it can't be published yet — open it to fix what Validate lists.",
                pub.Errors, pub.Warnings, linked: linked, skipped: skipped, lookups: lookupsMade))
            : Ok(Result("published", scr, $"Live as v{pub.Version}.", warnings: pub.Warnings, version: pub.Version, linked: linked, skipped: skipped, lookups: lookupsMade));
    }

    private async Task<bool> ScreenExistsAsync(string scr, CancellationToken ct) =>
        await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM UI_SCREEN WHERE SCR_ID = :scr", new { scr }, ct) > 0;

    /// <summary>Links each menu to the screen — unless it already opens a screen (that one, or another: left as it is).</summary>
    private async Task<(List<string> Linked, List<string> Skipped)> LinkMenusAsync(string scr, List<string> menus, string uid, CancellationToken ct)
    {
        var linked = new List<string>();
        var skipped = new List<string>();
        foreach (var menu in menus)
        {
            var opens = await _sql.ExecuteScalarAsync<string>("SELECT MS_SCR_ID FROM UI_MENU_SCREEN WHERE MS_MENU_ID = :menu", new { menu }, ct);
            if (opens == scr) continue;
            if (opens is not null) { skipped.Add($"{menu} already opens '{opens}'"); continue; }
            if (await _sql.ExecuteScalarAsync<decimal>("SELECT COUNT(*) FROM ADM_MENU WHERE MENU_ID = :menu", new { menu }, ct) == 0)
            {
                skipped.Add($"{menu} is not in the menu master");
                continue;
            }
            await _sql.ExecuteAsync("INSERT INTO UI_MENU_SCREEN (MS_MENU_ID, MS_SCR_ID, MS_ACTIVE, MS_CR_UID) VALUES (:menu, :scr, 'Y', :p_uid)",
                new { menu, scr, p_uid = uid }, ct);
            linked.Add(menu);
        }
        return (linked, skipped);
    }

    /// <summary>The "message" of a refused create ({message = …} from TemplateCreate).</summary>
    private static string? MessageOf(IActionResult result) =>
        result is ObjectResult { Value: { } v } && JsonSerializer.SerializeToElement(v) is { ValueKind: JsonValueKind.Object } e
            && e.TryGetProperty("message", out var m) && m.ValueKind == JsonValueKind.String ? m.GetString() : null;
}
