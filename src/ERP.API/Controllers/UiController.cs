using System.Security.Claims;
using System.Text.Json;
using ERP.API.Metadata;
using ERP.Application.Common.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Net.Http.Headers;

namespace ERP.API.Controllers;

/// <summary>
/// Metadata-driven UI (docs/METADATA_UI_PLAN.md).
///
/// <c>GET screens/{id}</c> is the hot path: served from <see cref="MetadataStore"/> memory with
/// zero database calls, resolved for the caller's menu / company / group, ETag-validated so a
/// browser holding the current version gets a body-less 304. Everything under <c>admin/</c> is
/// SuperAdmin-only and is where drafts become live (preview → publish → history → rollback).
/// </summary>
[ApiController]
[Route("api/ui")]
public class UiController : ControllerBase
{
    private readonly MetadataStore _store;
    private readonly UiResolver _resolver;

    public UiController(MetadataStore store, UiResolver resolver)
    {
        _store = store;
        _resolver = resolver;
    }

    // ── Runtime ─────────────────────────────────────────────────────────────

    /// <param name="menu">The ADM_MENU id the user opened it from — selects menu/txn variants.</param>
    [HttpGet("screens/{scrId}")]
    public async Task<IActionResult> Screen(string scrId, [FromQuery] string? menu, [FromQuery] string? txn,
        [FromServices] ISqlQuery sql, [FromServices] Microsoft.Extensions.Caching.Memory.IMemoryCache cache, CancellationToken ct)
    {
        await _store.EnsureLoadedAsync(ct);
        if (!_store.TryGet(scrId, out var screen)) return NotFound($"Screen '{scrId}' is not published.");

        UiMenuLink? link = null;
        if (!string.IsNullOrEmpty(menu))
        {
            link = screen.Def.Menus.FirstOrDefault(m => m.MenuId == menu);
            if (link is null) return BadRequest($"Menu '{menu}' does not open screen '{scrId}'.");
            // A picked document type (Sales Invoice [ALL] → ISV) brings its TXN variants.
            var (txnLink, txnErr) = await UiMenuTxn.ApplyAsync(link, txn, sql, cache, ct);
            if (txnErr is not null) return BadRequest(txnErr);
            link = txnLink;
        }

        var resolved = _resolver.Resolve(screen, link, User.FindFirstValue("CompCode"), User.FindFirstValue("GroupId"));
        _store.CountServed();
        // no-cache = "revalidate every time": the browser keeps its copy and sends If-None-Match;
        // FileContentResult answers 304 itself when the ETag still matches.
        Response.Headers.CacheControl = "private, no-cache";
        return File(resolved.ClientJson, "application/json; charset=utf-8", lastModified: null,
            entityTag: EntityTagHeaderValue.Parse(resolved.ETag));
    }

    // ── Admin ───────────────────────────────────────────────────────────────

    /// <summary>What this API node is serving, and how many DB reads that has cost.</summary>
    [HttpGet("admin/status")]
    [Authorize(Policy = "SuperAdmin")]
    public IActionResult Status([FromServices] IConfiguration config) => Ok(new
    {
        loaded = _store.Loaded,
        metaVersion = _store.MetaVersion,
        screens = _store.Screens.OrderBy(s => s.Id).Select(s => new { s.Id, s.Version, hash = s.Hash[..12], s.ActivatedAt }),
        menus = _store.MenuCount,
        metadataDbReads = _store.DbReads,
        definitionsServed = _store.Served,
        lastPollUtc = _store.LastPollUtc,
        lastChangeUtc = _store.LastChangeUtc,
        lastError = _store.LastError,
        pollSeconds = config.GetValue("Metadata:PollSeconds", 15),
    });

    [HttpGet("admin/screens")]
    [Authorize(Policy = "SuperAdmin")]
    public async Task<IActionResult> Screens([FromServices] ISqlQuery sql, CancellationToken ct) =>
        Ok(await sql.QueryAsync<ScreenListRow>("""
            SELECT s.SCR_ID AS Id, s.SCR_KIND AS Kind, s.SCR_TITLE_EN AS Title, s.SCR_FRZ_FLAG AS FrozenYn,
                   p.PUB_VERSION AS ActiveVersion, NVL(p.PUB_UPD_DT, p.PUB_CR_DT) AS PublishedAt
              FROM UI_SCREEN s
              LEFT JOIN UI_PUBLISHED p ON p.PUB_SCR_ID = s.SCR_ID AND p.PUB_ACTIVE = 'Y'
             ORDER BY s.SCR_ID
            """, ct: ct));

    /// <summary>Compile the draft and show exactly what the browser would get — nothing is published.</summary>
    [HttpPost("admin/screens/{scrId}/preview")]
    [Authorize(Policy = "SuperAdmin")]
    public async Task<IActionResult> Preview(string scrId, [FromQuery] string? menu, [FromServices] UiCompiler compiler,
        [FromServices] IMemoryCache cache, CancellationToken ct)
    {
        var result = await compiler.CompileAsync(scrId, ct);
        if (!result.Ok) return UnprocessableEntity(new { status = "invalid", result.Errors, result.Warnings });
        // The designer's Preview runs its dropdown lists from this draft (UiDesignerController.DraftLookup).
        cache.Set(DraftKey(scrId, User), result.Definition!, TimeSpan.FromMinutes(10));

        var link = menu is null ? null : result.Definition!.Menus.FirstOrDefault(m => m.MenuId == menu);
        var resolved = UiResolver.Build(result.Definition!, version: 0, link, null, User.FindFirstValue("CompCode"), User.FindFirstValue("GroupId"));
        return Ok(new
        {
            status = "ok",
            result.Warnings,
            screen = JsonDocument.Parse(resolved.ClientJson).RootElement,
            clientBytes = resolved.ClientJson.Length,
            definition = result.Definition,
        });
    }

    /// <summary>Where the last compiled draft of a screen is kept for one admin.</summary>
    internal static (string, string, string?) DraftKey(string scrId, ClaimsPrincipal user) =>
        ("ui-draft", scrId, user.FindFirstValue(ClaimTypes.NameIdentifier));

    public sealed record PublishRequest(string? Note);

    [HttpPost("admin/screens/{scrId}/publish")]
    [Authorize(Policy = "SuperAdmin")]
    public async Task<IActionResult> Publish(string scrId, [FromBody] PublishRequest? body, [FromServices] UiPublisher publisher, CancellationToken ct)
    {
        var result = await publisher.PublishAsync(scrId, body?.Note, User.FindFirstValue(ClaimTypes.NameIdentifier), ct);
        return result.Status == "invalid" ? UnprocessableEntity(result) : Ok(result);
    }

    [HttpGet("admin/screens/{scrId}/history")]
    [Authorize(Policy = "SuperAdmin")]
    public async Task<IActionResult> History(string scrId, [FromServices] UiPublisher publisher, CancellationToken ct) =>
        Ok(await publisher.HistoryAsync(scrId, ct));

    [HttpPost("admin/screens/{scrId}/rollback/{version:int}")]
    [Authorize(Policy = "SuperAdmin")]
    public async Task<IActionResult> Rollback(string scrId, int version, [FromServices] UiPublisher publisher, CancellationToken ct)
    {
        var result = await publisher.RollbackAsync(scrId, version, User.FindFirstValue(ClaimTypes.NameIdentifier), ct);
        return result.Status switch
        {
            "notFound" => NotFound(result),
            "invalid" => UnprocessableEntity(result),
            _ => Ok(result),
        };
    }

    /// <summary>
    /// The hard-coded masters (MasterRegistry) with their real Oracle table/column names from the
    /// EF model — the backend half of the importer that turns them into UI_* rows
    /// (tools/ui-import). Field ids are the camelCase names /api/master already returns, so an
    /// imported screen keeps the exact payload its custom panels expect.
    /// </summary>
    [HttpGet("admin/export/masters")]
    [Authorize(Policy = "SuperAdmin")]
    public IActionResult ExportMasters([FromServices] ERP.Persistence.ERPDbContext db)
    {
        static string Camel(string s) => string.IsNullOrEmpty(s) ? s : char.ToLowerInvariant(s[0]) + s[1..];
        return Ok(ERP.API.Masters.MasterRegistry.Defs.OrderBy(kv => kv.Key).Select(kv =>
        {
            var def = kv.Value;
            var et = db.Model.FindEntityType(def.EntityType)!;
            var table = et.GetTableName()!;
            var store = Microsoft.EntityFrameworkCore.Metadata.StoreObjectIdentifier.Table(table, et.GetSchema());
            string Col(string prop) => et.FindProperty(prop)!.GetColumnName(store)!;
            return new
            {
                key = kv.Key,
                table,
                menuId = def.MenuId,
                keyColumns = def.KeyProps.Select(Col),
                keyFields = def.KeyProps.Select(Camel),
                displayField = Camel(def.DisplayProp),
                generatedKeyColumn = def.GeneratedKeyProp is null ? null : Col(def.GeneratedKeyProp),
                requiredFields = def.RequiredProps.Select(Camel),
                listFields = def.ListProps?.Select(Camel),
                freezeField = def.FreezeProp is null ? null : Camel(def.FreezeProp),
                fields = def.Fields.Select(f => new
                {
                    id = Camel(f.Prop), column = Col(f.Prop), f.Editable, f.IsYnFlag, f.IsNumeric, f.IsDate,
                    mirrorFrom = f.DefaultFromProp is null ? null : Camel(f.DefaultFromProp),
                    f.DefaultValue, f.Label, f.LookupMaster,
                }),
            };
        }));
    }

    /// <summary>Reload now instead of waiting for the next poll (e.g. after publishing from SQL).</summary>
    [HttpPost("admin/refresh")]
    [Authorize(Policy = "SuperAdmin")]
    public async Task<IActionResult> Refresh(CancellationToken ct)
    {
        var changed = await _store.RefreshAsync(force: true, ct);
        return Ok(new { changed, metaVersion = _store.MetaVersion, screens = _store.Screens.Count });
    }

    private sealed class ScreenListRow
    {
        public string Id { get; set; } = "";
        public string Kind { get; set; } = "";
        public string Title { get; set; } = "";
        [System.Text.Json.Serialization.JsonIgnore]
        public string FrozenYn { get; set; } = "N";
        public bool Frozen => FrozenYn == "Y";
        public int? ActiveVersion { get; set; }
        public DateTime? PublishedAt { get; set; }
    }
}
